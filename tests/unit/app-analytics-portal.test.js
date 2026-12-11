import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToString } from 'preact-render-to-string';
import {
  buildSandboxAppAnalyticsSnapshot,
  fetchAppAnalyticsSnapshot,
} from '../../src/application/analytics/app-analytics-portal-service.js';
import { buildAppAnalyticsPortalViewModel } from '../../src/application/analytics/build-app-analytics-portal-view-model.js';
import {
  calculateAggregatedStudyKpis,
  calculateAppUsageKpis,
  calculateFeatureUsageShare,
  calculateFunnelConversion,
  filterSeriesByWindow,
} from '../../src/domain/analytics/app-analytics-metrics.js';
import { AppUsageAnalyticsView } from '../../src/ui/views/AppUsageAnalyticsView.js';
import { StudyPlatformAnalyticsView } from '../../src/ui/views/StudyPlatformAnalyticsView.js';

test('filterSeriesByWindow filtra corretamente janelas de 7d e 14d em datas civis', () => {
  const snapshot = buildSandboxAppAnalyticsSnapshot('2026-12-02');
  const w7 = filterSeriesByWindow(snapshot.dailyUsage, '2026-12-02', 7);
  const w14 = filterSeriesByWindow(snapshot.dailyUsage, '2026-12-02', 14);

  assert.equal(w7.length, 7);
  assert.equal(w7[0].date, '2026-11-26');
  assert.equal(w7[w7.length - 1].date, '2026-12-02');

  assert.equal(w14.length, 14);
  assert.equal(w14[0].date, '2026-11-19');
});

test('calculateAppUsageKpis, calculateFeatureUsageShare e calculateFunnelConversion calculam metricas corretamente', () => {
  const kpis = calculateAppUsageKpis({
    dailySeries: [
      { date: '2026-12-01', dau: 100, sessionsCount: 150, newSignups: 20, freeToProConversions: 2 },
      { date: '2026-12-02', dau: 150, sessionsCount: 220, newSignups: 30, freeToProConversions: 3 },
    ],
    wau: 400,
    mau: 1000,
    retention: { d1Pct: 60, d7Pct: 40, d30Pct: 25 },
  });

  assert.equal(kpis.dau, 150);
  assert.equal(kpis.stickinessPct, 15);
  assert.equal(kpis.totalSignupsPeriod, 50);
  assert.equal(kpis.totalConversionsPeriod, 5);
  assert.equal(kpis.freeToProRatePct, 10);

  const features = calculateFeatureUsageShare(
    [
      { featureKey: 'a', label: 'A', usersCount: 200, eventsCount: 500 },
      { featureKey: 'b', label: 'B', usersCount: 500, eventsCount: 1200 },
    ],
    1000
  );
  assert.equal(features[0].featureKey, 'b');
  assert.equal(features[0].sharePct, 50);

  const funnel = calculateFunnelConversion([
    { stepKey: 's1', label: 'Visita', usersCount: 1000 },
    { stepKey: 's2', label: 'Cadastro', usersCount: 250 },
    { stepKey: 's3', label: 'Upgrade', usersCount: 25 },
  ]);
  assert.equal(funnel[0].conversionFromPreviousPct, 100);
  assert.equal(funnel[1].conversionFromPreviousPct, 25);
  assert.equal(funnel[2].conversionFromPreviousPct, 10);
});

test('calculateAggregatedStudyKpis consolida horas, acuracia e revisoes', () => {
  const studyKpis = calculateAggregatedStudyKpis({
    dailyStudySeries: [
      {
        date: '2026-12-01',
        totalMinutes: 600,
        questionsSolved: 100,
        correctAnswers: 80,
        reviewsCompleted: 40,
        activeStudents: 10,
      },
      {
        date: '2026-12-02',
        totalMinutes: 300,
        questionsSolved: 100,
        correctAnswers: 60,
        reviewsCompleted: 20,
        activeStudents: 5,
      },
    ],
    avgStreakDays: 5.5,
  });

  assert.equal(studyKpis.totalHours, 15);
  assert.equal(studyKpis.avgHoursPerActiveStudent, 1.5);
  assert.equal(studyKpis.globalAccuracyPct, 70);
  assert.equal(studyKpis.totalQuestions, 200);
  assert.equal(studyKpis.totalReviewsCompleted, 60);
  assert.equal(studyKpis.avgStreakDays, 5.5);
});

test('fetchAppAnalyticsSnapshot usa fallback sandbox sem API e integra API quando disponivel', async () => {
  const sandbox = await fetchAppAnalyticsSnapshot();
  assert.equal(sandbox.source, 'sandbox');
  assert.equal(sandbox.dailyUsage.length, 30);

  const fromApi = await fetchAppAnalyticsSnapshot({
    apiUrl: 'https://api.extrato.local',
    authToken: 'tok_admin',
    posthogProjectUrl: 'https://app.posthog.com/project/1',
    fetchImpl: async () => new Response(JSON.stringify({ wau: 999, mau: 2500 }), { status: 200 }),
  });
  assert.equal(fromApi.source, 'api');
  assert.equal(fromApi.wau, 999);
  assert.equal(fromApi.posthogProjectUrl, 'https://app.posthog.com/project/1');
  // Campos que a API não mandou ficam vazios, sem números do sandbox.
  assert.deepEqual(fromApi.dailyUsage, []);
  assert.deepEqual(fromApi.topSubjects, []);
  assert.equal(fromApi.avgStreakDays, 0);
});

test('AppUsageAnalyticsView e StudyPlatformAnalyticsView renderizam sem emojis', () => {
  const snapshot = buildSandboxAppAnalyticsSnapshot(
    '2026-12-02',
    'https://app.posthog.com/project/1'
  );
  const vm = buildAppAnalyticsPortalViewModel({ snapshot, windowDays: 7 });

  const usageHtml = renderToString(
    AppUsageAnalyticsView({
      model: vm.usage,
      windowDays: 7,
      posthogProjectUrl: vm.posthogProjectUrl,
    })
  );
  const studyHtml = renderToString(
    StudyPlatformAnalyticsView({
      model: vm.study,
      windowDays: 7,
    })
  );

  assert.match(usageHtml, /Retenção de Coorte/);
  assert.match(usageHtml, /Abrir no PostHog/);
  assert.match(studyHtml, /Ritmo Diário de Estudos/);
  assert.match(studyHtml, /Top Disciplinas na Plataforma/);

  const emojiRegex = /\p{Extended_Pictographic}/u;
  assert.equal(emojiRegex.test(usageHtml), false);
  assert.equal(emojiRegex.test(studyHtml), false);
});
