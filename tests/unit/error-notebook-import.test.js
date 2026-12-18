import test from 'node:test';
import assert from 'node:assert/strict';
import { createErrorFlashcard } from '../../src/domain/notebook/error-notebook-engine.js';
import { parseFlashcardImportPreview } from '../../src/domain/notebook/error-notebook-import.js';

const subjects = [
  {
    id: 's1',
    name: 'Direito Administrativo',
    topics: [
      { id: 't1', name: 'Licitações e Contratos' },
      { id: 't2', name: 'Atos Administrativos' },
    ],
  },
  {
    id: 's2',
    name: 'Língua Portuguesa',
    topics: [{ id: 't3', name: 'Crase' }],
  },
];

test('parseFlashcardImportPreview importa Anki TSV preservando Cloze e tags sem mutar estado', () => {
  const existing = [
    createErrorFlashcard({
      id: 'existing_1',
      subjectId: 's1',
      topicId: 't1',
      statementSummary: 'Duplicado já existente',
      correctConcept: 'Conceito',
      todayDate: '2026-12-17',
    }),
  ];
  const snapshotBefore = structuredClone(existing);

  const rawTsv = [
    '#separator:tab',
    '#html:true',
    '#tags column:3',
    'Duplicado já existente\tConceito antigo\texistente',
    'Para compras comuns o limite é {{c1::25%}}.<br>E reformas?\tArt. 125 da <b>Lei 14.133/21</b>\tlei_seca prazo',
  ].join('\n');

  const preview = parseFlashcardImportPreview({
    rawText: rawTsv,
    subjects,
    existingCards: existing,
    maxFlashcards: 30,
    todayDate: '2026-12-17',
  });

  assert.equal(preview.detectedFormat, 'anki_tsv');
  assert.equal(preview.duplicateCount, 1);
  assert.equal(preview.importableItems.length, 1);
  assert.equal(preview.importableItems[0].questionType, 'cloze');
  assert.equal(
    preview.importableItems[0].clozeText,
    'Para compras comuns o limite é {{c1::25%}}.\nE reformas?'
  );
  assert.equal(preview.importableItems[0].correctConcept, 'Art. 125 da Lei 14.133/21');
  assert.deepEqual(preview.importableItems[0].tags, ['lei_seca', 'prazo']);
  assert.deepEqual(existing, snapshotBefore);
});

test('parseFlashcardImportPreview importa CSV (;) com match sem acento e respeita limite de vagas', () => {
  const rawCsv = [
    'Disciplina;Tópico;Enunciado;Fundamento correto;Banca;Tags',
    'lingua portuguesa;crase;"Crase antes de ""hora"" determinada";Exige artigo + preposição.;FGV;"crase, horario"',
    'Direito Administrativo;Licitacoes;"Prazo recursal na dispensa";Art. 165 da Lei 14.133/21.;Cebraspe;prazo',
  ].join('\n');

  const preview = parseFlashcardImportPreview({
    rawText: rawCsv,
    subjects,
    existingCards: Array.from({ length: 29 }, (_, idx) =>
      createErrorFlashcard({
        id: `e_${idx}`,
        subjectId: 's1',
        topicId: 't1',
        statementSummary: `Card ${idx}`,
        correctConcept: 'Conceito',
      })
    ),
    maxFlashcards: 30,
    todayDate: '2026-12-17',
  });

  assert.equal(preview.detectedFormat, 'csv');
  assert.equal(preview.availableSlots, 1);
  assert.equal(preview.validItems.length, 2);
  assert.equal(preview.importableItems.length, 1);
  assert.equal(preview.overflowCount, 1);
  assert.equal(preview.importableItems[0].subjectId, 's2');
  assert.equal(preview.importableItems[0].topicId, 't3');
  assert.equal(preview.importableItems[0].banca, 'FGV');
});

test('parseFlashcardImportPreview detecta e importa tabela Markdown do Notion', () => {
  const rawMd = [
    '| Disciplina | Tópico | Enunciado | Fundamento |',
    '| --- | --- | --- | --- |',
    '| Direito Administrativo | Atos | Atributo da autoexecutoriedade | Permite executar sem ordem judicial prévia |',
  ].join('\n');

  const preview = parseFlashcardImportPreview({
    rawText: rawMd,
    subjects,
    existingCards: [],
    todayDate: '2026-12-17',
  });

  assert.equal(preview.detectedFormat, 'markdown');
  assert.equal(preview.importableItems.length, 1);
  assert.equal(preview.importableItems[0].subjectId, 's1');
  assert.equal(preview.importableItems[0].topicId, 't2');
});
