import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { TodayExecutionSummary } from '../../src/ui/tabs/today/TodayExecutionSummary.js';
import { TodayAgendaSections } from '../../src/ui/tabs/today/TodayAgendaSections.js';
import { TodayGoalsCard } from '../../src/ui/tabs/today/TodayGoalsCard.js';
import {
  TodayWeeklyRhythmCard,
  renderTodayWeeklyRhythmHtml,
} from '../../src/ui/tabs/today/TodayWeeklyRhythmCard.js';
import { createTodayTabController } from '../../src/ui/tabs/today/today-tab-controller.js';

test('Hoje não cria um plano paralelo quando há plano semanal confirmado', () => {
  const state = { dailyPlans: [], studyPlans: [{ id: 'weekly' }] };
  const controller = createTodayTabController({
    getState: () => state,
    latestStudyPlan: () => state.studyPlans[0],
    todayISO: () => '2026-11-06',
    formatPlanMinutes: String,
    formatDatePt: String,
  });
  assert.equal(
    controller.ensureTodayDailyStudyPlan(
      [{ subjectId: 's', topicId: 't', estimatedMinutes: 35 }],
      120
    ),
    null
  );
  assert.deepEqual(state.dailyPlans, []);
});

test('Hoje não salva atividades automáticas durante o primeiro acesso sem plano', () => {
  const state = { dailyPlans: [], studyPlans: [], studySessions: [], questoes: [] };
  const controller = createTodayTabController({
    getState: () => state,
    latestStudyPlan: () => null,
    todayISO: () => '2026-11-06',
    formatPlanMinutes: String,
    formatDatePt: String,
  });
  assert.equal(
    controller.ensureTodayDailyStudyPlan(
      [{ subjectId: 's', topicId: 't', estimatedMinutes: 35 }],
      120
    ),
    null
  );
  assert.deepEqual(state.dailyPlans, []);
});

test('TodayExecutionSummary Preact Component — renderiza métricas e anel de progresso', () => {
  const html = render(
    h(TodayExecutionSummary, {
      plannedMinutesFormatted: '1h 30m',
      executedMinutesFormatted: '45m',
      dateFormatted: '16 de março de 2026',
      progressPercent: 50,
      availableMinutes: 120,
      plannedMinutes: 90,
      executedMinutes: 45,
    })
  );

  assert.match(html, /2 h/);
  assert.match(html, /Disponível/);
  assert.match(html, /1 h 30 min/);
  assert.match(html, /Planejado/);
  assert.match(html, /45 min/);
  assert.match(html, /Estudado/);
  assert.match(html, /50% do plano executado/);
  assert.match(html, /<strong>45m de 1h 30m<\/strong>/);
  assert.match(
    html,
    /class="chart-ring chart-ring--ok"[^>]*aria-label="Progresso do plano de hoje: 50 de 100"/
  );
  assert.doesNotMatch(html, /<progress/);
});

test('TodayExecutionSummary Preact Component — exibe estado sem plano diário', () => {
  const html = render(
    h(TodayExecutionSummary, {
      plannedMinutesFormatted: '0m',
      executedMinutesFormatted: '0m',
      dateFormatted: '16 de março de 2026',
      progressPercent: null,
    })
  );

  assert.match(html, /Plano diário ainda não montado/);
  // No plan means no ring at all, never an unexplained empty one.
  assert.doesNotMatch(html, /chart-ring/);
});

test('resumo separa tempo estudado do tempo creditado ao plano', () => {
  const html = render(
    h(TodayExecutionSummary, {
      plannedMinutesFormatted: '1h',
      executedMinutesFormatted: '45m',
      dateFormatted: 'Hoje',
      progressPercent: 25,
      availableMinutes: 120,
      plannedMinutes: 60,
      executedMinutes: 45,
      planCompletedMinutes: 15,
      planRemainingMinutes: 45,
    })
  );
  assert.match(html, /15 min de 1h/);
  assert.match(html, /Disponível/);
  assert.match(html, /Planejado/);
  assert.match(html, /Estudado/);
  assert.match(html, /Livre/);
  assert.doesNotMatch(html, /Falta no plano|Disponibilidade restante/);
  assert.doesNotMatch(html, /Ajustar o dia/);
});

test('resumo avisa quando existem atividades anteriores ao plano atual', () => {
  const html = render(
    h(TodayExecutionSummary, {
      plannedMinutesFormatted: '1h',
      executedMinutesFormatted: '0m',
      dateFormatted: 'Hoje',
      progressPercent: 0,
      needsPlanReview: true,
    })
  );
  assert.match(html, /atividades preservadas que não estão vinculadas ao plano semanal atual/);
});

