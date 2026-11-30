import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRollingWeeksConsistency } from '../../src/domain/analytics/consistency.js';

test('calculateRollingWeeksConsistency calcula semanas ativas sem punir semanas anteriores ao início', () => {
  const activeDates = new Set([
    // Semana 2026-11-09 (3 dias -> ativa)
    '2026-11-09',
    '2026-11-11',
    '2026-11-13',
    // Semana 2026-11-16 (1 dia -> inativa para mínimo 3)
    '2026-11-17',
    // Semana 2026-11-23 (4 dias -> ativa)
    '2026-11-23',
    '2026-11-24',
    '2026-11-25',
    '2026-11-26',
    // Semana atual 2026-11-30 (1 dia -> ainda não atingiu 3)
    '2026-11-30',
  ]);

  const result = calculateRollingWeeksConsistency({
    activeDates,
    today: '2026-11-30',
    windowWeeks: 12,
    minActiveDaysPerWeek: 3,
  });

  assert.equal(result.applicableWeeks, 4);
  assert.equal(result.activeWeeks, 2);
  assert.equal(result.summaryText, '2 de 4 semanas ativas');
});

test('calculateRollingWeeksConsistency limita a janela a 12 semanas', () => {
  const dates = [];
  // 14 segundas/terças/quartas seguidas até 2026-11-30
  const base = new Date(2026, 7, 24); // 2026-08-24 (segunda)
  for (let w = 0; w < 15; w++) {
    for (let d = 0; d < 3; d++) {
      const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + w * 7 + d);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      dates.push(iso);
    }
  }
  const result = calculateRollingWeeksConsistency({
    activeDates: dates,
    today: '2026-12-02',
    windowWeeks: 12,
    minActiveDaysPerWeek: 3,
  });
  assert.equal(result.applicableWeeks, 12);
  assert.equal(result.activeWeeks, 12);
  assert.equal(result.summaryText, '12 de 12 semanas ativas');
});
