import { calculateReadinessScore } from '../../domain/analytics/readiness-score.js';
import {
  isTopicInExamScope,
  isSimulationInExamScope,
  normalizeExamTags,
} from '../../domain/exams/exam-scope.js';
import { addLocalDays } from '../../core/date-utils.js';

export const READINESS_SNAPSHOT_VERSION = 2;
type Row = Record<string, any>;
const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
const factor = (raw: number, confidence: number, available = true) => ({
  available,
  score: available ? clamp(50 + (raw - 50) * confidence) : 50,
  confidence: available ? Math.min(1, confidence) : 0,
});
const scopeKey = (tags: unknown) => JSON.stringify(normalizeExamTags(tags));

export function createReadinessSnapshot({
  id,
  date,
  activeExamTags = [],
  examProfileId = null,
  metrics,
  savedAt,
  captureKind = 'weekly-close',
  eventKey = null,
  reason = null,
  examPhase = null,
}: any = {}) {
  const result = calculateReadinessScore(metrics, {
    comparableSimulationsCount:
      metrics?.simulations?.count ?? metrics?.simulations?.comparableCount ?? 0,
  });
  if (!date || result.value == null) return null;
  return {
    id,
    date,
    savedAt: savedAt || `${date}T23:59:59.000Z`,
    activeExamTags: normalizeExamTags(activeExamTags),
    examProfileId,
    examPhase:
      examPhase?.state && examPhase.state !== 'undated'
        ? { state: examPhase.state, label: examPhase.label }
        : null,
    score: result.value,
    confidence: result.confidence,
    confidenceLabel: result.confidenceLabel,
    factors: { ...result.factors },
    weights: { ...result.weights },
    algorithmVersion: result.algorithmVersion,
    version: READINESS_SNAPSHOT_VERSION,
    captureKind,
    eventKey,
    reason:
      reason ||
      (captureKind === 'weekly-close' ? 'Fechamento semanal' : 'Antes de alteração estratégica'),
  };
}

export function upsertReadinessSnapshot(list: Row[], snapshot: Row) {
  if (!snapshot) return false;
  const weekly = !snapshot.captureKind || snapshot.captureKind === 'weekly-close';
  const index = list.findIndex(
    (item: any) =>
      scopeKey(item.activeExamTags) === scopeKey(snapshot.activeExamTags) &&
      (weekly
        ? item.date === snapshot.date && (!item.captureKind || item.captureKind === 'weekly-close')
        : snapshot.eventKey
          ? item.eventKey === snapshot.eventKey
          : item.id === snapshot.id)
  );
  if (index >= 0) return false;
  list.push(structuredClone(snapshot));
  list.sort(
    (a: any, b: any) =>
      a.date.localeCompare(b.date) || String(a.savedAt || '').localeCompare(String(b.savedAt || ''))
  );
  return true;
}

export function readinessHistoryForScope(
  snapshots: Row[] = [],
  activeExamTags: string[] = [],
  start: string | null = null,
  end: string | null = null
) {
  const key = scopeKey(activeExamTags);
  return snapshots
    .filter(
      item =>
        scopeKey(item.activeExamTags) === key &&
        (!start || item.date >= start) &&
        (!end || item.date <= end)
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        String(a.savedAt || '').localeCompare(String(b.savedAt || ''))
    );
}

