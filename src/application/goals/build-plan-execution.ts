import { buildStrategicExecution } from './build-strategic-execution.js';
import { buildWeeklyAdherence } from '../adherence/build-weekly-adherence.js';
import { addLocalDays, parseLocalDate } from '../../core/date-utils.js';

const excluded = new Set(['skipped', 'replaced', 'discarded', 'deferred']);
const minutes = (value: unknown) => Math.max(0, Math.round(Number(value) || 0));
const weekStart = (date: string) => {
  const day = parseLocalDate(date)?.getDay();
  return day == null ? null : addLocalDays(date, -((day + 6) % 7));
};
export const plannedMinutesForPlan = (plan: Record<string, any>) =>
  Array.isArray(plan.items) && plan.items.length
    ? plan.items
        .filter((item: any) => !excluded.has(item.status))
        .reduce(
          (sum: any, item: any) =>
            sum + Math.max(0, minutes(item.plannedMinutes) - minutes(item.closedEarlyMinutes)),
          0
        )
    : minutes(plan.plannedMinutes);

export function buildPlanExecution({
  today,
  dailyPlans = [],
  sessions = [],
  hoursByDay = {},
  historyWeeks = 8,
  subjects = [],
  activeExamTags = [],
  planScopeTags = activeExamTags,
}: any = {}) {
  const start = weekStart(today);
  if (!start) return { state: 'empty', days: [] as any[], history: [] as any[] };
  const plansByDate = new Map(),
    studyByDate = new Map();
  for (const plan of dailyPlans) {
    if (!plan.date) continue;
    const row = plansByDate.get(plan.date) || { count: 0, minutes: 0 };
    row.count++;
    row.minutes += plannedMinutesForPlan(plan);
    plansByDate.set(plan.date, row);
  }
  for (const session of sessions) {
    if (!session.date) continue;
    studyByDate.set(
      session.date,
      (studyByDate.get(session.date) || 0) + Math.max(0, Number(session.durationSeconds) || 0) / 60
    );
  }
  // Quem começou no sábado não "deve" as horas de segunda a sexta: dias antes do 1º plano ou sessão não contam.
  const firstDate = [...plansByDate.keys(), ...studyByDate.keys()].sort()[0] || null;
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addLocalDays(start, index),
      plan = plansByDate.get(date);
    const hours = Number((hoursByDay as any)[String(parseLocalDate(date!)?.getDay())]) || 0;
    return {
      date,
      capacityMinutes:
        firstDate && date! < firstDate ? 0 : minutes(Math.max(0, Math.min(24, hours)) * 60),
      rawCapacityMinutes: minutes(Math.max(0, Math.min(24, hours)) * 60),
      plannedMinutes: plan ? plan.minutes : null,
      studiedMinutes: minutes(studyByDate.get(date)),
      future: date! > today,
    };
  });
  const history = Array.from({ length: historyWeeks }, (_, index) => {
    const week = addLocalDays(start, -7 * (historyWeeks - index)),
      dates = Array.from({ length: 7 }, (_, day) => addLocalDays(week, day));
    const planned = dates.reduce((sum, date) => sum + (plansByDate.get(date)?.minutes || 0), 0);
    const studied = dates.reduce((sum, date) => sum + minutes(studyByDate.get(date)), 0);
    return {
      start: week,
      end: addLocalDays(week, 6),
      strategic: buildStrategicExecution({
        start: week,
        end: addLocalDays(week, 6),
        today,
        dailyPlans,
        sessions,
        subjects,
      }),
      plannedMinutes: planned,
      studiedMinutes: studied,
      adherence: planned ? Math.round((studied / planned) * 100) : null,
    };
  });
  const beforeStartMinutes = days.reduce(
    (sum, day) => sum + (firstDate && day.date! < firstDate ? day.rawCapacityMinutes : 0),
    0
  );
  const capacityMinutes = Math.max(
    0,
    Object.values(hoursByDay as Record<string, number>).reduce(
      (sum, hours) => sum + Math.max(0, Math.min(24, Number(hours) || 0)) * 60,
      0
    ) - beforeStartMinutes
  );
  const plannedMinutes = days.reduce((sum, day) => sum + (day.plannedMinutes || 0), 0);
  const studiedMinutes = days
    .filter(day => !day.future)
    .reduce((sum, day) => sum + day.studiedMinutes, 0);
  const weeklyAdherence = buildWeeklyAdherence({
    today,
    dailyPlans,
    sessions,
    subjects,
    activeExamTags,
    planScopeTags,
    historyWeeks,
  });
  return {
    state: plannedMinutes ? 'ready' : 'unplanned',
    days,
    history,
    weeklyAdherence,
    adherenceModel: weeklyAdherence.current,
    strategic: buildStrategicExecution({
      start,
      end: addLocalDays(start, 6),
      today,
      dailyPlans,
      sessions,
      subjects,
    }),
    capacityMinutes: minutes(capacityMinutes),
    plannedMinutes,
    studiedMinutes,
    completedWeeks: history.filter(item => item.adherence !== null).length,
  };
}
