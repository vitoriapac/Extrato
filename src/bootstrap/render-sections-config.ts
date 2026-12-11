export const RENDER_SCOPE_SECTIONS = {
  // Só a visão de Desempenho: trocar subaba, período ou comparação não muda dados das outras seções.
  'desempenho-visao': new Set(['desempenho']),
  dashboard: new Set([
    'primeiro uso',
    'ação e atenção',
    'dashboard de aprovação',
    'visão geral',
    'histórico de sessões',
  ]),
  disciplinas: new Set(['disciplinas', 'primeiro uso']),
  // Agenda e Calendário são uma aba só: a renderização de uma cobre as seções da outra.
  agenda: new Set([
    'filtros da agenda',
    'agenda',
    'avisos do caderno de erros',
    'tarefas atrasadas',
    'indicadores do calendário',
    'tarefas de hoje',
    'filtros do calendário',
    'calendário',
    'calendário mensal',
    'visão geral',
  ]),
  questoes: new Set(['questões', 'análise de questões', 'simulados']),
  metas: new Set([
    'metas',
    'execução do plano',
    'configuração estratégica',
    'plano até a prova',
    'replanejamento',
    'metas de horas por dia',
    'metas de acerto por disciplina',
    'metas por disciplina',
    'ritmo',
  ]),
  hoje: new Set([
    'controles do cronômetro',
    'recomendação de estudo',
    'tarefas da aba hoje',
    'atrasos da aba hoje',
    'simulados planejados',
    'metas de hoje',
    'alertas',
    'plano de hoje',
    'avisos do caderno de erros',
    'conquistas',
  ]),
};

// Desempenho monta só a subaba aberta: o resto do painel fica estacionado até ser aberto.
const PERFORMANCE_SECTION_EXTRAS: Record<string, string[]> = {
  overview: ['dashboard de aprovação'],
  subjects: ['evolução do progresso', 'progresso por disciplina', 'radar'],
  diagnosis: [
    'resumo executivo',
    'central de diagnóstico',
    'dashboard de aprovação',
    'visão geral',
  ],
  simulations: ['dashboard de aprovação'],
  consistency: ['histórico de sessões', 'visão geral'],
};

export function performanceScopeSections(section: string): Set<string> {
  return new Set(['desempenho', ...(PERFORMANCE_SECTION_EXTRAS[section] || [])]);
}

export interface BuildRenderSectionsOptions {
  renderPerformance: () => void;
  renderKPIs: () => void;
  renderGuidedOnboarding: () => void;
  renderOverviewDecisionArea: () => void;
  renderApprovalDashboard: () => void;
  populateTimerContextControls: () => void;
  renderHeader: () => void;
  renderProgressChart: () => void;
  renderBadges: () => void;
  renderRadarDisciplinas: () => void;
  renderSubjectProgressBars: () => void;
  renderDashboard: () => void;
  renderStudySessionsHistory: () => void;
  renderSubjects: () => void;
  renderCalIndicadores: () => void;
  renderCalTarefasHoje: (elId?: string) => void;
  renderCalAtrasadas: (elId?: string) => void;
  renderCalendarFilters: () => void;
  renderCalendar: () => void;
  renderMonthCalendar: () => void;
  renderAgendaFilters: () => void;
  renderAgenda: () => void;
  renderErrorNotebookDueNotices: () => void;
  renderQuestoes: () => void;
  renderQuestionAnalytics: () => void;
  renderSimulados: () => void;
  renderMetas: () => void;
  renderPlanExecution: () => void;
  renderExamBlueprintConfig: () => void;
  renderStudyPlanBuilder: () => void;
  renderWeeklyHoursGoals: () => void;
  renderSubjectTargetEditor: () => void;
  renderMetasPorDisciplina: () => void;
  renderRitmo: () => void;
  renderExecutiveSummary: () => void;
  renderDiagnosisCenter: () => void;
  renderStudyRecommendation: () => void;
  renderWeeklyReplan: () => void;
  renderSimuladosPlanejados: () => void;
  renderMetasHoje: () => void;
  renderAlertasInteligentes: () => void;
  renderPlanoHoje: () => void;
  renderDailyExecutionCard: () => void;
}

export function buildRenderSections(opts: BuildRenderSectionsOptions): Array<[string, () => void]> {
  return [
    ['desempenho', opts.renderPerformance],
    ['indicadores', opts.renderKPIs],
    ['primeiro uso', opts.renderGuidedOnboarding],
    ['ação e atenção', opts.renderOverviewDecisionArea],
    ['dashboard de aprovação', opts.renderApprovalDashboard],
    ['controles do cronômetro', opts.populateTimerContextControls],
    ['cabeçalho', opts.renderHeader],
    ['evolução do progresso', opts.renderProgressChart],
    ['conquistas', opts.renderBadges],
    ['radar', opts.renderRadarDisciplinas],
    ['progresso por disciplina', opts.renderSubjectProgressBars],
    ['visão geral', opts.renderDashboard],
    ['histórico de sessões', opts.renderStudySessionsHistory],
    ['disciplinas', opts.renderSubjects],
    ['indicadores do calendário', opts.renderCalIndicadores],
    ['tarefas de hoje', () => opts.renderCalTarefasHoje()],
    ['tarefas atrasadas', () => opts.renderCalAtrasadas()],
    ['filtros do calendário', opts.renderCalendarFilters],
    ['calendário', opts.renderCalendar],
    ['calendário mensal', opts.renderMonthCalendar],
    ['filtros da agenda', opts.renderAgendaFilters],
    ['agenda', opts.renderAgenda],
    ['avisos do caderno de erros', opts.renderErrorNotebookDueNotices],
    ['questões', opts.renderQuestoes],
    ['análise de questões', opts.renderQuestionAnalytics],
    ['simulados', opts.renderSimulados],
    ['metas', opts.renderMetas],
    ['execução do plano', opts.renderPlanExecution],
    ['configuração estratégica', opts.renderExamBlueprintConfig],
    ['plano até a prova', opts.renderStudyPlanBuilder],
    ['metas de horas por dia', opts.renderWeeklyHoursGoals],
    ['metas de acerto por disciplina', opts.renderSubjectTargetEditor],
    ['metas por disciplina', opts.renderMetasPorDisciplina],
    ['ritmo', opts.renderRitmo],
    ['resumo executivo', opts.renderExecutiveSummary],
    ['central de diagnóstico', opts.renderDiagnosisCenter],
    ['recomendação de estudo', opts.renderStudyRecommendation],
    ['replanejamento', opts.renderWeeklyReplan],
    ['tarefas da aba hoje', () => opts.renderCalTarefasHoje('hojeTarefasHoje')],
    ['atrasos da aba hoje', () => opts.renderCalAtrasadas('hojeAtrasadas')],
    ['simulados planejados', opts.renderSimuladosPlanejados],
    ['metas de hoje', opts.renderMetasHoje],
    ['alertas', opts.renderAlertasInteligentes],
    ['plano de hoje', opts.renderPlanoHoje],
    ['execução diária', opts.renderDailyExecutionCard],
  ];
}
