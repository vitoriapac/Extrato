import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { QuestionLogTable } from '../../src/ui/tabs/questions/QuestionLogTable.js';
import { SimulationLogTable } from '../../src/ui/tabs/questions/SimulationLogTable.js';
import { PlateauDetectorCard } from '../../src/ui/tabs/questions/PlateauDetectorCard.js';
import { QuickQuestionEntryBar } from '../../src/ui/components/QuickQuestionEntryBar.js';
import { buildPlateauDetectorViewModel } from '../../src/application/analytics/build-plateau-detector-view-model.js';
import { createQuestionsController } from '../../src/ui/tabs/questions/questions-controller.js';

test('QuestionLogTable Preact Component — exibe estado vazio quando sem questões', () => {
  const html = render(
    h(QuestionLogTable, {
      questions: [],
      visibleLimit: 10,
      openErrorIds: new Set(),
      errorCategories: { attention: { icon: '⚠️', label: 'Atenção' } },
      getViewModel: () => ({
        date: '',
        subject: '',
        topic: '',
        resolved: 0,
        correct: 0,
        accuracy: 0,
        errors: 0,
      }),
      getCategorizedErrors: () => 0,
    })
  );

  assert.match(html, /Nenhuma sessão de questões registrada ainda/);
  assert.doesNotMatch(
    html,
    /addQuestaoRow\(\)/,
    'o botão Registrar sessão já está no cabeçalho da seção (T18)'
  );
  assert.match(html, /Registrar/);
});

test('QuestionLogTable Preact Component — renderiza linhas de questões e categorização de erros', () => {
  const dummyQuestions = [
    {
      id: 'q1',
      date: '2026-03-01',
      subjectId: 'sub-1',
      topicId: 'top-1',
      resolved: 20,
      correct: 16,
      errorBreakdown: { attention: 2, interpretation: 2 },
    },
  ];

  const html = render(
    h(QuestionLogTable, {
      questions: dummyQuestions,
      visibleLimit: 10,
      openErrorIds: new Set(['q1']),
      errorCategories: {
        attention: { icon: '⚠️', label: 'Falta de atenção' },
        interpretation: { icon: '🔍', label: 'Interpretação' },
      },
      getViewModel: q => ({
        date: q.date,
        subject: 'Direito Constitucional',
        topic: 'Direitos Fundamentais',
        resolved: q.resolved,
        correct: q.correct,
        accuracy: 80,
        errors: 4,
      }),
      getCategorizedErrors: () => 4,
    })
  );

  assert.match(html, /Direito Constitucional/);
  assert.match(html, /Direitos Fundamentais/);
  assert.match(html, /80,0%/);
  assert.match(html, /4\/4/); // Erros categorizados
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, /4 de 4 erros categorizados/);
  assert.match(html, /Falta de atenção/);
  assert.match(html, /Interpretação/);
});

test('SimulationLogTable Preact Component — renderiza simulados e breakdown expansível', () => {
  const dummySims = [
    {
      id: 'sim1',
      date: '2026-03-05',
      nome: 'Simulado Geral 1',
      correct: 70,
      total: 100,
      breakdown: [{ id: 'b1', subjectId: 'sub-1', correct: 25, total: 30 }],
    },
  ];

  const html = render(
    h(SimulationLogTable, {
      simulations: dummySims,
      openBreakdownIds: new Set(['sim1']),
      getViewModel: s => ({
        date: s.date,
        name: s.nome,
        correct: s.correct,
        total: s.total,
        score: 70.0,
      }),
      getSubjectOptionsHtml: () => '<option value="sub-1" selected>Português</option>',
    })
  );

  assert.match(html, /Simulado Geral 1/);
  assert.match(html, />70%</);
  assert.match(html, /Desempenho por disciplina/);
  assert.match(html, /Português/);
  assert.match(
    html,
    /<details class="simulation-breakdown-edit"><summary>Editar disciplinas<\/summary>/
  );
  assert.match(html, /As alterações são salvas automaticamente/);
});

