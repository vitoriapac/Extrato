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

test('ciclo por link: ida e volta preserva ordem, minutos e acentos; blocos desligados ficam fora', async () => {
  const { encodeSharedCycle, parseSharedCycle, buildHandoffBlocks } =
    await import('../../src/domain/tools/cycle-handoff.js');
  const encoded = encodeSharedCycle([
    { subjectName: 'Português', durationMinutes: 60, order: 2, enabled: true },
    { subjectName: 'Direito Constitucional', durationMinutes: 45, order: 1 },
    { subjectName: 'Informática', durationMinutes: 30, order: 3, enabled: false },
  ]);
  assert.match(encoded, /^[A-Za-z0-9_-]+$/);
  const handoff = parseSharedCycle(encoded, 1_000);
  assert.deepEqual(handoff.sequence, ['Direito Constitucional', 'Português']);
  assert.deepEqual(handoff.minutes, [45, 60]);
  assert.equal(handoff.origin, 'link');
  const { blocks, newSubjectNames } = buildHandoffBlocks(handoff, [
    { id: 's1', name: 'portugues' },
  ]);
  assert.deepEqual(
    blocks.map(b => [b.subjectId, b.durationMinutes]),
    [
      ['pending-subject:0', 45],
      ['s1', 60],
    ]
  );
  assert.deepEqual(newSubjectNames, ['Direito Constitucional']);
});

test('ciclo por link: rejeita link alterado, minutos fora da faixa e ciclo vazio', async () => {
  const { encodeSharedCycle, parseSharedCycle } =
    await import('../../src/domain/tools/cycle-handoff.js');
  const enc = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  assert.equal(parseSharedCycle('%%%', 0), null);
  assert.equal(parseSharedCycle(enc({ v: 1, s: ['A'], d: [5] }), 0), null);
  assert.equal(parseSharedCycle(enc({ v: 1, s: ['A', 'B'], d: [30] }), 0), null);
  assert.equal(parseSharedCycle(enc({ v: 2, s: ['A'], d: [30] }), 0), null);
  assert.equal(parseSharedCycle(null, 0), null);
  assert.equal(encodeSharedCycle([]), null);
});
