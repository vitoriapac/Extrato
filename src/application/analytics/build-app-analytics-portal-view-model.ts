import { formatDateBR } from '../../core/format-date.js';
import {
  calculateAggregatedStudyKpis,
  calculateAppUsageKpis,
  calculateFeatureUsageShare,
  calculateFunnelConversion,
  filterSeriesByWindow,
  type AggregatedStudyKpis,
  type AggregatedStudySubjectRow,
  type AppUsageKpis,
  type FeatureUsageRow,
  type FunnelStepRow,
} from '../../domain/analytics/app-analytics-metrics.js';
import type { AppAnalyticsSnapshot } from './app-analytics-portal-service.js';

export type AnalyticsWindowDays = 7 | 14 | 30;

export interface DailyStudyTrendItem {
  date: string;
  dateLabel: string;
  hours: number;
  accuracyPct: number;
  activeStudents: number;
  barWidthPct: number;
}

export interface AppAnalyticsPortalViewModel {
  source: 'api' | 'sandbox';
  windowDays: AnalyticsWindowDays;
  posthogProjectUrl?: string;
  usage: {
    kpis: AppUsageKpis;
    features: FeatureUsageRow[];
    funnel: FunnelStepRow[];
  };
  study: {
    kpis: AggregatedStudyKpis;
    dailyTrend: DailyStudyTrendItem[];
    topSubjects: AggregatedStudySubjectRow[];
  };
}

/**
 * Constrói o view-model completo para as abas "Uso do App" e "Analytics de Estudo".
 */
export function buildAppAnalyticsPortalViewModel({
  snapshot,
  windowDays = 7,
}: {
  snapshot: AppAnalyticsSnapshot;
  windowDays?: AnalyticsWindowDays;
}): AppAnalyticsPortalViewModel {
  const windowedUsage = filterSeriesByWindow(
    snapshot.dailyUsage,
    snapshot.referenceDate,
    windowDays
  );
  const windowedStudy = filterSeriesByWindow(
    snapshot.dailyStudy,
    snapshot.referenceDate,
    windowDays
  );

  const usageKpis = calculateAppUsageKpis({
    dailySeries: windowedUsage,
    wau: snapshot.wau,
    mau: snapshot.mau,
    retention: snapshot.retention,
  });

  const features = calculateFeatureUsageShare(snapshot.featureUsage, usageKpis.mau);
  const funnel = calculateFunnelConversion(snapshot.funnelSteps);

  const studyKpis = calculateAggregatedStudyKpis({
    dailyStudySeries: windowedStudy,
    avgStreakDays: snapshot.avgStreakDays,
  });

  const maxMinutes = windowedStudy.reduce((max, item) => Math.max(max, item.totalMinutes), 0);
  const dailyTrend: DailyStudyTrendItem[] = windowedStudy.map(item => {
    const hours = Math.round((item.totalMinutes / 60) * 10) / 10;
    const accuracyPct =
      item.questionsSolved > 0
        ? Math.round((item.correctAnswers / item.questionsSolved) * 100)
        : 0;
    const barWidthPct = maxMinutes > 0 ? Math.round((item.totalMinutes / maxMinutes) * 100) : 0;

    return {
      date: item.date,
      dateLabel: formatDateBR(item.date) || item.date,
      hours,
      accuracyPct,
      activeStudents: item.activeStudents,
      barWidthPct,
    };
  });

  return {
    source: snapshot.source,
    windowDays,
    posthogProjectUrl: snapshot.posthogProjectUrl,
    usage: {
      kpis: usageKpis,
      features,
      funnel,
    },
    study: {
      kpis: studyKpis,
      dailyTrend,
      topSubjects: snapshot.topSubjects,
    },
  };
}
