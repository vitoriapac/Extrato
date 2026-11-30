import test from 'node:test';
import assert from 'node:assert/strict';
import {
  summarizeStudyByDay,
  formatStudyDayShort,
} from '../../src/domain/calendar/study-day-summary.ts';

const base = (/** @type {any} */ extra = {}) =>
  /** @type {any} */ ({ studySessions: [], questoes: [], simulados: [], ...extra });
const sess = (/** @type {any} */ date, /** @type {any} */ subjectId, /** @type {any} */ min) => ({
  id: `${date}${subjectId}${min}`,
  date,
  subjectId,
  durationSeconds: min * 60,
});

const state = base({
  studySessions: [sess('2026-11-29', 'A', 60), sess('2026-11-29', 'B', 70)],
  questoes: [
    { id: 'q1', date: '2026-11-29', subjectId: 'A', resolved: 20, correct: 15 },
    { id: 'q2', date: '2026-11-29', subjectId: 'B', resolved: 15, correct: 9 },
  ],
});

test('soma minutos, questões e acertos do dia, matérias por minutos', () => {
  const d = summarizeStudyByDay(state, '2026-11-29', '2026-11-30').get('2026-11-29');
  assert.ok(d);
  assert.equal(d.minutes, 130);
  assert.equal(d.questions, 35);
  assert.equal(d.correct, 24);
  assert.equal(d.subjects[0].subjectId, 'B');
  assert.equal(formatStudyDayShort(d, false), '2h10 · 35q');
  assert.equal(formatStudyDayShort(d, true), '2h10');
  const at = (minutes, questions = 0) => /** @type {any} */ ({ minutes, questions });
  assert.equal(formatStudyDayShort(at(5), true), '5min');
  assert.equal(formatStudyDayShort(at(45, 12), false), '45min · 12q');
  assert.equal(formatStudyDayShort(at(60), true), '1h');
});

test('sessão sem matéria entra no total mas não em subjects', () => {
  const d = summarizeStudyByDay(
    base({ studySessions: [sess('2026-11-29', '', 30)] }),
    '2026-11-29',
    '2026-11-29'
  ).get('2026-11-29');
  assert.equal(d?.minutes, 30);
  assert.equal(d?.subjects.length, 0);
});

test('questão sem date é ignorada; só questões formata sem horas', () => {
  const s = base({
    questoes: [
      { id: 'a', date: '', subjectId: 'A', resolved: 9, correct: 9 },
      { id: 'b', date: '2026-11-29', subjectId: 'A', resolved: 35, correct: 1 },
    ],
  });
  const d = summarizeStudyByDay(s, '2026-11-29', '2026-11-29').get('2026-11-29');
  assert.equal(d?.questions, 35);
  assert.equal(formatStudyDayShort(/** @type {any} */ (d), false), '35q');
});

test('simulado só aparece em simulations; dia fora da faixa não entra', () => {
  const s = base({
    simulados: [{ id: 's1', nome: 'x', date: '2026-11-29', correct: 7, total: 10 }],
    studySessions: [sess('2026-12-05', 'A', 10)],
  });
  const map = summarizeStudyByDay(s, '2026-11-29', '2026-11-30');
  const d = map.get('2026-11-29');
  assert.equal(d?.questions, 0);
  assert.equal(d?.correct, 0);
  assert.deepEqual(d?.simulations, [{ id: 's1', scorePct: 70 }]);
  assert.equal(map.has('2026-12-05'), false);
});

test('data civil local não muda com o fuso (23h30 de São Paulo)', () => {
  const map = summarizeStudyByDay(
    base({ studySessions: [sess('2026-11-29', 'A', 20)] }),
    '2026-11-28',
    '2026-12-01'
  );
  assert.deepEqual([...map.keys()], ['2026-11-29']);
});
