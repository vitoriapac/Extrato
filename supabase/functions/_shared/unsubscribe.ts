/**
 * Links de descadastro assinados (HMAC-SHA256 de "userId:lista"). Puro: testável sob Node.
 * A página do site pede confirmação (antivírus que abrem links não descadastram ninguém);
 * o cabeçalho List-Unsubscribe aponta direto para a função (um clique, RFC 8058).
 */

import { safeEqual } from './webhook-logic.ts';

export type UnsubscribeList = 'engagement' | 'digest' | 'reviews';

export const UNSUBSCRIBE_LISTS: ReadonlySet<string> = new Set(['engagement', 'digest', 'reviews']);
const SITE_PAGE = 'https://extratoestudos.com.br/descadastrar.html';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function signUnsubscribeToken(userId: string, list: UnsubscribeList, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${userId}:${list}`));
  return toBase64Url(new Uint8Array(mac));
}

export async function verifyUnsubscribeToken(
  userId: string,
  list: string,
  token: string | null,
  secret: string
): Promise<boolean> {
  if (!secret || !userId || !UNSUBSCRIBE_LISTS.has(list)) return false;
  return safeEqual(token, await signUnsubscribeToken(userId, list as UnsubscribeList, secret));
}

export interface UnsubscribeLinks {
  pageUrl: string;
  headers: Record<string, string>;
}

/** Sem segredo devolve null: o e-mail sai só com o aviso de desligar em Minha conta. */
export async function buildUnsubscribeLinks(
  userId: string,
  list: UnsubscribeList,
  secret: string,
  supabaseUrl: string
): Promise<UnsubscribeLinks | null> {
  if (!secret || !supabaseUrl) return null;
  const token = await signUnsubscribeToken(userId, list, secret);
  const query = `u=${encodeURIComponent(userId)}&l=${list}&t=${token}`;
  const oneClick = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/email-unsubscribe?${query}`;
  return {
    pageUrl: `${SITE_PAGE}?${query}`,
    headers: {
      'List-Unsubscribe': `<${oneClick}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}
