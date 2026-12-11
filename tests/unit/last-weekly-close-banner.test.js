import test from 'node:test';
import assert from 'node:assert/strict';
import { renderLastWeeklyCloseBanner } from '../../src/ui/renderers/last-weekly-close-banner.ts';

const escapeHtml = value =>
  String(value || '').replace(
    /[&<>"']/g,
    ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
  );

const formatMinutes = mins => `${Math.floor(mins / 60)}h ${mins % 60}min`;

test('renderLastWeeklyCloseBanner retorna vazio quando não há fechamento concluído anterior', () => {
  assert.equal(
    renderLastWeeklyCloseBanner({
      snapshots: [{ id: 'c1', period: { start: '2026-12-07', end: '2026-12-13' } }],
      readinessSnapshots: [],
      currentPeriodStart: '2026-12-07',
      formatMinutes,
      escapeHtml,
    }),
    ''
  );
});

test('renderLastWeeklyCloseBanner resume último fechamento com prontidão e atalho para o Histórico', () => {
  const html = renderLastWeeklyCloseBanner({
    snapshots: [
      {
        id: 'c1',
        period: { start: '2026-11-23', end: '2026-11-29' },
        investment: { plannedMinutes: 600, executedMinutes: 540, adherence: 90 },
        questions: { resolved: 120, accuracy: 75 },
      },
      {
        id: 'c2',
        period: { start: '2026-11-30', end: '2026-12-06' },
        adherence: {
          model: {
            summary: { plannedMinutes: 720, executedMinutes: 660, temporalAdherence: 91.7 },
          },
        },
        questions: { resolved: 185, accuracy: 78.4 },
      },
    ],
    readinessSnapshots: [
      { id: 'r1', date: '2026-11-29', score: 58 },
      { id: 'r2', date: '2026-12-06', score: 61 },
    ],
    currentPeriodStart: '2026-12-07',
    formatMinutes,
    escapeHtml,
  });

  assert.match(html, /Último fechamento concluído · 30\/11\/2026 a 06\/12\/2026/);
  assert.match(html, /Prontidão 61\/100/);
  assert.match(html, /185 questões \(78,4%\)/);
  assert.match(html, /data-delegated-click="openPlanningHistory\(\)"/);
  assert.match(html, /Ver no Histórico \(2 fechamentos\)/);

  // Também lê o formato real de WeeklyCloseSnapshotRecord onde os números ficam dentro de `.weeklyClose`.
  const wrappedHtml = renderLastWeeklyCloseBanner({
    snapshots: [
      {
        id: 'seed-6m-close-24',
        period: { start: '2026-11-30', end: '2026-12-06' },
        weeklyClose: {
          investment: { plannedMinutes: 600, executedMinutes: 410, adherence: 68 },
          questions: { resolved: 0, accuracy: null },
        },
      },
    ],
    readinessSnapshots: [{ id: 'r2', date: '2026-12-06', score: 61 }],
    currentPeriodStart: '2026-12-07',
    formatMinutes,
    escapeHtml,
  });
  assert.match(wrappedHtml, /6h 50min de 10h 0min · aderência 68% · Prontidão 61\/100/);
});