test('TodayAgendaSections Preact Component — renderiza grade de tarefas e listas', () => {
  const html = render(
    h(TodayAgendaSections, {
      tasks: [
        { id: 't1', title: 'Leitura de Constitucional', subtitle: 'Artigo 5º', badge: 'Alta' },
      ],
      overdueReviews: [],
      plannedSimulations: [],
      goalsHtml: '<div>Meta: 20 questões</div>',
    })
  );

  assert.match(html, /Leitura de Constitucional/);
  assert.match(html, /Artigo 5º/);
  assert.match(html, /Alta/);
  assert.match(html, /Nenhuma revisão atrasada pendente/);
  assert.match(html, /Nenhum simulado planejado para hoje/);
  assert.match(html, /Meta: 20 questões/);
});

test('createTodayTabController — coordena a renderização do resumo diário', () => {
  const controller = createTodayTabController({
    formatPlanMinutes: mins => `${mins}m`,
    formatDatePt: () => '16/03/2026',
  });

  const summaryHtml = controller.renderExecutionSummaryHtml({
    availableMinutes: 120,
    plannedMinutes: 90,
    executedMinutes: 45,
    date: '2026-03-16',
    progress: 50,
  });

  assert.match(summaryHtml, />2 h</);
  assert.match(summaryHtml, />1 h 30 min</);
  assert.match(summaryHtml, /45 min/);
  assert.match(summaryHtml, /50%/);
});

test('TodayExecutionSummary Preact Component — renderiza barra empilhada de tempo quando há minutos informados', () => {
  const html = render(
    h(TodayExecutionSummary, {
      plannedMinutesFormatted: '1h 30m',
      executedMinutesFormatted: '45m',
      dateFormatted: '16 de março de 2026',
      progressPercent: 50,
      availableMinutes: 120,
      plannedMinutes: 90,
      executedMinutes: 45,
    })
  );

  assert.match(html, /chart-stacked/);
  assert.match(html, /today-execution-budget-track/);
  assert.match(html, /Executado/);
  assert.match(html, /A realizar/);
  assert.match(html, /Livre/);
});

test('TodayGoalsCard Preact Component — renderiza metas diárias com BulletBars e input de meta', () => {
  const html = render(
    h(TodayGoalsCard, {
      topicosHoje: 2,
      metaTopicosHoje: 3,
      questoesHoje: 25,
      metaQuestoesHoje: 50,
      revisoesConcluidasHoje: 4,
      totalRevisoesHoje: 4,
      tempoHojeSegundos: 5400,
      tempoHojeFormatado: '1h 30m',
      metaHorasHoje: 3,
      metaHorasFormatado: '3h',
      pctTempo: 50,
      todayDayOfWeek: 2,
    })
  );

  assert.match(html, /Tópicos concluídos hoje/);
  assert.match(html, /2 <span>\/ 3<\/span>/);
  assert.match(html, /Questões resolvidas hoje/);
  assert.match(html, /25 <span>\/ 50<\/span>/);
  assert.match(html, /Tarefas e revisões de hoje concluídas/);
  assert.match(html, /4 <span>\/ 4<\/span>/);
  assert.match(html, /Tempo estudado hoje/);
  assert.match(html, /1h 30m/);
  assert.match(html, /de 3h \(meta diária\) · 50%/);

  const unset = render(
    h(TodayGoalsCard, {
      goalsUnset: true,
      topicosHoje: 0,
      metaTopicosHoje: 1,
      questoesHoje: 0,
      metaQuestoesHoje: 21,
      revisoesConcluidasHoje: 0,
      totalRevisoesHoje: 0,
      tempoHojeSegundos: 0,
      tempoHojeFormatado: '0min',
      metaHorasHoje: 2.5,
      metaHorasFormatado: '2h30',
      pctTempo: 0,
      todayDayOfWeek: 2,
    })
  );
  assert.match(unset, /Você ainda não definiu metas/);
  assert.match(unset, /href="#planejamento\/semana"/);
  assert.doesNotMatch(unset, /21|2h30/);
  assert.match(html, /updateMetaHoursDay\(2,this\.value\)/);
  assert.match(html, /chart-bullet/);
});

