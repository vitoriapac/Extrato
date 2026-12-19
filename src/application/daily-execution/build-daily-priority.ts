import { dailyActivityType, dailyItemEligible } from './reconcile-daily-execution.js';

// Preserve the confirmed plan order; only contextualize the existing next best action.
export function buildDailyPriority({
  items = [],
  nextBestAction = null,
  todaySessions = [],
  subjects = [],
  activeExamTags = [],
}: any = {}) {
  const proposed = nextBestAction?.action;
  const action =
    proposed &&
    dailyItemEligible({ ...proposed, type: proposed.activityType }, subjects, activeExamTags)
      ? structuredClone(proposed)
      : null;
  const matches = (record: Record<string, any>) =>
    action &&
    record.subjectId === action.subjectId &&
    record.topicId === action.topicId &&
    dailyActivityType(record.type) === dailyActivityType(action.activityType);
  const pending = (items as any[]).filter(item => item.remainingSeconds > 0),
    planned = action ? pending.find(matches) : null;
  const linkedSessions = action
    ? todaySessions.filter(
        (session: any) =>
          matches(session) &&
          action.recommendationId &&
          session.recommendationId === action.recommendationId
      )
    : [];
  const minutes = linkedSessions.reduce(
    (sum: any, session: any) => sum + Math.max(0, Number(session.durationSeconds) || 0) / 60,
    0
  );
  const completedItem = action
    ? items.find(
        (item: any) => matches(item) && item.remainingSeconds === 0 && item.executedSeconds > 0
      )
    : null;
  const threshold = Number(action?.suggestedMinutes);
  const executed = Boolean(
    action &&
    (completedItem ||
      (linkedSessions.length &&
        minutes > 0 &&
        (!Number.isFinite(threshold) || threshold <= 0 || minutes >= threshold)))
  );
  // Sobra de poucos minutos (ex.: 2 min de 42) não é "a próxima ação": vai para o fim da fila.
  const SMALL_REMAINDER_SECONDS = 300;
  const ordered = [
    ...pending.filter(item => item.remainingSeconds >= SMALL_REMAINDER_SECONDS),
    ...pending.filter(item => item.remainingSeconds < SMALL_REMAINDER_SECONDS),
  ];
  const nextItem =
    (planned && planned.remainingSeconds >= SMALL_REMAINDER_SECONDS ? planned : null) ||
    ordered[0] ||
    null;
  return {
    action,
    executed,
    executedMinutes: minutes,
    planned: Boolean(planned || completedItem),
    nextItem,
    following: ordered.filter(item => item.id !== nextItem?.id),
    unplannedAction: action && !planned && !completedItem && !executed ? action : null,
    reasons: [...(nextBestAction?.reasons || action?.reasons || [])].slice(0, 3),
  };
}
