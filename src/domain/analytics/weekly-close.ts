import { formatPointsMagnitude } from '../../core/format-number.js';
import { formatPlanMinutes } from '../../core/format-duration.js';
export const WEEKLY_CLOSE_VERSION = '2.2.0';
type Row = Record<string, any>;
const n = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);
const comparison = (current: number, previous: number | null, unit: string) => {
  if (previous == null)
    return { current, previous: null, delta: null, direction: 'insufficient', unit };
  const delta = Math.round((current - previous) * 10) / 10;
  return {
    current,
    previous,
    delta,
    direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'stable',
    unit,
  };
};
export function buildWeeklyClose({
  period,
  current = {},
  previous = {},
  plans = [],
  questions = [],
  recommendations = [],
  allQuestions = null,
  targetAccuracy = 80,
}: Record<string, any> = {}) {
  const planned = n(current.plannedMinutes),
    executed = n(current.executedMinutes),
    plannedCount = plans.length,
    completedCount = plans.filter((x: Row) =>
      ['completed', 'done', 'Concluído'].includes(x.status)
    ).length;
  const resolved = questions.reduce((s: number, q: Row) => s + n(q.resolved), 0),
    correct = questions.reduce((s: number, q: Row) => s + n(q.correct), 0);
  const adherence = planned > 0 ? Math.round((executed / planned) * 100) : null;
  const state = planned || executed || resolved ? 'available' : 'insufficient';
  const accuracy = resolved ? pct(correct, resolved) : null,
    previousAccuracy =
      previous.accuracy != null && Number.isFinite(Number(previous.accuracy))
        ? Number(previous.accuracy)
        : null,
    previousMinutes = Number.isFinite(Number(previous.executedMinutes ?? previous.minutes))
      ? Number(previous.executedMinutes ?? previous.minutes)
      : null,
    previousResolved =
      previous.resolved != null && Number.isFinite(Number(previous.resolved))
        ? Number(previous.resolved)
        : null;
  const comparisons = {
    accuracy:
      accuracy == null
        ? {
            current: null,
            previous: previousAccuracy,
            delta: null,
            direction: 'insufficient',
            unit: 'percentage_points',
          }
        : comparison(accuracy, previousAccuracy, 'percentage_points'),
    minutes: comparison(executed, previousMinutes, 'minutes'),
    questions: comparison(resolved, previousResolved, 'count'),
  };
  const accuracyGap = accuracy == null ? null : Math.round((accuracy - targetAccuracy) * 10) / 10,
    bestSignal =
      (comparisons.accuracy.delta ?? 0) > 0
        ? {
            type: 'accuracy',
            message: `O acerto avançou ${formatPointsMagnitude(comparisons.accuracy.delta)}`,
          }
        : (comparisons.minutes.delta ?? 0) > 0
          ? { type: 'minutes', message: 'O tempo de estudo aumentou.' }
          : resolved > 0
            ? { type: 'questions', message: `Você resolveu ${resolved} questões.` }
            : null;
  const mainRisk =
    accuracyGap != null && accuracyGap < 0
      ? {
          type: 'accuracy_below_target',
          message: `O acerto ficou ${formatPointsMagnitude(accuracyGap)} abaixo da meta de ${targetAccuracy}%.`,
        }
      : planned > executed
        ? {
            type: 'execution_deficit',
            message: `Faltaram ${formatPlanMinutes(planned - executed)} para executar o planejado.`,
          }
        : null;
  const recommendedAction =
    mainRisk?.type === 'accuracy_below_target'
      ? 'Priorizar questões e revisão dos tópicos com maior lacuna.'
      : mainRisk?.type === 'execution_deficit'
        ? 'Readequar a carga da próxima semana à capacidade disponível.'
        : 'Manter o plano e consolidar os tópicos com revisão espaçada.';
  const periodRecommendations = recommendations.filter(
    (item: Row) =>
      item &&
      (!period?.start || item.date >= period.start) &&
      (!period?.end || item.date <= period.end)
  );
  // Tópico com amostra mínima (10 questões) e acerto atual na meta não é foco da próxima semana (D-D).
  const aboveTarget = (topicId: unknown) => {
    if (!topicId || !Array.isArray(allQuestions)) return false;
    const rows = allQuestions.filter((q: Row) => q.topicId === topicId);
    const resolved = rows.reduce((s: number, q: Row) => s + n(q.resolved), 0);
    const correct = rows.reduce((s: number, q: Row) => s + n(q.correct), 0);
    return resolved >= 10 && (correct / resolved) * 100 >= targetAccuracy;
  };
  const priorities =
    state === 'insufficient'
      ? []
      : periodRecommendations
          .filter((item: Row) => item.accepted !== false)
          .filter((item: Row) => !aboveTarget(item.topicId))
          .slice(0, 3)
          .map((item: Row, index: number) => ({
            priorityId: item.id || item.recommendationId || item.topicId || String(index),
            topicId: item.topicId || null,
            subjectId: item.subjectId || null,
            reason: item.reason || item.reasons?.[0] || 'Prioridade identificada no diagnóstico',
            action: item.action || 'Praticar o tópico',
            estimatedMinutes: Math.max(
              0,
              Math.round(Number(item.estimatedMinutes ?? item.snapshot?.recommendedMinutes) || 0)
            ),
          }));
  return {
    algorithmVersion: WEEKLY_CLOSE_VERSION,
    period,
    state,
    investment: {
      plannedMinutes: planned,
      executedMinutes: executed,
      deficitMinutes: Math.max(0, planned - executed),
      adherence,
    },
    execution: {
      plannedItems: plannedCount,
      completedItems: completedCount,
      rate: plannedCount ? pct(completedCount, plannedCount) : null,
    },
    questions: { resolved, correct, accuracy },
    recommendations: {
      total: periodRecommendations.length,
      accepted: periodRecommendations.filter((x: Row) => x.accepted || x.status === 'accepted')
        .length,
      declined: periodRecommendations.filter(
        (x: Row) => x.accepted === false || x.status === 'dismissed'
      ).length,
      completed: periodRecommendations.filter((x: Row) => x.completed).length,
      measured: periodRecommendations.filter(
        (x: Row) =>
          x.outcome?.measuredAt && (!period?.end || x.outcome.measuredAt.slice(0, 10) <= period.end)
      ).length,
    },
    comparison: comparisons,
    assessment: accuracyGap == null ? 'insufficient' : accuracyGap >= 0 ? 'on_target' : 'attention',
    bestSignal,
    mainRisk,
    recommendedAction,
    priorities,
    reasons:
      state === 'insufficient'
        ? ['Registre sessões, planos ou questões para fechar a semana.']
        : [],
  };
}
