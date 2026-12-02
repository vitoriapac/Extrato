import { addLocalDays } from '../../core/date-utils.js';

export interface DailyUsageMetric {
  date: string;
  dau: number;
  sessionsCount: number;
  newSignups: number;
  freeToProConversions: number;
}

export interface FeatureUsageInput {
  featureKey: string;
  label: string;
  usersCount: number;
  eventsCount: number;
}

export interface FeatureUsageRow extends FeatureUsageInput {
  sharePct: number;
}

export interface FunnelStepInput {
  stepKey: string;
  label: string;
  usersCount: number;
}

export interface FunnelStepRow extends FunnelStepInput {
  conversionFromPreviousPct: number;
}

export interface RetentionRatesInput {
  d1Pct: number;
  d7Pct: number;
  d30Pct: number;
}

export interface AppUsageKpis {
  dau: number;
  wau: number;
  mau: number;
  stickinessPct: number;
  totalSignupsPeriod: number;
  totalConversionsPeriod: number;
  freeToProRatePct: number;
  retentionD1Pct: number;
  retentionD7Pct: number;
  retentionD30Pct: number;
}

export interface AggregatedStudyDailyPoint {
  date: string;
  totalMinutes: number;
  questionsSolved: number;
  correctAnswers: number;
  reviewsCompleted: number;
  activeStudents: number;
}

export interface AggregatedStudySubjectRow {
  subjectName: string;
  totalHours: number;
  accuracyPct: number;
  questionsCount: number;
  reviewsCompleted: number;
}

export interface AggregatedStudyKpis {
  totalHours: number;
  avgHoursPerActiveStudent: number;
  globalAccuracyPct: number;
  totalQuestions: number;
  totalReviewsCompleted: number;
  avgStreakDays: number;
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Filtra séries temporais por janela de dias civis (`YYYY-MM-DD`) de forma determinística.
 */
export function filterSeriesByWindow<T extends { date: string }>(
  series: T[],
  referenceDate: string,
  windowDays: number
): T[] {
  const safeDays = Math.max(1, Math.floor(windowDays || 7));
  const startDate = addLocalDays(referenceDate, -(safeDays - 1));
  if (!startDate) return [...series];
  return series
    .filter(item => item.date >= startDate && item.date <= referenceDate)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Consolida os principais KPIs de uso do aplicativo (DAU/WAU/MAU, stickiness, conversão e retenção).
 */
export function calculateAppUsageKpis({
  dailySeries,
  wau,
  mau,
  retention,
}: {
  dailySeries: DailyUsageMetric[];
  wau: number;
  mau: number;
  retention: RetentionRatesInput;
}): AppUsageKpis {
  const sorted = [...dailySeries].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const dau = latest ? Math.max(0, latest.dau) : 0;
  const safeWau = Math.max(dau, wau || 0);
  const safeMau = Math.max(safeWau, mau || 0);

  const totalSignupsPeriod = sorted.reduce((sum, item) => sum + Math.max(0, item.newSignups), 0);
  const totalConversionsPeriod = sorted.reduce(
    (sum, item) => sum + Math.max(0, item.freeToProConversions),
    0
  );

  const stickinessPct = safeMau > 0 ? clampPct((dau / safeMau) * 100) : 0;
  const freeToProRatePct =
    totalSignupsPeriod > 0
      ? Math.round((totalConversionsPeriod / totalSignupsPeriod) * 1000) / 10
      : 0;

  return {
    dau,
    wau: safeWau,
    mau: safeMau,
    stickinessPct,
    totalSignupsPeriod,
    totalConversionsPeriod,
    freeToProRatePct,
    retentionD1Pct: clampPct(retention.d1Pct),
    retentionD7Pct: clampPct(retention.d7Pct),
    retentionD30Pct: clampPct(retention.d30Pct),
  };
}

/**
 * Calcula a participação percentual de cada funcionalidade em relação aos usuários ativos.
 */
export function calculateFeatureUsageShare(
  features: FeatureUsageInput[],
  totalActiveUsers: number
): FeatureUsageRow[] {
  const safeTotal = Math.max(0, totalActiveUsers || 0);
  return [...features]
    .map(feature => ({
      ...feature,
      sharePct: safeTotal > 0 ? clampPct((feature.usersCount / safeTotal) * 100) : 0,
    }))
    .sort((a, b) => b.eventsCount - a.eventsCount);
}

/**
 * Calcula a conversão etapa a etapa do funil de produto.
 */
export function calculateFunnelConversion(steps: FunnelStepInput[]): FunnelStepRow[] {
  return steps.map((step, index) => {
    if (index === 0) {
      return {
        ...step,
        conversionFromPreviousPct: step.usersCount > 0 ? 100 : 0,
      };
    }
    const prev = steps[index - 1]?.usersCount || 0;
    return {
      ...step,
      conversionFromPreviousPct: prev > 0 ? clampPct((step.usersCount / prev) * 100) : 0,
    };
  });
}

/**
 * Consolida os KPIs agregados de estudo da plataforma no período selecionado.
 */
export function calculateAggregatedStudyKpis({
  dailyStudySeries,
  avgStreakDays,
}: {
  dailyStudySeries: AggregatedStudyDailyPoint[];
  avgStreakDays: number;
}): AggregatedStudyKpis {
  const totalMinutes = dailyStudySeries.reduce(
    (sum, item) => sum + Math.max(0, item.totalMinutes),
    0
  );
  const totalQuestions = dailyStudySeries.reduce(
    (sum, item) => sum + Math.max(0, item.questionsSolved),
    0
  );
  const totalCorrect = dailyStudySeries.reduce(
    (sum, item) => sum + Math.max(0, item.correctAnswers),
    0
  );
  const totalReviewsCompleted = dailyStudySeries.reduce(
    (sum, item) => sum + Math.max(0, item.reviewsCompleted),
    0
  );
  const maxActiveStudents = dailyStudySeries.reduce(
    (max, item) => Math.max(max, item.activeStudents || 0),
    0
  );

  const totalHours = Math.round((totalMinutes / 60) * 10) / 10;
  const avgHoursPerActiveStudent =
    maxActiveStudents > 0 ? Math.round((totalHours / maxActiveStudents) * 10) / 10 : 0;
  const globalAccuracyPct =
    totalQuestions > 0 ? clampPct((totalCorrect / totalQuestions) * 100) : 0;

  return {
    totalHours,
    avgHoursPerActiveStudent,
    globalAccuracyPct,
    totalQuestions,
    totalReviewsCompleted,
    avgStreakDays: Math.max(0, Math.round((avgStreakDays || 0) * 10) / 10),
  };
}
