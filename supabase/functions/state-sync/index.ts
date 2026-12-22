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
} from '../_shared/request-validation.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { isPaidSyncAllowed } from '../_shared/billing-guards.ts';

const COLD_ARCHIVE_KEYS = ['archivedExamCycles', 'weeklyCloseSnapshots'] as const;

function splitColdArchives(stateJson: Record<string, unknown>): {
  hotState: Record<string, unknown>;
  coldState: Record<string, unknown> | null;
} {
  if (stateJson.encrypted) return { hotState: stateJson, coldState: null };
  let hasColdData = false;
  const coldState: Record<string, unknown> = {};
  const hotState: Record<string, unknown> = { ...stateJson };
  for (const key of COLD_ARCHIVE_KEYS) {
    const value = stateJson[key];
    if (Array.isArray(value) && value.length > 0) {
      coldState[key] = value;
      hotState[key] = [];
      hasColdData = true;
    }
  }
  return { hotState, coldState: hasColdData ? coldState : null };
}

function mergeColdArchives(
  stateJson: Record<string, unknown> | null,
  coldJson: Record<string, unknown> | null,
  options?: { maxCreatedAtIso?: string }
): Record<string, unknown> | null {
  if (!stateJson || stateJson.encrypted || !coldJson) return stateJson;
  const cutoffMs = options?.maxCreatedAtIso ? Date.parse(options.maxCreatedAtIso) : NaN;
  const hasCutoff = Number.isFinite(cutoffMs);
  const cutoffDateIso = hasCutoff ? new Date(cutoffMs).toISOString().slice(0, 10) : '';
  const merged = { ...stateJson };
  for (const key of COLD_ARCHIVE_KEYS) {
    const hotValue = merged[key];
    const coldValue = coldJson[key];
    if ((!Array.isArray(hotValue) || hotValue.length === 0) && Array.isArray(coldValue) && coldValue.length > 0) {
      if (!hasCutoff) {
        merged[key] = coldValue;
      } else if (key === 'weeklyCloseSnapshots') {
        merged[key] = coldValue.filter(item => {
          const savedAt = (item as { savedAt?: unknown } | null)?.savedAt;
          if (typeof savedAt !== 'string' || !savedAt) return true;
          const savedMs = Date.parse(savedAt);
          return Number.isNaN(savedMs) || savedMs <= cutoffMs;
        });
      } else if (key === 'archivedExamCycles') {
        merged[key] = coldValue.filter(item => {
          const archivedAt = (item as { archivedAt?: unknown } | null)?.archivedAt;
          if (typeof archivedAt !== 'string' || !archivedAt) return true;
          return archivedAt <= cutoffDateIso;
        });
      } else {
        merged[key] = coldValue;
      }
    }
  }
  return merged;
}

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

  if (req.method === 'POST' && url.pathname.endsWith('/media/prune')) {
    const body = (await req.json().catch(() => null)) as { activeImageIds?: unknown } | null;
    if (!body || !Array.isArray(body.activeImageIds)) {
      return Response.json({ error: 'Lista activeImageIds inválida.' }, { status: 400, headers: CORS_HEADERS });
    }
    const activeSet = new Set(
      body.activeImageIds.filter(
        (id): id is string => typeof id === 'string' && /^eci_[a-z0-9_]{4,48}$/i.test(id)
      )
    );
    const orphanPaths: string[] = [];
    let offset = 0;
    const PAGE_SIZE = 1000;
    while (true) {
      const { data: storedMedia, error: listError } = await supabase.storage
        .from('error-card-images')
        .list(user.id, { limit: PAGE_SIZE, offset });
      if (listError) {
        return Response.json({ error: 'Falha ao listar mídias.' }, { status: 500, headers: CORS_HEADERS });
      }
      if (!Array.isArray(storedMedia) || storedMedia.length === 0) break;
      for (const item of storedMedia) {
        if (item?.name && !activeSet.has(item.name)) {
          orphanPaths.push(`${user.id}/${item.name}`);
        }
      }
      if (storedMedia.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }
    if (orphanPaths.length > 0) {
      for (let i = 0; i < orphanPaths.length; i += 100) {
        await supabase.storage.from('error-card-images').remove(orphanPaths.slice(i, i + 100));
      }
    }
    return Response.json({ ok: true, removedCount: orphanPaths.length }, { headers: CORS_HEADERS });
  }

  const mediaImageId = parseMediaRouteImageId(url.pathname);
  if (mediaImageId) {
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
      const { error: uploadError } = await supabase.storage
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
      const { data, error: downloadError } = await supabase.storage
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
      const { error: removeError } = await supabase.storage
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
      const [{ data, error }, { data: coldRow }] = await Promise.all([
        supabase
          .from('user_state_snapshots')
          .select('id, state_json, schema_version, created_at')
          .eq('user_id', user.id)
          .eq('id', versionId)
          .maybeSingle(),
        supabase
          .from('user_cold_archives')
          .select('cold_json')
          .eq('user_id', user.id)
          .maybeSingle(),
      ]);
      if (error) {
        return Response.json({ error: 'Falha ao ler a versão.' }, { status: 500, headers: CORS_HEADERS });
      }
      if (!data) {
        return Response.json({ error: 'Versão não encontrada.' }, { status: 404, headers: CORS_HEADERS });
      }
      const mergedSnapshot = mergeColdArchives(
        (data.state_json as Record<string, unknown> | null) ?? null,
        (coldRow?.cold_json as Record<string, unknown> | null) ?? null,
        { maxCreatedAtIso: data.created_at }
      );
      return Response.json(
        { id: data.id, stateJson: mergedSnapshot, createdAt: data.created_at },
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
    const [{ data, error }, { data: coldRow }] = await Promise.all([
      supabase
        .from('user_study_states')
        .select('state_json, server_updated_at, checksum_sha256')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('user_cold_archives')
        .select('cold_json')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);
    if (error) {
      return Response.json({ error: 'Falha ao ler a nuvem.' }, { status: 500, headers: CORS_HEADERS });
    }

    const mergedState = mergeColdArchives(
      (data?.state_json as Record<string, unknown> | null) ?? null,
      (coldRow?.cold_json as Record<string, unknown> | null) ?? null
    );

    return Response.json(
      {
        stateJson: mergedState,
        serverUpdatedAt: data?.server_updated_at ?? null,
        checksum: data?.checksum_sha256 ?? null,
      },
      { headers: CORS_HEADERS }
    );
  }

  if (req.method === 'POST' && url.pathname.endsWith('/push-delta')) {
    let body: {
      schemaVersion?: unknown;
      append?: unknown;
      clientUpdatedAt?: unknown;
      baseServerUpdatedAt?: unknown;
    } | null = null;
    try {
      const raw = await req.text();
      if (new TextEncoder().encode(raw).length > 512 * 1024) {
        return Response.json({ error: 'Delta grande demais.' }, { status: 413, headers: CORS_HEADERS });
      }
      body = JSON.parse(raw);
    } catch {
      return Response.json({ error: 'Payload inválido.' }, { status: 400, headers: CORS_HEADERS });
    }
    const schemaVersion = Number(body?.schemaVersion);
    if (
      !body ||
      !Number.isInteger(schemaVersion) ||
      schemaVersion < 1 ||
      schemaVersion > 1000 ||
      !body.append ||
      typeof body.append !== 'object' ||
      Array.isArray(body.append) ||
      typeof body.baseServerUpdatedAt !== 'string'
    ) {
      return Response.json({ error: 'Payload inválido.' }, { status: 400, headers: CORS_HEADERS });
    }
    const deviceId = (req.headers.get('X-Device-Id') || '').slice(0, 128) || null;
    const clientUpdatedAt =
      typeof body.clientUpdatedAt === 'string' && !Number.isNaN(Date.parse(body.clientUpdatedAt))
        ? new Date(body.clientUpdatedAt).toISOString()
        : new Date().toISOString();

    const { data: pushed, error: pushError } = await supabase.rpc('push_user_state_delta', {
      p_schema_version: schemaVersion,
      p_append: body.append,
      p_device_id: deviceId,
      p_client_updated_at: clientUpdatedAt,
      p_base_version: body.baseServerUpdatedAt,
    });
    if (pushError) {
      const denied = pushError.code === '42501';
      return Response.json(
        {
          error: denied
            ? 'Sincronização na nuvem requer assinatura Extrato de Estudos Pro ativa.'
            : 'Falha ao salvar delta.',
        },
        { status: denied ? 403 : 500, headers: CORS_HEADERS }
      );
    }
    if (pushed?.status === 'fallback_full') {
      return Response.json({ code: 'fallback_full' }, { status: 409, headers: CORS_HEADERS });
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

  if (req.method === 'POST' && url.pathname.endsWith('/push')) {
    const tooBig = () =>
      Response.json({ error: 'Corpo grande demais.' }, { status: 413, headers: CORS_HEADERS });
    if (Number(req.headers.get('content-length') ?? 0) > MAX_REQUEST_BYTES) return tooBig();

    let body: unknown;
    try {
      const encoding = (req.headers.get('content-encoding') || '').toLowerCase();
      let raw: string;
      if (encoding.includes('gzip') && req.body) {
        const decompressedStream = req.body.pipeThrough(new DecompressionStream('gzip'));
        const bytes = new Uint8Array(await new Response(decompressedStream).arrayBuffer());
        if (bytes.byteLength > MAX_REQUEST_BYTES) return tooBig();
        raw = new TextDecoder().decode(bytes);
      } else {
        raw = await req.text();
        if (new TextEncoder().encode(raw).length > MAX_REQUEST_BYTES) return tooBig();
      }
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

    const encoder = new TextEncoder();
    const serialized = JSON.stringify(stateJson);
    if (encoder.encode(serialized).length > MAX_STATE_BYTES) return tooBig();

    const { hotState, coldState } = splitColdArchives(stateJson);
    const hotSerialized = coldState ? JSON.stringify(hotState) : serialized;
    if (coldState && encoder.encode(hotSerialized).length > MAX_STATE_BYTES) return tooBig();
    const coldChecksum = coldState ? await computeSha256Hex(JSON.stringify(coldState)) : null;
    const checksum = coldState
      ? await computeSha256Hex(`${hotSerialized}|${coldChecksum}`)
      : await computeSha256Hex(hotSerialized);

    // Vai para o painel de saúde dos dados do backoffice; falha ao registrar não muda a resposta.
    const logGuard = (eventName: string) =>
      supabase
        .from('app_usage_events')
        .insert({ user_id: user.id, event_name: eventName, feature_key: 'cloud_sync' })
        .then(({ error }) => error && console.warn('state-sync: evento não registrado', error.message));

    // Compare-and-set, guardas (base_required / replace_requires_confirmation) e snapshot atômicos no banco.
    const { data: pushed, error: pushError } = await supabase.rpc('push_user_state', {
      p_schema_version: schemaVersion,
      p_state: hotState,
      p_checksum: checksum,
      p_device_id: deviceId,
      p_client_updated_at: clientUpdatedAt,
      p_base_version: baseServerUpdatedAt,
      p_confirm_replace: confirmReplace,
      p_cold_state: coldState,
      p_cold_checksum: coldChecksum,
      p_clear_cold: Boolean(stateJson.encrypted) || coldState === null,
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

    if (pushed?.status === 'base_required') {
      await logGuard('sync_base_required');
      return Response.json(
        { error: 'Baixe a versão da nuvem antes de enviar.', code: 'base_required' },
        { status: 409, headers: CORS_HEADERS }
      );
    }

    if (pushed?.status === 'replace_requires_confirmation') {
      await logGuard('sync_replace_blocked');
      return Response.json(
        {
          error: 'O envio apagaria boa parte da nuvem.',
          code: 'replace_requires_confirmation',
          remote: pushed.remote,
          local: pushed.local,
        },
        { status: 409, headers: CORS_HEADERS }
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
