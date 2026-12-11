import { createClock } from '../../core/clock.js';
import { addLocalDays } from '../../core/date-utils.js';
import type {
  AggregatedStudyDailyPoint,
  AggregatedStudySubjectRow,
  DailyUsageMetric,
  FeatureUsageInput,
  FunnelStepInput,
  RetentionRatesInput,
} from '../../domain/analytics/app-analytics-metrics.js';

export interface AppAnalyticsSnapshot {
  source: 'api' | 'sandbox';
  generatedAt: string;
  referenceDate: string;
  posthogProjectUrl?: string;
  wau: number;
  mau: number;
  retention: RetentionRatesInput;
  dailyUsage: DailyUsageMetric[];
  featureUsage: FeatureUsageInput[];
  funnelSteps: FunnelStepInput[];
  dailyStudy: AggregatedStudyDailyPoint[];
  topSubjects: AggregatedStudySubjectRow[];
  avgStreakDays: number;
}

/**
 * Gera um snapshot determinístico de desenvolvimento/sandbox ancorado na data civil do relógio.
 */
export function buildSandboxAppAnalyticsSnapshot(
  referenceDate: string = createClock().today(),
  posthogProjectUrl?: string
): AppAnalyticsSnapshot {
  const dailyUsage: DailyUsageMetric[] = [];
  const dailyStudy: AggregatedStudyDailyPoint[] = [];

  for (let offset = -29; offset <= 0; offset++) {
    const date = addLocalDays(referenceDate, offset) || referenceDate;
    const wave = ((offset + 30) % 7) + 1;
    const dau = 140 + wave * 12 + (offset > -7 ? 24 : 0);
    const sessionsCount = Math.round(dau * 1.65);
    const newSignups = 14 + (wave % 4) * 3;
    const freeToProConversions = offset % 2 === 0 ? 3 : 2;

    dailyUsage.push({
      date,
      dau,
      sessionsCount,
      newSignups,
      freeToProConversions,
    });

    const activeStudents = Math.round(dau * 0.78);
    const totalMinutes = activeStudents * (68 + wave * 4);
    const questionsSolved = activeStudents * (24 + wave * 2);
    const correctAnswers = Math.round(questionsSolved * (0.71 + (wave % 3) * 0.02));
    const reviewsCompleted = Math.round(activeStudents * 3.4);

    dailyStudy.push({
      date,
      totalMinutes,
      questionsSolved,
      correctAnswers,
      reviewsCompleted,
      activeStudents,
    });
  }

  return {
    source: 'sandbox',
    generatedAt: createClock().nowISO(),
    referenceDate,
    posthogProjectUrl,
    wau: 612,
    mau: 1480,
    retention: {
      d1Pct: 64,
      d7Pct: 41,
      d30Pct: 26,
    },
    dailyUsage,
    featureUsage: [
      {
        featureKey: 'today_plan',
        label: 'Execução do Dia (Hoje)',
        usersCount: 1180,
        eventsCount: 9420,
      },
      { featureKey: 'timer', label: 'Cronômetro de Estudo', usersCount: 1015, eventsCount: 7310 },
      {
        featureKey: 'questions',
        label: 'Registro de Questões',
        usersCount: 890,
        eventsCount: 5840,
      },
      {
        featureKey: 'reviews',
        label: 'Revisões Espaçadas (SM-2)',
        usersCount: 760,
        eventsCount: 4190,
      },
      {
        featureKey: 'performance',
        label: 'Desempenho e Diagnósticos',
        usersCount: 640,
        eventsCount: 2890,
      },
      {
        featureKey: 'what_if',
        label: 'Simulador What-If (Pro)',
        usersCount: 310,
        eventsCount: 1140,
      },
    ],
    funnelSteps: [
      { stepKey: 'landing_visit', label: 'Visitantes na Landing', usersCount: 4200 },
      { stepKey: 'app_opened', label: 'Abriram o App', usersCount: 2150 },
      { stepKey: 'account_created', label: 'Criaram Conta', usersCount: 940 },
      { stepKey: 'first_session', label: '1ª Sessão Concluída', usersCount: 685 },
      { stepKey: 'pro_upgrade', label: 'Upgrade para Pro', usersCount: 112 },
    ],
    dailyStudy,
    topSubjects: [
      {
        subjectName: 'Direito Constitucional',
        totalHours: 1420.5,
        accuracyPct: 76,
        questionsCount: 38400,
        reviewsCompleted: 5120,
      },
      {
        subjectName: 'Direito Administrativo',
        totalHours: 1285.0,
        accuracyPct: 73,
        questionsCount: 34100,
        reviewsCompleted: 4680,
      },
      {
        subjectName: 'Língua Portuguesa',
        totalHours: 1140.2,
        accuracyPct: 79,
        questionsCount: 31900,
        reviewsCompleted: 4010,
      },
      {
        subjectName: 'Raciocínio Lógico-Matemático',
        totalHours: 890.4,
        accuracyPct: 68,
        questionsCount: 24500,
        reviewsCompleted: 3290,
      },
      {
        subjectName: 'Informática e TI',
        totalHours: 760.8,
        accuracyPct: 71,
        questionsCount: 19800,
        reviewsCompleted: 2740,
      },
    ],
    avgStreakDays: 6.4,
  };
}

/**
 * Busca os dados consolidados de uso do app e estudo agregado na Edge Function `admin-api`.
 */
export async function fetchAppAnalyticsSnapshot({
  apiUrl,
  authToken,
  posthogProjectUrl,
  fetchImpl = globalThis.fetch,
}: {
  apiUrl?: string;
  authToken?: string;
  posthogProjectUrl?: string;
  fetchImpl?: typeof fetch;
} = {}): Promise<AppAnalyticsSnapshot> {
  const normalizedUrl = String(apiUrl || '').replace(/\/+$/, '');
  const fallback = buildSandboxAppAnalyticsSnapshot(createClock().today(), posthogProjectUrl);

  if (!normalizedUrl || !authToken) {
    return fallback;
  }

  try {
    const response = await fetchImpl(`${normalizedUrl}/analytics-summary`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
    });
    if (!response.ok) {
      return fallback;
    }

    const data = (await response.json()) as Partial<AppAnalyticsSnapshot>;
    // Campo ausente na API fica vazio: nunca completa dados reais com números do sandbox.
    return {
      generatedAt: new Date().toISOString(),
      referenceDate: fallback.referenceDate,
      wau: 0,
      mau: 0,
      retention: { d1Pct: 0, d7Pct: 0, d30Pct: 0 },
      dailyUsage: [],
      featureUsage: [],
      funnelSteps: [],
      dailyStudy: [],
      topSubjects: [],
      avgStreakDays: 0,
      ...data,
      source: 'api',
      posthogProjectUrl: data.posthogProjectUrl || posthogProjectUrl,
    };
  } catch {
    return fallback;
  }
}
