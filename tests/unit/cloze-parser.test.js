import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractClozeTokens,
  hasClozeTokens,
  parseClozeSegments,
  stripClozeToPlainText,
  wrapSelectionWithCloze,
} from '../../src/domain/notebook/cloze-parser.js';

test('extractClozeTokens e hasClozeTokens reconhecem sintaxe Anki e simplificada com dica', () => {
  const text = 'Compras comuns limitam-se a {{c1::25%}} e reformas a {{50%::teto legal}}.';
  assert.equal(hasClozeTokens(text), true);
  assert.equal(hasClozeTokens('Texto comum sem lacuna.'), false);

  const tokens = extractClozeTokens(text);
  assert.equal(tokens.length, 2);
  assert.deepEqual(tokens[0], {
    index: 0,
    group: 1,
    answer: '25%',
    hint: null,
    raw: '{{c1::25%}}',
  });
  assert.deepEqual(tokens[1], {
    index: 1,
    group: 1,
    answer: '50%',
    hint: 'teto legal',
    raw: '{{50%::teto legal}}',
  });
});

test('parseClozeSegments preserva ordem exata e stripClozeToPlainText alterna masked e revealed', () => {
  const text = 'Prazo recursal: {{c1::15 dias úteis::CPC}} salvo Fazenda ({{c2::dobro}}).';
  const segments = parseClozeSegments(text);
  assert.equal(segments.length, 5);
  assert.equal(segments[0].kind, 'text');
  assert.equal(segments[1].kind, 'blank');
  assert.equal(segments[1].hint, 'CPC');
  assert.equal(segments[3].kind, 'blank');
  assert.equal(segments[3].answer, 'dobro');

  assert.equal(
    stripClozeToPlainText(text, 'masked'),
    'Prazo recursal: [CPC] salvo Fazenda ([...]).'
  );
  assert.equal(
    stripClozeToPlainText(text, 'revealed'),
    'Prazo recursal: 15 dias úteis salvo Fazenda (dobro).'
  );
});

test('wrapSelectionWithCloze incrementa número cN automaticamente e posiciona cursor', () => {
  const r1 = wrapSelectionWithCloze('O prazo é de 15 dias úteis.', 13, 20);
  assert.equal(r1.nextText, 'O prazo é de {{c1::15 dias}} úteis.');

  const start2 = r1.nextText.indexOf('úteis');
  const r2 = wrapSelectionWithCloze(r1.nextText, start2, start2 + 'úteis'.length);
  assert.equal(r2.nextText, 'O prazo é de {{c1::15 dias}} {{c2::úteis}}.');

  const rEmpty = wrapSelectionWithCloze('Art. 37, ', 9, 9);
  assert.equal(rEmpty.nextText, 'Art. 37, {{c1::}}');
  assert.equal(rEmpty.cursorPos, 15);
});
