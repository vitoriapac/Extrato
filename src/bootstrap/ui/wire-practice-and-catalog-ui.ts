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
import { renderCollectionFooter, renderGroupHeader } from '../../ui/list-components.js';
import {
  matchesSubjectSearch,
  createSubjectSearchController,
} from '../../ui/subjects/subject-navigation.js';
import { needsMaintenance, prerequisiteBlockers } from '../../domain/study-eligibility.js';
import { createSubjectsTabController } from '../../ui/tabs/subjects/subjects-tab-controller.js';
import { createCalendarTabController } from '../../ui/tabs/calendar/calendar-tab-controller.js';
import { createReviewsTabController } from '../../ui/tabs/reviews/reviews-tab-controller.js';
import { createLazyModule } from '../lazy-module.js';
import { createErrorNotebookController } from '../../ui/controllers/error-notebook-controller.js';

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

  const questionsGroup = createLazyModule(() =>
    import('../../ui/tabs/questions/questions-tab-group.js').then(module =>
      module.createQuestionsTabGroup({
        ...deps,
        errorNotebookController,
        studyMetricsSelectors,
        topicDiagnosisService,
      })
    )
  );
  const questionsGroupFailed = () =>
    showToast('Não foi possível abrir Questões & Simulados. Verifique a conexão e tente de novo.');
  type QuestionsGroup = Awaited<ReturnType<typeof questionsGroup.get>>;
  const questionsTabController = questionsGroup.methods(
    (g): QuestionsGroup['questionsTabController'] => g.questionsTabController,
    [
      'renderQuestoes',
      'addQuestaoRow',
      'deleteQuestaoRow',
      'editQuestion',
      'cancelQuestionEdit',
      'saveQuestionEdit',
      'toggleQuestionErrors',
      'updateQuestionDraft',
      'stepQuestionDraft',
      'updateQuestionError',
    ],
    questionsGroupFailed
  );
  const simulationsTabController = questionsGroup.methods(
    (g): QuestionsGroup['simulationsTabController'] => g.simulationsTabController,
    [
      'renderSimulados',
      'addSimuladoRow',
      'deleteSimuladoRow',
      'editSimulation',
      'cancelSimulationEdit',
      'saveSimulationEdit',
      'updateSimulationDraft',
      'toggleBreakdown',
      'addBreakdownRow',
      'updateBreakdownRow',
      'deleteBreakdownRow',
      'openSimulatedRemediation',
    ],
    questionsGroupFailed
  );
  const questionAnalyticsController = questionsGroup.methods(
    (g): QuestionsGroup['questionAnalyticsController'] => g.questionAnalyticsController,
    ['renderQuestionAnalytics', 'setSubjectId', 'setViewMode', 'setErrorAnalysisFilter'],
    questionsGroupFailed
  );
  questionsGroup.preloadWhenIdle(window);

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
