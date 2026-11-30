import test from 'node:test';
import assert from 'node:assert/strict';
import { archivePostExamCycle } from '../../src/application/exams/archive-post-exam-cycle.js';
import { applyPublishEditalTransition } from '../../src/application/exams/publish-edital-transition.js';
import { syncExamProfiles } from '../../src/application/exams/exam-profiles-sync.js';
import { createDefaultState } from '../../src/state/defaults.js';

const TODAY = '2026-11-30';

function stateWithFinishedExam() {
  const state = createDefaultState();
  /** @type {import('../../src/core/types.ts').ExamProfile} */
  const profile = {
    id: 'bb',
    name: 'BB',
    interest: 'principal',
    status: 'ativa',
    examDate: '2026-11-20',
    preEdital: false,
    postExam: { examDate: '2026-11-20', appealDeadline: null, total: 70, correct: 50, wrong: 20 },
    subjects: [],
    targetScore: 70,
    masteryTarget: 80,
    configuredAt: '2026-06-01T10:00:00.000Z',
  };
  state.examProfiles = [profile];
  state.examFocusId = null;
  state.examDate = '';
  syncExamProfiles(state, TODAY);
  return state;
}

test('prova vencida segue em foco como realizada e o ciclo pós-prova enxerga a data', () => {
  const state = stateWithFinishedExam();
  assert.equal(state.examFocusId, 'bb');
  assert.equal(state.examProfiles[0].status, 'realizada');
  assert.equal(state.examBlueprint.examDate, '2026-11-20');
});

test('encerrar o ciclo com próxima prova reativa o perfil com a nova data', async () => {
  const state = stateWithFinishedExam();
  const result = await archivePostExamCycle({
    state,
    today: TODAY,
    transitionMode: 'nextExam',
    nextExamDate: '2027-04-10',
    uid: p => `${p}-1`,
  });
  assert.equal(result.ok, true);
  syncExamProfiles(state, TODAY);
  const [p] = state.examProfiles;
  assert.equal(p.status, 'ativa');
  assert.equal(p.examDate, '2027-04-10');
  assert.equal(p.postExam, null);
  assert.equal(state.examDate, '2027-04-10');
  assert.equal(state.archivedExamCycles.length, 1);
  assert.deepEqual(state.archivedExamCycles[0].activeExamTags, ['bb']);
});

test('encerrar o ciclo para pré-edital deixa o perfil ativo e sem data', async () => {
  const state = stateWithFinishedExam();
  const result = await archivePostExamCycle({ state, today: TODAY, transitionMode: 'preEdital' });
  assert.equal(result.ok, true);
  syncExamProfiles(state, TODAY);
  const [p] = state.examProfiles;
  assert.equal(p.status, 'ativa');
  assert.equal(p.examDate, null);
  assert.equal(p.preEdital, true);
  assert.equal(state.examFocusId, 'bb');
});

test('publicar o edital grava data e sai do pré-edital no perfil em foco', async () => {
  const state = stateWithFinishedExam();
  await archivePostExamCycle({ state, today: TODAY, transitionMode: 'preEdital' });
  syncExamProfiles(state, TODAY);
  const applied = await applyPublishEditalTransition({ state, examDate: '2027-06-01' });
  assert.equal(applied.ok, true);
  syncExamProfiles(state, TODAY);
  const [p] = state.examProfiles;
  assert.equal(p.examDate, '2027-06-01');
  assert.equal(p.preEdital, false);
  assert.equal(p.status, 'ativa');
});
