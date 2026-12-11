import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArchivedExamCycle,
  buildPostExamModel,
  normalizePostExam,
  summarizeAppeals,
} from '../../src/domain/planning/post-exam.ts';
import { weightedSimulationScore } from '../../src/domain/exams/simulation-score.ts';
import { syncExamProfiles } from '../../src/application/exams/exam-profiles-sync.js';
import { createDefaultState } from '../../src/state/defaults.js';

const round1 = v => Math.round(v * 10) / 10;
const base = {
  examDate: '2026-11-20',
  appealDeadline: null,
  total: null,
  correct: null,
  wrong: null,
};
const subj = (subjectId, extra = {}) => ({
  subjectId,
  expectedQuestions: 10,
  questionWeight: 1,
  priority: 'media',
  masteryTarget: null,
  ...extra,
});
const model = (record, extra = {}) =>
  buildPostExamModel({ examDate: '2026-11-20', today: '2026-11-30', record, ...extra });

test('normaliza detalhamento e grava a soma nos totais', () => {
  const r = normalizePostExam({
    ...base,
    breakdown: [
      { subjectId: 'pt', total: 20, correct: 15, wrong: 5 },
      { subjectId: 'mat', total: 10, correct: 12, wrong: 0 },
    ],
  });
  assert.equal(r.total, 30);
  assert.equal(r.correct, 25);
  assert.equal(r.wrong, 5);
  assert.equal(r.breakdown[1].correct, 10);
});

test('descarta linha sem subjectId ou com total zero', () => {
  const r = normalizePostExam({
    ...base,
    breakdown: [
      { subjectId: '', total: 10, correct: 5 },
      { subjectId: 'pt', total: 0, correct: 0 },
      { subjectId: 'mat', total: 10, correct: 5 },
    ],
  });
  assert.deepEqual(
    r.breakdown.map(i => i.subjectId),
    ['mat']
  );
});

test('recurso sem questão é descartado e status inválido também', () => {
  const r = normalizePostExam({
    ...base,
    appeals: [
      { question: '  ', status: 'enviado' },
      { question: '12', status: 'xis' },
      { question: 'x'.repeat(50), status: 'preparando', reason: 'r'.repeat(300) },
    ],
  });
  assert.equal(r.appeals.length, 1);
  assert.equal(r.appeals[0].question.length, 40);
  assert.equal(r.appeals[0].reason.length, 280);
  assert.ok(r.appeals[0].id);
});

for (const scoring of ['padrao', 'certo-errado']) {
  test(`nota ponderada igual à do simulado (${scoring})`, () => {
    const breakdown = [
      { subjectId: 'pt', total: 20, correct: 15, wrong: 4 },
      { subjectId: 'mat', total: 10, correct: 4, wrong: 3 },
    ];
    const subjects = [subj('pt', { questionWeight: 1 }), subj('mat', { questionWeight: 2 })];
    const record = normalizePostExam({ ...base, breakdown });
    const m = model(record, { scoring, blueprintSubjects: subjects });
    const expected = round1(
      weightedSimulationScore({ total: 30, correct: 19, wrong: 7, scoring, breakdown }, subjects)
    );
    assert.equal(m.estimate, expected);
    assert.equal(m.weighted, true);
  });
}

test('parcial com 3 de 5 disciplinas', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const subjects = ids.map(id => subj(id));
  const rows = n =>
    ids.slice(0, n).map(subjectId => ({ subjectId, total: 10, correct: 5, wrong: 5 }));
  const m3 = model(normalizePostExam({ ...base, breakdown: rows(3) }), {
    blueprintSubjects: subjects,
  });
  assert.deepEqual(m3.partial, { filled: 3, total: 5 });
  const m5 = model(normalizePostExam({ ...base, breakdown: rows(5) }), {
    blueprintSubjects: subjects,
  });
  assert.equal(m5.partial, null);
});

