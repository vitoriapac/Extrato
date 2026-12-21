import { h } from 'preact';
import { initialCalendarView } from '../../ui/calendar/calendar-state.js';
import { mountPreact } from '../../ui/preact-mount.js';
import { ImportActionMenu } from '../../ui/components/ImportActionMenu.js';
import { createSubjectSearchController } from '../../ui/subjects/subject-navigation.js';
import { createCalendarTabController } from '../../ui/tabs/calendar/calendar-tab-controller.js';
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
    escapeHtml,
    escapeAttr,
    pluralize,
    appSelectors,
    services,
    analytics,
    isMobileHistoryLayout,
    activateTab,
    persistAndRender,
    showToast,
    showConfirm,
    startTimer,
    populateTimerContextControls,
    openStudyTimerFocus,
    openExamImport,
    errorCardImageStore,
  } = deps;

  const {
    getSubjectName,
    getTopicName,
    entitySubjectId,
    entitySubjectName,
    activeSubjects,
    subjectsForSelection,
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

  const subjectTopicPages = new Map<string, number>();
  const subjectSearchController = createSubjectSearchController({
    document,
    onChange: () => {
      subjectTopicPages.clear();
      subjectsTabController.renderSubjects();
    },
  });

  const subjectsReviewsGroup = createLazyModule(() =>
    import('../../ui/tabs/subjects/subjects-reviews-group.js').then(module =>
      module.createSubjectsReviewsGroup({
        ...deps,
        subjectSearchController,
        subjectTopicPages,
        studyMetricsSelectors,
        topicDiagnosisService,
        localDateFromTimestamp,
      })
    )
  );
  const subjectsReviewsFailed = () =>
    showToast(
      'Não foi possível abrir Disciplinas e Revisões. Verifique a conexão e tente de novo.'
    );
  type SubjectsReviewsGroup = Awaited<ReturnType<typeof subjectsReviewsGroup.get>>;
  const subjectsTabController = {
    ...subjectsReviewsGroup.methods(
      (g): SubjectsReviewsGroup['subjectsTabController'] => g.subjectsTabController,
      [
        'renderSubjects',
        'renderVerticalizedSyllabus',
        'setVerticalizedSyllabusActive',
        'addSubject',
        'addTopic',
        'archiveSubject',
        'archiveTopic',
        'clearSubjectFilters',
        'duplicateSubject',
        'moveSubject',
        'promptRenameSubject',
        'renameSubject',
        'requestPermanentSubjectDelete',
        'requestPermanentTopicDelete',
        'restoreSubject',
        'restoreTopic',
        'setSubjectColor',
        'setSubjectExamFilter',
        'setSubjectTopicFilter',
        'startTopicStudy',
        'toggleAllSubjects',
        'toggleNotes',
        'toggleSubject',
        'toggleTopicPrerequisite',
        'updateTopic',
        'updateTopicStatus',
        'updateTopicStrategy',
        'updateTopicTags',
      ],
      subjectsReviewsFailed
    ),
    subjectTopicPages,
  };
  const reviewsTabController = subjectsReviewsGroup.methods(
    (g): SubjectsReviewsGroup['reviewsTabController'] => g.reviewsTabController,
    [
      'renderAgenda',
      'renderAgendaFilters',
      'closeReviewRating',
      'addAgendaRow',
      'cancelAgendaEdit',
      'completeAgendaReview',
      'deleteAgendaRow',
      'editAgenda',
      'gerarAgendaAutomatica',
      'rateCompletedReview',
      'resetAdaptiveReviewDate',
      'saveAgendaEdit',
      'toggleCompletedReviews',
      'updateAgenda',
      'updateAgendaDraft',
    ],
    subjectsReviewsFailed
  );
  // Ligados aqui (e não na aba) para funcionar mesmo antes do pedaço chegar.
  document
    .getElementById?.('addSubjectBtn')
    ?.addEventListener('click', () => subjectsTabController.addSubject());
  document
    .getElementById?.('loadDefaultSubjectsBtn')
    ?.addEventListener('click', () => openExamImport?.());
  subjectsReviewsGroup.preloadWhenIdle(window);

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
    sessionService: services.sessionService,
    reviewService: services.reviewService,
    imageStore: errorCardImageStore,
    document,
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
      'createFlashcardFromQuestion',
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
      'createFlashcardFromSimulation',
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
    subjectsReviewsGroup,
    subjectsTabController,
    calendarTabController,
    reviewsTabController,
    errorNotebookController,
    questionsTabController,
    questionAnalyticsController,
    simulationsTabController,
  };
}
