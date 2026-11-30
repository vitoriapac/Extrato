import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractNormativeGroup,
  filterFlashcards,
  groupFlashcardsByNorm,
} from '../../src/domain/notebook/error-notebook-engine.js';

test('extractNormativeGroup reconhece diplomas, súmulas e fallback Outras', () => {
  assert.equal(extractNormativeGroup('CF art. 37 §6º'), 'CF');
  assert.equal(extractNormativeGroup('Súmula 473 STF'), 'Súmula STF');
  assert.equal(extractNormativeGroup('Lei nº 14.133/2021, art. 75'), 'Lei 14.133/2021');
  assert.equal(extractNormativeGroup('CPC art. 300'), 'CPC');
  assert.equal(extractNormativeGroup('TEC #987654'), 'Outras');
  assert.equal(extractNormativeGroup(null), null);
});

test('groupFlashcardsByNorm e filterFlashcards agrupam e filtram por norma/súmula', () => {
  const cards = [
    {
      id: 'c1',
      subjectId: 's1',
      topicId: 't1',
      statementSummary: 'E1',
      correctConcept: 'C1',
      reference: 'CF art. 5º',
      status: /** @type {const} */ ('pending'),
      reviewCount: 0,
      consecutiveSuccesses: 0,
      intervalDays: 1,
      easeFactor: 2.5,
      createdAt: '2026-11-01T00:00:00.000Z',
    },
    {
      id: 'c2',
      subjectId: 's1',
      topicId: 't1',
      statementSummary: 'E2',
      correctConcept: 'C2',
      reference: 'Súmula 473 STF',
      status: /** @type {const} */ ('mastered'),
      reviewCount: 2,
      consecutiveSuccesses: 2,
      intervalDays: 30,
      easeFactor: 2.6,
      createdAt: '2026-11-02T00:00:00.000Z',
    },
  ];

  const groups = groupFlashcardsByNorm(cards);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].group, 'CF');
  assert.equal(groups[0].pendingOrReviewing, 1);

  const filtered = filterFlashcards(cards, { normGroup: 'Súmula STF' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'c2');
});
