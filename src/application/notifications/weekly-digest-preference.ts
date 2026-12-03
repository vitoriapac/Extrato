export const WEEKLY_DIGEST_OPT_IN_KEY = 'extrato_weekly_digest_opt_in_v1';

/**
 * Lê a preferência opt-in do usuário para receber o resumo semanal (`weekly_study_digest`).
 */
export function getWeeklyDigestOptIn(
  storage: Storage | undefined = typeof globalThis !== 'undefined'
    ? globalThis.localStorage
    : undefined
): boolean {
  try {
    return storage?.getItem(WEEKLY_DIGEST_OPT_IN_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Atualiza a preferência opt-in do resumo semanal de estudos.
 */
export function setWeeklyDigestOptIn(
  enabled: boolean,
  storage: Storage | undefined = typeof globalThis !== 'undefined'
    ? globalThis.localStorage
    : undefined
): boolean {
  const next = Boolean(enabled);
  try {
    storage?.setItem(WEEKLY_DIGEST_OPT_IN_KEY, next ? 'true' : 'false');
  } catch {
    // Ignora falhas de storage
  }
  return next;
}
