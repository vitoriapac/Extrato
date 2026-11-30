import { addLocalDays, parseLocalDate } from '../../core/date-utils.ts';

export function calculateActivityStreak(
  activityDates: Set<string>,
  { today, addDays }: { today: string; addDays: (date: string, days: number) => string }
) {
  let cursor = today;
  if (!activityDates.has(cursor)) {
    cursor = addDays(cursor, -1);
    if (!activityDates.has(cursor)) return 0;
  }
  let count = 0;
  while (activityDates.has(cursor)) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function calculateGoalConsistency(days: Array<Record<string, any>> = []) {
  const applicable = days.filter(day => Number(day.targetSeconds) > 0);
  const achieved = applicable.filter(
    day => Number(day.studiedSeconds) >= Number(day.targetSeconds)
  ).length;
  const studiedDays = days.filter(day => Number(day.studiedSeconds) > 0).length;
  return {
    value: applicable.length ? (achieved / applicable.length) * 100 : null,
    achieved,
    applicable: applicable.length,
    studiedDays,
    available: applicable.length > 0 && studiedDays > 0,
  };
}

export interface RollingWeeksConsistencyInput {
  activeDates: Set<string> | string[];
  today: string;
  windowWeeks?: number;
  minActiveDaysPerWeek?: number;
}

export interface RollingWeeksConsistencyResult {
  activeWeeks: number;
  applicableWeeks: number;
  windowWeeks: number;
  minActiveDaysPerWeek: number;
  weeklyActiveDays: number[];
  summaryText: string | null;
}

function mondayOfLocalWeek(iso: string): string | null {
  const parsed = parseLocalDate(iso);
  if (!parsed) return null;
  const offset = (parsed.getDay() + 6) % 7;
  return addLocalDays(iso, -offset);
}

/**
 * Mede constância em janela longa (ex.: 12 semanas civis): quantas semanas atingiram o mínimo
 * de dias ativos (`metas.consistenciaSemanal`), ignorando semanas anteriores ao primeiro registro.
 */
export function calculateRollingWeeksConsistency({
  activeDates,
  today,
  windowWeeks = 12,
  minActiveDaysPerWeek = 3,
}: RollingWeeksConsistencyInput): RollingWeeksConsistencyResult {
  const dates = activeDates instanceof Set ? activeDates : new Set(activeDates || []);
  const minDays = Math.max(1, Math.min(7, Math.round(Number(minActiveDaysPerWeek) || 3)));
  const currentMonday = mondayOfLocalWeek(today);

  if (!dates.size || !currentMonday || windowWeeks <= 0) {
    return {
      activeWeeks: 0,
      applicableWeeks: 0,
      windowWeeks,
      minActiveDaysPerWeek: minDays,
      weeklyActiveDays: [],
      summaryText: null,
    };
  }

  let earliestDate: string | null = null;
  for (const d of dates) {
    if (d <= today && (!earliestDate || d < earliestDate)) {
      earliestDate = d;
    }
  }
  const earliestMonday = earliestDate ? mondayOfLocalWeek(earliestDate) : null;
  if (!earliestMonday) {
    return {
      activeWeeks: 0,
      applicableWeeks: 0,
      windowWeeks,
      minActiveDaysPerWeek: minDays,
      weeklyActiveDays: [],
      summaryText: null,
    };
  }

  const windowStartMonday = addLocalDays(currentMonday, -7 * (windowWeeks - 1)) || currentMonday;
  const startMonday = earliestMonday > windowStartMonday ? earliestMonday : windowStartMonday;

  const weeklyActiveDays: number[] = [];
  let cursor: string | null = startMonday;
  while (cursor && cursor <= currentMonday && weeklyActiveDays.length < windowWeeks) {
    let daysInWeek = 0;
    for (let offset = 0; offset < 7; offset++) {
      const dayIso = addLocalDays(cursor, offset);
      if (dayIso && dayIso <= today && dates.has(dayIso)) {
        daysInWeek += 1;
      }
    }
    weeklyActiveDays.push(daysInWeek);
    cursor = addLocalDays(cursor, 7);
  }

  const applicableWeeks = weeklyActiveDays.length;
  const activeWeeks = weeklyActiveDays.filter(days => days >= minDays).length;

  return {
    activeWeeks,
    applicableWeeks,
    windowWeeks,
    minActiveDaysPerWeek: minDays,
    weeklyActiveDays,
    summaryText:
      applicableWeeks > 0
        ? `${activeWeeks} de ${applicableWeeks} ${applicableWeeks === 1 ? 'semana ativa' : 'semanas ativas'}`
        : null,
  };
}
