import { addLocalDays } from '../../core/date-utils.js';

export const DAILY_REVIEWS_OPT_IN_KEY = 'extrato_daily_reviews_opt_in_v1';
/** Hoje mais 15 dias: o servidor descarta datas além disso. */
const SCHEDULE_DAYS = 15;

export interface ReviewStateSlice {
  reviewAgenda?: Array<{ scheduledDate?: string; completedAt?: string | null }> | null;
  errorFlashcards?: Array<{ nextReviewDate?: string | null; status?: string }> | null;
}

/**
 * Datas das revisões ainda pendentes: agenda de tópicos e cartões do caderno de erros.
 * Cartões seguem getDueFlashcards: novo ou sem data vence hoje; dominado volta no intervalo longo.
 */
function pendingReviewDates(
  state: ReviewStateSlice | null | undefined,
  todayIso: string
): string[] {
  const dates: string[] = [];
  for (const review of Array.isArray(state?.reviewAgenda) ? state!.reviewAgenda : []) {
    if (!review?.completedAt && review?.scheduledDate) dates.push(review.scheduledDate);
  }
  for (const card of Array.isArray(state?.errorFlashcards) ? state!.errorFlashcards : []) {
    if (!card || card.status === 'suspended') continue;
    dates.push(card.status === 'pending' || !card.nextReviewDate ? todayIso : card.nextReviewDate);
  }
  return dates;
}

/** Revisões vencidas até hoje (inclusive). */
export function countDueReviews(
  state: ReviewStateSlice | null | undefined,
  todayIso: string
): number {
  return pendingReviewDates(state, todayIso).filter(date => date <= todayIso).length;
}

/**
 * Contagem de revisões por data, de hoje a 15 dias. As atrasadas entram em hoje.
 * É só isso que vai para o servidor: nenhuma matéria, tópico ou texto.
 */
export function buildReviewSchedule(
  state: ReviewStateSlice | null | undefined,
  todayIso: string
): Record<string, number> {
  const lastDay = addLocalDays(todayIso, SCHEDULE_DAYS) ?? todayIso;
  const schedule: Record<string, number> = {};
  for (const raw of pendingReviewDates(state, todayIso)) {
    const date = raw.slice(0, 10);
    if (date > lastDay) continue;
    const key = date < todayIso ? todayIso : date;
    schedule[key] = (schedule[key] ?? 0) + 1;
  }
  return schedule;
}

/** Desligado por padrão: só "true" gravado liga. */
export function getDailyReviewsOptIn(
  storage: Storage | undefined = typeof globalThis !== 'undefined'
    ? globalThis.localStorage
    : undefined
): boolean {
  try {
    return storage?.getItem(DAILY_REVIEWS_OPT_IN_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setDailyReviewsOptIn(
  enabled: boolean,
  storage: Storage | undefined = typeof globalThis !== 'undefined'
    ? globalThis.localStorage
    : undefined
): boolean {
  const next = Boolean(enabled);
  try {
    storage?.setItem(DAILY_REVIEWS_OPT_IN_KEY, next ? 'true' : 'false');
  } catch {
    // Ignora falhas de storage
  }
  return next;
}
