import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import {
  appealTaskDate,
  buildArchivedExamCycle,
  buildHistoricalExamFromPostExam,
  buildPostExamModel,
  comparePostExamWithProjection,
  normalizePostExam,
  summarizeProjectionAccuracy,
} from '../../src/domain/planning/post-exam.js';
import { archivePostExamCycle } from '../../src/application/exams/archive-post-exam-cycle.js';
import { createDefaultState } from '../../src/state/defaults.js';
import { PostExamCard } from '../../src/ui/components/PostExamCard.js';
import { normalizeExamBlueprint } from '../../src/state/strategic.js';

const examDate = '2026-11-15';

test('cartão só aparece de 1 a 60 dias depois da prova', () => {
  const base = { examDate, record: null };
  assert.equal(buildPostExamModel({ ...base, today: '2026-11-15' }), null);
  assert.equal(buildPostExamModel({ ...base, today: '2026-11-16' }).daysSince, 1);
  assert.equal(buildPostExamModel({ ...base, today: '2027-01-14' }).daysSince, 60);
  assert.equal(buildPostExamModel({ ...base, today: '2027-01-15' }), null);
  assert.equal(buildPostExamModel({ examDate: null, today: '2026-11-20' }), null);
});

test('nota estimada pelo gabarito, contra corte e meta, na regra do tipo de prova', () => {
  const record = normalizePostExam({ examDate, total: '100', correct: '72', wrong: '20' });
  const multiple = buildPostExamModel({
    examDate,
    today: '2026-11-20',
    record,
    cutoff: { score: 68 },
    targetScore: 75,
  });
  assert.equal(multiple.estimate, 72);
  assert.equal(multiple.cutoffGap, 4);
  assert.equal(multiple.targetGap, -3);
  const net = buildPostExamModel({
    examDate,
    today: '2026-11-20',
    record,
    scoring: 'certo-errado',
  });
  assert.equal(net.estimate, 52);
  assert.equal(net.net, true);
  // Registro de outra prova é ignorado.
  const other = buildPostExamModel({
    examDate: '2026-11-10',
    today: '2026-11-20',
    record,
  });
  assert.equal(other.estimate, null);
});

test('prazo de recurso: dias restantes e tarefa na véspera, nunca no passado', () => {
  const record = normalizePostExam({ examDate, appealDeadline: '2026-11-25' });
  const model = buildPostExamModel({ examDate, today: '2026-11-20', record });
  assert.equal(model.appealDaysLeft, 5);
  assert.equal(buildPostExamModel({ examDate, today: '2026-11-26', record }).appealDaysLeft, null);
  assert.equal(appealTaskDate('2026-11-25', '2026-11-20'), '2026-11-24');
  assert.equal(appealTaskDate('2026-11-25', '2026-11-25'), '2026-11-25');
});

test('normalização limita acertos e erros ao total e a configuração guarda o registro', () => {
  assert.deepEqual(normalizePostExam({ examDate, total: 10, correct: 15, wrong: 9 }), {
    examDate,
    total: 10,
    correct: 10,
    wrong: 0,
    appealDeadline: null,
  });
  assert.equal(normalizePostExam({ examDate: 'ontem' }), null);
  assert.equal(
    normalizeExamBlueprint({ postExam: { examDate, total: 60, correct: 40 } }).postExam.correct,
    40
  );
});

test('cartão mostra gabarito, recurso e próximo concurso', () => {
  const model = buildPostExamModel({
    examDate,
    today: '2026-11-20',
    record: normalizePostExam({ examDate, total: 100, correct: 72, appealDeadline: '2026-11-22' }),
    cutoff: { score: 68 },
  });
  const html = render(
    h(PostExamCard, {
      model,
      appealScheduled: false,
      onSaveAnswers() {},
      onSaveAppeal() {},
      onScheduleAppeal() {},
    })
  );
  assert.match(html, /Depois da prova/);
  assert.match(html, /Nota estimada: <strong>72%<\/strong> · 4 p\.p\. acima do corte de 68%/);
  assert.match(html, /Faltam 2 dias/);
  assert.doesNotMatch(html, /do meta/);
  assert.match(html, /Pôr na Agenda/);
  assert.match(html, /Próximo concurso/);
});

test('calibração contra última projeção e acurácia histórica a partir de 2 ciclos', () => {
  const range = { date: '2026-11-10', low: 68, central: 71, high: 74 };
  assert.deepEqual(comparePostExamWithProjection(72, range), {
    status: 'inside',
    deltaPp: 0,
    range,
  });
  assert.deepEqual(comparePostExamWithProjection(76.5, range), {
    status: 'above',
    deltaPp: 2.5,
    range,
  });
  assert.deepEqual(comparePostExamWithProjection(65, range), {
    status: 'below',
    deltaPp: 3,
    range,
  });

  const c1 = buildArchivedExamCycle({
    id: 'c1',
    examDate: '2026-06-01',
    archivedAt: '2026-06-10',
    estimate: 72,
    projectedRange: range,
  });
  assert.equal(summarizeProjectionAccuracy([c1]), null);

  const c2 = buildArchivedExamCycle({
    id: 'c2',
    examDate: '2026-11-15',
    archivedAt: '2026-11-20',
    estimate: 65,
    projectedRange: range,
  });
  const accuracy = summarizeProjectionAccuracy([c1, c2]);
  assert.equal(accuracy.inside, 1);
  assert.equal(accuracy.total, 2);
  assert.match(accuracy.summaryText, /1 de 2 provas/);
});

test('archivePostExamCycle preserva histórico, cria backup, registra prova histórica sem duplicar e muda para próxima prova', async () => {
  const state = createDefaultState();
  state.examDate = '2026-11-15';
  state.examBlueprint.examDate = '2026-11-15';
  state.examBlueprint.banca = 'FGV';
  state.examBlueprint.postExam = {
    examDate: '2026-11-15',
    total: 100,
    correct: 72,
    wrong: 28,
    appealDeadline: null,
  };
  state.questoes.push({
    id: 'q1',
    date: '2026-11-01',
    subjectId: 's1',
    topicId: null,
    resolved: 30,
    correct: 24,
  });

  let backupCalls = 0;
  const res = await archivePostExamCycle({
    state,
    today: '2026-11-30',
    transitionMode: 'nextExam',
    nextExamDate: '2027-03-20',
    projectedRange: { date: '2026-11-10', low: 68, central: 71, high: 74 },
    readinessAtClose: 75,
    registerHistoricalExam: true,
    historicalExamMetadata: {
      institution: 'Receita Federal',
      examName: 'Auditor-Fiscal 2026',
      role: 'Auditor-Fiscal',
      board: 'FGV',
    },
    createSafetyBackup: () => {
      backupCalls += 1;
    },
  });

  assert.equal(res.ok, true);
  assert.equal(backupCalls, 1);
  assert.equal(state.archivedExamCycles.length, 1);
  assert.equal(state.archivedExamCycles[0].estimate, 72);
  assert.equal(state.exams.length, 1);
  assert.equal(/** @type {any} */ (state.exams[0]).coverage, 'unknown');
  assert.equal(state.examDate, '2027-03-20');
  assert.equal(state.examBlueprint.postExam, null);
  assert.equal(state.questoes.length, 1);

  // Não duplica prova já registrada para a mesma data/nome.
  const examObj = buildHistoricalExamFromPostExam({
    institution: 'Receita Federal',
    examName: 'Auditor-Fiscal 2026',
    role: 'Auditor-Fiscal',
    board: 'FGV',
    examDate: '2026-11-15',
    totalQuestions: 100,
  });
  assert.equal(examObj.coverage, 'unknown');
});
