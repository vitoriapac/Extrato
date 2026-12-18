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

test('reviewErrorFlashcard — rating good progride em 4 passos (2 → 5 → 12 → 30 → 60 → 120 dias)', () => {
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

  // 2ª revisão: good -> intervalo 5 dias
  const rev2 = reviewErrorFlashcard(rev1, 'good', { todayDate: '2026-10-03' });
  assert.equal(rev2.intervalDays, 5);
  assert.equal(rev2.consecutiveSuccesses, 2);
  assert.equal(rev2.status, 'reviewing');
  assert.equal(rev2.nextReviewDate, '2026-10-08');

  // 3ª revisão: good -> intervalo 12 dias (ainda em fixação)
  const rev3 = reviewErrorFlashcard(rev2, 'good', { todayDate: '2026-10-08' });
  assert.equal(rev3.intervalDays, 12);
  assert.equal(rev3.consecutiveSuccesses, 3);
  assert.equal(rev3.status, 'reviewing');
  assert.equal(rev3.nextReviewDate, '2026-10-20');

  // 4ª revisão: good -> atinge mastered com intervalo longo inicial de 30 dias
  const rev4 = reviewErrorFlashcard(rev3, 'good', { todayDate: '2026-10-20' });
  assert.equal(rev4.intervalDays, 30);
  assert.equal(rev4.consecutiveSuccesses, 4);
  assert.equal(rev4.status, 'mastered');
  assert.equal(rev4.nextReviewDate, '2026-11-19');

  // 5ª e 6ª revisões de cartão dominado progridem para 60 e 120 dias
  const rev5 = reviewErrorFlashcard(rev4, 'good', { todayDate: '2026-11-19' });
  assert.equal(rev5.status, 'mastered');
  assert.equal(rev5.intervalDays, 60);
  const rev6 = reviewErrorFlashcard(rev5, 'easy', { todayDate: '2027-01-18' });
  assert.equal(rev6.status, 'mastered');
  assert.equal(rev6.intervalDays, 120);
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

test('findAllAwaitingFlashcardDrafts rastreia múltiplos erros por bateria, simulados e itens dispensados', async () => {
  const { findAllAwaitingFlashcardDrafts } =
    await import('../../src/domain/notebook/error-notebook-engine.js');
  const questions = [
    {
      id: 'q_multi',
      date: '2026-12-10',
      subjectId: 's1',
      topicId: 't1',
      resolved: 20,
      correct: 14, // 6 erros
      banca: 'FGV',
      errorBreakdown: { letraLei: 4, pegadinha: 2 },
    },
    {
      id: 'q_dismissed',
      date: '2026-12-09',
      subjectId: 's1',
      topicId: 't1',
      resolved: 10,
      correct: 8,
    },
  ];
  const simulados = [
    {
      id: 'sim_1',
      nome: 'Simulado Nacional',
      date: '2026-12-11',
      correct: 15,
      total: 20,
      breakdown: [
        { id: 'b1', subjectId: 's1', correct: 7, total: 10 }, // 3 erros
        { id: 'b2', subjectId: 's2', correct: 10, total: 10 }, // 0 erros
      ],
    },
  ];
  const cards = [
    createErrorFlashcard({
      id: 'c_q1',
      subjectId: 's1',
      topicId: 't1',
      questionId: 'q_multi',
      statementSummary: 'Erro 1 da bateria',
      correctConcept: 'Conceito 1',
      todayDate: '2026-12-10',
    }),
    createErrorFlashcard({
      id: 'c_sim1',
      subjectId: 's1',
      topicId: 't1',
      simulationId: 'sim_1',
      statementSummary: 'Erro 1 do simulado',
      correctConcept: 'Conceito S1',
      todayDate: '2026-12-11',
    }),
  ];

  const drafts = findAllAwaitingFlashcardDrafts({
    questions,
    simulations: simulados,
    cards,
    dismissedDraftIds: ['q:q_dismissed'],
    defaultBanca: 'Cebraspe',
  });

  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].sourceType, 'simulation');
  assert.equal(drafts[0].simulationId, 'sim_1');
  assert.equal(drafts[0].remainingCount, 2);
  assert.equal(drafts[0].banca, 'Cebraspe');

  assert.equal(drafts[1].sourceType, 'question');
  assert.equal(drafts[1].questionId, 'q_multi');
  assert.equal(drafts[1].remainingCount, 5);
  assert.equal(drafts[1].banca, 'FGV');
});

test('SRS 2.0: detector de leech (4 recaídas), suspensão/reativação e exclusão das filas', async () => {
  const { suspendErrorFlashcard, resumeErrorFlashcard, selectWarmupFlashcards } =
    await import('../../src/domain/notebook/error-notebook-engine.js');

  let card = createErrorFlashcard({
    id: 'c_leech',
    subjectId: 's1',
    topicId: 't1',
    questionType: 'cloze',
    statementSummary: 'Prazo da licitação: {{c1::8 dias úteis}}.',
    correctConcept: 'Art. 55 da Lei 14.133/21.',
    todayDate: '2026-12-01',
  });
  assert.equal(card.questionType, 'cloze');
  assert.equal(card.clozeText, 'Prazo da licitação: {{c1::8 dias úteis}}.');

  // 1ª revisão errada não conta como recaída pós-revisão
  card = reviewErrorFlashcard(card, 'again', { todayDate: '2026-12-01' });
  assert.equal(card.lapseCount, 0);
  assert.equal(card.isLeech, false);

  // 4 recaídas subsequentes disparam isLeech
  for (let i = 2; i <= 5; i++) {
    card = reviewErrorFlashcard(card, 'again', { todayDate: `2026-12-0${i}` });
  }
  assert.equal(card.lapseCount, 4);
  assert.equal(card.isLeech, true);

  // Filtro onlyLeeches encontra o card
  assert.equal(filterFlashcards([card], { onlyLeeches: true }).length, 1);

  // Suspensão tira de due, warmup, stats de revisão e Reta Final, mas preserva no catálogo
  const [suspended] = suspendErrorFlashcard([card], 'c_leech', '2026-12-10');
  assert.equal(suspended.status, 'suspended');
  assert.equal(suspended.suspendedAt, '2026-12-10');
  assert.equal(getDueFlashcards([suspended], '2026-12-10').length, 0);
  assert.equal(selectWarmupFlashcards([suspended], { subjectId: 's1' }).length, 0);

  const stats = calculateFlashcardDeckStats([suspended], '2026-12-10');
  assert.equal(stats.total, 1);
  assert.equal(stats.suspendedCount, 1);
  assert.equal(stats.reviewingCount, 0);
  assert.equal(stats.leechCount, 0);

  const [resumed] = resumeErrorFlashcard([suspended], 'c_leech', '2026-12-15');
  assert.equal(resumed.status, 'reviewing');
  assert.equal(resumed.suspendedAt, null);
  assert.equal(resumed.nextReviewDate, '2026-12-15');
});
