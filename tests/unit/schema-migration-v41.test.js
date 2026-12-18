import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState } from '../../src/state/defaults.js';
import { createStateMigrator } from '../../src/state/migrations.js';
import { CURRENT_SCHEMA_VERSION } from '../../src/state/schema.js';
import { validateBackupData } from '../../src/storage/backup-validator.js';

const { migrateState } = createStateMigrator({
  nowISO: () => '2026-12-16T12:00:00.000Z',
  todayISO: () => '2026-12-16',
  toLocalDate: value => String(value).slice(0, 10),
  errorCategoryKeys: ['naoSabia', 'chute', 'letraLei', 'jurisprudencia'],
});

function baseCard(overrides = {}) {
  return {
    id: 'efc_v41_1',
    topicId: 't1',
    subjectId: 's1',
    statementSummary: 'Prazo recursal no CPC.',
    correctConcept: 'Em regra 15 dias úteis.',
    status: 'reviewing',
    reviewCount: 2,
    consecutiveSuccesses: 1,
    intervalDays: 4,
    easeFactor: 2.5,
    nextReviewDate: '2026-12-20',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

test('schema atual é >= 41', () => {
  assert.ok(CURRENT_SCHEMA_VERSION >= 41);
});

test('migração v1 e v40 para v41 preserva flashcards, inicializa dismissedFlashcardDraftIds e sanitiza inválidos', () => {
  const fromV40 = migrateState({
    schemaVersion: 40,
    subjects: [],
    errorFlashcards: [
      baseCard({
        simulationId: 123,
        imageCloudPath: '../etc/passwd',
        imageSha256: 'not-a-hash',
      }),
    ],
    dismissedFlashcardDraftIds: 'invalido',
  });

  assert.equal(fromV40.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.deepEqual(fromV40.dismissedFlashcardDraftIds, []);
  assert.equal(fromV40.errorFlashcards[0].simulationId, null);
  assert.equal(fromV40.errorFlashcards[0].imageCloudPath, null);
  assert.equal(fromV40.errorFlashcards[0].imageSha256, null);
  assert.equal(fromV40.errorFlashcards[0].intervalDays, 4);

  const fromV1 = migrateState({ schemaVersion: 1, subjects: [] });
  assert.equal(fromV1.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.deepEqual(fromV1.dismissedFlashcardDraftIds, []);
});

test('validateBackupData aceita novos campos v41 e rejeita valores inválidos', () => {
  const sha = 'a'.repeat(64);
  const valid = validateBackupData({
    ...createDefaultState(),
    schemaVersion: 41,
    dismissedFlashcardDraftIds: ['q:q_1', 'sim:sim_1:subj_1'],
    errorFlashcards: [
      baseCard({
        simulationId: 'sim_1',
        imageId: 'eci_abc123',
        imageCloudPath: '00000000-0000-0000-0000-000000000001/eci_abc123',
        imageSha256: sha,
      }),
    ],
  });
  assert.equal(valid.valid, true);

  const invalidCases = [
    {
      ...createDefaultState(),
      schemaVersion: 41,
      errorFlashcards: [baseCard({ simulationId: '../bad' })],
    },
    {
      ...createDefaultState(),
      schemaVersion: 41,
      errorFlashcards: [baseCard({ imageCloudPath: 'a/../b' })],
    },
    {
      ...createDefaultState(),
      schemaVersion: 41,
      errorFlashcards: [baseCard({ imageSha256: 'xyz' })],
    },
    {
      ...createDefaultState(),
      schemaVersion: 41,
      dismissedFlashcardDraftIds: [''],
    },
  ];

  for (const candidate of invalidCases) {
    const res = validateBackupData(candidate);
    assert.equal(res.valid, false);
  }
});