test('abaixo do mínimo por disciplina e por bloco', () => {
  const subjects = [subj('pt', { minScore: 50, blockId: 'b1' }), subj('mat', { blockId: 'b2' })];
  const record = normalizePostExam({
    ...base,
    breakdown: [
      { subjectId: 'pt', total: 20, correct: 9, wrong: 11 },
      { subjectId: 'mat', total: 20, correct: 8, wrong: 12 },
    ],
  });
  const m = model(record, {
    blueprintSubjects: subjects,
    blocks: [{ id: 'b2', name: 'Específicos', minScore: 50 }],
  });
  assert.deepEqual(m.belowMinimum, [
    { kind: 'subject', subjectId: 'pt', score: 45, minimum: 50 },
    { kind: 'block', blockName: 'Específicos', score: 40, minimum: 50 },
  ]);
});

test('disciplina fora do edital não quebra o modelo', () => {
  const record = normalizePostExam({
    ...base,
    breakdown: [
      { subjectId: 'velha', total: 10, correct: 5, wrong: 5 },
      { subjectId: 'pt', total: 10, correct: 5, wrong: 5 },
    ],
  });
  const m = model(record, { blueprintSubjects: [subj('pt'), subj('mat')] });
  assert.ok(Number.isFinite(m.estimate));
  assert.deepEqual(m.partial, { filled: 1, total: 2 });
});

test('summarizeAppeals', () => {
  const a = status => ({ id: status, question: '1', subjectId: null, reason: '', status });
  assert.equal(
    summarizeAppeals([a('enviado'), a('preparando'), a('deferido')], 2),
    '3 recursos · 1 enviado · prazo em 2 dias'
  );
  assert.equal(summarizeAppeals([a('preparando')], 0), '1 recurso · prazo hoje');
  assert.equal(summarizeAppeals([a('preparando')], null), '1 recurso');
  assert.equal(summarizeAppeals([], 3), null);
});

test('arquivamento leva detalhamento e recursos', () => {
  const record = normalizePostExam({
    ...base,
    breakdown: [{ subjectId: 'pt', total: 10, correct: 5, wrong: 5 }],
    appeals: [{ id: 'a1', question: '7', status: 'enviado' }],
  });
  const cycle = buildArchivedExamCycle({
    examDate: '2026-11-20',
    archivedAt: '2026-11-30',
    record,
  });
  assert.deepEqual(cycle.breakdown, record.breakdown);
  assert.deepEqual(cycle.appeals, record.appeals);
  assert.deepEqual(
    buildArchivedExamCycle({ examDate: '2026-11-20', archivedAt: '2026-11-30' }).appeals,
    []
  );
});

test('perfil preserva detalhamento após syncExamProfiles', () => {
  const state = createDefaultState();
  /** @type {import('../../src/core/types.ts').ExamProfile} */
  const profile = {
    id: 'bb',
    name: 'BB',
    interest: 'principal',
    status: 'ativa',
    examDate: '2026-11-20',
    preEdital: false,
    postExam: {
      examDate: '2026-11-20',
      appealDeadline: null,
      total: 10,
      correct: 5,
      wrong: 5,
      breakdown: [{ subjectId: 'pt', total: 10, correct: 5, wrong: 5 }],
      appeals: [{ id: 'a1', question: '7', subjectId: null, reason: '', status: 'enviado' }],
    },
    subjects: [],
    targetScore: 70,
    masteryTarget: 80,
    configuredAt: '2026-06-01T10:00:00.000Z',
  };
  state.examProfiles = [profile];
  state.examFocusId = null;
  state.examDate = '';
  syncExamProfiles(state, '2026-11-30');
  assert.equal(state.examProfiles[0].postExam.breakdown.length, 1);
  assert.equal(state.examProfiles[0].postExam.appeals.length, 1);
  assert.equal(state.examBlueprint.postExam.breakdown.length, 1);
});

test('pesos todos 1 não contam como ponderado', () => {
  const record = normalizePostExam({
    ...base,
    breakdown: [{ subjectId: 'pt', total: 10, correct: 5, wrong: 5 }],
  });
  const m = model(record, { blueprintSubjects: [subj('pt'), subj('mat')] });
  assert.equal(m.weighted, false);
});

test('peso 2 só em disciplina fora do detalhamento não conta como ponderado', () => {
  const record = normalizePostExam({
    ...base,
    breakdown: [{ subjectId: 'pt', total: 10, correct: 5, wrong: 5 }],
  });
  const m = model(record, {
    blueprintSubjects: [subj('pt'), subj('mat', { questionWeight: 2 })],
  });
  assert.equal(m.weighted, false);
});
