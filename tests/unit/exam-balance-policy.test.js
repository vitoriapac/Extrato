import test from 'node:test';
import assert from 'node:assert/strict';
import {
  examUrgency,
  examWeight,
  combineExamImpacts,
  selectFocusExamId,
} from '../../src/domain/exams/exam-balance-policy.js';

const TODAY = '2026-11-30';
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ~ ${b}`);

test('equilíbrio: urgência por dias restantes', () => {
  assert.equal(examUrgency('2026-12-10', TODAY), 1);
  assert.equal(examUrgency(TODAY, TODAY), 1);
  near(examUrgency('2027-01-14', TODAY), 0.75);
  near(examUrgency('2027-03-15', TODAY), 0.5);
  assert.equal(examUrgency(null, TODAY, true), 0.25);
  assert.equal(examUrgency(null, TODAY), 0.25);
  assert.equal(examUrgency(null, TODAY, false), 0.25);
  assert.equal(examUrgency('data-invalida', TODAY), null);
  assert.equal(examUrgency('2026-11-29', TODAY), null);
});

test('equilíbrio: peso = urgência x interesse', () => {
  assert.equal(examWeight({ examDate: '2026-12-10', interest: 'normal' }, TODAY), 0.7);
  assert.equal(examWeight({ examDate: '2026-12-10', interest: 'principal' }, TODAY), 1);
  assert.equal(examWeight({ examDate: '2026-11-01', interest: 'principal' }, TODAY), null);
});

test('equilíbrio: impacto combinado', () => {
  const e = (weight, impact, inScope = true) => ({ weight, impact, inScope });
  assert.equal(combineExamImpacts([e(1, 80)]), 80);
  assert.equal(combineExamImpacts([e(1, 100), e(1, 100)]), 100);
  assert.equal(combineExamImpacts([e(1, 100), e(1, 0, false)]), 50);
  assert.equal(combineExamImpacts([e(1, 100), e(1, null)]), 100);
  assert.equal(combineExamImpacts([e(1, null), e(1, null)]), null);
  assert.equal(combineExamImpacts([]), null);
});

test('equilíbrio: escolha do foco', () => {
  const p = (id, examDate, interest, status = 'ativa') => ({ id, examDate, interest, status });
  assert.equal(
    selectFocusExamId([p('a', '2026-12-30', 'principal'), p('b', '2026-12-10', 'normal')], TODAY),
    'b'
  );
  assert.equal(
    selectFocusExamId([p('a', '2026-12-30', 'principal'), p('t', '2026-12-10', 'treino')], TODAY),
    'a'
  );
  assert.equal(
    selectFocusExamId([p('a', '2026-12-12', 'principal'), p('b', '2026-12-05', 'normal')], TODAY),
    'b'
  );
  assert.equal(
    selectFocusExamId([p('a', '2027-02-01', 'normal'), p('b', '2027-01-01', 'normal')], TODAY),
    'b'
  );
  assert.equal(
    selectFocusExamId(
      [p('a', '2026-12-05', 'principal', 'arquivada'), p('b', '2027-03-01', 'treino')],
      TODAY
    ),
    'b'
  );
  assert.equal(selectFocusExamId([], TODAY), null);
  assert.equal(selectFocusExamId([p('solo', null, 'normal')], TODAY), 'solo');
});
