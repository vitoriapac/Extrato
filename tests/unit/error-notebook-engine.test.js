import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createErrorFlashcard,
  updateErrorFlashcard,
  reviewErrorFlashcard,
  getDueFlashcards,
  calculateFlashcardDeckStats,
  filterFlashcards,
  FINAL_STRETCH_NOTEBOOK_FILTER,
  getTopicRecurrenceMap,
  getCardRecurrenceCount,
  getAllFlashcardTags,
  getFlashcardAccuracyRate,
  shuffleFlashcards,
} from '../../src/domain/notebook/error-notebook-engine.js';

test('createErrorFlashcard — inicializa card com valores padrão e status pending', () => {
  const card = createErrorFlashcard({
    topicId: 't1',
    subjectId: 's1',
    statementSummary: 'O princípio da legalidade estrita admite exceção por decreto autônomo?',
    bancaTrap: 'Confundir medida provisória com decreto regulamentar',
    correctConcept: 'Não admite, salvo hipóteses taxativas do art. 84, VI da CF/88.',
    errorCategory: 'interpretacao',
    todayDate: '2026-10-27',
  });

  assert.ok(card.id.startsWith('efc_'));
  assert.equal(card.status, 'pending');
  assert.equal(card.reviewCount, 0);
  assert.equal(card.consecutiveSuccesses, 0);
  assert.equal(card.intervalDays, 1);
  assert.equal(card.easeFactor, 2.5);
  assert.equal(card.nextReviewDate, '2026-10-27');
  assert.equal(card.errorCategory, 'interpretacao');
});

test('reviewErrorFlashcard — rating again reseta intervalo para 1 dia e reduz easeFactor', () => {
  const initial = createErrorFlashcard({
    topicId: 't1',
    subjectId: 's1',
    statementSummary: 'Questão sobre juros compostos',
    correctConcept: 'M = C * (1 + i)^t',
    todayDate: '2026-10-27',
  });

  const reviewed = reviewErrorFlashcard(initial, 'again', {
    todayDate: '2026-10-27',
    nowISO: '2026-10-27T10:00:00Z',
  });

  assert.equal(reviewed.status, 'reviewing');
  assert.equal(reviewed.reviewCount, 1);
  assert.equal(reviewed.consecutiveSuccesses, 0);
  assert.equal(reviewed.intervalDays, 1);
  assert.equal(reviewed.nextReviewDate, '2026-10-28');
  assert.equal(reviewed.easeFactor, 2.3);
});

test('reviewErrorFlashcard — rating good progride intervalos e atinge mastered após 3 sucessos consecutivos', () => {
  const initial = createErrorFlashcard({
    topicId: 't1',
    subjectId: 's1',
    statementSummary: 'Conceito de ato discricionário',
    correctConcept: 'Margem de escolha da Administração nos limites da lei',
    todayDate: '2026-10-01',
  });

  // 1ª revisão: good -> intervalo 2 dias
  const rev1 = reviewErrorFlashcard(initial, 'good', { todayDate: '2026-10-01' });
  assert.equal(rev1.intervalDays, 2);
  assert.equal(rev1.consecutiveSuccesses, 1);
  assert.equal(rev1.status, 'reviewing');
  assert.equal(rev1.nextReviewDate, '2026-10-03');

  // 2ª revisão: good -> intervalo 4 dias
  const rev2 = reviewErrorFlashcard(rev1, 'good', { todayDate: '2026-10-03' });
  assert.equal(rev2.intervalDays, 4);
  assert.equal(rev2.consecutiveSuccesses, 2);
  assert.equal(rev2.status, 'reviewing');
  assert.equal(rev2.nextReviewDate, '2026-10-07');

  // 3ª revisão: good -> atinge mastered com intervalo longo inicial de 30 dias
  const rev3 = reviewErrorFlashcard(rev2, 'good', { todayDate: '2026-10-07' });
  assert.equal(rev3.intervalDays, 30);
  assert.equal(rev3.consecutiveSuccesses, 3);
  assert.equal(rev3.status, 'mastered');
  assert.equal(rev3.nextReviewDate, '2026-11-06');

  // 4ª e 5ª revisões de cartão dominado progridem para 60 e 120 dias
  const rev4 = reviewErrorFlashcard(rev3, 'good', { todayDate: '2026-11-06' });
  assert.equal(rev4.status, 'mastered');
  assert.equal(rev4.intervalDays, 60);
  const rev5 = reviewErrorFlashcard(rev4, 'easy', { todayDate: '2027-01-05' });
  assert.equal(rev5.status, 'mastered');
  assert.equal(rev5.intervalDays, 120);
});

