import { buildDailyExecutionModel } from '../daily-execution/build-daily-execution-model.js';

export function canGenerateAutomaticTodayPlan(state: Record<string, any>, activePlan: unknown) {
  return (
    !activePlan && Boolean((state.studySessions || []).length || (state.questoes || []).length)
  );
}

export function buildTodayViewModel({
  date,
  availableMinutes = 0,
  plan = null,
  priorities = [],
  pastPlans = [],
  sessions,
  subjects,
  activeExamTags = [],
  planScopeTags = activeExamTags,
  nextBestAction = null,
  activePlan = null,
}: any = {}) {
  const minutes = (value: unknown) => Math.max(0, Math.round(Number(value) || 0));
  const items = plan?.items || [];
  const plannedMinutes = items
    .filter((item: any) => !['skipped', 'replaced', 'deferred'].includes(item.status))
    .reduce((sum: any, item: any) => sum + minutes(item.plannedMinutes), 0);
  const executedMinutes = Math.round(
    items.reduce(
      (sum: any, item: any) => sum + Math.max(0, Number(item.executedSeconds) || 0) / 60,
      0
    )
  );
  const recoveryMinutes = pastPlans
    .filter((row: any) => row.date < date)
    .flatMap((row: any) => row.items || [])
    .filter((item: any) => !['completed', 'skipped', 'replaced', 'deferred'].includes(item.status))
    .reduce(
      (sum: any, item: any) =>
        sum +
        Math.max(
          0,
          minutes(item.plannedMinutes) - Math.round((Number(item.executedSeconds) || 0) / 60)
        ),
      0
    );
  const execution =
    Array.isArray(sessions) && Array.isArray(subjects)
      ? buildDailyExecutionModel({
          today: date,
          availableMinutes,
          dailyPlans: plan ? [plan] : [],
          sessions,
          subjects,
          activeExamTags,
          planScopeTags,
          nextBestAction,
          activePlan,
        })
      : null;
  if (execution && execution.state !== 'invalid_date')
    return {
      date,
      availableMinutes: minutes(availableMinutes),
      plannedMinutes: execution.progress!.plannedMinutes,
      executedMinutes: Math.round(execution.progress!.studiedMinutes),
      planCompletedMinutes: Math.max(
        0,
        Math.round(execution.progress!.plannedMinutes - execution.progress!.remainingMinutes)
      ),
      planRemainingMinutes: Math.max(0, Math.round(execution.progress!.remainingMinutes)),
      recoveryMinutes,
      progress: execution.progress!.progress,
      nextActivity: execution.priority!.nextItem || execution.priority!.unplannedAction || null,
      execution,
    };
  return {
    date,
    availableMinutes: minutes(availableMinutes),
    plannedMinutes,
    executedMinutes,
    planCompletedMinutes: Math.min(plannedMinutes, executedMinutes),
    planRemainingMinutes: Math.max(0, plannedMinutes - executedMinutes),
    recoveryMinutes,
    progress: plannedMinutes
      ? Math.min(100, Math.round((executedMinutes / plannedMinutes) * 100))
      : null,
    nextActivity:
      items.find(
        (item: any) => !['completed', 'skipped', 'replaced', 'deferred'].includes(item.status)
      ) ||
      priorities[0] ||
      null,
  };
}
