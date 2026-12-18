import {
  composeDelegatedActionHandlers,
  createDelegatedArgumentResolver,
  createSpecialActionResolver,
} from '../events/delegated-actions.js';
import { createDelegatedEventsController } from '../controllers/delegated-events-controller.js';
import { scrollBehavior } from '../accessibility.js';
import { toggleFilterPanel } from '../filter-panel.js';

export interface DelegatedActionsRegistryDeps {
  document: Document | any;
  window?: Window | any;
  todayISO: () => string;
  parseLocalDate: (iso: string) => Date | null;
  showToast: (message: string) => void;
  activateTab: (tab: string) => void;
  customHandlers?: Record<string, Function>;
  specialConfig?: {
    onSetPerformanceSubject?: (value: string) => void;
    renderQuestionAnalytics?: () => void;
    goToListPage?: (listKey: string, page: number, renderer: () => void) => void;
    getRenderers?: () => Record<string, () => void>;
  };
  controllers?: {
    dashboard?: any;
    studyPlan?: any;
    weeklyClose?: any;
    performance?: any;
    subjects?: any;
    questions?: any;
    simulations?: any;
    calendar?: any;
    reviews?: any;
    today?: any;
    recommendations?: any;
    onboarding?: any;
    examMatrix?: any;
    timerUi?: any;
    studyTimerRuntime?: any;
    diagnostics?: any;
    approval?: any;
    goals?: any;
    goalsBlueprint?: any;
    sessionHistory?: any;
  };
}

