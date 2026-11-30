import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState } from '../../src/state/defaults.js';
import {
  applyPublishEditalTransition,
  previewPublishEditalTransition,
} from '../../src/application/exams/publish-edital-transition.js';

test('previewPublishEditalTransition calcula diff sem efeitos colaterais no estado', () => {
  const state = createDefaultState();
  state.examBlueprint.preEdital = true;
  state.subjects.push({
    id: 's1',
    name: 'Direito Administrativo',
    collapsed: false,
    archived: false,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    topics: [
      {
        id: 't1',
        name: 'Atos administrativos',
        status: 'Concluído',
        difficulty: 'Médio',
        tags: [],
        archived: false,
      },
    ],
  });

  const preview = previewPublishEditalTransition({
    state,
    examDate: '2027-02-20',
    today: '2026-11-30',
    rawSyllabusText: 'DIREITO ADMINISTRATIVO:\nAtos administrativos; Licitações (Lei 14.133/21).',
  });

  assert.equal(preview.ok, true);
  assert.equal(preview.diff.deltaNewCount, 1);
  // Estado permanece intacto em pré-edital
  assert.equal(state.examBlueprint.preEdital, true);
  assert.equal(state.examDate, '');
  assert.equal(state.subjects[0].topics.length, 1);
});

test('applyPublishEditalTransition cria snapshot, sai de preEdital e adiciona tópicos novos', async () => {
  const state = createDefaultState();
  state.examBlueprint.preEdital = true;
  let backupCalls = 0;

  const result = await applyPublishEditalTransition({
    state,
    examDate: '2027-02-20',
    deltaSubjectsToAdd: [
      {
        name: 'Direito Administrativo',
        topics: [{ name: 'Licitações (Lei 14.133/21)' }],
      },
    ],
    createSafetyBackup: () => {
      backupCalls += 1;
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.addedTopicsCount, 1);
  assert.equal(backupCalls, 1);
  assert.equal(state.examBlueprint.preEdital, false);
  assert.equal(state.examBlueprint.examDate, '2027-02-20');
  assert.equal(state.examDate, '2027-02-20');
  assert.equal(state.subjects.length, 1);
});
