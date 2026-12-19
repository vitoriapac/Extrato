import test from 'node:test';
import assert from 'node:assert/strict';
import { shortTopicName } from '../../src/core/short-topic-name.js';

test('shortTopicName corta no 1º ":" ou ";" e limita o tamanho', () => {
  assert.equal(
    shortTopicName(
      'Benefícios decorrentes de legislações especiais: Pensão especial – Síndrome de Talidomida'
    ),
    'Benefícios decorrentes de legislações especiais'
  );
  assert.equal(shortTopicName('Seguridade Social: Origem; Conceituação'), 'Seguridade Social');
  // Trecho curto demais antes do ":" não basta: mantém o nome (até o limite).
  assert.equal(shortTopicName('Lei: 8.213/1991'), 'Lei: 8.213/1991');
  assert.equal(shortTopicName('a'.repeat(80), 10), 'aaaaaaaaa…');
  assert.equal(shortTopicName(null), '');
});
