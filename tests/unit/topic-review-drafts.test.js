import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTopicReviewDrafts } from '../../src/domain/reviews.ts';

test('concluir o tópico agenda as revisões espaçadas sem repetir as que já existem', () => {
  const topic = { id: 't1', subjectId: 's1', difficulty: /** @type {const} */ ('Médio') };
  const drafts = buildTopicReviewDrafts(topic, '2026-12-18', [
    { topicId: 't1', tipo: 'Revisão 24h' },
  ]);
  assert.deepEqual(
    drafts.map(d => [d.tipo, d.date]),
    [
      ['Revisão 7 dias', '2026-12-25'],
      ['Revisão 30 dias', '2027-01-17'],
      ['Revisão 60 dias', '2027-02-16'],
      ['Revisão 90 dias', '2027-03-18'],
    ]
  );
  assert.ok(
    drafts.every(d => d.topicId === 't1' && d.subjectId === 's1' && d.status === 'Não iniciado')
  );
  // Tópico difícil começa com intervalos mais curtos: 1 e 3 dias.
  const hard = buildTopicReviewDrafts({ id: 't2', difficulty: 'Difícil' }, '2026-12-18', []);
  assert.deepEqual(
    hard.slice(0, 2).map(d => d.date),
    ['2026-12-19', '2026-12-21']
  );
});

test('todo tipo de revisão que o app gera passa na validação do estado salvo', async () => {
  const { AGENDA_INTERVALS, DIFFICULTY_INTERVALS, PRE_EXAM_GENERAL_REVIEW_TYPE } =
    await import('../../src/domain/reviews.ts');
  const { TIPO_AGENDA_OPTIONS } = await import('../../src/state/schema.ts');
  const generated = [...AGENDA_INTERVALS, ...Object.values(DIFFICULTY_INTERVALS).flat()].map(
    interval => interval.tipo
  );
  // Um tipo fora da lista fazia o estado ser recusado ao recarregar (e o app voltava a um backup antigo).
  for (const tipo of [...generated, PRE_EXAM_GENERAL_REVIEW_TYPE])
    assert.ok(TIPO_AGENDA_OPTIONS.includes(tipo), tipo);
});
