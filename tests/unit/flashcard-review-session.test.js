import test from 'node:test';
import assert from 'node:assert/strict';
import { createErrorFlashcard } from '../../src/domain/notebook/error-notebook-engine.js';
import {
  applySessionCardReview,
  buildReviewSessionSummary,
  createFlashcardReviewSession,
  getActiveSessionCardId,
  insertCardIntoSession,
  isRelearningTurn,
  MAX_ACTIVE_SECONDS_PER_TURN,
  shuffleRemainingSessionQueue,
  undoSessionCardReview,
} from '../../src/domain/notebook/flashcard-review-session.js';

function makeCard(id, subjectId = 's1', overrides = {}) {
  return createErrorFlashcard({
    id,
    subjectId,
    topicId: 't1',
    statementSummary: `Enunciado ${id}`,
    correctConcept: `Conceito ${id}`,
    todayDate: '2026-12-16',
    ...overrides,
  });
}

test('sessão congelada não pula o segundo cartão quando a lista pendente encolhe', () => {
  const c1 = makeCard('c1');
  const c2 = makeCard('c2');
  const c3 = makeCard('c3');
  let session = createFlashcardReviewSession([c1, c2, c3], 'due');

  assert.equal(getActiveSessionCardId(session), 'c1');

  const r1 = applySessionCardReview(session, c1, 'good', {
    todayDate: '2026-12-16',
    nowISO: '2026-12-16T12:00:00.000Z',
    elapsedSeconds: 30,
  });
  session = r1.session;
  assert.equal(r1.didMutateCard, true);
  assert.equal(r1.updatedCard.nextReviewDate, '2026-12-18');
  assert.equal(r1.isFinished, false);
  // Próximo card precisa ser exatamente c2 (não c3)
  assert.equal(getActiveSessionCardId(session), 'c2');
});

test('Errei e Foi chute re-enfileiram na sessão atual sem penalizar SM-2 duas vezes', () => {
  const c1 = makeCard('c1', 's1', {
    questionType: 'multiple_choice',
    correctOption: 'D',
    markedOption: 'C',
  });
  const c2 = makeCard('c2', 's2');
  let session = createFlashcardReviewSession([c1, c2], 'due');

  // 1ª tentativa em c1: marca mesma armadilha C -> aplica SM-2 (ease 2.5 -> 2.3) e re-enfileira
  const r1 = applySessionCardReview(session, c1, 'again', {
    todayDate: '2026-12-16',
    nowISO: '2026-12-16T12:00:00.000Z',
    pickedOption: 'C',
    elapsedSeconds: 40,
  });
  session = r1.session;
  assert.equal(r1.didMutateCard, true);
  assert.equal(r1.updatedCard.reviewCount, 1);
  assert.equal(r1.updatedCard.easeFactor, 2.3);
  assert.equal(r1.updatedCard.nextReviewDate, '2026-12-17');
  assert.deepEqual(session.queueIds, ['c1', 'c2', 'c1']);

  // Avança para c2 e responde Bom
  const r2 = applySessionCardReview(session, c2, 'good', {
    todayDate: '2026-12-16',
    nowISO: '2026-12-16T12:01:00.000Z',
    elapsedSeconds: 50,
  });
  session = r2.session;
  assert.equal(getActiveSessionCardId(session), 'c1');
  assert.equal(isRelearningTurn(session, 'c1'), true);

  // Na reaprendizagem de c1, errar de novo NÃO altera SM-2 novamente
  const r3 = applySessionCardReview(session, r1.updatedCard, 'again', {
    todayDate: '2026-12-16',
    nowISO: '2026-12-16T12:02:00.000Z',
    elapsedSeconds: 20,
  });
  session = r3.session;
  assert.equal(r3.didMutateCard, false);
  assert.equal(r3.updatedCard.reviewCount, 1);
  assert.equal(r3.updatedCard.easeFactor, 2.3);
  assert.equal(getActiveSessionCardId(session), 'c1');

  // Acerto na reaprendizagem conclui a bateria sem re-aplicar SM-2
  const r4 = applySessionCardReview(session, r3.updatedCard, 'good', {
    todayDate: '2026-12-16',
    nowISO: '2026-12-16T12:03:00.000Z',
    elapsedSeconds: 30,
  });
  session = r4.session;
  assert.equal(r4.didMutateCard, false);
  assert.equal(r4.isFinished, true);

  const summary = buildReviewSessionSummary(
    session,
    new Map([
      ['c1', r4.updatedCard],
      ['c2', r2.updatedCard],
    ])
  );
  assert.equal(summary.uniqueReviewedCount, 2);
  assert.equal(summary.firstTryCorrectCount, 1);
  assert.equal(summary.retentionPct, 50);
  assert.equal(summary.sameTrapCount, 1);
});

