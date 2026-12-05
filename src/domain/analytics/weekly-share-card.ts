import { addLocalDays } from '../../core/date-utils.js';

export interface WeeklyShareSessionInput {
  date?: string | null;
  durationMinutes?: number;
  minutes?: number;
  questionsTotal?: number;
  questionsCorrect?: number;
}

export interface WeeklyShareCardInput {
  sessions: ReadonlyArray<WeeklyShareSessionInput>;
  todayLocalDate: string;
  displayName?: string | null;
}

export interface WeeklyShareCardData {
  displayName: string;
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
  totalMinutes: number;
  formattedHours: string;
  activeDaysCount: number;
  streakDays: number;
  questionsTotal: number;
  questionsCorrect: number;
  accuracyPercent: number | null;
  sessionsCount: number;
}

function formatCalendarBrShort(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}`;
}

export function formatStudyDuration(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safeMinutes / 60);
  const mins = safeMinutes % 60;
  if (hours === 0) return `${mins}min`;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

function computeStreakDays(studiedDates: Set<string>, todayLocalDate: string): number {
  if (studiedDates.size === 0) return 0;
  let cursor = studiedDates.has(todayLocalDate)
    ? todayLocalDate
    : addLocalDays(todayLocalDate, -1);

  let streak = 0;
  while (cursor && studiedDates.has(cursor)) {
    streak += 1;
    cursor = addLocalDays(cursor, -1);
  }
  return streak;
}

export function buildWeeklyShareCardData(input: WeeklyShareCardInput): WeeklyShareCardData {
  const periodEnd = input.todayLocalDate;
  const periodStart = addLocalDays(periodEnd, -6) ?? periodEnd;
  const periodLabel = `${formatCalendarBrShort(periodStart)} a ${formatCalendarBrShort(periodEnd)}`;

  const allStudiedDates = new Set<string>();
  const weeklyActiveDates = new Set<string>();
  let totalMinutes = 0;
  let questionsTotal = 0;
  let questionsCorrect = 0;
  let sessionsCount = 0;

  for (const session of input.sessions) {
    const date = typeof session?.date === 'string' ? session.date.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

    const mins = Math.max(
      0,
      Number(session.durationMinutes ?? session.minutes ?? 0) || 0
    );
    const qTotal = Math.max(0, Number(session.questionsTotal ?? 0) || 0);
    const qCorrect = Math.max(0, Math.min(qTotal, Number(session.questionsCorrect ?? 0) || 0));

    if (mins > 0 || qTotal > 0) {
      allStudiedDates.add(date);
    }

    if (date >= periodStart && date <= periodEnd) {
      sessionsCount += 1;
      totalMinutes += mins;
      questionsTotal += qTotal;
      questionsCorrect += qCorrect;
      if (mins > 0 || qTotal > 0) {
        weeklyActiveDates.add(date);
      }
    }
  }

  const accuracyPercent =
    questionsTotal > 0 ? Math.round((questionsCorrect / questionsTotal) * 100) : null;

  return {
    displayName: input.displayName?.trim() || 'Estudante',
    periodStart,
    periodEnd,
    periodLabel,
    totalMinutes: Math.round(totalMinutes),
    formattedHours: formatStudyDuration(totalMinutes),
    activeDaysCount: weeklyActiveDates.size,
    streakDays: computeStreakDays(allStudiedDates, periodEnd),
    questionsTotal,
    questionsCorrect,
    accuracyPercent,
    sessionsCount,
  };
}

export type ShareCardFormat = 'landscape' | 'story';

export interface BuildWeeklyShareCaptionOptions {
  referralUrl?: string | null;
}

export function buildWeeklyShareCaption(
  data: WeeklyShareCardData,
  options: BuildWeeklyShareCaptionOptions = {}
): string {
  const accuracyPart =
    data.accuracyPercent !== null
      ? ` | ${data.accuracyPercent}% de acerto (${data.questionsCorrect}/${data.questionsTotal} questões)`
      : '';
  const referralUrl = options.referralUrl?.trim();
  const footerLine = referralUrl
    ? `Registrado no Extrato de Estudos · Comece por aqui: ${referralUrl}`
    : 'Registrado no Extrato de Estudos (extratoestudos.com.br)';
  return [
    `Extrato da Semana (${data.periodLabel}) — ${data.displayName}`,
    `${data.formattedHours} líquidos em ${data.activeDaysCount} dia(s) | Sequência: ${data.streakDays} dia(s)${accuracyPart}`,
    footerLine,
  ].join('\n');
}
