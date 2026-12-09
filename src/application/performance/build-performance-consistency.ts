import { buildAdherenceTarget } from '../adherence/adherence-target.js';
import { analyzeFocusAndEnergy } from '../../domain/analytics/focus-energy-analytics.js';
import { addLocalDays, parseLocalDate } from '../../core/date-utils.js';
import { plannedMinutesForPlan } from '../goals/build-plan-execution.js';
import { buildStrategicExecution } from '../goals/build-strategic-execution.js';
import { countStudyDaysInRange } from './study-day-count.js';
import { buildAdherenceModel } from '../adherence/build-adherence-model.js';
import { buildWeeklyAdherence } from '../adherence/build-weekly-adherence.js';
import { buildStudyTimelineModel } from '../../domain/analytics/study-timeline.js';
import { buildStudyDistributionModel } from '../../domain/analytics/study-distribution.js';

type Range = { start: string; end: string };
const inRange = (date: string, range: Range) =>
  Boolean(date && range?.end && date <= range.end && (!range.start || date >= range.start));
const weekStart = (date: string) => {
  const weekday = parseLocalDate(date)?.getDay();
  return weekday == null ? null : addLocalDays(date, -((weekday + 6) % 7));
};
const round = (value: number) => Math.round(value * 10) / 10;

export function buildPerformanceConsistency({
  range,
  today,
  sessions = [],
  questions = [],
  dailyPlans = [],
  subjects = [],
  activeExamTags = [],
  historyWeeks = 8,
  executionSource = null,
}: any = {}) {
  const studied = sessions.filter((item: any) => inRange(item.date, range)),
    answered = questions.filter((item: any) => inRange(item.date, range)),
    plans = dailyPlans.filter((item: any) => inRange(item.date, range));
  const starts = [...studied, ...answered, ...plans]
    .map(item => item.date)
    .filter(Boolean)
    .sort();
  const first = range?.start || starts[0] || today;
  const weeks = new Map();
  const row = (date: string) => {
    const start = weekStart(date);
    if (!start) return null;
    if (!weeks.has(start))
      weeks.set(start, { start, plannedMinutes: 0, studiedMinutes: 0, questions: 0 });
    return weeks.get(start);
  };
  for (const item of plans) row(item.date).plannedMinutes += plannedMinutesForPlan(item);
  for (const item of studied)
    row(item.date).studiedMinutes += Math.max(0, Number(item.durationSeconds) || 0) / 60;
  for (const item of answered) row(item.date).questions += Math.max(0, Number(item.resolved) || 0);
  const weekly = [...weeks.values()]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map(item => {
      const end = addLocalDays(item.start, 6),
        strategic = buildStrategicExecution({
          start: item.start,
          end: end! > today ? today : end,
          today,
          dailyPlans: plans,
          sessions: studied,
          subjects,
        });
      return {
        ...item,
        studiedMinutes: round(item.studiedMinutes),
        adherence: item.plannedMinutes
          ? round((item.studiedMinutes / item.plannedMinutes) * 100)
          : null,
        strategicAdherence: strategic.strategicAdherence,
        inProgress: end! >= today,
      };
    });
  const studiedMinutes = round(
    studied.reduce(
      (sum: any, item: any) => sum + Math.max(0, Number(item.durationSeconds) || 0) / 60,
      0
    )
  );
  const plannedMinutes = plans.reduce(
    (sum: any, item: any) => sum + plannedMinutesForPlan(item),
    0
  );
  const strategic = buildStrategicExecution({
    start: first,
    end: today,
    today,
    dailyPlans: plans,
    sessions: studied,
    subjects,
  });
  const byDate = new Map();
  for (const item of studied)
    byDate.set(
      item.date,
      (byDate.get(item.date) || 0) + Math.max(0, Number(item.durationSeconds) || 0) / 60
    );
  const heatmapStart = first > addLocalDays(today, -89)! ? first : addLocalDays(today, -89)!;
  const heatmap = [];
  for (let date = heatmapStart; date && date <= today; date = addLocalDays(date, 1))
    heatmap.push({ date, minutes: round(byDate.get(date) || 0) });
  const previous = range?.previous
    ? sessions
        .filter((item: any) => inRange(item.date, range.previous))
        .reduce(
          (sum: any, item: any) => sum + Math.max(0, Number(item.durationSeconds) || 0) / 60,
          0
        )
    : null;
  const source = { ...executionSource, dailyPlans, sessions: studied, subjects };
  const sourceDates = [...source.dailyPlans, ...source.sessions]
    .map(item => item.date)
    .filter(date => typeof date === 'string' && parseLocalDate(date) && date <= today)
    .sort();
  const adherence: any = {
    model: buildAdherenceModel({
      ...source,
      start: range?.start || sourceDates[0] || today,
      end: range?.end || today,
      today,
      activeExamTags,
    }),
    weekly: buildWeeklyAdherence({ ...source, today, activeExamTags, historyWeeks }),
  };
  adherence.goal = buildAdherenceTarget(adherence.weekly.current, source.adherenceTarget);
  const timelineEnd = range?.end || today;
  const earliestTimelineStart = addLocalDays(timelineEnd, -364) || timelineEnd;
  const rawTimelineStart = range?.start || first || timelineEnd;
  const timelineStart =
    rawTimelineStart < earliestTimelineStart ? earliestTimelineStart : rawTimelineStart;
  const studyTimeline = buildStudyTimelineModel({
    sessions: studied,
    subjects,
    startDate: timelineStart,
    endDate: timelineEnd,
  });
  const studyDistribution = buildStudyDistributionModel({
    sessions: studied,
    subjects,
    startDate: range?.start || null,
    endDate: range?.end || null,
  });
  return {
    weekly,
    heatmap,
    studyTimeline,
    studyDistribution,
    focusByShift: analyzeFocusAndEnergy(studied),
    adherenceAnalysis: adherence,
    studiedMinutes,
    plannedMinutes,
    adherence: plannedMinutes ? round((studiedMinutes / plannedMinutes) * 100) : null,
    strategicAdherence: strategic.strategicAdherence,
    strategicCoverage: strategic.classifiedCoverage,
    activeDays: countStudyDaysInRange(studied, range),
    questions: answered.reduce(
      (sum: any, item: any) => sum + Math.max(0, Number(item.resolved) || 0),
      0
    ),
    previousMinutes: previous == null ? null : round(previous),
    heatmapLimited: range?.start == null || range.start < heatmapStart,
  };
}
