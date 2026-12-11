import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState } from '../../src/state/defaults.ts';
import {
  buildPreEditalSummary,
  formatPreEditalLine,
} from '../../src/domain/planning/pre-edital-summary.ts';

const util = { 0: 0, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 0 };
const mk = (/** @type {any} */ extra = {}, /** @type {any} */ horas = util) => {
  const state = /** @type {any} */ (createDefaultState());
  state.metas = { ...state.metas, horasPorDia: horas };
  Object.assign(state, extra);
  return state;
};
const sess = (/** @type {string} */ date, /** @type {number} */ min) => ({
  id: `${date}-${min}`,
  date,
  subjectId: 'A',
  durationSeconds: min * 60,
});
const build = (/** @type {any} */ o) =>
  buildPreEditalSummary({ state: mk(), today: '2026-12-01', topics: [], retention: null, ...o });

test('cobertura conta Em andamento, Revisão e Concluído', () => {
  const topics = ['Não iniciado', 'Em andamento', 'Revisão', 'Concluído'].map(status => ({
    status,
  }));
  assert.deepEqual(build({ topics }).coverage, { studied: 3, total: 4, pct: 75 });
});

test('sem tópicos a cobertura é null', () => {
  const s = build({});
  assert.equal(s.coverage, null);
  assert.match(formatPreEditalLine(s), /Base: cadastre os tópicos/);
});

test('meta de dezembro soma os dias úteis', () => {
  assert.equal(build({}).month.targetMinutes, 23 * 120);
});

test('fevereiro soma 28 dias', () => {
  const all = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 };
  const s = build({ state: mk({}, all), today: '2027-02-28' });
  assert.equal(s.month.targetMinutes, 28 * 60);
});

test('só sessões do mês até hoje contam', () => {
  const state = mk({
    studySessions: [sess('2026-11-30', 60), sess('2026-12-01', 90), sess('2026-12-02', 30)],
  });
  assert.equal(build({ state }).month.minutes, 90);
});

test('metas ausente vira meta zerada', () => {
  const state = mk({ studySessions: [sess('2026-12-01', 90)] });
  state.metas = undefined;
  const s = build({ state });
  assert.equal(s.month.targetMinutes, 0);
  const line = formatPreEditalLine(s);
  assert.ok(line.includes('Este mês 1 h 30 min'));
  assert.ok(!line.includes(' de '));
});

test('retenção indisponível', () => {
  const s = build({ retention: { available: false, raw: null } });
  assert.equal(s.retentionPct, null);
  assert.match(formatPreEditalLine(s), /Retenção: sem revisões ainda/);
  assert.equal(build({ retention: { available: true, raw: 67.6 } }).retentionPct, 68);
});

test('linha completa', () => {
  assert.equal(
    formatPreEditalLine({
      coverage: { studied: 126, total: 300, pct: 42 },
      month: { minutes: 1860, targetMinutes: 3600 },
      retentionPct: 68,
    }),
    'Base 42% (126 de 300 tópicos) · Este mês 31 h de 60 h · Retenção 68%'
  );
});
