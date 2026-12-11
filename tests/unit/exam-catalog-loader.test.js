import test from 'node:test';
import assert from 'node:assert/strict';
import { createExamCatalogLoader } from '../../src/application/exams/exam-catalog-loader.js';

function createLoaderHarness({ indexPresets, fetchImpl }) {
  const appendedScripts = [];
  const win = {};
  const doc = {
    baseURI: 'https://extratoestudos.com.br/app',
    head: {
      appendChild(script) {
        appendedScripts.push(script);
        win.StudyTrackExamCatalog = { EXAM_PRESETS: indexPresets };
        script.onload();
      },
    },
    createElement(tag) {
      return { tagName: tag.toUpperCase(), src: '', async: false, onload: null, onerror: null };
    },
  };

  const loader = createExamCatalogLoader({
    document: /** @type {any} */ (doc),
    window: /** @type {any} */ (win),
    buildVersion: 'v123',
    fetchImpl,
  });

  return { loader, appendedScripts, win };
}

test('createExamCatalogLoader: carrega índice leve e hidrata preset individual sob demanda com cache', async () => {
  const fetchCalls = [];
  const fullPreset = {
    id: 'caixa-tbn',
    name: 'Caixa — Técnico Bancário Novo',
    version: '2026-v2',
    examTags: ['caixa-tbn'],
    sources: ['caixa-2024'],
    description: 'Edital Caixa',
    subjects: [{ id: 'port', name: 'Português', topics: [{ id: 't1', name: 'Crase' }] }],
  };

  const { loader, appendedScripts } = createLoaderHarness({
    indexPresets: [
      {
        id: 'caixa-tbn',
        name: 'Caixa — Técnico Bancário Novo',
        version: '2026-v2',
        examTags: ['caixa-tbn'],
        sources: ['caixa-2024'],
        description: 'Edital Caixa',
        subjectCount: 1,
        topicCount: 1,
        subjects: [],
        _partial: true,
      },
      {
        id: 'empty-custom',
        name: 'Começar sem edital',
        version: '2026-v2',
        examTags: [],
        sources: [],
        description: 'Manual',
        subjectCount: 0,
        topicCount: 0,
        subjects: [],
        _partial: false,
      },
    ],
    fetchImpl: async url => {
      fetchCalls.push(String(url));
      return new Response(JSON.stringify(fullPreset), { status: 200 });
    },
  });

  await loader.ensureExamCatalog();
  assert.equal(appendedScripts.length, 1);
  assert.match(appendedScripts[0].src, /src\/exam-catalog\.bundle\.js\?v=v123$/);
  assert.equal(fetchCalls.length, 0);

  // Preset vazio (_partial: false) não dispara requisição de rede.
  const empty = await loader.ensureExamPreset('empty-custom');
  assert.equal(empty.id, 'empty-custom');
  assert.equal(fetchCalls.length, 0);

  // Chamadas concorrentes para o mesmo preset deduplicam em uma única requisição.
  const [first, second] = await Promise.all([
    loader.ensureExamPreset('caixa-tbn'),
    loader.ensureExamPreset('caixa-tbn'),
  ]);
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0], 'https://extratoestudos.com.br/catalog/caixa-tbn.json?v=v123');
  assert.equal(first.subjects.length, 1);
  assert.equal(first._partial, false);
  assert.equal(second, first);

  // Chamada subsequente usa cache em memória e atualiza o array EXAM_PRESETS in-place.
  await loader.ensureExamPreset('caixa-tbn');
  assert.equal(fetchCalls.length, 1);
  assert.equal(loader.EXAM_PRESETS.find(p => p.id === 'caixa-tbn').subjects.length, 1);
});

test('createExamCatalogLoader: falha HTTP permite nova tentativa limpa sem cachear erro', async () => {
  let attempt = 0;
  const { loader } = createLoaderHarness({
    indexPresets: [
      {
        id: 'prf-policial',
        name: 'PRF',
        version: '2026-v2',
        subjects: [],
        _partial: true,
      },
    ],
    fetchImpl: async () => {
      attempt++;
      if (attempt === 1) {
        return new Response('erro', { status: 500 });
      }
      return new Response(
        JSON.stringify({
          id: 'prf-policial',
          subjects: [{ id: 's1', name: 'Português', topics: [] }],
        }),
        { status: 200 }
      );
    },
  });

  await assert.rejects(
    loader.ensureExamPreset('prf-policial'),
    /Não foi possível carregar este edital/
  );

  const recovered = await loader.ensureExamPreset('prf-policial');
  assert.equal(attempt, 2);
  assert.equal(recovered.subjects.length, 1);
});
