/** Lógica pura do webhook do Resend (sem Deno/Supabase), testável sob Node. */

/** Tolerância de relógio para svix-timestamp (anti-replay), como no SDK oficial. */
export const SVIX_TOLERANCE_SECONDS = 5 * 60;

const base64ToBytes = (b64: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Verifica a assinatura Svix que o Resend envia (svix-id, svix-timestamp, svix-signature).
 * Conteúdo assinado: `${id}.${timestamp}.${corpoBruto}`, HMAC-SHA256 com o segredo `whsec_<base64>`.
 * svix-signature traz uma ou mais entradas "v1,<base64>" separadas por espaço (rotação de segredo).
 */
export async function verifySvixSignature(params: {
  secret: string;
  id: string | null;
  timestamp: string | null;
  signature: string | null;
  rawBody: string;
  nowSeconds?: number;
}): Promise<boolean> {
  const { secret, id, timestamp, signature, rawBody } = params;
  if (!secret || !id || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  const now = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!/^\d+$/.test(timestamp) || Math.abs(now - ts) > SVIX_TOLERANCE_SECONDS) return false;

  let keyBytes: Uint8Array<ArrayBuffer>;
  try {
    keyBytes = base64ToBytes(secret.startsWith('whsec_') ? secret.slice(6) : secret);
  } catch {
    return false;
  }
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`));
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));

  return signature
    .split(' ')
    .some((entry) => entry.startsWith('v1,') && constantTimeEqual(entry.slice(3), expected));
}

const EVENT_STATUS: Record<string, string> = {
  'email.sent': 'sent',
  'email.delivered': 'delivered',
  'email.opened': 'opened',
  'email.bounced': 'bounced',
  'email.complained': 'complained',
};

/** Ordem de avanço: eventos chegam fora de ordem e um `delivered` atrasado não desfaz `opened`. */
const STATUS_RANK: Record<string, number> = { sent: 1, delivered: 2, opened: 3, bounced: 4, complained: 5 };

/** Status de email_logs para o evento do Resend, ou null se não for um evento de entrega. */
export function emailStatusForEvent(eventType: string | undefined): string | null {
  return (eventType && EVENT_STATUS[eventType]) || null;
}

/** Status que `status` pode sobrescrever: o UPDATE filtra por eles e nunca regride. */
export function statusesBelow(status: string): string[] {
  return Object.keys(STATUS_RANK).filter((s) => STATUS_RANK[s] < STATUS_RANK[status]);
}

/** Escapa texto para interpolar em HTML de e-mail (nome do usuário é entrada livre). */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
