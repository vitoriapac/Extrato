/**
 * Regras puras do programa de indicação (códigos, links e leitura da URL).
 */

export const REFERRAL_BONUS_DAYS = 30;
export const REFERRAL_CODE_REGEX = /^[A-Z0-9]{6,12}$/;

/**
 * Normaliza e valida um código de indicação (6 a 12 caracteres alfanuméricos maiúsculos).
 */
export function normalizeReferralCode(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!REFERRAL_CODE_REGEX.test(cleaned)) return null;
  return cleaned;
}

/**
 * Monta o link compartilhável de indicação apontando para /app?ref=CODIGO.
 */
export function buildReferralUrl(
  code: string | null | undefined,
  origin = 'https://extratoestudos.com.br'
): string | null {
  const normalized = normalizeReferralCode(code);
  if (!normalized) return null;
  const base = String(origin || 'https://extratoestudos.com.br').replace(/\/+$/, '');
  return `${base}/app?ref=${normalized}`;
}

/**
 * Extrai um código de indicação válido de uma query string (?ref= ou ?indicacao=).
 */
export function extractReferralCodeFromSearch(search: string | null | undefined): string | null {
  if (!search) return null;
  const query = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(query);
  return (
    normalizeReferralCode(params.get('ref')) ||
    normalizeReferralCode(params.get('indicacao'))
  );
}