test('revisões sem previsão não anunciam uma meta artificial', () => {
  const html = render(
    h(TodayGoalsCard, {
      topicosHoje: 0,
      metaTopicosHoje: 1,
      questoesHoje: 0,
      metaQuestoesHoje: 1,
      revisoesConcluidasHoje: 0,
      totalRevisoesHoje: 0,
      tempoHojeSegundos: 0,
      tempoHojeFormatado: '0m',
      metaHorasHoje: 0,
      metaHorasFormatado: '0h',
      pctTempo: 0,
      todayDayOfWeek: 0,
    })
  );
  assert.match(html, /Nenhuma revisão prevista para hoje/);
  assert.doesNotMatch(html, /Tarefas e revisões de hoje concluídas: [^"<]*meta 1/);
});

test('TodayGoalsCard — renderiza páginas lidas quando informado', () => {
  const html = render(
    h(TodayGoalsCard, {
      topicosHoje: 1,
      metaTopicosHoje: 2,
      questoesHoje: 10,
      metaQuestoesHoje: 20,
      revisoesConcluidasHoje: 1,
      totalRevisoesHoje: 1,
      tempoHojeSegundos: 3600,
      tempoHojeFormatado: '1h',
      metaHorasHoje: 2,
      metaHorasFormatado: '2h',
      pctTempo: 50,
      todayDayOfWeek: 1,
      paginasHoje: 35,
    })
  );
  assert.match(html, /35 páginas lidas/);
});

test('createTodayTabController — renderTodayGoalsHtml gera marcação acessível', () => {
  const controller = createTodayTabController({
    formatPlanMinutes: mins => `${mins}m`,
    formatDatePt: () => '16/03/2026',
    formatDuration: s => `${Math.floor(s / 60)}m`,
    formatHoras: h => `${h}h`,
  });

  const goalsHtml = controller.renderTodayGoalsHtml({
    topicosHoje: 1,
    metaTopicosHoje: 2,
    questoesHoje: 10,
    metaQuestoesHoje: 20,
    revisoesConcluidasHoje: 0,
    totalRevisoesHoje: 2,
    tempoHojeSegundos: 1800,
    tempoHojeFormatado: '30m',
    metaHorasHoje: 1,
    metaHorasFormatado: '1h',
    pctTempo: 50,
    todayDayOfWeek: 1,
  });

  assert.match(goalsHtml, /metas-hoje-grid/);
  assert.match(goalsHtml, /30m/);
  assert.match(goalsHtml, /de 1h \(meta diária\) · 50%/);
  assert.match(goalsHtml, /chart-bullet/);
});

test('TodayWeeklyRhythmCard Preact Component — renderiza gráfico de colunas para os 7 dias', () => {
  const days = [
    {
      dayName: 'Seg',
      dateISO: '2026-11-02',
      studiedMinutes: 120,
      studiedFormatted: '2h',
      isToday: false,
      isPast: true,
    },
    {
      dayName: 'Ter',
      dateISO: '2026-11-03',
      studiedMinutes: 90,
      studiedFormatted: '1h 30m',
      isToday: true,
      isPast: false,
    },
    {
      dayName: 'Qua',
      dateISO: '2026-11-04',
      studiedMinutes: 0,
      studiedFormatted: '0m',
      isToday: false,
      isPast: false,
    },
    {
      dayName: 'Qui',
      dateISO: '2026-11-05',
      studiedMinutes: 0,
      studiedFormatted: '0m',
      isToday: false,
      isPast: false,
    },
    {
      dayName: 'Sex',
      dateISO: '2026-11-06',
      studiedMinutes: 0,
      studiedFormatted: '0m',
      isToday: false,
      isPast: false,
    },
    {
      dayName: 'Sáb',
      dateISO: '2026-11-07',
      studiedMinutes: 0,
      studiedFormatted: '0m',
      isToday: false,
      isPast: false,
    },
    {
      dayName: 'Dom',
      dateISO: '2026-11-08',
      studiedMinutes: 0,
      studiedFormatted: '0m',
      isToday: false,
      isPast: false,
    },
  ];

  const html = renderTodayWeeklyRhythmHtml({
    days,
    dailyTargetMinutes: 90,
    dailyTargetFormatted: '1h 30m',
    totalWeekMinutes: 210,
    totalWeekFormatted: '3h 30m',
    activeDaysCount: 2,
  });

  assert.match(html, /Ritmo semanal/);
  assert.match(html, /Esforço na semana/);
  assert.match(html, /2 de 7 dias/);
  assert.match(html, /3h 30m total/);
  assert.match(html, /chart-columns/);
  assert.match(html, /plan-execution-axis/);
  assert.match(html, /font-semibold text-content-primary/); // today highlighted
});

test('resumo mostra excedente com texto quando o plano passa da disponibilidade', () => {
  const html = render(
    h(TodayExecutionSummary, {
      plannedMinutesFormatted: '1h 20m',
      executedMinutesFormatted: '0m',
      dateFormatted: 'Hoje',
      progressPercent: 0,
      availableMinutes: 60,
      plannedMinutes: 80,
      executedMinutes: 0,
    })
  );
  assert.match(html, /Excedente/);
  assert.match(html, /−20 min/);
  assert.match(html, /O plano passa 20 min da sua disponibilidade\./);
  assert.match(html, /Ajustar o dia/);
});

test('resumo sem disponibilidade declarada avisa em texto', () => {
  const html = render(
    h(TodayExecutionSummary, {
      plannedMinutesFormatted: '1h',
      executedMinutesFormatted: '0m',
      dateFormatted: 'Hoje',
      progressPercent: 0,
      availableMinutes: 0,
      plannedMinutes: 60,
      executedMinutes: 0,
    })
  );
  assert.match(html, /Sem disponibilidade declarada para hoje./);
});

test('sem progresso calculado (progressPercent nulo) não gera conciliação nem Excedente', () => {
  const html = render(
    h(TodayExecutionSummary, {
      plannedMinutesFormatted: '1h 20m',
      executedMinutesFormatted: '0m',
      dateFormatted: 'Hoje',
      progressPercent: null,
      availableMinutes: 60,
      plannedMinutes: 80,
      executedMinutes: 0,
    })
  );
  assert.doesNotMatch(html, /Excedente|Disponível/);
});

test('TodayTabController — coordena renderRealWeekBanner e permite dispensar por sessão', () => {
  const elements = {
    todayRealWeekBannerSlot: {
      innerHTML: '',
      replaceChildren() {
        this.innerHTML = '';
      },
    },
    todayExecutionSummary: { innerHTML: '' },
  };
  const doc = {
    getElementById: id => elements[id] || null,
    createElement: id => ({ id, innerHTML: '', replaceChildren() {} }),
  };
  const state = {
    dailyPlans: [
      { date: '2026-11-02', items: [{ id: 'p1', plannedMinutes: 60, status: 'planned' }] },
    ],
    studySessions: [],
  };
  const controller = createTodayTabController({
    document: doc,
    getState: () => state,
    todayISO: () => '2026-11-06',
    startOfWeek: () => '2026-11-02',
    isDemoMode: () => true,
    getRevisoesUnificadas: () => [
      { id: 'r1', date: '2026-11-04', status: 'Pendente' },
      { id: 'r2', date: '2026-11-05', status: 'Pendente' },
    ],
    formatPlanMinutes: mins => `${mins}m`,
    formatDatePt: () => '06/11/2026',
  });

  assert.equal(controller.isRealWeekBannerDismissed(), false);
  controller.renderRealWeekBanner();
  assert.match(elements.todayRealWeekBannerSlot.innerHTML, /Replanejamento/);
  assert.match(elements.todayRealWeekBannerSlot.innerHTML, /Sua semana não saiu como planejada/);

  controller.dismissRealWeekBanner();
  assert.equal(controller.isRealWeekBannerDismissed(), true);
  assert.equal(elements.todayRealWeekBannerSlot.innerHTML, '');

  controller.restoreRealWeekBanner();
  assert.equal(controller.isRealWeekBannerDismissed(), false);
  assert.match(elements.todayRealWeekBannerSlot.innerHTML, /Replanejamento/);
});

test('TodayExecutionSummary — o plano conta atividades; o tempo fica na meta diária', () => {
  const html = render(
    h(TodayExecutionSummary, {
      plannedMinutesFormatted: '1h 20m',
      executedMinutesFormatted: '0m',
      dateFormatted: 'hoje',
      progressPercent: 33,
      availableMinutes: 120,
      plannedMinutes: 80,
      executedMinutes: 0,
      completedActivities: 1,
      pendingActivities: 2,
    })
  );
  assert.match(html, /<strong>1 de 3 atividades<\/strong>/);
  assert.match(html, /33% do plano executado/);
});

test('TodayExecutionSummary — a barra de distribuição não repete os valores do extrato (T16)', () => {
  const html = render(
    h(TodayExecutionSummary, {
      plannedMinutesFormatted: '1h 20m',
      executedMinutesFormatted: '0m',
      dateFormatted: 'hoje',
      progressPercent: 0,
      availableMinutes: 120,
      plannedMinutes: 80,
      executedMinutes: 0,
    })
  );
  assert.match(html, /today-execution-budget-track/);
  assert.doesNotMatch(html, /chart-stacked__legend/);
  assert.match(html, /aria-label="Distribuição do tempo de hoje: A realizar/);
  assert.equal((html.match(/0%/g) || []).length <= 2, true);
});