test('undoSessionCardReview restaura exatamente cursor, fila e snapshot anterior do card', () => {
  const c1 = makeCard('c1');
  const c2 = makeCard('c2');
  let session = createFlashcardReviewSession([c1, c2], 'due');

  const r1 = applySessionCardReview(session, c1, 'again', {
    todayDate: '2026-12-16',
    elapsedSeconds: 500, // excede teto anti-ociosidade
  });
  session = r1.session;
  assert.equal(session.accumulatedSeconds, MAX_ACTIVE_SECONDS_PER_TURN);
  assert.equal(session.queueIds.length, 3);

  const undone = undoSessionCardReview(session);
  assert.ok(undone);
  assert.equal(undone.didMutateCard, true);
  assert.deepEqual(undone.previousCard, c1);
  assert.equal(getActiveSessionCardId(undone.session), 'c1');
  assert.equal(undone.session.queueIds.length, 2);
  assert.equal(undone.session.accumulatedSeconds, 0);
  assert.equal(undoSessionCardReview(undone.session), null);
});

test('buildReviewSessionSummary rateia minutos sugeridos proporcionalmente por disciplina', () => {
  const c1 = makeCard('c1', 's1');
  const c2 = makeCard('c2', 's1');
  const c3 = makeCard('c3', 's2');
  let session = createFlashcardReviewSession([c1, c2, c3], 'due');

  session = applySessionCardReview(session, c1, 'good', {
    todayDate: '2026-12-16',
    elapsedSeconds: 120,
  }).session;
  session = applySessionCardReview(session, c2, 'easy', {
    todayDate: '2026-12-16',
    elapsedSeconds: 120,
  }).session;
  session = applySessionCardReview(session, c3, 'hard', {
    todayDate: '2026-12-16',
    elapsedSeconds: 60,
  }).session;

  const summary = buildReviewSessionSummary(
    session,
    new Map([
      ['c1', c1],
      ['c2', c2],
      ['c3', c3],
    ])
  );
  assert.equal(summary.suggestedMinutes, 5); // 300s = 5 min
  const totalAllocated = summary.subjectAllocations.reduce(
    (sum, item) => sum + item.durationSeconds,
    0
  );
  assert.equal(totalAllocated, 300);
  assert.deepEqual(summary.subjectAllocations, [
    { subjectId: 's1', cardCount: 2, durationSeconds: 200 },
    { subjectId: 's2', cardCount: 1, durationSeconds: 100 },
  ]);
});

test('shuffleRemainingSessionQueue preserva itens já avaliados e insertCardIntoSession insere no cursor', () => {
  const cards = ['c1', 'c2', 'c3', 'c4'].map(id => makeCard(id));
  let session = createFlashcardReviewSession(cards, 'due');
  session = applySessionCardReview(session, cards[0], 'good', { todayDate: '2026-12-16' }).session;

  const shuffled = shuffleRemainingSessionQueue(session, () => 0);
  assert.equal(shuffled.queueIds[0], 'c1');
  assert.equal(shuffled.cursor, 1);
  assert.equal(new Set(shuffled.queueIds).size, 4);

  const withNew = insertCardIntoSession(shuffled, 'c5');
  assert.equal(withNew.queueIds[1], 'c5');
  assert.equal(getActiveSessionCardId(withNew), 'c5');
});