test('createQuestionsController — coordena a renderização de questões e simulados', () => {
  const state = {
    questoes: [{ id: 'q1', date: '2026-03-01', resolved: 10, correct: 9, errorBreakdown: {} }],
    simulados: [{ id: 's1', date: '2026-03-02', nome: 'Simulado Alpha', correct: 80, total: 100 }],
  };

  const controller = createQuestionsController({
    state,
    listViewState: { questionsPage: 1, simulationsPage: 1 },
    questionEditController: { state: { editingId: null, draft: null } },
    simulationEditController: { state: { editingId: null, draft: null } },
    errorCategories: {},
    questionViewModel: q => ({
      date: q.date,
      subject: 'Geral',
      topic: 'Tópico',
      resolved: q.resolved,
      correct: q.correct,
      accuracy: 90,
      errors: 1,
    }),
    questionCategorizedErrors: () => 0,
  });

  const questionsHtml = controller.renderQuestionsHtml();
  const simulationsHtml = controller.renderSimulationsHtml();

  assert.match(questionsHtml, /90,0%/);
  assert.match(simulationsHtml, /Simulado Alpha/);
  assert.match(simulationsHtml, />80%</);
});

test('PlateauDetectorCard Preact Component — renderiza tópicos com estagnação', () => {
  const model = buildPlateauDetectorViewModel({
    subjects: [{ id: 's1', name: 'Constitucional', topics: [{ id: 't1', name: 'Controle' }] }],
    questoes: [
      { topicId: 't1', date: '2026-09-01', resolved: 15, correct: 10 },
      { topicId: 't1', date: '2026-09-08', resolved: 15, correct: 10 },
      { topicId: 't1', date: '2026-09-15', resolved: 15, correct: 10 },
      { topicId: 't1', date: '2026-09-22', resolved: 15, correct: 10 },
    ],
    minQuestions: 40,
  });

  const html = render(
    h(PlateauDetectorCard, {
      model,
      onOpenErrorNotebook: () => {},
      onScheduleReview: () => {},
    })
  );

  assert.match(html, /Tópicos estagnados/);
  assert.match(html, /Controle/);
  assert.match(html, /66\.7%|66,7%/);
  assert.match(html, /60 q/);
  assert.match(html, /Caderno de Erros/);
});

test('PlateauDetectorCard e QuickQuestionEntryBar — estado vazio sem questões e placeholder por sistema', () => {
  const emptyModel = buildPlateauDetectorViewModel({ subjects: [], questoes: [] });
  const emptyHtml = render(h(PlateauDetectorCard, { model: emptyModel }));
  assert.match(emptyHtml, /Sem histórico suficiente ainda/);
  assert.doesNotMatch(emptyHtml, /Rendimento em evolução constante/);

  const barPadrao = render(
    h(QuickQuestionEntryBar, {
      subjects: [{ id: 's1', name: 'Português' }],
      topicsForSubject: () => [{ id: 't1', name: 'Crase' }],
      scoringMode: 'padrao',
      onSaveEntry: () => {},
    })
  );
  assert.doesNotMatch(barPadrao, /2b/);

  const barCertoErrado = render(
    h(QuickQuestionEntryBar, {
      subjects: [{ id: 's1', name: 'Português' }],
      topicsForSubject: () => [{ id: 't1', name: 'Crase' }],
      scoringMode: 'certo-errado',
      onSaveEntry: () => {},
    })
  );
  assert.match(barCertoErrado, /2b/);
});

