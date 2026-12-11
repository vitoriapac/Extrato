import test from 'node:test';
import assert from 'node:assert/strict';
import { createDataRevision, createTabFreshness } from '../../src/bootstrap/render-freshness.js';
import { performanceScopeSections } from '../../src/bootstrap/render-sections-config.js';

test('aba desenhada continua valendo até os dados mudarem ou alguém invalidar', () => {
  let data = 'a';
  const tabs = createTabFreshness(createDataRevision(() => data));
  assert.equal(tabs.isFresh('hoje'), false);
  tabs.mark('hoje');
  assert.equal(tabs.isFresh('hoje'), true);
  assert.equal(tabs.isFresh('agenda'), false);
  data = 'b';
  assert.equal(tabs.isFresh('hoje'), false);
  tabs.mark('hoje');
  tabs.invalidate();
  assert.equal(tabs.isFresh('hoje'), false);
});

test('Desempenho desenha só os blocos da subaba aberta', () => {
  assert.deepEqual([...performanceScopeSections('questions')], ['desempenho']);
  assert.ok(performanceScopeSections('diagnosis').has('central de diagnóstico'));
  assert.ok(!performanceScopeSections('overview').has('central de diagnóstico'));
});
