import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHandoffBlocks,
  parseCycleHandoff,
  serializeCycleHandoff,
} from '../../src/domain/tools/cycle-handoff.js';
import { buildStudyCyclePreview } from '../../src/domain/planning/study-cycle-engine.js';

const NOW = Date.UTC(2026, 11, 6, 12);

test('parseCycleHandoff aceita o que o gerador grava e rejeita dado vencido ou inválido', () => {
  const raw = serializeCycleHandoff(60, ['Português', 'Informática'], NOW);
  assert.deepEqual(parseCycleHandoff(raw, NOW + 1000)?.sequence, ['Português', 'Informática']);

  assert.equal(parseCycleHandoff(raw, NOW + 25 * 60 * 60 * 1000), null, 'vence em 24 h');
  assert.equal(parseCycleHandoff('{não é json', NOW), null);
  assert.equal(
    parseCycleHandoff(serializeCycleHandoff(5, ['A'], NOW), NOW),
    null,
    'bloco < 15 min'
  );
  assert.equal(parseCycleHandoff(serializeCycleHandoff(60, [], NOW), NOW), null);
  assert.equal(
    parseCycleHandoff(
      JSON.stringify({ v: 1, createdAt: NOW, blockMinutes: 60, sequence: [1] }),
      NOW
    ),
    null
  );
  assert.equal(parseCycleHandoff(null, NOW), null);
});

test('buildHandoffBlocks casa nomes sem acento/caixa e marca as disciplinas novas uma vez', () => {
  const handoff = parseCycleHandoff(
    serializeCycleHandoff(
      50,
      ['lingua portuguesa', 'Informática', 'Língua Portuguesa', 'Informática'],
      NOW
    ),
    NOW
  );
  const subjects = [{ id: 's1', name: 'Língua  Portuguesa' }];
  const { blocks, newSubjectNames } = buildHandoffBlocks(handoff, subjects);

  assert.deepEqual(newSubjectNames, ['Informática']);
  assert.deepEqual(
    blocks.map(b => b.subjectId),
    ['s1', 'pending-subject:0', 's1', 'pending-subject:0']
  );
  assert.equal(blocks[0].subjectName, 'Língua  Portuguesa');
  assert.ok(blocks.every(b => b.durationMinutes === 50));

  const preview = buildStudyCyclePreview({
    mode: 'manual',
    subjects,
    customBlocks: blocks,
    activeSubjectIds: ['s1', 'pending-subject:0'],
  });
  assert.equal(preview.valid, true);
  assert.equal(preview.totalDurationMinutes, 200);
});