export function buildDelegatedActionHandlers(
  deps: DelegatedActionsRegistryDeps
): Record<string, Function> {
  const c = deps.controllers || {};
  const custom = deps.customHandlers || {};

  const defaultHandlers: Record<string, Function> = {
    // Navigation / Close
    openWeeklyAdherencePlanning: () => deps.activateTab('metas'),
    openWeeklyClose: (...args: unknown[]) => c.weeklyClose?.openWeeklyClose?.(...args),
    reviewPlanningCapacity: () => c.weeklyClose?.sustainabilityController?.review?.(),
    setStrategicTimelineFilter: (...args: unknown[]) =>
      c.weeklyClose?.setStrategicTimelineFilter?.(...args),
    setStrategicTimelineGroup: (...args: unknown[]) =>
      c.weeklyClose?.setStrategicTimelineGroup?.(...args),
    setPriorityHistorySubject: (...args: unknown[]) =>
      c.weeklyClose?.setPriorityHistorySubject?.(...args),
    togglePriorityTopic: (...args: unknown[]) => c.weeklyClose?.togglePriorityTopic?.(...args),
    saveWeeklyCloseSnapshot: (...args: unknown[]) =>
      c.weeklyClose?.saveWeeklyCloseSnapshot?.(...args),
    openWeeklyCloseRecord: (...args: unknown[]) => c.weeklyClose?.openWeeklyCloseRecord?.(...args),
    closeWeeklyCloseRecord: (...args: unknown[]) =>
      c.weeklyClose?.closeWeeklyCloseRecord?.(...args),
    goToWeeklyDecision: (...args: unknown[]) => c.weeklyClose?.goToWeeklyDecision?.(...args),
    openPlanningHistory: () => c.weeklyClose?.openPlanningHistory?.(),
    undoWeeklyCloseApply: (...args: unknown[]) => c.weeklyClose?.undoWeeklyCloseApply?.(...args),
    previewWeeklyCloseActions: (...args: unknown[]) =>
      c.weeklyClose?.previewWeeklyCloseActions?.(...args),
    confirmWeeklyCloseActions: (...args: unknown[]) =>
      c.weeklyClose?.confirmWeeklyCloseActions?.(...args),
    toggleWeeklyPriority: (...args: unknown[]) => c.weeklyClose?.toggleWeeklyPriority?.(...args),

    // Reviews Agenda
    addAgendaRow: (...args: unknown[]) => c.reviews?.addAgendaRow?.(...args),
    cancelAgendaEdit: (...args: unknown[]) => c.reviews?.cancelAgendaEdit?.(...args),
    completeAgendaReview: (...args: unknown[]) => c.reviews?.completeAgendaReview?.(...args),
    rateCompletedReview: (...args: unknown[]) => c.reviews?.rateCompletedReview?.(...args),
    deleteAgendaRow: (...args: unknown[]) => c.reviews?.deleteAgendaRow?.(...args),
    editAgenda: (...args: unknown[]) => c.reviews?.editAgenda?.(...args),
    gerarAgendaAutomatica: (...args: unknown[]) => c.reviews?.gerarAgendaAutomatica?.(...args),
    resetAdaptiveReviewDate: (...args: unknown[]) => c.reviews?.resetAdaptiveReviewDate?.(...args),
    saveAgendaEdit: (...args: unknown[]) => c.reviews?.saveAgendaEdit?.(...args),
    toggleCompletedReviews: (...args: unknown[]) => c.reviews?.toggleCompletedReviews?.(...args),
    updateAgenda: (...args: unknown[]) => c.reviews?.updateAgenda?.(...args),
    updateAgendaDraft: (...args: unknown[]) => c.reviews?.updateAgendaDraft?.(...args),

    // Simulations & Breakdowns
    addBreakdownRow: (...args: unknown[]) => c.simulations?.addBreakdownRow?.(...args),
    deleteBreakdownRow: (...args: unknown[]) => c.simulations?.deleteBreakdownRow?.(...args),
    updateBreakdownRow: (...args: unknown[]) => c.simulations?.updateBreakdownRow?.(...args),
    addSimuladoRow: (...args: unknown[]) => c.simulations?.addSimuladoRow?.(...args),
    cancelSimulationEdit: (...args: unknown[]) => c.simulations?.cancelSimulationEdit?.(...args),
    deleteSimuladoRow: (...args: unknown[]) => c.simulations?.deleteSimuladoRow?.(...args),
    editSimulation: (...args: unknown[]) => c.simulations?.editSimulation?.(...args),
    openSimulatedRemediation: (...args: unknown[]) =>
      c.simulations?.openSimulatedRemediation?.(...args),
    createFlashcardFromSimulation: (...args: unknown[]) =>
      c.simulations?.createFlashcardFromSimulation?.(...args),
    saveSimulationEdit: (...args: unknown[]) => c.simulations?.saveSimulationEdit?.(...args),
    toggleBreakdown: (...args: unknown[]) => c.simulations?.toggleBreakdown?.(...args),
    updateSimulationDraft: (...args: unknown[]) => c.simulations?.updateSimulationDraft?.(...args),

    // Calendar
    addCalRow: (...args: unknown[]) => c.calendar?.addCalRow?.(...args),
    cancelCalendarEdit: (...args: unknown[]) => c.calendar?.cancelCalendarEdit?.(...args),
    completeCalendarItem: (...args: unknown[]) => c.calendar?.completeCalendarItem?.(...args),
    completeUnifiedReview: (...args: unknown[]) => c.calendar?.completeUnifiedReview?.(...args),
    deleteCalRow: (...args: unknown[]) => c.calendar?.deleteCalRow?.(...args),
    editCalendarItem: (...args: unknown[]) => c.calendar?.editCalendarItem?.(...args),
    saveCalendarEdit: (...args: unknown[]) => c.calendar?.saveCalendarEdit?.(...args),
    // No controller ever implemented this; the panels are plain show/hide (filter-panel.ts).
    toggleFilterPanel: (name: string) => toggleFilterPanel(deps.document, name),
    toggleOverdueDate: (...args: unknown[]) => c.calendar?.toggleOverdueDate?.(...args),
    updateCal: (...args: unknown[]) => c.calendar?.updateCal?.(...args),
    updateCalendarDraft: (...args: unknown[]) => c.calendar?.updateCalendarDraft?.(...args),

    // Questions
    addQuestaoRow: (...args: unknown[]) => c.questions?.addQuestaoRow?.(...args),
    cancelQuestionEdit: (...args: unknown[]) => c.questions?.cancelQuestionEdit?.(...args),
    deleteQuestaoRow: (...args: unknown[]) => c.questions?.deleteQuestaoRow?.(...args),
    editQuestion: (...args: unknown[]) => c.questions?.editQuestion?.(...args),
    saveQuestionEdit: (...args: unknown[]) => c.questions?.saveQuestionEdit?.(...args),
    toggleQuestionErrors: (...args: unknown[]) => c.questions?.toggleQuestionErrors?.(...args),
    updateQuestionDraft: (...args: unknown[]) => c.questions?.updateQuestionDraft?.(...args),
    stepQuestionDraft: (...args: unknown[]) => c.questions?.stepQuestionDraft?.(...args),
    updateQuestionError: (...args: unknown[]) => c.questions?.updateQuestionError?.(...args),
    createFlashcardFromQuestion: (...args: unknown[]) =>
      c.questions?.createFlashcardFromQuestion?.(...args),
    setErrorAnalysisFilter: (f: string, v: unknown) => {
      if (c.questions?.setErrorAnalysisFilter) {
        c.questions.setErrorAnalysisFilter(f, v);
      } else if (custom?.['setErrorAnalysisFilter']) {
        custom['setErrorAnalysisFilter'](f, v);
      }
    },

    // Subjects & Topics
    addSubject: (...args: unknown[]) => c.subjects?.addSubject?.(...args),
    addTopic: (...args: unknown[]) => c.subjects?.addTopic?.(...args),
    archiveSubject: (...args: unknown[]) => c.subjects?.archiveSubject?.(...args),
    archiveTopic: (...args: unknown[]) => c.subjects?.archiveTopic?.(...args),
    duplicateSubject: (...args: unknown[]) => c.subjects?.duplicateSubject?.(...args),
    setSubjectColor: (...args: unknown[]) => c.subjects?.setSubjectColor?.(...args),
    moveSubject: (...args: unknown[]) => c.subjects?.moveSubject?.(...args),
    renameSubject: (...args: unknown[]) => c.subjects?.renameSubject?.(...args),
    promptRenameSubject: (...args: unknown[]) => c.subjects?.promptRenameSubject?.(...args),
    requestPermanentSubjectDelete: (...args: unknown[]) =>
      c.subjects?.requestPermanentSubjectDelete?.(...args),
    requestPermanentTopicDelete: (...args: unknown[]) =>
      c.subjects?.requestPermanentTopicDelete?.(...args),
    restoreSubject: (...args: unknown[]) => c.subjects?.restoreSubject?.(...args),
    restoreTopic: (...args: unknown[]) => c.subjects?.restoreTopic?.(...args),
    setSubjectExamFilter: (...args: unknown[]) => c.subjects?.setSubjectExamFilter?.(...args),
    clearSubjectFilters: () => c.subjects?.clearSubjectFilters?.(),
    setSubjectTopicFilter: (...args: unknown[]) => c.subjects?.setSubjectTopicFilter?.(...args),
    toggleNotes: (...args: unknown[]) => c.subjects?.toggleNotes?.(...args),
    toggleSubject: (...args: unknown[]) => c.subjects?.toggleSubject?.(...args),
    toggleAllSubjects: () => c.subjects?.toggleAllSubjects?.(),
    startTopicStudy: (...args: unknown[]) => c.subjects?.startTopicStudy?.(...args),
    toggleTopicPrerequisite: (...args: unknown[]) => c.subjects?.toggleTopicPrerequisite?.(...args),
    updateTopic: (...args: unknown[]) => c.subjects?.updateTopic?.(...args),
    updateTopicStatus: (...args: unknown[]) => c.subjects?.updateTopicStatus?.(...args),
    updateTopicStrategy: (...args: unknown[]) => c.subjects?.updateTopicStrategy?.(...args),
    updateTopicTags: (...args: unknown[]) => c.subjects?.updateTopicTags?.(...args),

    // Goals Tab
    applyTodayGoalToAllDays: (...args: unknown[]) =>
      (c.goals?.applyTodayGoalToAllDays || c.goalsBlueprint?.applyTodayGoalToAllDays)?.(...args),
    clearWeekendGoals: (...args: unknown[]) =>
      (c.goals?.clearWeekendGoals || c.goalsBlueprint?.clearWeekendGoals)?.(...args),
    deleteMetaDisciplina: (...args: unknown[]) =>
      (c.goals?.deleteMetaDisciplina || c.goalsBlueprint?.deleteMetaDisciplina)?.(...args),
    updateMeta: (...args: unknown[]) =>
      (c.goals?.updateMeta || c.goalsBlueprint?.updateMeta)?.(...args),
    updateMetaDisciplina: (...args: unknown[]) =>
      (c.goals?.updateMetaDisciplina || c.goalsBlueprint?.updateMetaDisciplina)?.(...args),
    updateMetaHoursDay: (...args: unknown[]) =>
      (c.goals?.updateMetaHoursDay || c.goalsBlueprint?.updateMetaHoursDay)?.(...args),

    // Study Plan Builder & Adaptive Planning
    previewPhaseStrategy: (...args: unknown[]) => c.studyPlan?.previewPhaseStrategy?.(...args),
    cancelPhaseStrategy: (...args: unknown[]) => c.studyPlan?.cancelPhaseStrategy?.(...args),
    confirmPhaseStrategy: (...args: unknown[]) => c.studyPlan?.confirmPhaseStrategy?.(...args),
    revertPhaseStrategy: (...args: unknown[]) => c.studyPlan?.revertPhaseStrategy?.(...args),
    calculateStudyPlanPreview: (...args: unknown[]) =>
      c.studyPlan?.calculateStudyPlanPreview?.(...args),
    clearStudyPlanPreview: (...args: unknown[]) => c.studyPlan?.clearStudyPlanPreview?.(...args),
    confirmStudyPlan: (...args: unknown[]) => c.studyPlan?.confirmStudyPlan?.(...args),
    useAdaptivePlanAdvice: (...args: unknown[]) => c.studyPlan?.useAdaptivePlanAdvice?.(...args),
    rejectAdaptivePlanAdvice: (...args: unknown[]) =>
      c.studyPlan?.rejectAdaptivePlanAdvice?.(...args),
    revertAdaptivePlanningDecision: (...args: unknown[]) =>
      c.studyPlan?.revertAdaptivePlanningDecision?.(...args),
    calculateDailyPlanPreview: (...args: unknown[]) =>
      c.studyPlan?.calculateDailyPlanPreview?.(...args),
    clearDailyPlanPreview: (...args: unknown[]) => c.studyPlan?.clearDailyPlanPreview?.(...args),
    openAvailabilityAdjust: (...args: unknown[]) => c.studyPlan?.openAvailabilityAdjust?.(...args),
    openGuidedOnboarding: () => c.onboarding?.openGuidedOnboarding?.(),
    openOnboardingContent: () => c.onboarding?.openGuidedOnboarding?.({ step: 'content' }),
    setRoadmapExamDate: (...args: unknown[]) => c.studyPlan?.setRoadmapExamDate?.(...args),
    openGoalsAdjust: (...args: unknown[]) => c.studyPlan?.openGoalsAdjust?.(...args),
    confirmDailyPlanPreview: (...args: unknown[]) =>
      c.studyPlan?.confirmDailyPlanPreview?.(...args),
    undoLatestDailyPlanGeneration: (...args: unknown[]) =>
      c.studyPlan?.undoLatestDailyPlanGeneration?.(...args),
    openWhatIfSimulator: (...args: unknown[]) => custom?.['openWhatIfSimulator']?.(...args),

    // Study Recommendations & Replan
    calculateReplanPreview: (...args: unknown[]) =>
      c.recommendations?.calculateReplanPreview?.(...args),
    clearReplanPreview: (...args: unknown[]) => c.recommendations?.clearReplanPreview?.(...args),
    confirmReplan: (...args: unknown[]) => c.recommendations?.confirmReplan?.(...args),
    undoPlanAdjustment: (...args: unknown[]) => c.recommendations?.undoPlanAdjustment?.(...args),
    executeStudyRecommendation: (...args: unknown[]) =>
      c.recommendations?.executeStudyRecommendation?.(...args),
    swapRecommendationIntoPlan: (id: string) => c.recommendations?.swapRecommendationIntoPlan?.(id),
    dismissStudyRecommendation: (...args: unknown[]) =>
      c.recommendations?.dismissStudyRecommendation?.(...args),
    markRecommendationNotUseful: (...args: unknown[]) =>
      c.recommendations?.markRecommendationNotUseful?.(...args),
    rateRecommendationOutcome: (...args: unknown[]) =>
      c.recommendations?.rateRecommendationOutcome?.(...args),
    startStudyRecommendation: (...args: unknown[]) =>
      (
        c.recommendations?.startStudyRecommendation || c.studyTimerRuntime?.startStudyRecommendation
      )?.(...args),

    // Timer UI
    focusStudyTimer: (...args: unknown[]) => c.timerUi?.focusStudyTimer?.(...args),
    openStudyTimerFocus: (...args: unknown[]) => c.timerUi?.openStudyTimerFocus?.(...args),
    openManualSessionModal: (...args: unknown[]) =>
      c.studyTimerRuntime?.openManualSessionModal?.(...args),
    toggleTimerFocus: (f: boolean | null = null) => c.timerUi?.toggleTimerFocus?.(f),
    advanceGuidedStrategy: (...args: unknown[]) =>
      (c.studyTimerRuntime?.advanceGuidedStrategy || c.timerUi?.advanceGuidedStrategy)?.(...args),

    // Dashboard
    navigateKpi: (...args: unknown[]) => c.dashboard?.navigateKpi?.(...args),
    unlockReadinessFactor: (...args: unknown[]) => c.dashboard?.unlockReadinessFactor?.(...args),
    selectHeatmapDay: (...args: unknown[]) => c.dashboard?.selectHeatmapDay?.(...args),
    setHeatmapFilter: (...args: unknown[]) => c.dashboard?.setHeatmapFilter?.(...args),
    setHeatmapMode: (...args: unknown[]) => c.dashboard?.setHeatmapMode?.(...args),
    viewSelectedHeatmapSessions: (...args: unknown[]) =>
      c.dashboard?.viewSelectedHeatmapSessions?.(...args),
    toggleStreakActiveDays: (...args: unknown[]) => c.dashboard?.toggleStreakActiveDays?.(...args),
    openNextSessionAction: () => {
      // O lançamento fecha e o plano volta a ser o primeiro bloco de Hoje.
      const result = deps.document?.getElementById('sessionResult');
      if (result) result.hidden = true;
      deps.activateTab('hoje');
      const plan = deps.document?.querySelector('.plano-hoje-card') as HTMLElement | null;
      plan?.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
      (plan?.querySelector('.plano-item-actions button') as HTMLElement | null)?.focus({
        preventScroll: true,
      });
    },
    chainQuestionsForTopic: (subjectId?: string, topicId?: string) => {
      deps.activateTab('questoes');
      c.questions?.addQuestaoRow?.({
        subjectId: subjectId || null,
        topicId: topicId || null,
      });
      deps.document
        ?.getElementById('questoesBody')
        ?.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
      const input = deps.document?.getElementById(
        'questionDraft-resolved'
      ) as HTMLInputElement | null;
      input?.focus?.();
    },

    // Diagnostics & Approval
    dismissIntelligentAlert: (...args: unknown[]) =>
      c.diagnostics?.dismissIntelligentAlert?.(...args),
    setRetentionFilter: (f: string, v?: unknown) => {
      if (c.approval?.setRetentionFilter) {
        c.approval.setRetentionFilter(f, v);
      } else if (custom?.['setRetentionFilter']) {
        custom['setRetentionFilter'](f, v);
      }
    },

    // Performance
    setRadarSubject: (...args: unknown[]) => c.performance?.setRadarSubject?.(...args),
    setPerformanceViewMode: (v: unknown) => {
      if (c.performance?.setPerformanceViewMode) {
        c.performance.setPerformanceViewMode(v);
      } else if (custom?.['setPerformanceViewMode']) {
        custom['setPerformanceViewMode'](v);
      }
    },

    // Session History
    cancelStudySessionEdit: (...args: unknown[]) =>
      c.sessionHistory?.cancelStudySessionEdit?.(...args),
    clearSessionHistoryFilters: (...args: unknown[]) =>
      c.sessionHistory?.clearSessionHistoryFilters?.(...args),
    deleteStudySession: (...args: unknown[]) => c.sessionHistory?.deleteStudySession?.(...args),
    editStudySession: (...args: unknown[]) => c.sessionHistory?.editStudySession?.(...args),
    saveStudySessionEdit: (...args: unknown[]) => c.sessionHistory?.saveStudySessionEdit?.(...args),
    selectSessionHistoryDate: (...args: unknown[]) =>
      c.sessionHistory?.selectSessionHistoryDate?.(...args),
    toggleSessionDay: (...args: unknown[]) => c.sessionHistory?.toggleSessionDay?.(...args),
    toggleSessionDetails: (...args: unknown[]) => c.sessionHistory?.toggleSessionDetails?.(...args),
    updateSessionHistoryFilter: (...args: unknown[]) =>
      c.sessionHistory?.updateSessionHistoryFilter?.(...args),
    updateStudySessionDraft: (...args: unknown[]) =>
      c.sessionHistory?.updateStudySessionDraft?.(...args),

    // Exam Matrix / Blueprint
    includeTopicInExam: (topicId: string) => c.examMatrix?.includeTopicInExam?.(topicId),
    updateExamBlueprint: (...args: unknown[]) =>
      (c.examMatrix?.updateExamBlueprint || c.goalsBlueprint?.updateExamBlueprint)?.(...args),
    addExamBlock: (...args: unknown[]) =>
      (c.examMatrix?.addExamBlock || c.goalsBlueprint?.addExamBlock)?.(...args),
    updateExamBlock: (...args: unknown[]) =>
      (c.examMatrix?.updateExamBlock || c.goalsBlueprint?.updateExamBlock)?.(...args),
    removeExamBlock: (...args: unknown[]) =>
      (c.examMatrix?.removeExamBlock || c.goalsBlueprint?.removeExamBlock)?.(...args),
    updateExamSubject: (id: string, f: string, v: unknown) => {
      if (c.examMatrix?.updateExamSubject) {
        c.examMatrix.updateExamSubject(id, f, v);
      } else if (c.goalsBlueprint?.updateExamSubject) {
        c.goalsBlueprint.updateExamSubject(id, f, v);
      } else if (custom?.['updateExamSubject']) {
        custom['updateExamSubject'](id, f, v);
      }
    },
    applyUndatedExamDate: (...args: unknown[]) => c.examMatrix?.applyUndatedExamDate?.(...args),

    // Today Tab / Timer Runtime
    startPlannedActivity: (...args: unknown[]) =>
      (c.studyTimerRuntime?.startPlannedActivity || c.today?.startPlannedActivity)?.(...args),
    openSessionJournalEntry: (sessionId?: string) =>
      c.today?.openAssistantPanel?.('journal', { sessionId }),
    openQuickStudyModal: () => c.today?.openAssistantPanel?.('quick'),
    openStudyCopilot: () => c.today?.openAssistantPanel?.('copilot'),
    openAccountModal: () => {
      deps.document?.dispatchEvent?.(new CustomEvent('extrato:open-account'));
    },
  };

  return composeDelegatedActionHandlers(defaultHandlers, custom);
}

export function registerDelegatedActions(deps: DelegatedActionsRegistryDeps) {
  const handlers = buildDelegatedActionHandlers(deps);
  const parseArgument = createDelegatedArgumentResolver({
    getTodayDayOfWeek: () => {
      const d = deps.parseLocalDate(deps.todayISO());
      return d ? d.getDay() : new Date().getDay();
    },
  });

  const resolveSpecial = deps.specialConfig
    ? createSpecialActionResolver({
        onSetPerformanceSubject: deps.specialConfig.onSetPerformanceSubject || (() => {}),
        renderQuestionAnalytics: deps.specialConfig.renderQuestionAnalytics || (() => {}),
        goToListPage: deps.specialConfig.goToListPage || (() => {}),
        getRenderers: deps.specialConfig.getRenderers || (() => ({})),
      })
    : () => false;

  const controller = createDelegatedEventsController({
    document: deps.document,
    handlers,
    parseArgument,
    resolveSpecial,
    onError: (error: unknown) => {
      console.error('Evento delegado bloqueado', error);
      deps.showToast('Uma ação inválida foi bloqueada por segurança.');
    },
  });

  controller.register();
  return { handlers, controller };
}
