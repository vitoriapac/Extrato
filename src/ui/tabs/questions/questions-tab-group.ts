import { ERROR_CATEGORIES } from '../../../domain/diagnostics/error-categories.js';
import { planErrorReviews } from '../../../application/reviews/plan-error-reviews.js';
import {
  buildWeeklyNotebook,
  formatWeeklyNotebook,
} from '../../../application/questions/build-weekly-notebook.js';
import { guardEntitlementLimit } from '../../../application/billing/paywall-triggers.js';
import { createQuestionsTabController } from './questions-tab-controller.js';
import { createQuestionAnalyticsController } from './question-analytics-controller.js';
import { createSimulationsTabController } from './simulations-tab-controller.js';

/** Controladores da aba Questões & Simulados, num pedaço carregado só quando a aba é usada. */
export function createQuestionsTabGroup(d: Record<string, any>) {
  const {
    document,
    window,
    getState,
    services,
    listViewState,
    errorNotebookController,
    persistAndRender,
    showToast,
    showConfirm,
    pluralize,
    uid,
    todayISO,
    nowISO,
    escapeHtml,
    escapeAttr,
    isMobileHistoryLayout,
    studyMetricsSelectors,
    topicDiagnosisService,
  } = d;
  const {
    formatDatePt,
    getSubjectName,
    getTopicName,
    entitySubjectId,
    activeSubjects,
    activeTopics,
    subjectsForSelection,
    topicsForSelection,
    addDays,
  } = d.appSelectors;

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
    buildWeeklyNotebook: () =>
      buildWeeklyNotebook(d.analytics?.studyCandidateService?.intelligenceCandidates?.() || [], {
        banca: getState().metas?.examBanca || getState().examBlueprint?.banca || null,
        subjectName: getSubjectName,
        topicName: getTopicName,
      }),
    copyWeeklyNotebook: notebook => {
      const text = formatWeeklyNotebook(notebook);
      const fallback = () => window.prompt?.('Copie a lista do caderno da semana:', text);
      const clipboard = window.navigator?.clipboard;
      if (!clipboard?.writeText) return fallback();
      clipboard
        .writeText(text)
        .then(
          () => showToast('Lista copiada. Use os tópicos no filtro do seu banco de questões.'),
          fallback
        );
    },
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

  let simulationsTabController: ReturnType<typeof createSimulationsTabController> | undefined;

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

  return { questionsTabController, questionAnalyticsController, simulationsTabController };
}
