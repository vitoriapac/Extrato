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
import { MAX_REQUEST_BYTES, MAX_STATE_BYTES, parsePushBody } from '../_shared/request-validation.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { isPaidSyncAllowed } from '../_shared/billing-guards.ts';

async function computeSha256Hex(payload: string): Promise<string> {
  const bytes = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Resumo para a lista de versões: sem ele, uma cópia vazia parece igual a uma cheia. */
function summarizeState(state: unknown): { subjects: number; topics: number; sessions: number; questions: number } | null {
  if (!state || typeof state !== 'object' || (state as { encrypted?: unknown }).encrypted) return null;
  const data = state as Record<string, unknown>;
  const list = (key: string) => (Array.isArray(data[key]) ? (data[key] as unknown[]) : []);
  const subjects = list('subjects');
  const topics = subjects.reduce<number>((sum, subject) => {
    const items = (subject as { topics?: unknown })?.topics;
    return sum + (Array.isArray(items) ? items.length : 0);
  }, 0);
  const questions = list('questoes').reduce<number>((sum, item) => {
    const total = Number((item as { resolved?: unknown })?.resolved);
    return sum + (Number.isFinite(total) && total > 0 ? total : 0);
  }, 0);
  return { subjects: subjects.length, topics, sessions: list('studySessions').length, questions };
}

serveWithAlerts('state-sync', async (req: Request) => {
  const CORS_HEADERS = corsFor(
    req,
    'GET, POST, OPTIONS',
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

  if (req.method === 'GET' && url.pathname.endsWith('/version')) {
    const { data } = await supabase
      .from('user_study_states')
      .select('server_updated_at, checksum_sha256')
      .eq('user_id', user.id)
      .maybeSingle();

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
      .select('id, created_at, reason, state_json')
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
          summary: summarizeState(row.state_json),
        })),
      },
      { headers: CORS_HEADERS }
    );
  }

  if (req.method === 'GET' && url.pathname.endsWith('/pull')) {
    const { data } = await supabase
      .from('user_study_states')
      .select('state_json, server_updated_at, checksum_sha256')
      .eq('user_id', user.id)
      .maybeSingle();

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
    const { stateJson, schemaVersion, clientUpdatedAt, baseServerUpdatedAt } = parsed;
    const deviceId = (req.headers.get('X-Device-Id') || '').slice(0, 128) || null;

    const serialized = JSON.stringify(stateJson);
    if (serialized.length > MAX_STATE_BYTES) return tooBig();
    const checksum = await computeSha256Hex(serialized);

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
