/**
 * Supabase Edge Function: mentor-snapshot
 *
 * Gerencia links somente-leitura revogáveis para mentores/professores (Ideia 8):
 * - GET  ?mine=1 (autenticado): lista links ativos do estudante
 * - GET  ?token=<opaco> (público): retorna o snapshot sanitizado somente-leitura e registra leitura
 * - POST { action: 'create', label?, snapshot } (autenticado, Pro/Mentor): cria novo link (30d)
 * - POST { action: 'revoke', linkId } (autenticado): revoga o link imediatamente
 * - POST { action: 'refresh', snapshot } (autenticado, Pro/Mentor): troca o resumo de todos os links
 *   ativos pelo atual, sem mudar o endereço; o app chama ao abrir.
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { isPaidSyncAllowed } from '../_shared/billing-guards.ts';
import { createClient } from '../_shared/supabase.ts';

const MAX_SNAPSHOT_BYTES = 32_768;
const MAX_ACTIVE_LINKS = 5;
const LINK_TTL_MS = 30 * 86_400_000;
const MAX_NOTE_CHARS = 600;
/** Recados por link na lista do aluno: o histórico fica no banco, a tela mostra os mais recentes. */
const MAX_NOTE_HISTORY = 10;

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

function generateOpaqueToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

serveWithAlerts('mentor-snapshot', async (req: Request) => {
  const CORS_HEADERS = corsFor(
    req,
    'GET, POST, OPTIONS',
    'authorization, x-client-info, apikey, content-type'
  );
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  const url = new URL(req.url);

  // Leitura pública por token opaco (sem login).
  if (req.method === 'GET' && url.searchParams.has('token')) {
    const rawToken = (url.searchParams.get('token') ?? '').trim();
    if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
      return Response.json(
        { error: 'Link inválido ou expirado.' },
        { status: 404, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
      );
    }

    const tokenHash = await sha256Hex(rawToken);
    const nowIso = new Date().toISOString();
    const { data: linkRow, error } = await admin
      .from('mentor_share_links')
      .select('id, label, snapshot, expires_at, revoked_at, view_count, mentor_note, mentor_note_at')
      .eq('token_hash', tokenHash)
      .is('revoked_at', null)
      .gt('expires_at', nowIso)
      .maybeSingle();

    if (error || !linkRow) {
      return Response.json(
        { error: 'Este link de mentor foi revogado ou expirou.' },
        { status: 404, headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
      );
    }

    await admin
      .from('mentor_share_links')
      .update({
        view_count: Number(linkRow.view_count ?? 0) + 1,
        last_viewed_at: nowIso,
      })
      .eq('id', linkRow.id);

    return Response.json(
      {
        ok: true,
        label: linkRow.label,
        snapshot: linkRow.snapshot,
        expiresAt: linkRow.expires_at,
        mentorNote: linkRow.mentor_note ?? null,
        mentorNoteAt: linkRow.mentor_note_at ?? null,
      },
      { headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
    );
  }

  // Recado do mentor (sem login): quem tem o link grava uma mensagem curta; texto vazio apaga.
  if (req.method === 'POST' && url.searchParams.get('note') === '1') {
    const noteBody = (await req.json().catch(() => ({}))) as { token?: unknown; note?: unknown };
    const rawToken = typeof noteBody.token === 'string' ? noteBody.token.trim() : '';
    const note = typeof noteBody.note === 'string' ? noteBody.note.trim() : '';
    if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
      return Response.json({ error: 'Link inválido ou expirado.' }, { status: 404, headers: CORS_HEADERS });
    }
    if (note.length > MAX_NOTE_CHARS) {
      return Response.json(
        { error: `O recado pode ter até ${MAX_NOTE_CHARS} caracteres.` },
        { status: 400, headers: CORS_HEADERS }
      );
    }
    const nowIso = new Date().toISOString();
    const { data: updated, error } = await admin
      .from('mentor_share_links')
      .update({ mentor_note: note || null, mentor_note_at: note ? nowIso : null })
      .eq('token_hash', await sha256Hex(rawToken))
      .is('revoked_at', null)
      .gt('expires_at', nowIso)
      .select('id, mentor_note_at')
      .maybeSingle();
    if (error || !updated) {
      return Response.json(
        { error: 'Este link de mentor foi revogado ou expirou.' },
        { status: 404, headers: CORS_HEADERS }
      );
    }
    // Apagar o recado atual não apaga o histórico: o aluno continua vendo o que já foi dito.
    if (note) {
      const { error: historyError } = await admin
        .from('mentor_note_history')
        .insert({ link_id: updated.id, note, created_at: nowIso });
      if (historyError) console.warn('mentor-snapshot: histórico do recado não gravado', historyError.message);
    }
    return Response.json({ ok: true, mentorNoteAt: updated.mentor_note_at }, { headers: CORS_HEADERS });
  }

  const auth = await authenticateRequest(req);
  if (!auth) {
    return Response.json({ error: 'Sessão inválida.' }, { status: 401, headers: CORS_HEADERS });
  }

  if (req.method === 'GET' && url.searchParams.get('mine') === '1') {
    const nowIso = new Date().toISOString();
    const { data: rows, error } = await admin
      .from('mentor_share_links')
      .select('id, label, created_at, expires_at, last_viewed_at, view_count, mentor_note, mentor_note_at, generated_at:snapshot->>generatedAtIso')
      .eq('user_id', auth.profile.id)
      .is('revoked_at', null)
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: false });

    if (error) {
      return Response.json({ error: 'Falha ao carregar links.' }, { status: 500, headers: CORS_HEADERS });
    }
    const links = rows ?? [];
    const history = new Map<string, Array<{ note: string; at: string }>>();
    if (links.length > 0) {
      const { data: notes, error: notesError } = await admin
        .from('mentor_note_history')
        .select('link_id, note, created_at')
        .in('link_id', links.map(link => link.id))
        .order('created_at', { ascending: false })
        .limit(MAX_NOTE_HISTORY * links.length);
      // Sem histórico a lista ainda serve: só o recado atual aparece.
      if (notesError) console.warn('mentor-snapshot: histórico indisponível', notesError.message);
      for (const row of notes ?? []) {
        const list = history.get(row.link_id) ?? [];
        if (list.length < MAX_NOTE_HISTORY) list.push({ note: row.note, at: row.created_at });
        history.set(row.link_id, list);
      }
    }
    return Response.json(
      { links: links.map(link => ({ ...link, note_history: history.get(link.id) ?? [] })) },
      { headers: CORS_HEADERS }
    );
  }

  if (req.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405, headers: CORS_HEADERS });
  }

  const rawBody = await req.text();
  if (rawBody.length > MAX_SNAPSHOT_BYTES + 2048) {
    return Response.json({ error: 'Resumo excede o limite permitido.' }, { status: 413, headers: CORS_HEADERS });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return Response.json({ error: 'JSON inválido.' }, { status: 400, headers: CORS_HEADERS });
  }

  if (body.action === 'revoke') {
    const linkId = typeof body.linkId === 'string' ? body.linkId.trim() : '';
    if (!linkId) {
      return Response.json({ error: 'Identificador do link obrigatório.' }, { status: 400, headers: CORS_HEADERS });
    }
    const { error } = await admin
      .from('mentor_share_links')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', linkId)
      .eq('user_id', auth.profile.id);
    if (error) {
      return Response.json({ error: 'Falha ao revogar o link.' }, { status: 500, headers: CORS_HEADERS });
    }
    return Response.json({ ok: true }, { headers: CORS_HEADERS });
  }

  if (body.action !== 'create' && body.action !== 'refresh') {
    return Response.json({ error: 'Ação inválida.' }, { status: 400, headers: CORS_HEADERS });
  }

  if (!isPaidSyncAllowed(auth.profile)) {
    return Response.json(
      { error: 'O compartilhamento com mentor está disponível no Plano Pro.' },
      { status: 403, headers: CORS_HEADERS }
    );
  }

  const snapshot = body.snapshot;
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return Response.json({ error: 'Resumo de acompanhamento inválido.' }, { status: 400, headers: CORS_HEADERS });
  }
  const serializedSize = new TextEncoder().encode(JSON.stringify(snapshot)).length;
  if (serializedSize > MAX_SNAPSHOT_BYTES) {
    return Response.json({ error: 'Resumo grande demais para compartilhar.' }, { status: 413, headers: CORS_HEADERS });
  }

  const nowIso = new Date().toISOString();
  if (body.action === 'refresh') {
    const { data: updated, error } = await admin
      .from('mentor_share_links')
      .update({ snapshot })
      .eq('user_id', auth.profile.id)
      .is('revoked_at', null)
      .gt('expires_at', nowIso)
      .select('id');
    if (error) {
      return Response.json({ error: 'Falha ao atualizar o resumo.' }, { status: 500, headers: CORS_HEADERS });
    }
    return Response.json({ ok: true, updated: updated?.length ?? 0 }, { headers: CORS_HEADERS });
  }

  const { count } = await admin
    .from('mentor_share_links')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', auth.profile.id)
    .is('revoked_at', null)
    .gt('expires_at', nowIso);

  if ((count ?? 0) >= MAX_ACTIVE_LINKS) {
    return Response.json(
      { error: `Limite de ${MAX_ACTIVE_LINKS} links ativos atingido. Revogue um antigo para criar outro.` },
      { status: 409, headers: CORS_HEADERS }
    );
  }

  const token = generateOpaqueToken();
  const tokenHash = await sha256Hex(token);
  const label =
    typeof body.label === 'string' && body.label.trim()
      ? body.label.trim().slice(0, 60)
      : 'Acompanhamento semanal';
  const expiresAt = new Date(Date.now() + LINK_TTL_MS).toISOString();
  const appBase = (Deno.env.get('APP_BASE_URL') ?? 'https://extratoestudos.com.br')
    .replace(/\/app\/?$/, '')
    .replace(/\/+$/, '');
  const shareUrl = `${appBase}/mentor?token=${encodeURIComponent(token)}`;

  const { data: created, error: insertError } = await admin
    .from('mentor_share_links')
    .insert({
      user_id: auth.profile.id,
      token_hash: tokenHash,
      label,
      snapshot,
      expires_at: expiresAt,
    })
    .select('id, label, created_at, expires_at')
    .single();

  if (insertError || !created) {
    return Response.json({ error: 'Não foi possível gerar o link agora.' }, { status: 500, headers: CORS_HEADERS });
  }

  return Response.json(
    {
      ok: true,
      id: created.id,
      label: created.label,
      createdAt: created.created_at,
      expiresAt: created.expires_at,
      token,
      shareUrl,
    },
    { headers: CORS_HEADERS }
  );
});
