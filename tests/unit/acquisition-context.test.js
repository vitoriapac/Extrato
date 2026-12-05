import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRST_TOUCH_STORAGE_KEY,
  acquisitionEventProperties,
  extractAcquisitionContext,
  resolveFirstTouchAttribution,
} from '../../src/domain/telemetry/acquisition-context.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => {
      store.set(key, String(val));
    },
  };
}

test('extractAcquisitionContext classifica origens internas, externas, UTMs e ?edital=', () => {
  const fromEdital = extractAcquisitionContext({
    search: '?edital=tjsp-escrevente&utm_source=google&utm_medium=organic',
    referrer: 'https://extratoestudos.com.br/editais/tjsp-escrevente?ignore=secret',
    currentOrigin: 'https://extratoestudos.com.br',
  });
  assert.deepEqual(fromEdital, {
    entryOrigin: 'edital_page',
    entryPath: '/editais/tjsp-escrevente',
    utmSource: 'google',
    utmMedium: 'organic',
    editalId: 'tjsp-escrevente',
  });

  const fromHub = extractAcquisitionContext({
    referrer: 'https://extratoestudos.com.br/editais/policiais',
    currentOrigin: 'https://extratoestudos.com.br',
  });
  assert.equal(fromHub.entryOrigin, 'edital_hub');
  assert.equal(fromHub.entryPath, '/editais/policiais');

  const fromGuide = extractAcquisitionContext({
    referrer: 'https://extratoestudos.com.br/guias/revisao-espacada-sm2-concursos',
    currentOrigin: 'https://extratoestudos.com.br',
  });
  assert.equal(fromGuide.entryOrigin, 'guide_page');

  const fromTool = extractAcquisitionContext({
    referrer: 'https://extratoestudos.com.br/ferramentas/nota-liquida-cebraspe',
    currentOrigin: 'https://extratoestudos.com.br',
  });
  assert.equal(fromTool.entryOrigin, 'tool_page');

  // Referrer externo guarda apenas o hostname, descartando query strings e termos de busca (zero PII).
  const fromGoogle = extractAcquisitionContext({
    referrer: 'https://www.google.com/search?q=meu+nome+completo+cpf',
    currentOrigin: 'https://extratoestudos.com.br',
  });
  assert.deepEqual(fromGoogle, {
    entryOrigin: 'external',
    referrerHost: 'www.google.com',
  });
  assert.equal(JSON.stringify(fromGoogle).includes('cpf'), false);

  // ?edital= inválido não vaza como editalId nem como entryOrigin edital_page.
  const invalidEdital = extractAcquisitionContext({
    search: '?edital=<script>',
    currentOrigin: 'https://extratoestudos.com.br',
  });
  assert.deepEqual(invalidEdital, { entryOrigin: 'direct' });
});

test('resolveFirstTouchAttribution preserva primeiro toque orgânico e serializa propriedades limpas', () => {
  const storage = createMemoryStorage();
  const initialDirect = resolveFirstTouchAttribution(storage, { entryOrigin: 'direct' });
  assert.equal(initialDirect.entryOrigin, 'direct');

  // Quando o aluno chega depois por um guia/edital, sobrescreve apenas o antigo 'direct'.
  const upgraded = resolveFirstTouchAttribution(storage, {
    entryOrigin: 'guide_page',
    entryPath: '/guias/como-montar-ciclo-de-estudos',
    utmSource: 'bing',
  });
  assert.equal(upgraded.entryOrigin, 'guide_page');
  assert.equal(upgraded.utmSource, 'bing');

  // Primeiro toque forte já gravado não é sobrescrito em sessões posteriores.
  const later = resolveFirstTouchAttribution(storage, {
    entryOrigin: 'landing',
    entryPath: '/',
    utmSource: 'outro',
  });
  assert.equal(later.entryOrigin, 'guide_page');
  assert.equal(later.utmSource, 'bing');
  assert.ok(storage.getItem(FIRST_TOUCH_STORAGE_KEY));

  assert.deepEqual(acquisitionEventProperties(later), {
    entryOrigin: 'guide_page',
    entryPath: '/guias/como-montar-ciclo-de-estudos',
    utmSource: 'bing',
  });
});
