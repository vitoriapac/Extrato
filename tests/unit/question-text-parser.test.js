import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePastedQuestionText } from '../../src/domain/notebook/question-text-parser.js';

test('parsePastedQuestionText estrutura questão múltipla escolha A–E no padrão TEC/Qconcursos', () => {
  const sample = `Q1982341 · Direito Administrativo · FGV - 2025 - TCU
Em contratos administrativos regidos pela Lei 14.133/21, qual é o limite quantitativo para acréscimos em compras de bens comuns?
A) Até 10% do valor inicial atualizado.
B) Até 25% do valor inicial atualizado.
C) Até 50% para qualquer objeto.
D) Até 30% por acordo bilateral.
E) Não há limite legal previsto.
Gabarito: B`;

  const parsed = parsePastedQuestionText(sample);
  assert.equal(parsed.wasStructured, true);
  assert.equal(parsed.questionType, 'multiple_choice');
  assert.equal(parsed.banca, 'FGV');
  assert.equal(parsed.correctOption, 'B');
  assert.ok(parsed.reference?.includes('Q1982341'));
  assert.ok(parsed.reference?.includes('Lei 14.133/21'));
  assert.ok(parsed.statementSummary.startsWith('Em contratos administrativos'));
  assert.equal(parsed.alternatives.length, 5);
  assert.equal(parsed.alternatives[1], 'Até 25% do valor inicial atualizado.');
  assert.equal(parsed.alternatives[4], 'Não há limite legal previsto.');
});

test('parsePastedQuestionText reconhece Cebraspe Certo/Errado, gabarito e CF/Súmula', () => {
  const sample = `(CESPE / CEBRASPE - 2024 - PF)
Julgue o item a seguir à luz da CF art. 5º e da Súmula 473 STF.
A administração pode anular seus próprios atos quando eivados de vícios que os tornam ilegais.
( ) Certo ( ) Errado
Gabarito: Certo`;

  const parsed = parsePastedQuestionText(sample);
  assert.equal(parsed.wasStructured, true);
  assert.equal(parsed.questionType, 'true_false');
  assert.equal(parsed.banca, 'Cebraspe');
  assert.equal(parsed.correctOption, 'C');
  assert.ok(parsed.reference?.includes('CF art. 5º'));
  assert.ok(parsed.reference?.includes('Súmula 473 STF'));
  assert.ok(!parsed.statementSummary.includes('( ) Certo'));
  assert.ok(!parsed.statementSummary.includes('Gabarito:'));
});

test('parsePastedQuestionText aceita texto simples sem estrutura mantendo tipo open', () => {
  const parsed = parsePastedQuestionText(
    'Qual a diferença entre dolo eventual e culpa consciente?'
  );
  assert.equal(parsed.wasStructured, false);
  assert.equal(parsed.questionType, 'open');
  assert.equal(parsed.statementSummary, 'Qual a diferença entre dolo eventual e culpa consciente?');
  assert.equal(parsed.banca, null);
  assert.equal(parsed.reference, null);
});
