import { parseLocalDate } from '../../core/date-utils.js';
import { buildHistoricalPlanningContext } from '../planning/build-historical-planning-context.js';
import { classifyEvidenceScope, indexExamTopics } from '../../domain/exams/exam-evidence-scope.js';
import { buildStrategicExecution } from '../goals/build-strategic-execution.js';
import { buildAdherenceSummary } from './build-adherence-summary.js';
import { buildPriorityAdherence } from './build-priority-adherence.js';
import { buildSubjectAdherence } from './build-subject-adherence.js';

export function buildAdherenceModel({
  start,
  end,
  today = end,
  dailyPlans = [],
  sessions = [],
  subjects = [],
  activeExamTags = [],
  // A aderência mede o plano, que cobre todas as provas ativas; o carimbo do modelo segue no foco.
  planScopeTags = activeExamTags,
  capacityHistory = [],
}: any = {}) {
  if (
    ![start, end, today].every(date => typeof date === 'string' && parseLocalDate(date)) ||
    start > end
  )
    return {
      state: 'invalid_period',
      period: null as Record<string, any> | null,
      summary: null as Record<string, any> | null,
      priority: null as Record<string, any> | null,
      subjects: [] as any[],
      items: [] as any[],
    };
  const evaluatedEnd = end < today ? end : today;
  // Archiving governs new actions, not the interpretation of past activity.
  const historicalSubjects = subjects.map((subject: any) => ({
    ...subject,
    archived: false,
    topics: (subject.topics || []).map((topic: any) => ({ ...topic, archived: false })),
  }));
  const historicalIndex = indexExamTopics(historicalSubjects);
  const included = (record: Record<string, any>) =>
    classifyEvidenceScope(record, historicalSubjects, planScopeTags, historicalIndex)
      .includedInExamMetrics;
  const scopedPlans = dailyPlans
    .filter((plan: any) =>
      Array.isArray(plan.activeExamTags) ? included({ examScope: plan.activeExamTags }) : true
    )
    .map((plan: any) => {
      const items = (plan.items || []).filter((item: any) => {
        const snapshot = item.executionSnapshot;
        return included(
          snapshot?.version === 1 ? { ...snapshot, examScope: snapshot.activeExamTags } : item
        );
      });
      // A filtered plan is not a legacy aggregate: never restore its original total.
      return {
        ...plan,
        items,
        plannedMinutes: plan.items?.length && !items.length ? 0 : plan.plannedMinutes,
      };
    });
  const execution = buildStrategicExecution({
    start,
    end: evaluatedEnd,
    today,
    dailyPlans: scopedPlans,
    sessions: sessions.filter(included),
    subjects,
  });
  return {
    version: 1,
    state: execution.reconciliation.plannedMinutes > 0 ? 'ready' : 'unplanned',
    activeExamTags: [...activeExamTags],
    period: {
      start,
      end,
      evaluatedEnd: evaluatedEnd < start ? null : evaluatedEnd,
      complete: end < today,
    },
    planningContext: buildHistoricalPlanningContext({
      dailyPlans: scopedPlans,
      capacityHistory,
      start,
      end: evaluatedEnd,
    }),
    summary: buildAdherenceSummary(execution),
    priority: buildPriorityAdherence(execution.reconciliation),
    subjects: buildSubjectAdherence(execution),
    items: execution.reconciliation.items,
    ambiguousItemCount: execution.reconciliation.ambiguousItemCount,
  };
}
