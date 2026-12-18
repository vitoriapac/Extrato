/**
 * Supabase Edge Function: state-sync
 *
 * Implementa os endpoints consumidos por src/storage/cloud-saas-provider.ts:
 * - POST /v1/state/push
 * - GET  /v1/state/pull
 * - GET  /v1/state/version
 * - GET  /health
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import {
  ALLOWED_FLASHCARD_IMAGE_MIMES,
  MAX_FLASHCARD_IMAGE_BYTES,
  MAX_REQUEST_BYTES,
  MAX_STATE_BYTES,
  parseMediaRouteImageId,
  parsePushBody,
  replacementRisk,
  summarizeState,
} from '../_shared/request-validation.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { isPaidSyncAllowed } from '../_shared/billing-guards.ts';
import { createClient } from '../_shared/supabase.ts';

async function computeSha256Hex(payload: string): Promise<string> {
  const bytes = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

serveWithAlerts('state-sync', async (req: Request) => {
  const CORS_HEADERS = corsFor(
    req,
    'GET, POST, PUT, DELETE, OPTIONS',
    'authorization, x-client-info, apikey, content-type, x-device-id'
  );
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  if (url.pathname.endsWith('/health')) {
    return Response.json({ ok: true }, { headers: CORS_HEADERS });
  }

  const auth = await authenticateRequest(req);
  if (!auth) {
    return Response.json({ error: 'Token inválido.' }, { status: 401, headers: CORS_HEADERS });
  }
  const { client: supabase, profile } = auth;
  const user = { id: profile.id };

  // Verifica se o usuário possui assinatura Pro/Mentor ativa (incluindo carência de 3 dias em past_due)
  const isPaidActive = isPaidSyncAllowed(profile);

  if (!isPaidActive) {
    return Response.json(
      { error: 'Sincronização na nuvem requer assinatura Extrato de Estudos Pro ativa.' },
      { status: 403, headers: CORS_HEADERS }
    );
  }

  const mediaImageId = parseMediaRouteImageId(url.pathname);
  if (mediaImageId) {
    const admin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );
    const objectPath = `${user.id}/${mediaImageId}`;

    if (req.method === 'PUT') {
      const contentType = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_FLASHCARD_IMAGE_MIMES.has(contentType)) {
        return Response.json({ error: 'Tipo de imagem não permitido.' }, { status: 415, headers: CORS_HEADERS });
      }
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_FLASHCARD_IMAGE_BYTES) {
        return Response.json({ error: 'Imagem inválida ou acima de 256 KB.' }, { status: 413, headers: CORS_HEADERS });
      }
      const { error: uploadError } = await admin.storage
        .from('error-card-images')
        .upload(objectPath, bytes, { contentType, upsert: true });
      if (uploadError) {
        console.error('state-sync: falha no upload de mídia', uploadError.message);
        return Response.json({ error: 'Falha ao enviar imagem.' }, { status: 500, headers: CORS_HEADERS });
      }
      return Response.json(
        { ok: true, cloudPath: objectPath, bytes: bytes.byteLength },
        { headers: CORS_HEADERS }
      );
    }

    if (req.method === 'GET') {
      const { data, error: downloadError } = await admin.storage
        .from('error-card-images')
        .download(objectPath);
      if (downloadError || !data) {
        return Response.json({ error: 'Imagem não encontrada.' }, { status: 404, headers: CORS_HEADERS });
      }
      return new Response(data, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': data.type || 'image/webp',
          'Cache-Control': 'private, max-age=31536000, immutable',
        },
      });
    }

    if (req.method === 'DELETE') {
      const { error: removeError } = await admin.storage
        .from('error-card-images')
        .remove([objectPath]);
      if (removeError) {
        console.error('state-sync: falha ao remover mídia', removeError.message);
        return Response.json({ error: 'Falha ao excluir imagem.' }, { status: 500, headers: CORS_HEADERS });
      }
      return Response.json({ ok: true }, { headers: CORS_HEADERS });
    }

    return Response.json({ error: 'Método não permitido.' }, { status: 405, headers: CORS_HEADERS });
  }

  if (req.method === 'GET' && url.pathname.endsWith('/version')) {
    const { data, error } = await supabase
      .from('user_study_states')
      .select('server_updated_at, checksum_sha256')
      .eq('user_id', user.id)
      .maybeSingle();
    // Erro não pode virar "nuvem vazia": o app leria isso como nada salvo.
    if (error) {
      return Response.json({ error: 'Falha ao ler a versão da nuvem.' }, { status: 500, headers: CORS_HEADERS });
    }

    return Response.json(
      {
        serverUpdatedAt: data?.server_updated_at ?? null,
        checksum: data?.checksum_sha256 ?? null,
      },
      { headers: CORS_HEADERS }
    );
  }

  // Versões diárias (Pro): lista as cópias automáticas e devolve uma delas para restaurar.
  // A RLS snapshots_select_own limita a leitura ao dono; push_user_state grava uma por dia.
  if (req.method === 'GET' && url.pathname.endsWith('/versions')) {
    const versionId = url.searchParams.get('id');
    if (versionId) {
      const { data, error } = await supabase
        .from('user_state_snapshots')
        .select('id, state_json, schema_version, created_at')
        .eq('user_id', user.id)
        .eq('id', versionId)
        .maybeSingle();
      if (error) {
        return Response.json({ error: 'Falha ao ler a versão.' }, { status: 500, headers: CORS_HEADERS });
      }
      if (!data) {
        return Response.json({ error: 'Versão não encontrada.' }, { status: 404, headers: CORS_HEADERS });
      }
      return Response.json(
        { id: data.id, stateJson: data.state_json, createdAt: data.created_at },
        { headers: CORS_HEADERS }
      );
    }
    const { data, error } = await supabase
      .from('user_state_snapshots')
      .select('id, created_at, summary')
      .eq('user_id', user.id)
      .in('reason', ['auto_daily', 'auto_weekly'])
      .order('created_at', { ascending: false })
      .limit(7);
    // Erro não pode virar lista vazia: foi assim que a falta de permissão passou despercebida.
    if (error) {
      return Response.json({ error: 'Falha ao listar as versões.' }, { status: 500, headers: CORS_HEADERS });
    }
    return Response.json(
      {
        versions: (data ?? []).map(row => ({
          id: row.id,
          createdAt: row.created_at,
          summary: row.summary,
        })),
      },
      { headers: CORS_HEADERS }
    );
  }

  if (req.method === 'GET' && url.pathname.endsWith('/pull')) {
    const { data, error } = await supabase
      .from('user_study_states')
      .select('state_json, server_updated_at, checksum_sha256')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) {
      return Response.json({ error: 'Falha ao ler a nuvem.' }, { status: 500, headers: CORS_HEADERS });
    }

    return Response.json(
      {
        stateJson: data?.state_json ?? null,
        serverUpdatedAt: data?.server_updated_at ?? null,
        checksum: data?.checksum_sha256 ?? null,
      },
      { headers: CORS_HEADERS }
    );
  }

  if (req.method === 'POST' && url.pathname.endsWith('/push')) {
    const tooBig = () =>
      Response.json({ error: 'Corpo grande demais.' }, { status: 413, headers: CORS_HEADERS });
    if (Number(req.headers.get('content-length') ?? 0) > MAX_REQUEST_BYTES) return tooBig();

    let body: unknown;
    try {
      const raw = await req.text();
      if (raw.length > MAX_REQUEST_BYTES) return tooBig();
      body = JSON.parse(raw);
    } catch {
      return Response.json({ error: 'Payload inválido.' }, { status: 400, headers: CORS_HEADERS });
    }

    const parsed = parsePushBody(body);
    if ('error' in parsed) {
      return Response.json({ error: parsed.error }, { status: 400, headers: CORS_HEADERS });
    }
    const { stateJson, schemaVersion, clientUpdatedAt, baseServerUpdatedAt, confirmReplace } = parsed;
    const deviceId = (req.headers.get('X-Device-Id') || '').slice(0, 128) || null;

    const serialized = JSON.stringify(stateJson);
    if (serialized.length > MAX_STATE_BYTES) return tooBig();
    const checksum = await computeSha256Hex(serialized);

    // shortcut: lê o estado inteiro da nuvem a cada envio; se pesar, guardar as contagens numa coluna.
    const { data: current, error: currentError } = await supabase
      .from('user_study_states')
      .select('state_json')
      .eq('user_id', user.id)
      .maybeSingle();
    if (currentError) {
      return Response.json({ error: 'Falha ao salvar.' }, { status: 500, headers: CORS_HEADERS });
    }
    // Vai para o painel de saúde dos dados do backoffice; falha ao registrar não muda a resposta.
    const logGuard = (eventName: string) =>
      supabase
        .from('app_usage_events')
        .insert({ user_id: user.id, event_name: eventName, feature_key: 'cloud_sync' })
        .then(({ error }) => error && console.warn('state-sync: evento não registrado', error.message));
    // Sem base, o cliente não sabe o que há na nuvem: com dados lá, ele precisa baixar antes de enviar.
    if (baseServerUpdatedAt === null && (summarizeState(current?.state_json)?.subjects ?? 0) > 0) {
      await logGuard('sync_base_required');
      return Response.json(
        { error: 'Baixe a versão da nuvem antes de enviar.', code: 'base_required' },
        { status: 409, headers: CORS_HEADERS }
      );
    }
    const risk = confirmReplace ? null : replacementRisk(current?.state_json, stateJson);
    if (risk) {
      await logGuard('sync_replace_blocked');
      return Response.json(
        { error: 'O envio apagaria boa parte da nuvem.', code: 'replace_requires_confirmation', ...risk },
        { status: 409, headers: CORS_HEADERS }
      );
    }

    // Compare-and-set + snapshot do estado anterior, atômicos no banco (migration push_user_state_rpc).
    const { data: pushed, error: pushError } = await supabase.rpc('push_user_state', {
      p_schema_version: schemaVersion,
      p_state: stateJson,
      p_checksum: checksum,
      p_device_id: deviceId,
      p_client_updated_at: clientUpdatedAt,
      p_base_version: baseServerUpdatedAt,
    });

    if (pushError) {
      console.error('state-sync: falha no push', pushError.message);
      const denied = pushError.code === '42501';
      return Response.json(
        {
          error: denied
            ? 'Sincronização na nuvem requer assinatura Extrato de Estudos Pro ativa.'
            : 'Falha ao salvar.',
        },
        { status: denied ? 403 : 500, headers: CORS_HEADERS }
      );
    }

    if (pushed?.status === 'conflict') {
      return Response.json(
        {
          error: 'Conflito: o servidor tem uma versão mais nova.',
          serverUpdatedAt: pushed.serverUpdatedAt,
          checksum: pushed.checksum,
        },
        { status: 409, headers: CORS_HEADERS }
      );
    }

    return Response.json(
      { serverUpdatedAt: pushed.serverUpdatedAt, checksum: pushed.checksum },
      { headers: CORS_HEADERS }
    );
  }

  return Response.json({ error: 'Rota não encontrada.' }, { status: 404, headers: CORS_HEADERS });
});
