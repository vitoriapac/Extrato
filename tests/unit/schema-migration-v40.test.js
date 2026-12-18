import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState } from '../../src/state/defaults.js';
import { createStateMigrator } from '../../src/state/migrations.js';
import { CURRENT_SCHEMA_VERSION } from '../../src/state/schema.js';
import { validateBackupData } from '../../src/storage/backup-validator.js';

const { migrateState } = createStateMigrator({
  nowISO: () => '2026-12-08T12:00:00.000Z',
  todayISO: () => '2026-12-08',
  toLocalDate: value => String(value).slice(0, 10),
  errorCategoryKeys: ['naoSabia', 'chute', 'letraLei', 'jurisprudencia'],
});

const historical = () => ({
  weeklyCloseSnapshots: [{ id: 'wc-1', weekStart: '2026-11-01', adherencePct: 85 }],
  progressHistory: [{ id: 'p1', date: '2026-11-10' }],
  projectionSnapshots: [{ id: 'pr1', date: '2026-11-11' }],
});

function baseCard(overrides = {}) {
  return {
    id: 'efc_1',
    topicId: 't1',
    subjectId: 's1',
    statementSummary: 'A casa é asilo inviolável do indivíduo.',
    correctConcept: 'Determinação judicial apenas durante o dia.',
    status: 'pending',
    reviewCount: 1,
    consecutiveSuccesses: 0,
    intervalDays: 1,
    easeFactor: 2.3,
    nextReviewDate: '2026-12-09',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

test('schema atual é >= 40', () => {
  assert.ok(CURRENT_SCHEMA_VERSION >= 40);
});

test('migração v1 e v39 para v40 preserva flashcards legados e snapshots históricos', () => {
  const legacyCard = baseCard();
  const stateV39 = {
    schemaVersion: 39,
    subjects: [],
    errorFlashcards: [legacyCard],
    ...historical(),
  };

  const migrated = migrateState(structuredClone(stateV39));
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.deepEqual(migrated.errorFlashcards[0], legacyCard);
  assert.deepEqual(migrated.weeklyCloseSnapshots, historical().weeklyCloseSnapshots);
  assert.deepEqual(migrated.progressHistory, historical().progressHistory);
  assert.deepEqual(migrated.projectionSnapshots, historical().projectionSnapshots);

  const malformedFieldsV39 = {
    schemaVersion: 39,
    subjects: [],
    errorFlashcards: [
      baseCard({
        tags: 'nao-lista',
        alternatives: 'nao-lista',
        reviewHistory: 'nao-lista',
      }),
    ],
  };
  const normalized = migrateState(malformedFieldsV39);
  assert.deepEqual(normalized.errorFlashcards[0].tags, []);
  assert.deepEqual(normalized.errorFlashcards[0].alternatives, []);
  assert.deepEqual(normalized.errorFlashcards[0].reviewHistory, []);

  const fromV1 = migrateState({
    schemaVersion: 1,
    subjects: [],
    ...historical(),
  });
  assert.equal(fromV1.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.deepEqual(fromV1.weeklyCloseSnapshots, historical().weeklyCloseSnapshots);
});

test('validateBackupData aceita novos campos opcionais v40 e rejeita inválidos', () => {
  const validCard = baseCard({
    questionType: 'multiple_choice',
    alternatives: ['Alt A', 'Alt B', 'Alt C', 'Alt D', 'Alt E'],
    correctOption: 'D',
    markedOption: 'C',
    difficulty: 'hard',
    tags: ['exceção', 'lei seca'],
    errorDate: '2026-12-05',
    reviewHistory: [
      {
        date: '2026-12-06',
        rating: 'again',
        correct: false,
        pickedOption: 'C',
        wasGuess: false,
      },
    ],
    imageId: 'eci_abc123',
    imageWidth: 800,
    imageHeight: 400,
  });

  const ok = validateBackupData({
    ...createDefaultState(),
    schemaVersion: 40,
    errorFlashcards: [validCard],
  });
  assert.equal(ok.valid, true);

  const invalids = [
    { ...validCard, questionType: 'unknown' },
    { ...validCard, alternatives: ['1', '2', '3', '4', '5', '6'] },
    { ...validCard, difficulty: 'extreme' },
    { ...validCard, tags: Array.from({ length: 21 }, (_, i) => `t${i}`) },
    { ...validCard, errorDate: '05/12/2026' },
    {
      ...validCard,
      reviewHistory: [{ date: '2026-12-06', rating: 'invalid', correct: true }],
    },
    { ...validCard, imageId: '../bad' },
  ];

  for (const card of invalids) {
    const res = validateBackupData({
      ...createDefaultState(),
      schemaVersion: 40,
      errorFlashcards: [card],
    });
    assert.equal(res.valid, false);
  }
});
