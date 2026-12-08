import test from 'node:test';
import assert from 'node:assert/strict';
import { createErrorFlashcard } from '../../src/domain/notebook/error-notebook-engine.js';
import {
  buildErrorNotebookPrintModel,
  exportFlashcardsToCsv,
  exportFlashcardsToMarkdown,
} from '../../src/domain/notebook/error-notebook-export.js';

const resolvers = {
  resolveSubjectName: id => (id === 's1' ? 'Direito Constitucional' : 'Língua Portuguesa'),
  resolveTopicName: (_sid, tid) => (tid === 't1' ? 'Direitos Fundamentais' : 'Crase'),
  resolveCategoryLabel: key => (key === 'pegadinha' ? 'Pegadinha da banca' : 'Esquecimento'),
};

function makeSampleCards() {
  return [
    createErrorFlashcard({
      id: 'c1',
      subjectId: 's1',
      topicId: 't1',
      statementSummary: 'Questão com "aspas"; ponto e vírgula e\nquebra de linha.',
      bancaTrap: 'Troca de "durante o dia" por "durante a noite".',
      correctConcept: 'Por determinação judicial, somente durante o dia (CF, art. 5º, XI).',
      errorCategory: 'pegadinha',
      banca: 'Cebraspe',
      reference: 'CF art. 5º, XI',
      questionType: 'true_false',
      correctOption: 'E',
      markedOption: 'C',
      difficulty: 'hard',
      tags: ['lei seca', 'art. 5º'],
      errorDate: '2026-12-02',
      todayDate: '2026-12-02',
    }),
    createErrorFlashcard({
      id: 'c2',
      subjectId: 's1',
      topicId: 't1',
      statementSummary: 'Segunda questão no mesmo tópico recorrente.',
      correctConcept: 'Regra consolidada do STF.',
      errorCategory: 'esqueci',
      questionType: 'multiple_choice',
      alternatives: ['A1', 'B2', 'C3', 'D4', 'E5'],
      correctOption: 'B',
      markedOption: 'A',
      difficulty: 'medium',
      tags: ['stf'],
      errorDate: '2026-12-03',
      todayDate: '2026-12-03',
    }),
  ];
}

test('exportFlashcardsToCsv gera BOM UTF-8, separador ; e escapa aspas/quebras', () => {
  const csv = exportFlashcardsToCsv(makeSampleCards(), resolvers);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"Data";"Disciplina";"Tópico";"Recorrente"'));
  assert.ok(csv.includes('"×2"'));
  assert.ok(csv.includes('"Questão com ""aspas""; ponto e vírgula e\nquebra de linha."'));
  assert.ok(csv.includes('"Certo | Errado";"Errado";"Certo"'));
  assert.ok(csv.includes('"A) A1 | B) B2 | C) C3 | D) D4 | E) E5"'));
});

test('exportFlashcardsToMarkdown agrupa por disciplina e destaca recorrentes e gabarito', () => {
  const md = exportFlashcardsToMarkdown(makeSampleCards(), resolvers, {
    title: 'Caderno de Véspera',
    filterSummary: 'Difícil · últimos 30 dias',
    generatedDate: '2026-12-08',
  });
  assert.ok(md.startsWith('# Caderno de Véspera'));
  assert.ok(md.includes('2 erros · Difícil · últimos 30 dias · gerado em 08/12/2026'));
  assert.ok(md.includes('## Direito Constitucional'));
  assert.ok(md.includes('### Direitos Fundamentais (Difícil, 02/12/2026) · recorrente ×2'));
  assert.ok(md.includes('- **Meu erro / armadilha:** marquei Certo.'));
  assert.ok(md.includes('- **Regra correta:** gabarito Errado.'));
  assert.ok(md.includes('#lei seca #art. 5º'));
  assert.ok(md.includes('- A) A1'));
});

test('buildErrorNotebookPrintModel estrutura grupos e itens para folha A4 declarativa', () => {
  const model = buildErrorNotebookPrintModel(makeSampleCards(), resolvers, {
    title: 'Caderno de Véspera',
    filterSummary: 'Difícil',
    generatedDate: '2026-12-08',
  });
  assert.equal(model.totalCount, 2);
  assert.equal(model.generatedAtLabel, '08/12/2026');
  assert.equal(model.groups.length, 1);
  assert.equal(model.groups[0].subjectName, 'Direito Constitucional');
  assert.equal(model.groups[0].items[0].recurrenceCount, 2);
  assert.equal(model.groups[0].items[1].alternatives.length, 5);
});
