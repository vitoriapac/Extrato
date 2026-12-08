import { renderPedagogicalMatrixSection } from './performance-matrix-renderer.js';
import { renderPerformanceOverview } from './performance-overview-renderer.js';
import { renderPerformanceQuestions } from './performance-questions-renderer.js';
import { renderPerformanceSimulations } from './performance-simulations-renderer.js';
import { renderPerformanceSubjects } from './performance-subjects-renderer.js';
import { renderPerformanceConsistency } from './performance-consistency-renderer.js';

export function renderPerformanceSection(
  pageModel: Record<string, any>,
  {
    range,
    today,
    activeExamTags,
    formatDate,
    escapeHtml,
    escapeAttr,
    targetScore,
    compareMode,
    subjectView,
    selectedQuestionSubjects = [],
    weeklyCapacityMinutes = null,
    nothingYet = false,
  }: any = {}
) {
  switch (pageModel.section) {
    case 'overview':
      return renderPerformanceOverview(pageModel.model, {
        range,
        today,
        activeExamTags,
        formatDate,
        escapeHtml,
        escapeAttr,
        weeklyBrief: pageModel.weeklyBrief,
        weekSummary: pageModel.weekSummary,
        preparationReading: pageModel.preparationReading,
        recommendationFollowup: pageModel.recommendationFollowup,
        comparisonModel: pageModel.comparisonModel,
        readinessChange: pageModel.readinessChange,
        excludedQuestionsCount: pageModel.excludedQuestionsCount,
        achievementProjection: pageModel.achievementProjection,
        achievementHistory: pageModel.achievementHistory,
        achievementCapacityMinutes: pageModel.achievementCapacityMinutes,
        adherenceContext: pageModel.adherenceContext,
        recoveryPlan: pageModel.recoveryPlan,
        nothingYet,
      });
    case 'questions':
      return renderPerformanceQuestions({
        ...pageModel,
        range,
        formatDate,
        escapeHtml,
        escapeAttr,
        targetScore,
        selectedQuestionSubjects,
      });
    case 'simulations':
      return renderPerformanceSimulations(pageModel.model, {
        range,
        targetScore,
        formatDate,
        escapeHtml,
        escapeAttr,
        projection: {
          model: pageModel.achievementProjection,
          history: pageModel.achievementHistory,
          capacityMinutes: pageModel.achievementCapacityMinutes,
          adherenceContext: pageModel.adherenceContext,
          recoveryPlan: pageModel.recoveryPlan,
        },
      });
    case 'subjects':
      return renderPerformanceSubjects(pageModel.model, {
        range,
        formatDate,
        escapeHtml,
        escapeAttr,
        topicDetail: pageModel.detail,
        comparison: pageModel.comparison,
        stabilityMap: pageModel.stabilityMap,
        compareMode,
        subjectView,
      });
    case 'consistency':
      return `${renderPerformanceConsistency(pageModel.model, { range, formatDate, escapeHtml, capacityMinutes: weeklyCapacityMinutes })}<div id="performanceConsistencyMuralMount" class="mt-4"></div><details class="performance-details mt-4"><summary>Turnos de estudo</summary><div class="performance-shift" id="bloco-turno"><div id="shiftEnergyMount"></div></div></details>`;
    case 'diagnosis':
      return `<div id="performanceDiagnosisMount" class="space-y-4"></div>${renderPedagogicalMatrixSection(pageModel.pedagogicalMatrix, { escapeHtml })}<div id="performanceDiagnosisGapsMount" class="space-y-4 mt-4"></div>`;
    default:
      return '';
  }
}
