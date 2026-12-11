// Tempo até a primeira sessão de estudo (PLANO-EVOLUCAO-SAAS 3.1): só um carimbo local, sem dado pessoal.
export const FIRST_OPEN_KEY = 'extrato:first-open-at';

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function markFirstOpen(storage: KeyValueStorage | null | undefined, now = Date.now()): void {
  try {
    if (storage && !storage.getItem(FIRST_OPEN_KEY)) storage.setItem(FIRST_OPEN_KEY, String(now));
  } catch {
    // Sem armazenamento, a medida fica de fora.
  }
}

/** Segundos desde a primeira abertura, ou null sem carimbo ou fora da faixa (até 1 dia). */
export function secondsSinceFirstOpen(
  storage: KeyValueStorage | null | undefined,
  now = Date.now()
): number | null {
  try {
    const openedAt = Number(storage?.getItem(FIRST_OPEN_KEY));
    if (!Number.isFinite(openedAt) || openedAt <= 0) return null;
    const seconds = Math.round((now - openedAt) / 1000);
    return seconds >= 0 && seconds <= 86_400 ? seconds : null;
  } catch {
    return null;
  }
}

export function studySessionCompletedProperties(
  session: { durationSeconds?: unknown; questionsResolved?: unknown },
  isFirstSession: boolean,
  storage: KeyValueStorage | null | undefined,
  now = Date.now()
): Record<string, number> {
  const properties: Record<string, number> = {
    minutes: Math.max(0, Math.round((Number(session.durationSeconds) || 0) / 60)),
    questions: Math.max(0, Math.round(Number(session.questionsResolved) || 0)),
  };
  const seconds = isFirstSession ? secondsSinceFirstOpen(storage, now) : null;
  if (seconds !== null) properties.secondsSinceFirstOpen = seconds;
  return properties;
}
