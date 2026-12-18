import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { ErrorNotebookView } from '../../src/ui/views/ErrorNotebookView.js';
import { createErrorFlashcard } from '../../src/domain/notebook/error-notebook-engine.js';

test('ErrorNotebookView — renderiza métricas e mensagem de deck vazio quando não há cards cadastrados ou pendentes', () => {
  const emptyHtml = render(
    h(ErrorNotebookView, {
      flashcards: [],
      subjects: [
        { id: 's1', name: 'Direito Administrativo', topics: [{ id: 't1', name: 'Atos' }] },
      ],
      todayDate: '2026-10-27',
    })
  );

  assert.ok(emptyHtml.includes('Caderno de Erros Ativo'));
  assert.ok(emptyHtml.includes('Revisões hoje'));
  assert.ok(emptyHtml.includes('0 cards'));
  assert.ok(emptyHtml.includes('Nenhum card de erro cadastrado ainda'));

  const futureCard = createErrorFlashcard({
    topicId: 't1',
    subjectId: 's1',
    statementSummary: 'Card futuro',
    correctConcept: 'Conceito',
    todayDate: '2026-10-27',
  });
  futureCard.status = 'mastered';
  futureCard.nextReviewDate = '2026-11-01';
  const dueEmptyHtml = render(
    h(ErrorNotebookView, {
      flashcards: [futureCard],
      subjects: [
        { id: 's1', name: 'Direito Administrativo', topics: [{ id: 't1', name: 'Atos' }] },
      ],
      todayDate: '2026-10-27',
    })
  );
  assert.ok(dueEmptyHtml.includes('Nenhum cartão para revisar hoje'));
});

test('ErrorNotebookView — renderiza card ativo com enunciado e botão de revelação', () => {
  const card = createErrorFlashcard({
    topicId: 't1',
    subjectId: 's1',
    statementSummary: 'É cabível mandado de segurança contra ato de gestão comercial?',
    bancaTrap:
      'Confundir concessionária de serviço público com empresa pública em ato puramente privado.',
    correctConcept: 'Não cabe MS contra ato de mera gestão comercial (Súmula 333/STJ).',
    todayDate: '2026-10-27',
  });

  const html = render(
    h(ErrorNotebookView, {
      flashcards: [card],
      subjects: [
        {
          id: 's1',
          name: 'Direito Constitucional',
          topics: [{ id: 't1', name: 'Remédios Constitucionais' }],
        },
      ],
      todayDate: '2026-10-27',
    })
  );

  assert.ok(html.includes('É cabível mandado de segurança contra ato de gestão comercial?'));
  assert.ok(html.includes('Direito Constitucional'));
  assert.ok(html.includes('Remédios Constitucionais'));
  assert.ok(html.includes('Revelar pegadinha'));
});

test('ErrorNotebookView — renderiza alternativas clicáveis, tags e badge recorrente ×2 no deck ativo', () => {
  const baseCard = {
    topicId: 't1',
    subjectId: 's1',
    correctConcept: 'Horas determinadas exigem crase: às 14h.',
    todayDate: '2026-12-08',
  };
  const card1 = createErrorFlashcard({
    ...baseCard,
    id: 'c_mc',
    statementSummary: 'Assinale a opção correta sobre crase.',
    questionType: 'multiple_choice',
    alternatives: ['Fui à pé.', 'A pessoas.', 'À uma hora.', 'Às 14h.', 'À ela.'],
    correctOption: 'D',
    markedOption: 'C',
    difficulty: 'hard',
    tags: ['exceção'],
  });
  const card2 = createErrorFlashcard({
    ...baseCard,
    id: 'c_rec2',
    statementSummary: 'Segundo erro sobre crase.',
  });

  const html = render(
    h(ErrorNotebookView, {
      flashcards: [card1, card2],
      subjects: [{ id: 's1', name: 'Língua Portuguesa', topics: [{ id: 't1', name: 'Crase' }] }],
      todayDate: '2026-12-08',
    })
  );

  assert.ok(html.includes('Recorrente ×2'));
  assert.ok(html.includes('#exceção'));
  assert.ok(html.includes('Difícil'));
  assert.ok(html.includes('Às 14h.'));
  assert.ok(html.includes('Revelar sem responder'));
  assert.ok(html.includes('Embaralhar fila'));
});

test('ErrorNotebookView — exibe CTA "Criar primeiro card" quando não há cards cadastrados', () => {
  const html = render(
    h(ErrorNotebookView, {
      flashcards: [],
      subjects: [{ id: 's1', name: 'Português', topics: [{ id: 't1', name: 'Crase' }] }],
      todayDate: '2026-12-08',
    })
  );
  assert.ok(html.includes('Nenhum card de erro cadastrado ainda'));
  assert.ok(html.includes('Criar primeiro card'));
  assert.ok(html.includes('Raio-X'));
});

test('ErrorNotebookView — renderiza lacunas Cloze e selo Gargalo ×4 no deck sem expor resposta', () => {
  const clozeLeech = createErrorFlashcard({
    id: 'c_clz',
    subjectId: 's1',
    topicId: 't1',
    questionType: 'cloze',
    statementSummary:
      'O prazo especial será de {{c1::quarenta e dois dias úteis::prazo especial}}.',
    correctConcept: 'Fundamento específico.',
    todayDate: '2026-12-17',
  });
  clozeLeech.lapseCount = 4;
  clozeLeech.isLeech = true;

  const html = render(
    h(ErrorNotebookView, {
      flashcards: [clozeLeech],
      subjects: [{ id: 's1', name: 'Administrativo', topics: [{ id: 't1', name: 'Contratos' }] }],
      todayDate: '2026-12-17',
      onImportFlashcards: () => {},
    })
  );

  assert.ok(html.includes('[prazo especial]'));
  assert.ok(!html.includes('quarenta e dois dias úteis'));
  assert.ok(html.includes('Gargalo ×4'));
  assert.ok(html.includes('Importar'));
});
