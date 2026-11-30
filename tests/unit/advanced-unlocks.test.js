import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultState } from '../../src/state/defaults.js';
import {
  ADVANCED_UNLOCK_RULES,
  evaluateAdvancedUnlocks,
} from '../../src/domain/analytics/advanced-unlocks.js';

const withQuestions = n => {
  const state = createDefaultState();
  state.questoes = /** @type {any} */ ([{ date: '2026-11-01', resolved: n }]);
  return state;
};

test('estado vazio não libera nada', () => {
  for (const r of Object.values(evaluateAdvancedUnlocks(createDefaultState()))) {
    assert.equal(r.unlocked, false);
    assert.equal(r.have, 0);
  }
});

test('topicos-erros libera com 50 questões', () => {
  assert.equal(evaluateAdvancedUnlocks(withQuestions(49))['topicos-erros'].unlocked, false);
  const r = evaluateAdvancedUnlocks(withQuestions(50))['topicos-erros'];
  assert.equal(r.unlocked, true);
  assert.equal(r.have, 50);
  assert.equal(r.need, 50);
  assert.equal(evaluateAdvancedUnlocks(withQuestions(51))['topicos-erros'].unlocked, true);
});

test('matriz-edital exige disciplinas no blueprint', () => {
  const state = withQuestions(60);
  state.examBlueprint.subjects = [];
  const r = evaluateAdvancedUnlocks(state)['matriz-edital'];
  assert.equal(r.unlocked, false);
  assert.equal(r.have, 0);
});

test('sessionWeeks conta semanas civis distintas', () => {
  const state = createDefaultState();
  state.studySessions = /** @type {any} */ (
    ['2026-10-05', '2026-10-19', '2026-11-02', '2026-11-16'].map(date => ({ date }))
  );
  assert.equal(evaluateAdvancedUnlocks(state)['estudo-sessoes'].unlocked, true);
  state.studySessions = /** @type {any} */ ([{ date: '2026-11-02' }, { date: '2026-11-04' }]);
  assert.equal(evaluateAdvancedUnlocks(state)['estudo-sessoes'].have, 1);
});

test('retencao conta só revisões concluídas e usa o rótulo da unidade', () => {
  const state = createDefaultState();
  state.reviewAgenda = [
    { id: 'a', date: '2026-11-01', status: 'Concluído' },
    { id: 'b', date: '2026-11-02', status: 'Pendente' },
  ];
  const r = evaluateAdvancedUnlocks(state).retencao;
  assert.equal(r.have, 1);
  assert.equal(r.unitLabel, 'revisões concluídas');
});

test('unidade no singular quando falta 1', () => {
  const u = evaluateAdvancedUnlocks(createDefaultState());
  assert.equal(u['simulado-resumo'].unitLabel, 'simulado');
  assert.equal(u['e-se'].unitLabel, 'simulados');
  assert.equal(u['inteligencia-prova'].unitLabel, 'prova histórica registrada');
});

test('rótulos iguais ao data-advanced dos blocos da interface', () => {
  assert.equal(ADVANCED_UNLOCK_RULES.retencao.label, 'Retenção por tópico');
  assert.equal(ADVANCED_UNLOCK_RULES['topicos-erros'].label, 'Análise por tópico e erros');
  assert.equal(ADVANCED_UNLOCK_RULES.adaptacoes.label, 'Histórico de adaptações');
});
