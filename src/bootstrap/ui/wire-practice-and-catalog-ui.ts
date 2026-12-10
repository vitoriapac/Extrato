import { h } from 'preact';
import { initialCalendarView } from '../../ui/calendar/calendar-state.js';
import { mountPreact } from '../../ui/preact-mount.js';
import { ImportActionMenu } from '../../ui/components/ImportActionMenu.js';
import {
  STATUS_OPTIONS,
  STATUS_CLASS,
  DIFFICULTY_OPTIONS,
  DIFFICULTY_CLASS,
} from '../../state/schema.js';
import { EXAM_TAGS } from '../../domain/exams/exam-constants.js';
import { isCommonTopic } from '../../domain/exams/exam-scope.js';
import { ERROR_CATEGORIES } from '../../domain/diagnostics/error-categories.js';
import { renderCollectionFooter, renderGroupHeader } from '../../ui/list-components.js';
import {
  matchesSubjectSearch,
  createSubjectSearchController,
} from '../../ui/subjects/subject-navigation.js';
import { needsMaintenance, prerequisiteBlockers } from '../../domain/study-eligibility.js';
import { createSubjectsTabController } from '../../ui/tabs/subjects/subjects-tab-controller.js';
import { createCalendarTabController } from '../../ui/tabs/calendar/calendar-tab-controller.js';
import { createReviewsTabController } from '../../ui/tabs/reviews/reviews-tab-controller.js';
import { createErrorNotebookController } from '../../ui/controllers/error-notebook-controller.js';
import { createQuestionsTabController } from '../../ui/tabs/questions/questions-tab-controller.js';
import { createQuestionAnalyticsController } from '../../ui/tabs/questions/question-analytics-controller.js';
import { planErrorReviews } from '../../application/reviews/plan-error-reviews.js';
import { guardEntitlementLimit } from '../../application/billing/paywall-triggers.js';
import { createSimulationsTabController } from '../../ui/tabs/questions/simulations-tab-controller.js';