test('createQuestionsController — Simulados em páginas de 10 com limite e gravação da página', () => {
  const simulados = Array.from({ length: 25 }, (_, i) => ({
    id: `s${i}`,
    date: `2026-03-${String(i + 1).padStart(2, '0')}`,
    nome: `Simulado ${i}`,
    correct: 5,
    total: 10,
  }));
  const listViewState = { questionsPage: 1, simulationsPage: 1 };
  const controller = createQuestionsController({
    state: { questoes: [], simulados },
    listViewState,
    questionEditController: { state: { editingId: null, draft: null } },
    simulationEditController: { state: { editingId: null, draft: null } },
    errorCategories: {},
    questionViewModel: () => /** @type {any} */ ({}),
    questionCategorizedErrors: () => 0,
  });
  const rows = html => (html.match(/history-read-row/g) || []).length;

  let html = controller.renderSimulationsHtml();
  assert.equal(rows(html), 10);
  assert.match(html, /Exibindo 1–10 de 25 simulados/);
  assert.match(html, /Página 1 de 3/);
  assert.match(html, /Simulado 24/);

  listViewState.simulationsPage = 3;
  html = controller.renderSimulationsHtml();
  assert.equal(rows(html), 5);
  assert.match(html, /data-delegated-click="goToListPage\('simulations',2\)"/);

  listViewState.simulationsPage = 99;
  html = controller.renderSimulationsHtml();
  assert.equal(listViewState.simulationsPage, 3);
  assert.equal(rows(html), 5);

  simulados.length = 8;
  html = controller.renderSimulationsHtml();
  assert.equal(listViewState.simulationsPage, 1);
  assert.doesNotMatch(html, /list-pagination/);
});

test('createQuestionsController — Questões em páginas de 10 com rodapé e página limitada', () => {
  const questoes = Array.from({ length: 23 }, (_, i) => ({
    id: `q${i}`,
    date: `2026-03-${String(i + 1).padStart(2, '0')}`,
    resolved: 10,
    correct: 9,
    errorBreakdown: {},
  }));
  const listViewState = { questionsPage: 1, simulationsPage: 1 };
  const controller = createQuestionsController({
    state: { questoes, simulados: [] },
    listViewState,
    questionEditController: { state: { editingId: null, draft: null } },
    simulationEditController: { state: { editingId: null, draft: null } },
    errorCategories: {},
    questionViewModel: q => ({
      date: q.date,
      subject: 'Geral',
      topic: 'Tópico',
      resolved: q.resolved,
      correct: q.correct,
      accuracy: 90,
      errors: 1,
    }),
    questionCategorizedErrors: () => 0,
  });
  const rows = html => (html.match(/history-read-row/g) || []).length;

  let html = controller.renderQuestionsHtml();
  assert.equal(rows(html), 10);
  assert.match(html, /Exibindo 1–10 de 23 registros/);
  assert.match(html, /data-delegated-click="goToListPage\('questions',2\)"/);

  listViewState.questionsPage = 3;
  html = controller.renderQuestionsHtml();
  assert.equal(rows(html), 3);
  assert.match(html, /Exibindo 21–23 de 23 registros/);

  listViewState.questionsPage = 50;
  controller.renderQuestionsHtml();
  assert.equal(listViewState.questionsPage, 3);
});

test('QuickQuestionEntryBar — iniciante vê "Quantas fez/acertou", tópico da última sessão e aviso sem tópico', () => {
  const props = {
    subjects: [{ id: 's1', name: 'Português' }],
    topicsForSubject: () => [{ id: 't1', name: 'Crase' }],
    onSaveEntry: () => {},
  };
  const simple = render(
    h(QuickQuestionEntryBar, {
      ...props,
      expressByDefault: false,
      defaultSubjectId: 's1',
      defaultTopicId: 't1',
    })
  );
  assert.match(simple, /Quantas fez/);
  assert.match(simple, /Quantas acertou/);
  assert.doesNotMatch(simple, /quickQuestionShorthandInput/);
  assert.match(simple, /<option selected value="t1">/);
  const noTopic = render(
    h(QuickQuestionEntryBar, { ...props, expressByDefault: false, topicCountsForExam: true })
  );
  assert.match(noTopic, /não entram no seu acerto da prova/);
});
