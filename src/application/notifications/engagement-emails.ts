import type { WeeklyShareSessionInput } from '../../domain/analytics/weekly-share-card.js';

export const ENGAGEMENT_EMAILS_KEY = 'extrato_engagement_emails_v1';

/** E-mails de acompanhamento: ligados por padrão; só "false" gravado desliga. */
export function getEngagementEmailsOptIn(
  storage: Storage | undefined = typeof globalThis !== 'undefined'
    ? globalThis.localStorage
    : undefined
): boolean {
  try {
    return storage?.getItem(ENGAGEMENT_EMAILS_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setEngagementEmailsOptIn(
  enabled: boolean,
  storage: Storage | undefined = typeof globalThis !== 'undefined'
    ? globalThis.localStorage
    : undefined
): boolean {
  const next = Boolean(enabled);
  try {
    storage?.setItem(ENGAGEMENT_EMAILS_KEY, next ? 'true' : 'false');
  } catch {
    // Ignora falhas de storage
  }
  return next;
}

/** Totais de todo o histórico para os marcos (horas e número de sessões). */
export function summarizeAllTimeSessions(sessions: ReadonlyArray<WeeklyShareSessionInput>): {
  totalMinutesAllTime: number;
  sessionsCountAllTime: number;
} {
  let minutes = 0;
  for (const session of sessions) {
    minutes += Math.max(0, Number(session?.durationMinutes ?? session?.minutes ?? 0) || 0);
  }
  return { totalMinutesAllTime: Math.round(minutes), sessionsCountAllTime: sessions.length };
}