// Historical inputs are cut off at `date`; later activity cannot change an existing snapshot.
export function buildHistoricalReadinessMetrics({
  subjects = [],
  sessions = [],
  questions = [],
  reviews = [],
  simulations = [],
  dailyHours = {},
  date,
  activeExamTags = [],
}: any = {}) {
  const topics = subjects.flatMap((subject: any) =>
    (subject.topics || [])
      .filter((topic: any) => !topic.archived && isTopicInExamScope(topic, activeExamTags))
      .map((topic: any) => ({ ...topic, subjectId: subject.id }))
  );
  const topicIds = new Set(topics.map((topic: any) => topic.id));
  const eligibleQuestions = questions.filter(
    (item: any) => item.date <= date && topicIds.has(item.topicId)
  );
  const eligibleSessions = sessions.filter(
    (item: any) => item.date <= date && topicIds.has(item.topicId)
  );
  const eligibleReviews = reviews.filter(
    (item: any) => item.date <= date && topicIds.has(item.topicId)
  );
  const eligibleSimulations = simulations
    .filter((item: any) => item.date <= date && isSimulationInExamScope(item, activeExamTags))
    .sort((a: any, b: any) => a.date.localeCompare(b.date))
    .slice(-5);
  const completed = topics.filter(
    (item: any) => item.firstCompletedAt?.slice(0, 10) <= date
  ).length;
  const coverage = factor(
    topics.length ? (completed / topics.length) * 100 : 50,
    Math.min(1, (topics.length / 40) * 0.55 + (subjects.length / 5) * 0.45),
    topics.length > 0
  );
  const resolved = eligibleQuestions.reduce(
      (sum: any, item: any) => sum + (Number(item.resolved) || 0),
      0
    ),
    correct = eligibleQuestions.reduce(
      (sum: any, item: any) => sum + (Number(item.correct) || 0),
      0
    );
  const mastery = factor(
    resolved ? (correct / resolved) * 100 : 50,
    Math.min(1, resolved / 300),
    resolved > 0
  );
  const due = eligibleReviews.length,
    reviewed = eligibleReviews.filter(
      (item: any) => item.status === 'Concluído' && item.completedAt?.slice(0, 10) <= date
    ).length;
  const retention = factor(due ? (reviewed / due) * 100 : 50, Math.min(1, due / 10), due > 0);
  const start = addLocalDays(date, -27)!,
    recent = eligibleSessions.filter((item: any) => item.date >= start);
  const byDay = new Map();
  for (const item of recent)
    byDay.set(item.date, (byDay.get(item.date) || 0) + (Number(item.durationSeconds) || 0));
  let scheduled = 0,
    achieved = 0;
  for (let offset = 0; offset < 28; offset++) {
    const day = addLocalDays(start, offset),
      weekday = new Date(`${day}T12:00:00Z`).getUTCDay(),
      target = (Number(dailyHours[String(weekday)]) || 0) * 3600;
    if (target > 0) {
      scheduled++;
      if ((byDay.get(day) || 0) >= target) achieved++;
    }
  }
  const consistency = factor(
    scheduled ? (achieved / scheduled) * 100 : 50,
    Math.min(1, byDay.size / 14),
    scheduled > 0 && byDay.size > 0
  );
  const simulationTotal = eligibleSimulations.reduce(
      (sum: any, item: any) => sum + (Number(item.total) || 0),
      0
    ),
    simulationCorrect = eligibleSimulations.reduce(
      (sum: any, item: any) => sum + (Number(item.correct) || 0),
      0
    );
  const simulationConfidence = Math.min(
    1,
    (eligibleSimulations.length / 4) * 0.7 + (simulationTotal / 300) * 0.3
  );
  const simulationFactor = factor(
    simulationTotal ? (simulationCorrect / simulationTotal) * 100 : 50,
    simulationConfidence,
    simulationTotal > 0
  );
  return { coverage, mastery, retention, consistency, simulations: simulationFactor };
}

/**
 * Last saved readiness score of each of the `weeks` 7-day windows ending today, oldest first.
 * A window without a snapshot is null, so the sparkline shows a gap instead of a drop to zero.
 * `current` (today's computed score) replaces the last window, so the line ends on the number shown beside it.
 */
// The headline shows the last weekly close so it does not swing mid-week; older than 14 days it is stale.
export function lastWeeklyCloseReadiness(
  snapshots: Row[] = [],
  activeExamTags: string[] = [],
  today: string,
  maxAgeDays = 14
): { score: number; date: string } | null {
  const oldest = addLocalDays(today, -maxAgeDays) as string;
  const closes = readinessHistoryForScope(snapshots, activeExamTags, oldest, today).filter(
    item =>
      (!item.captureKind || item.captureKind === 'weekly-close') &&
      Number.isFinite(Number(item.score))
  );
  const last = closes[closes.length - 1];
  return last ? { score: Number(last.score), date: last.date } : null;
}

export function readinessWeeklyTrend(
  snapshots: Row[] = [],
  activeExamTags: string[] = [],
  today: string,
  weeks = 8,
  current: number | null = null
): Array<number | null> {
  const history = readinessHistoryForScope(snapshots, activeExamTags, null, today);
  return Array.from({ length: weeks }, (_, index) => {
    if (index === weeks - 1 && current != null && Number.isFinite(current)) return current;
    const end = addLocalDays(today, -7 * (weeks - 1 - index)) as string;
    const start = addLocalDays(end, -6) as string;
    const inWindow = history.filter(item => item.date >= start && item.date <= end);
    const last = inWindow[inWindow.length - 1];
    return last && Number.isFinite(Number(last.score)) ? Number(last.score) : null;
  });
}
