import test from 'node:test';
import assert from 'node:assert/strict';
import { renderGoals } from '../../src/ui/renderers/goals-renderer.js';
import { buildResultGoalsViewModel } from '../../src/application/goals/build-result-goals-view-model.js';
const escapeHtml = value => String(value).replaceAll('<', '&lt;').replaceAll('>', '&gt;');
test('groups volume, routine and outcome without converting topic goals into hours', () => {
  const goals = {
      semanal: 5,
      mensal: 20,
      questoesSemanal: 100,
      simuladosSemanal: 1,
      consistenciaSemanal: 5,
      metaAprovacao: 80,
    },
    before = JSON.stringify(goals);
  const model = buildResultGoalsViewModel({
    goals,
    achieved: {
      weeklyTopics: 2,
      monthlyTopics: 7,
      questions: 50,
      simulations: 1,
      studyDays: 3,
      accuracy: null,
    },
  });
  const html = renderGoals(model, { adherenceTarget: 80, escapeHtml });
  for (const group of ['volume', 'routine', 'outcome'])
    assert.match(html, new RegExp(`goal-group--${group}`));
  assert.ok(html.indexOf('goal-group--outcome') < html.indexOf('goal-group--routine'));
  assert.ok(html.indexOf('goal-group--routine') < html.indexOf('goal-group--volume'));
  assert.match(html, /Tópicos concluídos nesta semana/);
  assert.doesNotMatch(html, /Tópicos concluídos neste mês/);
  assert.match(html, /href="#metasCapacity"/);
  assert.match(html, /href="#subjectAccuracyGoals"/);
  assert.match(html, /Meta de aderência/);
  assert.match(html, /Sem dados/);
  assert.equal(JSON.stringify(goals), before);
  assert.equal((html.match(/class="meta-card"/g) || []).length, 6);
});
test('accuracy gaps use readable percentage points without floating point residue', () => {
  const model = buildResultGoalsViewModel({
    goals: { metaAprovacao: 80 },
    achieved: { accuracy: 69.6 },
  });
  const html = renderGoals(model, { adherenceTarget: null, escapeHtml });
  assert.match(html, /Faltam 10.4 p.p./);
  assert.doesNotMatch(html, /10.400000/);
});

import {
  initialGoalSuggestions,
  INITIAL_GOAL_VALUES,
} from '../../src/domain/goals/initial-goal-guidance.js';
test('metas padrão sem atividade são sugestões e não pendências pessoais', () => {
  const model = buildResultGoalsViewModel({ goals: INITIAL_GOAL_VALUES }),
    before = JSON.stringify(model);
  const suggestions = initialGoalSuggestions(INITIAL_GOAL_VALUES);
  const html = renderGoals(model, {
    escapeHtml,
    initialSuggestions: suggestions,
    weeklyCapacityMinutes: 120,
  });
  assert.match(html, /Sugestão inicial editável/);
  assert.match(html, /2 h por semana/);
  assert.doesNotMatch(html, /Faltam/);
  assert.equal(JSON.stringify(model), before);
  assert.deepEqual(initialGoalSuggestions(INITIAL_GOAL_VALUES, true), []);
  assert.ok(!initialGoalSuggestions({ ...INITIAL_GOAL_VALUES, semanal: 8 }).includes('semanal'));
});
test('rótulos de meta concordam no plural e dizem que a porcentagem é da meta', () => {
  const model = buildResultGoalsViewModel({
    goals: {
      semanal: 5,
      mensal: 20,
      questoesSemanal: 100,
      simuladosSemanal: 1,
      consistenciaSemanal: 5,
      metaAprovacao: 80,
    },
    achieved: {
      weeklyTopics: 2,
      monthlyTopics: 7,
      questions: 50,
      simulations: 1,
      studyDays: 1,
      accuracy: null,
    },
  });
  const html = renderGoals(model, { adherenceTarget: 80, escapeHtml });
  assert.match(html, /1 dia \/ 5 dias/);
  assert.match(html, /\d+% da meta/);
  assert.doesNotMatch(html, /=>/);
});

test('metas enxutas: sem meta mensal na tela; só acerto, dias e questões ficam fora de "Mostrar …"', () => {
  const goals = {
    semanal: 5,
    mensal: 20,
    questoesSemanal: 100,
    simuladosSemanal: 1,
    consistenciaSemanal: 5,
    metaAprovacao: 80,
  };
  const model = buildResultGoalsViewModel({
    goals,
    achieved: {
      weeklyTopics: 2,
      monthlyTopics: 7,
      questions: 50,
      simulations: 1,
      studyDays: 3,
      accuracy: null,
    },
  });
  const html = renderGoals(model, { adherenceTarget: 80, escapeHtml });
  assert.doesNotMatch(html, /Tópicos no mês/);
  const cards = [...html.matchAll(/<article class="meta-card"([^>]*)>.*?meta-name">([^<]+)</g)].map(
    m => [m[2], /data-advanced/.test(m[1])]
  );
  assert.deepEqual(cards, [
    ['Meta de acerto', false],
    ['Dias com estudo', false],
    ['Tópicos na semana', true],
    ['Questões na semana', false],
    ['Simulados na semana', true],
  ]);
  assert.match(html, /data-advanced="meta de aderência"/);
  assert.equal((html.match(/data-advanced-key="metas-avancadas"/g) || []).length, 2);
  assert.equal(JSON.stringify(goals).includes('mensal'), true, 'o dado salvo continua no estado');
});
