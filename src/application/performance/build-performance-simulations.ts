import { buildSimulationComparison } from '../simulations/build-simulation-comparison.js';
import { buildProjectionCalibration } from '../analytics/projection-calibration-history.js';
import { weightedSimulationScore } from '../../domain/exams/simulation-score.js';
const inRange = (date: string, range: { start: string; end: string }) =>
  Boolean(date && range?.end && date <= range.end && (!range.start || date >= range.start));

export function buildPerformanceSimulations({
  simulations = [],
  subjects = [],
  projectionSnapshots = [],
  activeExamTags = [],
  blueprintSubjects = [],
  range,
  today,
}: any = {}) {
  // Mesma nota da tabela de simulados: ponderada pelos pesos do edital, quando houver.
  const score = (item: Record<string, any>) =>
    item.total ? Math.round(weightedSimulationScore(item, blueprintSubjects) * 10) / 10 : null;
  const items = simulations
    .filter((item: any) => inRange(item.date, range) && Number(item.total) > 0)
    .slice()
    .sort(
      (a: any, b: any) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id))
    );
  const scores = items.map(score).filter((value: any) => value != null);
  const previous = range?.previous
    ? simulations
        .filter((item: any) => inRange(item.date, range.previous) && Number(item.total) > 0)
        .map(score)
        .filter((value: any) => value != null)
    : [];
  const mean = (values: number[]) =>
    values.length
      ? Math.round((values.reduce((a: any, b: any) => a + b, 0) / values.length) * 10) / 10
      : null;
  const calibration = buildProjectionCalibration({
    snapshots: projectionSnapshots,
    simulations: items,
    activeExamTags,
    today,
  });
  return {
    items,
    count: items.length,
    latest: scores.at(-1) ?? null,
    mean: mean(scores),
    best: scores.length ? Math.max(...scores) : null,
    trend: scores.length >= 2 ? Math.round((scores.at(-1) - scores.at(-2)) * 10) / 10 : null,
    previousMean: mean(previous),
    comparison: buildSimulationComparison({ simulations: items, subjects }),
    calibration,
    scoreFor: score,
    weighted: Array.isArray(blueprintSubjects) && blueprintSubjects.length > 0,
  };
}
