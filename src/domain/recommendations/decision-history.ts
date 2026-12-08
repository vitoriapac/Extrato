export const DECISION_HISTORY_VERSION = '1.0.0';
const OUTCOME_LABELS: Record<string, string> = {
  positive: 'Resultado positivo',
  neutral: 'Resultado neutro',
  negative: 'Resultado negativo',
  insufficient: 'Resultado ainda insuficiente',
};
const outcomeLabel = (state: string): string =>
  OUTCOME_LABELS[state] || 'Resultado em acompanhamento';
export function buildDecisionHistory(
  feedback: any[] = [],
  {
    limit = 50,
    resolveSubjectName = (_id?: string): string | null => null,
    resolveTopicName = (_id?: string): string | null => null,
  }: Record<string, any> = {}
) {
  const mapped = (Array.isArray(feedback) ? feedback : [])
    .map(item => {
      const snapshot = item.snapshot || {},
        subjectId = item.subjectId || snapshot.subjectId || null,
        topicId = item.topicId || snapshot.topicId || null,
        outcome = item.outcome
          ? {
              state: item.outcome.state || 'insufficient',
              delta: item.outcome.delta || null,
              measuredAt: item.outcome.measuredAt || null,
            }
          : null,
        strategy = snapshot.strategy || item.strategy || null;
      return {
        id: item.id || item.recommendationId || null,
        recommendationId: item.recommendationId || item.id || null,
        createdAt: item.createdAt || item.date || null,
        subjectId,
        topicId,
        subjectName: resolveSubjectName(subjectId) || 'Disciplina removida',
        topicName: resolveTopicName(topicId) || 'Tópico removido',
        explanationSnapshot: snapshot.explanationSnapshot
          ? structuredClone(snapshot.explanationSnapshot)
          : null,
        priorityScore: snapshot.priorityScore ?? item.score ?? null,
        reasons: Array.isArray(snapshot.reasons) ? [...snapshot.reasons] : [],
        examImpact: snapshot.examImpact ?? null,
        masteryBefore: snapshot.masteryBefore ?? null,
        strategy,
        strategyLabel:
          strategy?.label || strategy?.name || item.recommendedAction || 'Recomendação de estudo',
        algorithmVersion: snapshot.algorithmVersion || item.algorithmVersion || null,
        outcome,
        outcomeLabel: outcomeLabel(outcome?.state),
      };
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const seenKeys = new Map<string, (typeof mapped)[number]>();
  for (const row of mapped) {
    const key = row.recommendationId
      ? `rec:${row.recommendationId}`
      : `sig:${row.subjectId || ''}|${row.topicId || ''}|${String(row.createdAt || '').slice(0, 10)}|${row.priorityScore ?? ''}|${row.strategyLabel}`;
    const existing = seenKeys.get(key);
    if (!existing || (!existing.outcome && row.outcome)) {
      seenKeys.set(key, row);
    }
  }
  const items = [...seenKeys.values()];
  return {
    algorithmVersion: DECISION_HISTORY_VERSION,
    total: items.length,
    items: items.slice(0, limit),
  };
}