test('getDueFlashcards e calculateFlashcardDeckStats — filtram corretamente vencidos e contabilizam status', () => {
  const c1 = createErrorFlashcard({
    topicId: 't1',
    subjectId: 's1',
    statementSummary: 'A',
    correctConcept: 'A',
    todayDate: '2026-10-27',
  });
  /** @type {import('../../src/core/types.js').ErrorFlashcard} */
  const c2 = {
    ...createErrorFlashcard({
      topicId: 't2',
      subjectId: 's1',
      statementSummary: 'B',
      correctConcept: 'B',
    }),
    status: 'reviewing',
    nextReviewDate: '2026-10-25',
  };
  /** @type {import('../../src/core/types.js').ErrorFlashcard} */
  const c3 = {
    ...createErrorFlashcard({
      topicId: 't3',
      subjectId: 's2',
      statementSummary: 'C',
      correctConcept: 'C',
    }),
    status: 'reviewing',
    nextReviewDate: '2026-11-01',
  };
  /** @type {import('../../src/core/types.js').ErrorFlashcard} */
  const c4 = {
    ...createErrorFlashcard({
      topicId: 't4',
      subjectId: 's2',
      statementSummary: 'D',
      correctConcept: 'D',
    }),
    status: 'mastered',
    nextReviewDate: '2026-10-20',
  };

  const cards = [c1, c2, c3, c4];
  const due = getDueFlashcards(cards, '2026-10-27');

  // c1 (pending), c2 (reviewing vencido) e c4 (mastered vencido em 20/10) devem estar no due; c3 é futuro (01/11)
  assert.equal(due.length, 3);
  assert.ok(due.some(c => c.id === c1.id));
  assert.ok(due.some(c => c.id === c2.id));
  assert.ok(due.some(c => c.id === c4.id));

  // Na varredura da Reta Final, inclusive cartões futuros entram na fila (exceto já revisados hoje)
  const sweepDue = getDueFlashcards(cards, '2026-10-27', { finalStretchSweep: true });
  assert.equal(sweepDue.length, 4);

  const stats = calculateFlashcardDeckStats(cards, '2026-10-27');
  assert.equal(stats.total, 4);
  assert.equal(stats.dueCount, 3);
  assert.equal(stats.pendingCount, 1);
  assert.equal(stats.reviewingCount, 2);
  assert.equal(stats.masteredCount, 1);

  // Filtro por disciplina
  const s1Cards = filterFlashcards(cards, { subjectId: 's1' });
  assert.equal(s1Cards.length, 2);

  // Filtro por busca textual
  const searchResult = filterFlashcards(cards, { query: 'B' });
  assert.equal(searchResult.length, 1);
  assert.equal(searchResult[0].statementSummary, 'B');
});

test('filterFlashcards — filtra por banca e motivo do erro', () => {
  const c1 = createErrorFlashcard({
    subjectId: 's1',
    topicId: 't1',
    statementSummary: 'Prazo recursal',
    correctConcept: '5 dias úteis',
    banca: 'Cebraspe',
    errorCategory: 'leiSeca',
  });
  const c2 = createErrorFlashcard({
    subjectId: 's1',
    topicId: 't2',
    statementSummary: 'Regra de três',
    correctConcept: 'Proporção inversa',
    banca: 'FGV',
    errorCategory: 'calculo',
  });
  assert.equal(filterFlashcards([c1, c2], { banca: 'cebraspe' }).length, 1);
  assert.equal(filterFlashcards([c1, c2], { errorCategory: 'leiSeca' })[0].id, c1.id);
  assert.equal(filterFlashcards([c1, c2], { banca: 'FGV', errorCategory: 'leiSeca' }).length, 0);
});

