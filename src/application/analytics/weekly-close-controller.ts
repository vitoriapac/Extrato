import { freezePlanExecution } from '../../domain/planning/plan-execution-snapshot.js';
import { capturePlanPriority } from '../../domain/planning/plan-priority-snapshot.js';
export function createWeeklyCloseController({
  getModel,
  getState,
  buildProposal,
  createSnapshot,
  upsertSnapshot,
  clock,
  idGenerator,
  getDailyCapacity,
  onChanged = () => {},
  onBeforeApply = () => {},
  onApplied = () => {},
}: any = {}) {
  if (
    typeof getModel !== 'function' ||
    typeof getState !== 'function' ||
    typeof buildProposal !== 'function' ||
    typeof createSnapshot !== 'function'
  )
    throw new TypeError('Controlador de fechamento semanal requer dependências de aplicação.');
  let draft: {
    selectedIds: string[];
    proposal: Record<string, any> | null;
    proposalPeriodKey: string | null;
  } = { selectedIds: [], proposal: null, proposalPeriodKey: null };
  const view = () => ({ selectedIds: [...draft.selectedIds], proposal: draft.proposal });
  const toggle = (id: string, checked: boolean) => {
    draft.selectedIds = checked
      ? [...new Set([...draft.selectedIds, id])]
      : draft.selectedIds.filter(item => item !== id);
    draft.proposal = null;
    onChanged(view());
    return view();
  };
  const periodKey = (model: Record<string, any> | null | undefined) => {
    const period = model?.period || model?.weeklyClose?.period;
    if (!period?.start || !period?.end) return null;
    return JSON.stringify([period.start, period.end, [...(model!.activeExamTags || [])].sort()]);
  };
  const calculate = () => {
    const model = getModel(),
      close = model?.weeklyClose;
    if (!close) return null;
    const state = getState(),
      key = periodKey(model),
      active = (item: Record<string, any>) =>
        !['skipped', 'replaced', 'discarded', 'deferred'].includes(item.status);
    if (!key) return null;
    const previousIds = new Set(
      (state.weeklyCloseSnapshots || [])
        .filter((item: any) => periodKey(item) === key)
        .map((item: any) => item.id)
    );
    const applied = new Set(
      state.dailyPlans
        .flatMap((plan: any) => plan.items || [])
        .filter(
          (item: any) =>
            active(item) &&
            (item.weeklyClosePeriodKey === key || previousIds.has(item.weeklyCloseSnapshotId))
        )
        .map((item: any) => item.priorityId)
    );
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = clock.addDays(clock.today(), index + 1),
        used = state.dailyPlans
          .filter((plan: any) => plan.date === date)
          .reduce(
            (sum: any, plan: any) =>
              sum +
              (plan.items?.length
                ? plan.items
                    .filter(active)
                    .reduce(
                      (n: any, item: any) => n + Math.max(0, Number(item.plannedMinutes) || 0),
                      0
                    )
                : Math.max(0, Number(plan.plannedMinutes) || 0)),
            0
          );
      return { date, availableMinutes: Math.max(0, Math.round(getDailyCapacity(date)) - used) };
    });
    return buildProposal({
      priorities: close.priorities.filter((item: any) => !applied.has(item.priorityId)),
      selectedIds: draft.selectedIds,
      futureDays: days,
    });
  };
  const preview = () => {
    draft.proposal = calculate();
    draft.proposalPeriodKey = periodKey(getModel());
    onChanged(view());
    return draft.proposal;
  };
  const apply = () => {
    const model = getModel(),
      proposal = draft.proposal;
    if (!model || !proposal?.allocations?.length) return null;
    const fresh = calculate();
    if (
      !fresh ||
      draft.proposalPeriodKey !== periodKey(model) ||
      JSON.stringify(fresh.allocations) !== JSON.stringify(proposal.allocations)
    ) {
      draft.proposal = fresh;
      draft.proposalPeriodKey = periodKey(model);
      onChanged(view());
      return null;
    }
    const state = getState(),
      snapshot = createSnapshot(model, {
        savedAt: clock.nowISO(),
        id: idGenerator('weekly-close'),
      });
    if (!snapshot) return null;
    snapshot.priorityDecisions = (model.weeklyClose.priorities || []).map((item: any) => ({
      priorityId: item.priorityId,
      accepted: draft.selectedIds.includes(item.priorityId),
    }));
    snapshot.appliedAt = clock.nowISO();
    onBeforeApply();
    upsertSnapshot(state.weeklyCloseSnapshots, snapshot);
    for (const item of proposal.allocations) {
      let plan = state.dailyPlans.find((candidate: any) => candidate.date === item.date);
      if (!plan) {
        plan = {
          id: idGenerator('plan'),
          date: item.date,
          availableMinutes: Math.round(getDailyCapacity(item.date)),
          plannedMinutes: 0,
          flexMinutes: 0,
          createdAt: clock.nowISO(),
          updatedAt: clock.nowISO(),
          items: [],
        };
        state.dailyPlans.push(plan);
      }
      plan.availableMinutes = Math.round(getDailyCapacity(item.date));
      plan.items.push({
        id: idGenerator('plan-item'),
        subjectId: item.subjectId,
        topicId: item.topicId,
        plannedMinutes: item.minutes,
        executedSeconds: 0,
        status: 'planned',
        type: 'study',
        sessionIds: [],
        reason: item.reason,
        action: item.action,
        prioritySnapshot: capturePlanPriority(item, {
          capturedAt: clock.nowISO(),
          algorithmVersion: model.weeklyClose.algorithmVersion,
          selectedPriority: true,
        }),
        weeklyCloseSnapshotId: snapshot.id,
        weeklyClosePeriodKey: periodKey(model),
        priorityId: item.priorityId,
        originalDate: item.date,
        currentDate: item.date,
        createdAt: clock.nowISO(),
      });
      freezePlanExecution(plan.items.at(-1), {
        date: item.date,
        activeExamTags: model.activeExamTags || [],
        examProfileId: getState().examFocusId ?? null,
        capturedAt: clock.nowISO(),
      });
      plan.plannedMinutes = plan.items.reduce(
        (sum: any, row: any) => sum + (Number(row.plannedMinutes) || 0),
        0
      );
      plan.flexMinutes = Math.max(0, plan.availableMinutes - plan.plannedMinutes);
      plan.updatedAt = clock.nowISO();
    }
    const result = { snapshot, proposal };
    draft = { selectedIds: [], proposal: null, proposalPeriodKey: null };
    onApplied(result);
    return result;
  };
  return Object.freeze({ view, toggle, preview, apply });
}
