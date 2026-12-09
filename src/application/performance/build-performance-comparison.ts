import { formatPointsMagnitude } from '../../core/format-number.js';
/** Diferença mínima para um indicador deixar de ser "Estável". */
export const COMPARISON_THRESHOLDS = Object.freeze({
  accuracy: 1,
  minutes: 30,
  questions: 10,
  load: 2,
});
const rounded = (value: number) => Math.round(value * 10) / 10;
const classify = (value: number, threshold: number) =>
  value > threshold ? 'improved' : value < -threshold ? 'worsened' : 'stable';
const metric = (
  label: string,
  before: number | null,
  after: number | null,
  unit: string,
  threshold: number,
  available = true
) => ({
  label,
  before,
  after,
  unit,
  delta: available && before != null && after != null ? rounded(after - before) : null,
  state:
    available && before != null && after != null
      ? classify(after - before, threshold)
      : 'insufficient',
});

export function buildPerformanceComparison(
  overview: Record<string, any>,
  { comparePrevious = true }: any = {}
) {
  if (!comparePrevious || !overview?.previous) return { state: 'disabled', rows: [], insights: [] };
  const current = overview.current || {},
    previous = overview.previous;
  const rows = [
    metric(
      'Precisão',
      previous.accuracy,
      current.accuracy,
      'p.p.',
      COMPARISON_THRESHOLDS.accuracy,
      previous.resolved >= 30 && current.resolved >= 30
    ),
    metric(
      'Tempo estudado',
      previous.studiedMinutes,
      current.studiedMinutes,
      'min',
      COMPARISON_THRESHOLDS.minutes,
      (previous.sessionCount || 0) + (current.sessionCount || 0) > 0
    ),
    metric(
      'Questões respondidas',
      previous.resolved,
      current.resolved,
      'questões',
      COMPARISON_THRESHOLDS.questions,
      (previous.resolved || 0) + (current.resolved || 0) > 0
    ),
    metric(
      'Volume de carga',
      previous.adherence,
      current.adherence,
      'p.p.',
      COMPARISON_THRESHOLDS.load,
      previous.plannedMinutes >= 60 && current.plannedMinutes >= 60
    ),
  ];
  const insights = [];
  const accuracy = rows[0],
    volume = rows[2],
    load = rows[3];
  if (accuracy.state === 'improved' && volume.delta != null && volume.delta >= 0) {
    insights.push(
      `A precisão subiu ${formatPointsMagnitude(accuracy.delta)} enquanto o volume de questões ${volume.delta ? 'cresceu ' + volume.delta : 'se manteve'}. É uma observação, não uma causa.`
    );
  } else if (accuracy.state === 'worsened') {
    insights.push(
      `A precisão caiu ${formatPointsMagnitude(accuracy.delta)} em relação ao período anterior. Confira os erros e a composição das questões antes de ajustar o plano.`
    );
  }
  if (
    load.after! >= 90 &&
    load.state !== 'insufficient' &&
    overview.strategic?.strategicAdherence != null &&
    overview.strategic.classifiedCoverage >= 70 &&
    overview.strategic.strategicAdherence < 75
  ) {
    insights.push(
      `Você estudou ${rounded(load.after!)}% do tempo planejado, mas executou ${overview.strategic.strategicAdherence}% do tempo prioritário previsto em sessões vinculadas.`
    );
  }
  if (
    overview.readinessComparison?.state === 'algorithm-change' ||
    overview.readinessComparison?.state === 'weights-change' ||
    overview.readinessComparison?.state === 'evidence-change'
  ) {
    insights.push(
      'A prontidão salva não foi comparada porque a base do cálculo mudou entre os períodos. Os valores originais continuam disponíveis no histórico.'
    );
  }
  if (!insights.length) {
    const comparable = rows.filter(row => row.state !== 'insufficient');
    const hasPreviousActivity =
      (previous.sessionCount || 0) > 0 ||
      (previous.studiedMinutes || 0) > 0 ||
      (previous.resolved || 0) > 0;
    if (!comparable.length)
      insights.push(
        'Ainda faltam registros comparáveis nos dois períodos para interpretar a evolução.'
      );
    else if (!hasPreviousActivity)
      insights.push(
        'Primeiro período com atividade registrada. Continue estudando para liberar comparações com o período anterior.'
      );
    else if (comparable.every(row => row.state === 'stable'))
      insights.push(
        'Os indicadores comparáveis permaneceram próximos dos valores do período anterior.'
      );
    else if ((current.resolved || 0) === 0 && (previous.resolved || 0) > 0)
      insights.push(
        'Nenhuma questão foi registrada neste período; apenas tempo de estudo e execução mudaram frente ao período anterior.'
      );
    else
      insights.push(
        'Os indicadores mudaram em direções diferentes. Compare precisão, volume e execução antes de tirar uma conclusão geral.'
      );
  }
  return { state: 'ready', rows, insights: insights.slice(0, 3) };
}