test('updateErrorFlashcard edita campos sem perder progresso SM-2 nem histórico de revisões', () => {
  const created = createErrorFlashcard({
    id: 'c_edit',
    subjectId: 's1',
    topicId: 't1',
    statementSummary: 'Original',
    correctConcept: 'Regra A',
    tags: ['#exceção', 'Lei Seca', 'exceção'],
    difficulty: 'hard',
    todayDate: '2026-11-01',
  });
  assert.deepEqual(created.tags, ['exceção', 'Lei Seca']);

  const reviewed = reviewErrorFlashcard(created, 'good', {
    todayDate: '2026-11-02',
    pickedOption: 'D',
  });
  const updatedList = updateErrorFlashcard([reviewed], 'c_edit', {
    statementSummary: 'Enunciado revisado',
    questionType: 'multiple_choice',
    alternatives: ['A', 'B', 'C', 'D', 'E'],
    correctOption: 'D',
    markedOption: 'C',
    tags: ['revisada'],
  });

  const updated = updatedList[0];
  assert.equal(updated.statementSummary, 'Enunciado revisado');
  assert.equal(updated.questionType, 'multiple_choice');
  assert.equal(updated.correctOption, 'D');
  assert.equal(updated.markedOption, 'C');
  assert.deepEqual(updated.tags, ['revisada']);
  assert.equal(updated.intervalDays, reviewed.intervalDays);
  assert.equal(updated.reviewCount, 1);
  assert.equal(updated.reviewHistory?.length, 1);
});

test('reviewErrorFlashcard registra reviewHistory e wasGuess força rating again', () => {
  const card = createErrorFlashcard({
    subjectId: 's1',
    topicId: 't1',
    statementSummary: 'Crase antes de pronome',
    correctConcept: 'Proibida antes de pronome pessoal.',
    questionType: 'multiple_choice',
    correctOption: 'D',
    markedOption: 'C',
    todayDate: '2026-12-01',
  });

  const revGood = reviewErrorFlashcard(card, 'good', {
    todayDate: '2026-12-02',
    pickedOption: 'D',
  });
  assert.equal(revGood.consecutiveSuccesses, 1);
  assert.equal(getFlashcardAccuracyRate(revGood), 1);

  const revGuess = reviewErrorFlashcard(revGood, 'good', {
    todayDate: '2026-12-04',
    pickedOption: 'D',
    wasGuess: true,
  });
  assert.equal(revGuess.consecutiveSuccesses, 0);
  assert.equal(revGuess.intervalDays, 1);
  assert.equal(revGuess.reviewHistory?.length, 2);
  assert.equal(revGuess.reviewHistory?.[1].rating, 'again');
  assert.equal(revGuess.reviewHistory?.[1].wasGuess, true);
  assert.equal(getFlashcardAccuracyRate(revGuess), 0.5);
});

test('recorrência, tags, ordenação, Caderno de Véspera e embaralhamento determinístico', () => {
  const c1 = createErrorFlashcard({
    id: 'c1',
    subjectId: 's1',
    topicId: 't1',
    statementSummary: 'Erro antigo difícil',
    correctConcept: 'Conceito 1',
    difficulty: 'hard',
    tags: ['exceção'],
    errorDate: '2026-11-15',
    todayDate: '2026-11-15',
  });
  const c2 = createErrorFlashcard({
    id: 'c2',
    subjectId: 's1',
    topicId: 't1',
    statementSummary: 'Erro recente fácil',
    correctConcept: 'Conceito 2',
    difficulty: 'easy',
    tags: ['básico'],
    errorDate: '2026-12-05',
    todayDate: '2026-12-05',
  });
  const c3 = createErrorFlashcard({
    id: 'c3',
    subjectId: 's2',
    topicId: 't2',
    statementSummary: 'Erro antigo fora dos 30 dias',
    correctConcept: 'Conceito 3',
    difficulty: 'hard',
    errorDate: '2026-10-01',
    todayDate: '2026-10-01',
  });

  const cards = [c1, c2, c3];
  const recMap = getTopicRecurrenceMap(cards);
  assert.equal(getCardRecurrenceCount(c1, recMap), 2);
  assert.equal(getCardRecurrenceCount(c3, recMap), 1);
  assert.deepEqual(getAllFlashcardTags(cards), ['básico', 'exceção']);

  const recurringOnly = filterFlashcards(cards, { onlyRecurring: true });
  assert.deepEqual(
    recurringOnly.map(c => c.id),
    ['c1', 'c2']
  );

  const vesp = filterFlashcards(cards, {
    ...FINAL_STRETCH_NOTEBOOK_FILTER,
    todayDate: '2026-12-08',
  });
  assert.deepEqual(
    vesp.map(c => c.id),
    ['c1']
  );

  const byTag = filterFlashcards(cards, { tag: 'exceção' });
  assert.deepEqual(
    byTag.map(c => c.id),
    ['c1']
  );

  const shuffled = shuffleFlashcards(cards, () => 0);
  assert.deepEqual(
    shuffled.map(c => c.id),
    ['c2', 'c3', 'c1']
  );
});