export function wirePracticeAndCatalogUi(deps: Record<string, any>) {
  const {
    document,
    window,
    getState,
    appClock,
    todayISO,
    nowISO,
    uid,
    escapeHtml,
    escapeAttr,
    pluralize,
    appSelectors,
    appContext,
    services,
    analytics,
    listViewState,
    isMobileHistoryLayout,
    activeTabName,
    activateTab,
    persistAndRender,
    renderAll,
    showToast,
    showConfirm,
    showPrompt,
    startTimer,
    populateTimerContextControls,
    openStudyTimerFocus,
    openExamImport,
  } = deps;

  const {
    getSubjectById,
    getTopicById,
    getSubjectName,
    getTopicName,
    entitySubjectId,
    entitySubjectName,
    allTopics,
    activeSubjects,
    activeTopics,
    subjectsForSelection,
    topicsForSelection,
    diasParaRevisao,
    diasParaRevisaoPill,
    monthKey,
    monthLabel,
    collectMonthKeys,
    addDays,
    formatDatePt,
    localDateISO,
  } = appSelectors;
  const localDateFromTimestamp = (v: any) => localDateISO(v);
  const { studyMetricsSelectors, topicDiagnosisService } = analytics;

  const mountImportMenu = (mountId: string, menuType: 'subjects' | 'questions') => {
    const mount = document.getElementById?.(mountId);
    if (
      mount &&
      typeof globalThis.document !== 'undefined' &&
      mount.ownerDocument === globalThis.document
    ) {
      mountPreact(h(ImportActionMenu, { menuType }), mount);
    }
  };
  mountImportMenu('subjectsImportMenuMount', 'subjects');
  mountImportMenu('questionsImportMenuMount', 'questions');

  let simulationsTabController: any;

  const subjectSearchController = createSubjectSearchController({
    document,
    onChange: () => {
      subjectsTabController.subjectTopicPages.clear();
      subjectsTabController.renderSubjects();
    },
  });

  const subjectsTabController = createSubjectsTabController({
    document,
    window,
    get state() {
      return getState();
    },
    appContext,
    subjectService: services.subjectService,
    topicHistoryService: services.topicHistoryService,
    topicStrategyController: services.topicStrategyController,
    subjectSearchController,
    persistAndRender,
    renderAll,
    showToast,
    showPrompt,
    showConfirm,
    activeSubjects,
    allTopics,
    getTopicById,
    getSubjectById,
    getTopicName,
    isCommonTopic,
    matchesSubjectSearch,
    subjectProgress: studyMetricsSelectors.subjectProgress,
    pluralize,
    renderCollectionFooter,
    topicMasteryIndex: topicDiagnosisService.topicMasteryIndex,
    topicRetentionScore: topicDiagnosisService.topicRetentionScore,
    diagnoseTopic: topicDiagnosisService.diagnoseTopic,
    topicReviewHealthScore: topicDiagnosisService.topicReviewHealthScore,
    diasParaRevisao,
    localDateFromTimestamp,
    prerequisiteBlockers,
    needsMaintenance,
    evidenceScopeForTopic: studyMetricsSelectors.evidenceScopeForTopic,
    entitySubjectId,
    startTimer,
    populateTimerContextControls,
    openStudyTimerFocus,
    openExamImport,
    activeTabName,
    uid,
    nowISO,
    todayISO,
    escapeHtml,
    escapeAttr,
    EXAM_TAGS,
    STATUS_OPTIONS,
    STATUS_CLASS,
    DIFFICULTY_OPTIONS,
    DIFFICULTY_CLASS,
  });
  subjectsTabController.bindEvents();

  const reviewsTabController = createReviewsTabController({
    getOverduePendingCount: deps.getOverduePendingCount,
    get state() {
      return getState();
    },
    listViewState,
    reviewAgendaRepo: appContext.repositories.reviewAgenda,
    reviewService: services.reviewService,
    questionService: services.questionService,
    diagnoseTopic: topicDiagnosisService.diagnoseTopic,
    subjectAccuracyTarget: topicDiagnosisService.subjectAccuracyTarget,
    getTopicById,
    activeTopics,
    activeSubjects,
    subjectsForSelection,
    topicsForSelection,
    entitySubjectId,
    getSubjectName,
    getTopicName,
    formatDatePt,
    todayISO,
    nowISO,
    uid,
    addHistoryEvent: studyMetricsSelectors.addHistoryEvent,
    refreshTopicReviewStats: topicId => subjectsTabController.refreshTopicReviewStats(topicId),
    updateGoal: (key, value) => services.goalsService?.update?.(key, value),
    showToast,
    showConfirm,
    persistAndRender,
    monthKey: monthKey as (date?: string) => string,
    monthLabel,
    collectMonthKeys: collectMonthKeys as (items: any[]) => string[],
    diasParaRevisaoPill,
    renderGroupHeader,
    renderCollectionFooter,
    isMobileHistoryLayout,
    escapeHtml,
    escapeAttr,
    pluralize,
    document,
  });
  reviewsTabController.bindEvents();

  const calendarTabController = createCalendarTabController({
    get state() {
      return getState();
    },
    calendarService: services.calendarService,
    clock: appClock,
    formatDatePt,
    entitySubjectId,
    entitySubjectName,
    getSubjectName,
    getTopicName,
    diasParaRevisao,
    diasParaRevisaoPill,
    activeSubjects,
    subjectsForSelection,
    collectMonthKeys: collectMonthKeys as (items: any[]) => string[],
    monthLabel,
    monthKey: monthKey as (date?: string) => string,
    showToast,
    showConfirm,
    persistAndRender,
    onCompleteAgendaReview: (id: string) => reviewsTabController.completeAgendaReview(id),
    onStartTimer: (item: any) => {
      if (item.subjectId) {
        populateTimerContextControls?.(item.subjectId, item.topicId || null);
      }
      startTimer?.();
      openStudyTimerFocus?.();
    },
    onRegisterSimulationResult: (item: any) => {
      const existingSimId =
        item.linkedSimulationId || (item.origem === 'Simulado' ? item.id : null);
      const existingSim = existingSimId
        ? (getState().simulados || []).find((s: any) => s.id === existingSimId)
        : null;
      if (existingSim?.id) {
        simulationsTabController?.editSimulation?.(existingSim.id);
      } else {
        const sim = services.simulationService?.create({
          date: item.date || appClock.today(),
          nome: item.title || 'Simulado',
          correct: 0,
          total: 0,
          breakdown: [],
        });
        if (sim?.id) {
          if (item.origem === 'Calendário') {
            services.calendarService?.update(item.id, {
              linkedSimulationId: sim.id,
            });
          }
          simulationsTabController?.editSimulation?.(sim.id);
        }
      }
      persistAndRender?.();
      document.getElementById('tab-questoes')?.click();
    },
    isMobileHistoryLayout,
    escapeHtml,
    escapeAttr,
    pluralize,
    document,
  });
  calendarTabController.bindEvents();
  calendarTabController.setCalendarMobileView(
    initialCalendarView(
      calendarTabController.calendarUiState,
      window.matchMedia('(max-width:760px)').matches
    )
  );

  const errorNotebookController = createErrorNotebookController({
    getState,
    getMount: () => document.getElementById('errorNotebookMount'),
    getMainContainer: () => document.getElementById('questionsMainContainer'),
    getToggleBtn: () => document.getElementById('errorNotebookToggleBtn'),
    getDueAgendaMount: () => document.getElementById('errorNotebookDueAgenda'),
    getDueTodayMount: () => document.getElementById('errorNotebookDueToday'),
    getDailyGoalMinutes: () =>
      Math.round((Number(analytics.goalsBlueprintService?.metaHoursToday?.()) || 0) * 60),
    getTodayPlannedMinutes: () => {
      const state = getState();
      const today = todayISO();
      const plan = (state.dailyPlans || []).find((item: { date?: string }) => item.date === today);
      return (plan?.items || []).reduce(
        (sum: number, item: { status?: string; plannedMinutes?: number }) => {
          if (item.status === 'skipped' || item.status === 'replaced') return sum;
          return sum + Math.max(0, Number(item.plannedMinutes) || 0);
        },
        0
      );
    },
    todayISO,
    nowISO,
    persistAndRender,
    showToast,
    activateTab,
  });

  const questionAnalyticsController = createQuestionAnalyticsController({
    document,
    validQuestionRecords: studyMetricsSelectors.validQuestionRecords,
    entitySubjectId,
    activeSubjects,
    activeTopics,
    getSubjectWeeklyTrend: topicDiagnosisService.getSubjectWeeklyTrend,
    getSubjectTopicPerformance: topicDiagnosisService.getSubjectTopicPerformance,
    topicMasteryIndex: topicDiagnosisService.topicMasteryIndex,
    buildErrorProfile: topicDiagnosisService.buildErrorProfile,
    formatDatePt,
    escapeHtml,
    escapeAttr,
    addDays,
    todayISO,
    scheduleErrorReviews: topics => {
      if (!guardEntitlementLimit({ kind: 'error_review_plan' }).allowed) return;
      const planned = planErrorReviews({
        topics,
        reviews: getState().reviewAgenda || [],
        today: todayISO(),
        addDays,
      });
      if (planned.length === 0) {
        showToast('Esses tópicos já têm revisão pendente na Agenda.');
        return;
      }
      planned.forEach(item =>
        services.reviewService?.createManualReview?.({
          subjectId: item.subjectId,
          topicId: item.topicId,
          date: item.date,
          suggestedDate: item.date,
          manualDate: true,
          adaptive: false,
          tipo: 'Revisão livre',
          adaptiveReason: item.reason,
        })
      );
      persistAndRender();
      const first = formatDatePt(planned[0].date);
      const last = formatDatePt(planned[planned.length - 1].date);
      showToast(
        `${pluralize(planned.length, 'revisão', 'revisões')} na Agenda${first === last ? ` em ${first}` : `, de ${first} a ${last}`}.`
      );
    },
  });

  const questionsTabController = createQuestionsTabController({
    document,
    window,
    get state() {
      return getState();
    },
    listViewState,
    questionService: services.questionService,
    errorCategories: ERROR_CATEGORIES,
    errorNotebookController,
    renderQuestionAnalytics: () => questionAnalyticsController.renderQuestionAnalytics(),
    simulationEditController: {
      get state() {
        return (
          simulationsTabController?.simulationEditController?.state || {
            editingId: null,
            draft: null,
          }
        );
      },
    },
    openBreakdownIds: new Set<string>(),
    persistAndRender,
    showToast,
    showConfirm,
    formatDatePt,
    getSubjectName,
    getTopicName,
    entitySubjectId,
    activeSubjects,
    subjectsForSelection,
    topicsForSelection: (sId?: string | null, tId?: string | null) =>
      topicsForSelection(sId || '', tId || null),
    isMobileLayout: isMobileHistoryLayout,
    uid,
    todayISO,
    nowISO,
    escapeHtml,
    escapeAttr,
  });
  questionsTabController.bindEvents();

  simulationsTabController = createSimulationsTabController({
    errorNotebookController,
    document,
    window,
    get state() {
      return getState();
    },
    listViewState,
    simulationService: services.simulationService,
    calendarService: services.calendarService,
    questionEditController: questionsTabController.questionEditController,
    openQuestionErrorIds: questionsTabController.openQuestionErrorIds,
    errorCategories: ERROR_CATEGORIES,
    persistAndRender,
    showToast,
    showConfirm,
    formatDatePt,
    activeSubjects,
    subjectsForSelection,
    topicsForSelection: (sId?: string | null, tId?: string | null) =>
      topicsForSelection(sId || '', tId || null),
    isMobileLayout: isMobileHistoryLayout,
    uid,
    todayISO,
    escapeHtml,
    escapeAttr,
  });
  simulationsTabController.bindEvents();

  return {
    subjectsTabController,
    calendarTabController,
    reviewsTabController,
    errorNotebookController,
    questionsTabController,
    questionAnalyticsController,
    simulationsTabController,
  };
}
