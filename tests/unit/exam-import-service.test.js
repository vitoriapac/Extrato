import test from 'node:test';
import assert from 'node:assert/strict';
import {
  previewExamStructureImport,
  createExamImportService,
} from '../../src/application/subjects/exam-import-service.js';
import {
  createExamImportState,
  syncExamImportSelection,
} from '../../src/features/exam-import/exam-import-state.js';
import {
  toggleExamTopic,
  selectExamTopics,
} from '../../src/features/exam-import/exam-import-actions.js';
import { createSubjectService } from '../../src/application/subjects/subject-service.js';
import { createSubjectsRepository } from '../../src/repositories/subjects-repository.js';
import {
  EXAM_CATALOG,
  CATALOG_VERSION,
  validateExamCatalog,
} from '../../src/domain/exams/exam-catalog.js';
import { EXAM_PRESETS, getExamPreset } from '../../src/domain/exams/exam-presets.js';
const preset = {
  id: 'p',
  subjects: [
    {
      id: 's1',
      name: 'Matemática',
      topics: [
        { id: 't1', name: 'Porcentagem' },
        { id: 't2', name: 'Juros' },
      ],
    },
  ],
};

test('seleção começa vazia e um tópico isolado inclui somente sua disciplina na prévia', () => {
  const state = createExamImportState(preset);
  assert.equal(state.topicIds.size, 0);
  assert.equal(state.subjectIds.size, 0);
  toggleExamTopic(state, 's1:t1', true, preset);
  const preview = previewExamStructureImport({
    preset,
    selectedSubjectIds: state.subjectIds,
    selectedTopicIds: state.topicIds,
  });
  assert.equal(preview.addedSubjects, 1);
  assert.equal(preview.addedTopics, 1);
  toggleExamTopic(state, 's1:t1', false, preset);
  assert.equal(state.subjectIds.size, 0);
  selectExamTopics(state, preset, () => true);
  assert.equal(state.topicIds.size, 2);
  syncExamImportSelection(state, preset);
  assert.equal(state.topicIds.size, 0);
});
function fixture(subjects = []) {
  const state = { subjects },
    repository = createSubjectsRepository({ getState: () => state });
  let id = 0;
  const subjectService = createSubjectService({
    repository,
    clock: { nowISO: () => '2026-09-07T12:00:00Z' },
    idGenerator: type => `${type}-${++id}`,
  });
  return {
    state,
    service: createExamImportService({ subjectService, getSubjects: () => state.subjects }),
  };
}
test('preview compara nomes ignorando acentos, caixa e espaços', () => {
  const result = previewExamStructureImport({
    preset,
    subjects: [{ id: 'old', name: ' matematica ', topics: [{ id: 'x', name: 'PORCENTÁGEM' }] }],
  });
  assert.deepEqual(
    [result.addedSubjects, result.existingSubjects, result.addedTopics, result.existingTopics],
    [0, 1, 1, 1]
  );
});
test('merge preserva ids e não duplica em importações repetidas', () => {
  const { state, service } = fixture([{ id: 'old', name: 'Matemática', topics: [] }]);
  let result = service.importExamStructure({ preset });
  assert.equal(result.addedTopics, 2);
  assert.equal(state.subjects[0].id, 'old');
  service.importExamStructure({ preset });
  assert.equal(state.subjects.length, 1);
  assert.equal(state.subjects[0].topics.length, 2);
});
test('seleção parcial importa somente os tópicos escolhidos', () => {
  const { state, service } = fixture();
  service.importExamStructure({
    preset,
    selectedSubjectIds: new Set(['s1']),
    selectedTopicIds: new Set(['s1:t2']),
  });
  assert.deepEqual(
    state.subjects[0].topics.map(item => item.name),
    ['Juros']
  );
});
test('catálogo grande permanece rápido e idempotente', () => {
  const large = {
    subjects: Array.from({ length: 10 }, (_, s) => ({
      id: `s${s}`,
      name: `Disciplina ${s}`,
      topics: Array.from({ length: 25 }, (_, t) => ({ id: `t${t}`, name: `Tópico ${t}` })),
    })),
  };
  const { state, service } = fixture(),
    started = performance.now();
  service.importExamStructure({ preset: large });
  service.importExamStructure({ preset: large });
  assert.equal(state.subjects.length, 10);
  assert.equal(
    state.subjects.reduce((sum, item) => sum + item.topics.length, 0),
    250
  );
  assert.ok(performance.now() - started < 1000);
});
test('catálogo mestre contém 281 disciplinas e 15740 tópicos enriquecidos', () => {
  const validation = validateExamCatalog();
  assert.equal(CATALOG_VERSION, '2.2.0');
  assert.equal(validation.valid, true, validation.errors.join('\n'));
  assert.equal(validation.subjects, 281);
  assert.equal(validation.topics, 15740);
  assert.ok(getExamPreset('caixa-tbn-ti'));
  assert.equal(EXAM_PRESETS.length, 228);
  const combined = getExamPreset('bb-caixa'),
    pix = combined.subjects.flatMap(item => item.topics).filter(item => item.name === 'PIX');
  assert.equal(pix.length, 1);
  assert.deepEqual(pix[0].institutions.sort(), ['bb', 'caixa']);
});
test('preview distingue atualização de metadados e reimportação sincronizada', () => {
  const source = {
      version: '2.2.0',
      sources: ['bb-escriturario-2023'],
      subjects: [
        {
          id: 's1',
          catalogId: 's1',
          name: 'Matemática',
          examMetrics: { exam: { expectedQuestions: 5 } },
          topics: [
            {
              id: 't1',
              catalogId: 't1',
              name: 'Porcentagem',
              examTags: ['bb-escriturario'],
              institutions: ['bb'],
              examMetrics: { exam: { examImportanceEstimate: 0.4 } },
            },
          ],
        },
      ],
    },
    existing = [
      {
        id: 'local-s',
        name: 'Matemática',
        topics: [{ id: 'local-t', name: 'Porcentagem', difficulty: 'Difícil' }],
      },
    ],
    { state, service } = fixture(existing);
  const preview = service.preview({ preset: source });
  assert.equal(preview.metadataUpdates, 2);
  assert.equal(preview.addedTopics, 0);
  service.importExamStructure({ preset: source });
  assert.equal(service.preview({ preset: source }).metadataUpdates, 0);
  assert.equal(state.subjects[0].topics[0].difficulty, 'Difícil');
  assert.equal(state.subjects[0].topics[0].examImportanceEstimates.exam, 0.4);
});
test('merge usa alias e acrescenta metadados sem substituir identidade ou histórico', () => {
  const source = {
      subjects: [
        {
          id: 'informatica-tic',
          catalogId: 'informatica-tic',
          name: 'Informática e TIC',
          aliases: ['Informática'],
          topics: [
            {
              id: 'interpretacao',
              catalogId: 'interpretacao',
              name: 'Compreensão e interpretação de textos',
              aliases: ['Interpretação de textos'],
              examTags: ['bb-escriturario'],
              institutions: ['bb'],
              sourceRefs: ['bb-2023'],
            },
          ],
        },
      ],
    },
    existing = [
      {
        id: 'subject-local',
        name: 'Informática',
        topics: [
          {
            id: 'topic-local',
            name: 'Interpretação de textos',
            status: 'Concluído',
            completionCount: 3,
          },
        ],
      },
    ],
    { state, service } = fixture(existing);
  const result = service.importExamStructure({ preset: source });
  assert.equal(result.addedSubjects, 0);
  assert.equal(result.addedTopics, 0);
  assert.equal(state.subjects[0].id, 'subject-local');
  assert.equal(state.subjects[0].topics[0].id, 'topic-local');
  assert.equal(state.subjects[0].topics[0].completionCount, 3);
  assert.equal(state.subjects[0].topics[0].catalogId, 'interpretacao');
  assert.deepEqual(state.subjects[0].topics[0].examTags, ['bb-escriturario']);
});
