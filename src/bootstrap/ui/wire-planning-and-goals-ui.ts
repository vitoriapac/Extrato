import { EXAM_TAGS, EXAM_SOURCES } from '../../domain/exams/exam-constants.js';
import { formatPlanMinutes } from '../../core/format-duration.js';
import { formatDecimal } from '../../core/format-number.js';
import { parseLocalDate } from '../../core/date-utils.js';
import { createExamMatrixController } from '../../ui/tabs/goals/exam-matrix-controller.js';
import { createSubjectTargetEditorController } from '../../ui/tabs/goals/subject-target-editor-controller.js';
import { createStudyPlanBuilderController } from '../../ui/tabs/goals/study-plan-builder-controller.js';
import type { createWeeklyCloseModalController } from '../../features/weekly-close/weekly-close-modal-controller.js';
import { createLazyModule } from '../lazy-module.js';

export function wirePlanningAndGoalsUi(deps: Record<string, any>) {
  const {
    document,
    window,
    getState,
    todayISO,
    nowISO,
    uid,
    escapeHtml,
    escapeAttr,
    pluralize,
    appSelectors,
    services,
    analytics,
    scheduleSave,
    render,
    persistAndRender,
    showToast,
    showConfirm,
    resetRecordListLimits,
    renderPlanoHoje,
    renderApprovalDashboard,
    analysisContextBanner,
  } = deps;

  const {
    getTopicById,
    getSubjectName,
    getTopicName,
    entitySubjectId,
    allTopics,
    activeSubjects,
    activeTopics,
    diasParaRevisao,
    startOfWeek,
    isSameWeek,
    isSameMonth,
    addDays,
    formatDatePt,
    localDateISO,
  } = appSelectors;
  const localDateFromTimestamp = (v: any) => localDateISO(v);

  const {
    studyMetricsSelectors,
    studyCandidateService,
    approvalReadinessService,
    goalsBlueprintService,
    currentAchievementProjection,
    recoveryController,
  } = analytics;

  let studyPlanBuilderController: ReturnType<typeof createStudyPlanBuilderController>;
  let weeklyCloseModalController: ReturnType<typeof createWeeklyCloseModalController>;

  function feedbackRecoveryResult(result: Record<string, any>) {
    if (result.status === 'rejected') {
      showToast(result.reason);
      return false;
    }
    studyPlanBuilderController.invalidatePreviews();
    render('desempenho');
    weeklyCloseModalController.renderStudyTrack32Insights();
    studyPlanBuilderController.renderStudyPlanBuilder();
    renderApprovalDashboard();
    showToast(
      result.status === 'applied'
        ? 'Plano de recuperação confirmado. A carga semanal foi preservada.'
        : 'A redistribuição foi revertida em uma nova versão do plano semanal. Atividades realizadas foram preservadas.'
    );
    return true;
  }

  const goalsDeps = {
    getState,
    document,
    parseLocalDate,
    todayISO,
    formatPlanMinutes,
    formatDecimal,
    metaHoursToday: goalsBlueprintService.metaHoursToday,
    metaHoursForDate: goalsBlueprintService.metaHoursForDate,
    addDays,
    startOfWeek,
    isSameWeek,
    isSameMonth,
    examScopedTopics: studyMetricsSelectors.examScopedTopics,
    formatDatePt,
    escapeHtml,
    escapeAttr,
    entitySubjectId,
    weeklyStrategyCapacity: studyMetricsSelectors.weeklyStrategyCapacity,
    activeSubjects,
    getSubjectName,
    localDateFromTimestamp,
    somarQuestoesDisciplinaNaSemana: (subjectId: string | null) =>
      subjectId ? studyMetricsSelectors.somarQuestoesDisciplinaNaSemana(subjectId) : 0,
    contarTopicosConcluidosNoPeriodo: studyMetricsSelectors.contarTopicosConcluidosNoPeriodo,
    somarQuestoesNaSemana: studyMetricsSelectors.somarQuestoesNaSemana,
    contarSimuladosNaSemana: studyMetricsSelectors.contarSimuladosNaSemana,
    recentPerformance: approvalReadinessService.recentPerformance,
    addMetaDisciplina: goalsBlueprintService.addMetaDisciplina,
    computeRitmo: studyCandidateService.computeRitmo,
    scheduleSave,
    persistAndRender,
    showToast,
    nowISO,
    activateTab: deps.activateTab,
    intelligenceCandidates: studyCandidateService.intelligenceCandidates,
    renderPlanoHoje,
    createSubject: (name: string) => services.subjectService?.create(name) ?? null,
  };
  const goalsModule = createLazyModule(() =>
    import('../../ui/tabs/goals/goals-tab-controller.js').then(module => {
      const controller = module.createGoalsTabController(goalsDeps);
      controller.bindEvents();
      return controller;
    })
  );
  const goalsTabController = goalsModule.methods(
    controller => controller,
    [
      'renderMetasSection',
      'renderPlanExecutionSection',
      'renderWeeklyHoursGoalsSection',
      'renderMetasPorDisciplinaSection',
      'renderRitmo',
      'openPlanningCycle',
      'loadCycleFromTool',
      'loadHoursDraftFromTool',
      'loadQuestionGoalDraftFromTool',
      'loadExamWeightsDraftFromTool',
      'loadSm2PreviewFromTool',
    ],
    () => showToast('Não foi possível abrir Metas. Verifique a conexão e tente de novo.')
  );
  goalsModule.preloadWhenIdle(window);

  const examMatrixController = createExamMatrixController({
    document,
    window,
    getState,
    examEvidenceContext: studyMetricsSelectors.examEvidenceContext,
    intelligenceCandidates: studyCandidateService.intelligenceCandidates,
    examScopedTopics: studyMetricsSelectors.examScopedTopics,
    activeTopics,
    activeSubjects,
    currentAchievementProjection: () => currentAchievementProjection(),
    nowISO,
    todayISO,
    planStartDate: studyMetricsSelectors.planStartDate,
    idGenerator: uid,
    escapeHtml,
    escapeAttr,
    formatDatePt,
    showToast,
    showConfirm,
    persistAndRender,
    captureReadinessBeforeStrategy: approvalReadinessService.captureReadinessBeforeStrategy,
    invalidatePlanPreview: () => studyPlanBuilderController.clearStudyPlanPreviewState(),
    resetRecordListLimits,
    updateExamBlueprint: (field, val) =>
      goalsBlueprintService.updateExamBlueprint(field as any, val),
    getProgressiveLists: () => (globalThis as Record<string, any>).studytrackProgressiveLists,
    EXAM_TAGS,
    EXAM_SOURCES,
  });
  examMatrixController.bindEvents();

  const subjectTargetEditorController = createSubjectTargetEditorController({
    document,
    getState,
    examEvidenceContext: studyMetricsSelectors.examEvidenceContext,
    examScopedSubjects: studyMetricsSelectors.examScopedSubjects,
    entitySubjectId,
    todayISO,
    nowISO,
    escapeHtml,
    escapeAttr,
    showToast,
    persistAndRender,
    captureReadinessBeforeStrategy: approvalReadinessService.captureReadinessBeforeStrategy,
    invalidatePlanPreview: () => studyPlanBuilderController.clearStudyPlanPreviewState(),
    somarQuestoesDisciplinaNaSemana: (subjectId: string | null) =>
      subjectId ? studyMetricsSelectors.somarQuestoesDisciplinaNaSemana(subjectId) : 0,
    subjectGoalService: services.subjectGoalService,
  });
  subjectTargetEditorController.bindEvents();

  studyPlanBuilderController = createStudyPlanBuilderController({
    updateExamBlueprint: (field, val) =>
      goalsBlueprintService.updateExamBlueprint(field as any, val),
    document,
    window,
    getState,
    studyPlanService: services.studyPlanService,
    dailyPlanService: services.dailyPlanService,
    recoveryController,
    intelligenceCandidates: studyCandidateService.intelligenceCandidates,
    getTopicById,
    getTopicName,
    getSubjectName,
    todayISO,
    nowISO,
    addDays,
    diasParaRevisao,
    formatDatePt,
    formatPlanMinutes,
    pluralize,
    escapeHtml,
    escapeAttr,
    metaHoursForDate: goalsBlueprintService.metaHoursForDate,
    uid,
    showToast,
    scheduleSave,
    renderPlanoHoje,
    captureReadinessBeforeStrategy: approvalReadinessService.captureReadinessBeforeStrategy,
    readinessResult: approvalReadinessService.readinessResult,
    computeApprovalMetrics: approvalReadinessService.computeApprovalMetrics,
    currentAchievementProjection,
    examEvidenceContext: studyMetricsSelectors.examEvidenceContext,
    analysisContextBanner,
    feedbackRecoveryResult,
  });

  // Fechamento semanal e análises do Planejamento: fora da abertura; carregam ao usar ou com o navegador ocioso.
  const weeklyCloseModule = createLazyModule(() =>
    import('../../features/weekly-close/weekly-close-modal-controller.js').then(module =>
      module.createWeeklyCloseModalController(weeklyCloseDeps)
    )
  );
  const weeklyCloseFailed = () =>
    showToast(
      'Não foi possível abrir esta parte do Planejamento. Verifique a conexão e tente de novo.'
    );
  type WeeklyClose = ReturnType<typeof createWeeklyCloseModalController>;
  const later =
    (name: keyof WeeklyClose) =>
    (...args: unknown[]) =>
      weeklyCloseModule.run(
        controller => (controller[name] as (...values: unknown[]) => void)(...args),
        weeklyCloseFailed
      );
  weeklyCloseModalController = {
    renderStudyTrack32Insights: later('renderStudyTrack32Insights'),
    renderWeeklyCloseActions: later('renderWeeklyCloseActions'),
    previewWeeklyCloseActions: later('previewWeeklyCloseActions'),
    toggleWeeklyPriority: later('toggleWeeklyPriority'),
    confirmWeeklyCloseActions: later('confirmWeeklyCloseActions'),
    undoWeeklyCloseApply: later('undoWeeklyCloseApply'),
    saveWeeklyCloseSnapshot: later('saveWeeklyCloseSnapshot'),
    openWeeklyCloseRecord: later('openWeeklyCloseRecord'),
    closeWeeklyCloseRecord: later('closeWeeklyCloseRecord'),
    goToWeeklyDecision: later('goToWeeklyDecision'),
    openPlanningHistory: later('openPlanningHistory'),
    openWeeklyClose: later('openWeeklyClose'),
    setStrategicTimelineFilter: later('setStrategicTimelineFilter'),
    setStrategicTimelineGroup: later('setStrategicTimelineGroup'),
    setPriorityHistorySubject: later('setPriorityHistorySubject'),
    togglePriorityTopic: later('togglePriorityTopic'),
    setPriorityHistoryPage: later('setPriorityHistoryPage'),
    getPriorityHistoryPage: () => weeklyCloseModule.current()?.getPriorityHistoryPage() ?? 1,
    getCurrentStudyTrackModel: () => weeklyCloseModule.current()?.getCurrentStudyTrackModel(),
    get weeklyCloseController() {
      return weeklyCloseModule.current()?.weeklyCloseController;
    },
    get sustainabilityController() {
      return (
        weeklyCloseModule.current()?.sustainabilityController ?? {
          review: () =>
            weeklyCloseModule.run(c => c.sustainabilityController?.review?.(), weeklyCloseFailed),
        }
      );
    },
  } as WeeklyClose;
  weeklyCloseModule.preloadWhenIdle(window);

  const weeklyCloseDeps = {
    document,
    window,
    getState,
    planningRepository: services.planningRepository,
    examEvidenceContext: studyMetricsSelectors.examEvidenceContext,
    intelligenceCandidates: studyCandidateService.intelligenceCandidates,
    getRevisoesUnificadas: studyMetricsSelectors.getRevisoesUnificadas,
    entitySubjectId,
    getSubjectName,
    getTopicName,
    todayISO,
    nowISO,
    addDays,
    diasParaRevisao,
    formatPlanMinutes,
    escapeHtml,
    escapeAttr,
    uid,
    showToast,
    showConfirm,
    scheduleSave,
    renderApprovalDashboard,
    renderPlanoHoje,
    saveCurrentReadinessSnapshot: approvalReadinessService.saveCurrentReadinessSnapshot,
    captureReadinessBeforeStrategy: approvalReadinessService.captureReadinessBeforeStrategy,
    readinessResult: approvalReadinessService.readinessResult,
    computeApprovalMetrics: approvalReadinessService.computeApprovalMetrics,
    currentAchievementProjection,
    examScopedSimulations: studyMetricsSelectors.examScopedSimulations,
    computeWeeklyHistory: studyMetricsSelectors.computeWeeklyHistory,
    allTopics,
  };

  return {
    goalsTabController,
    examMatrixController,
    subjectTargetEditorController,
    studyPlanBuilderController,
    weeklyCloseModalController,
    feedbackRecoveryResult,
  };
}
