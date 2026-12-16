import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReviewSchedule,
  countDueReviews,
} from '../../src/application/notifications/daily-review-reminder.js';
import {
  buildDailyReviewsEmail,
  dueReviewsUpTo,
} from '../../supabase/functions/_shared/weekly-digest.ts';
import { UNSUBSCRIBE_LISTS } from '../../supabase/functions/_shared/unsubscribe.ts';

const state = {
  reviewAgenda: [
    { scheduledDate: '2026-12-10' },
    { scheduledDate: '2026-12-16' },
    { scheduledDate: '2026-12-16', completedAt: '2026-12-16T10:00:00Z' },
    { scheduledDate: '2026-12-20' },
    { scheduledDate: '2027-02-01' },
  ],
  errorFlashcards: [
    { nextReviewDate: '2026-12-15', status: 'reviewing' },
    { nextReviewDate: '2027-03-01', status: 'mastered' },
    { nextReviewDate: '2026-12-31', status: 'reviewing' },
    { nextReviewDate: '2026-12-25', status: 'pending' },
  ],
};

test('agenda do lembrete: atrasadas e cartões novos entram em hoje, feitas ficam fora, nada além de 15 dias', () => {
  assert.deepEqual(buildReviewSchedule(state, '2026-12-16'), {
    '2026-12-16': 4,
    '2026-12-20': 1,
    '2026-12-31': 1,
  });
  // Mesmo critério de getDueFlashcards: cartão novo vence hoje, dominado só na data longa.
  assert.equal(countDueReviews(state, '2026-12-16'), 4);
  assert.deepEqual(buildReviewSchedule(null, '2026-12-16'), {});
});

test('servidor soma as revisões vencidas até hoje e ignora chaves inválidas', () => {
  const schedule = { '2026-12-16': 3, '2026-12-17': 2, '2026-12-20': 1, lixo: 9, '2026-12-15': -4 };
  assert.equal(dueReviewsUpTo(schedule, '2026-12-16'), 3);
  // Sem abrir o app, o que venceu ontem continua pendente.
  assert.equal(dueReviewsUpTo(schedule, '2026-12-17'), 5);
  assert.equal(dueReviewsUpTo(null, '2026-12-17'), 0);
});

test('e-mail diário: assunto com a contagem, rodapé próprio e lista de descadastro', () => {
  const one = buildDailyReviewsEmail('Ana', 1);
  assert.equal(one.subject, 'Hoje: 1 revisão');
  const many = buildDailyReviewsEmail(
    null,
    7,
    'https://extratoestudos.com.br/descadastrar.html?l=reviews'
  );
  assert.equal(many.subject, 'Hoje: 7 revisões');
  assert.match(many.text, /Lembrete diário de revisões/);
  assert.match(many.text, /Descadastrar: https:/);
  assert.match(many.html, /Lembrete diário de revisões/);
  assert.ok(UNSUBSCRIBE_LISTS.has('reviews'));
});
