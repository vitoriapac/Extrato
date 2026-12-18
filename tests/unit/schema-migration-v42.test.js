import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState } from '../../src/state/defaults.js';
import { createStateMigrator } from '../../src/state/migrations.js';
import { CURRENT_SCHEMA_VERSION } from '../../src/state/schema.js';
import { validateBackupData } from '../../src/storage/backup-validator.js';

const { migrateState } = createStateMigrator({
  nowISO: () => '2026-12-17T10:00:00.000Z',
  todayISO: () => '2026-12-17',
  toLocalDate: value => String(value).slice(0, 10),
  errorCategoryKeys: ['naoSabia', 'chute', 'letraLei', 'jurisprudencia'],
});

function baseCard(overrides = {}) {
  return {
    id: 'efc_v42_1',
    topicId: 't1',
    subjectId: 's1',
    statementSummary: 'Limite contratual de {{c1::25%}}.',
    correctConcept: 'Art. 125 da Lei 14.133/21.',
    status: 'reviewing',
    reviewCount: 5,
    consecutiveSuccesses: 1,
    intervalDays: 5,
    easeFactor: 2.3,
    nextReviewDate: '2026-12-22',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

test('schema atual é 42', () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 42);
});

test('migração v1 e v41 para v42 deriva lapseCount/isLeech e sanitiza imageMasks e status', () => {
  const fromV41 = migrateState({
    schemaVersion: 41,
    subjects: [],
    errorFlashcards: [
      baseCard({
        clozeText: 999,
        suspendedAt: 'data-invalida',
        imageMasks: [
          { id: 'm1', xPct: 10, yPct: 20, wPct: 30, hPct: 15, label: 'Artigo' },
          { id: '../bad', xPct: 10, yPct: 20, wPct: 30, hPct: 15 },
          { id: 'm_oob', xPct: 90, yPct: 90, wPct: 20, hPct: 20 },
        ],
        reviewHistory: [
          { date: '2026-12-01', rating: 'again', correct: false }, // 1ª tentativa não é recaída
          { date: '2026-12-02', rating: 'again', correct: false },
          { date: '2026-12-03', rating: 'good', correct: true, wasGuess: true },
          { date: '2026-12-04', rating: 'again', correct: false },
          { date: '2026-12-05', rating: 'again', correct: false },
        ],
      }),
    ],
  });

  assert.equal(fromV41.schemaVersion, 42);
  const card = fromV41.errorFlashcards[0];
  assert.equal(card.clozeText, null);
  assert.equal(card.suspendedAt, null);
  assert.equal(card.imageMasks.length, 1);
  assert.equal(card.imageMasks[0].id, 'm1');
  assert.equal(card.lapseCount, 4);
  assert.equal(card.isLeech, true);
  assert.equal(card.intervalDays, 5);
  assert.equal(card.nextReviewDate, '2026-12-22');

  const fromV1 = migrateState({ schemaVersion: 1, subjects: [] });
  assert.equal(fromV1.schemaVersion, 42);
});

test('validateBackupData aceita cloze, imageMasks, leech e suspended no schema 42 e rejeita inválidos', () => {
  const valid = validateBackupData({
    ...createDefaultState(),
    schemaVersion: 42,
    errorFlashcards: [
      baseCard({
        questionType: 'cloze',
        clozeText: 'O prazo é {{c1::15 dias úteis}}.',
        status: 'suspended',
        suspendedAt: '2026-12-17',
        lapseCount: 4,
        isLeech: true,
        imageId: 'eci_mask1',
        imageMasks: [{ id: 'mask_1', xPct: 12.5, yPct: 25, wPct: 40, hPct: 15, label: 'Prazo' }],
      }),
    ],
  });
  assert.equal(valid.valid, true);

  const invalidCases = [
    {
      ...createDefaultState(),
      schemaVersion: 42,
      errorFlashcards: [baseCard({ questionType: 'invalid_type' })],
    },
    {
      ...createDefaultState(),
      schemaVersion: 42,
      errorFlashcards: [
        baseCard({ imageMasks: [{ id: 'm1', xPct: -5, yPct: 10, wPct: 20, hPct: 20 }] }),
      ],
    },
    {
      ...createDefaultState(),
      schemaVersion: 42,
      errorFlashcards: [baseCard({ lapseCount: -1 })],
    },
    {
      ...createDefaultState(),
      schemaVersion: 42,
      errorFlashcards: [baseCard({ isLeech: 'sim' })],
    },
    {
      ...createDefaultState(),
      schemaVersion: 42,
      errorFlashcards: [baseCard({ suspendedAt: '17/12/2026' })],
    },
  ];

  for (const candidate of invalidCases) {
    assert.equal(validateBackupData(candidate).valid, false);
  }
});
