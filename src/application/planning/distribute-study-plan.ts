import { freezePlanExecution } from '../../domain/planning/plan-execution-snapshot.js';
import { PLAN_RESERVE_RATIO } from './plan-reserve.js';
const ACTIVE_STATUSES = new Set(['planned', 'in_progress', 'partial', 'completed', 'deferred']);
/** Motivo padrão de um bloco do plano semanal; a interface não o repete sob o rótulo "Plano semanal". */
export const WEEKLY_PLAN_ITEM_REASON = 'Distribuição confirmada do plano semanal';
const clampMinutes = (value: unknown) => Math.max(0, Math.round(Number(value) || 0));

function existingSourceKeys(plans: any[] | null | undefined, studyPlanId: string) {
  return new Set(
    (plans || []).flatMap((plan: any) =>
      (plan.items || [])
        .filter(
          (item: any) =>
            item.studyPlanId === studyPlanId &&
            item.studyPlanItemId &&
            ACTIVE_STATUSES.has(item.status)
        )
        .map((item: any) => item.studyPlanItemId)
    )
  );
}

export function buildDailyPlanProposal({
  studyPlan,
  existingPlans = [],
  days = [],
  dueReviews = [],
  reserveRatio = PLAN_RESERVE_RATIO,
  eligibleTopicIds = null,
  examProfileId = null,
}: any = {}) {
  if (!studyPlan?.id || !Array.isArray(studyPlan.items))
    return {
      state: 'insufficient',
      reason: 'Plano semanal ausente.',
      days: [] as any[],
      plannedMinutes: 0,
      unallocatedMinutes: 0,
    };
  const existingKeys = existingSourceKeys(existingPlans, studyPlan.id),
    ratio = Math.max(0, Math.min(0.4, Number(reserveRatio) || 0));
  const slots = (days || []).map((day: any) => {
    const existing = existingPlans
      .filter((plan: any) => plan.date === day.date)
      .flatMap((plan: any) => plan.items || [])
      .filter((item: any) => !['skipped', 'replaced'].includes(item.status))
      .reduce((sum: any, item: any) => sum + clampMinutes(item.plannedMinutes), 0);
    const available = clampMinutes(day.availableMinutes),
      reserve = Math.round(available * ratio),
      capacity = Math.max(0, available - reserve - existing);
    return {
      date: day.date,
      availableMinutes: available,
      reserveMinutes: reserve,
      existingMinutes: existing,
      remaining: capacity,
      items: [] as any[],
    };
  });
  const candidates: any[] = [];
  const allowed = (topicId: string) =>
    eligibleTopicIds === null || eligibleTopicIds.includes(topicId);
  (dueReviews || [])
    .filter(
      (review: any) =>
        review?.topicId &&
        review?.date &&
        allowed(review.topicId) &&
        !existingKeys.has(`review:${review.id}`)
    )
    .forEach((review: any, index: any) =>
      candidates.push({
        studyPlanItemId: `review:${review.id || index}`,
        subjectId: review.subjectId || null,
        topicId: review.topicId,
        subjectName: review.subjectName || '',
        topicName: review.topicName || '',
        type: 'review',
        minutes: clampMinutes(review.minutes || 25),
        dueDate: review.date,
        origin: 'review',
      })
    );
  // Alterna disciplinas (melhor tópico de cada uma, depois o segundo...): os dias são preenchidos em
  // ordem, e na ordem de nota os primeiros dias ficavam inteiros com a mesma matéria.
  const rankInSubject = new Map<unknown, number>();
  const subjectCount = new Map<unknown, number>();
  for (const item of studyPlan.items) {
    const key = item.subjectId ?? item.id;
    const rank = subjectCount.get(key) || 0;
    rankInSubject.set(item, rank);
    subjectCount.set(key, rank + 1);
  }
  studyPlan.items
    .map((item: any, index: number) => ({ item, index }))
    .sort(
      (a: { item: unknown; index: number }, b: { item: unknown; index: number }) =>
        rankInSubject.get(a.item)! - rankInSubject.get(b.item)! || a.index - b.index
    )
    .map(({ item }: { item: unknown }) => item)
    .filter((item: any) => allowed(item.topicId || item.id) && !existingKeys.has(item.id))
    .forEach((item: any) => {
      // Ordem de execução no dia: teoria antes de questões, revisão por último.
      const mixes = [
        ['study', item.activityMix?.theory],
        ['questions', item.activityMix?.questions],
        ['review', item.activityMix?.reviews],
      ].filter(([, minutes]) => clampMinutes(minutes) > 0);
      (mixes.length ? mixes : [['study', item.minutes]]).forEach(([type, minutes]) =>
        candidates.push({
          studyPlanItemId: item.id,
          subjectId: item.subjectId || null,
          topicId: item.topicId || item.id || null,
          subjectName: item.subjectName || '',
          topicName: item.topicName || '',
          type,
          prioritySnapshot: item.prioritySnapshot ? structuredClone(item.prioritySnapshot) : null,
          minutes: clampMinutes(minutes),
          dueDate: null,
          origin: 'study-plan',
        })
      );
    });
  // As revisões vencendo na agenda substituem a parcela de revisões do plano: a soma nunca passa do maior dos dois.
  const agendaReviewMinutes = candidates
    .filter(item => item.origin === 'review')
    .reduce((sum, item) => sum + item.minutes, 0);
  let toReplace = agendaReviewMinutes;
  for (const candidate of candidates) {
    if (toReplace <= 0) break;
    if (candidate.origin !== 'study-plan' || candidate.type !== 'review') continue;
    const cut = Math.min(candidate.minutes, toReplace);
    candidate.minutes -= cut;
    toReplace -= cut;
  }
  const replacedReviewMinutes = agendaReviewMinutes - toReplace;
  const toDistribute = candidates.filter(item => item.minutes > 0);
  let unallocatedMinutes = 0;
  for (const candidate of toDistribute) {
    let remaining = candidate.minutes;
    const ordered = candidate.dueDate
      ? [...slots].sort(
          (a, b) =>
            Math.abs(a.date.localeCompare(candidate.dueDate)) -
            Math.abs(b.date.localeCompare(candidate.dueDate))
        )
      : slots;
    for (const slot of ordered) {
      while (remaining > 0 && slot.remaining > 0) {
        // Teoria picada (ex.: 16 min) não rende: abaixo de 25 min o resto vai para o dia seguinte.
        const minChunk = candidate.type === 'study' ? 25 : 15;
        const chunk = Math.min(60, remaining, slot.remaining),
          minutes = chunk < minChunk && chunk < remaining ? 0 : chunk;
        if (!minutes) break;
        slot.items.push({ ...candidate, minutes });
        slot.remaining -= minutes;
        remaining -= minutes;
      }
      if (remaining <= 0) break;
    }
    unallocatedMinutes += remaining;
  }
  const proposalDays = slots
    .filter((slot: any) => slot.items.length)
    .map((slot: any) => ({
      ...slot,
      plannedMinutes: slot.items.reduce((sum: any, item: any) => sum + item.minutes, 0),
      flexMinutes: slot.reserveMinutes + slot.remaining,
    }));
  const plannedMinutes = proposalDays.reduce((sum: any, day: any) => sum + day.plannedMinutes, 0);
  return {
    state: plannedMinutes ? 'proposal' : 'insufficient',
    studyPlanId: studyPlan.id,
    activeExamTags: [...(studyPlan.activeExamTags || [])],
    examProfileId,
    days: proposalDays,
    plannedMinutes,
    unallocatedMinutes,
    // Totais da janela: a prévia usa estes valores para explicar por que parte do plano não coube.
    window: {
      availableMinutes: slots.reduce((sum: number, slot: any) => sum + slot.availableMinutes, 0),
      reserveMinutes: slots.reduce((sum: number, slot: any) => sum + slot.reserveMinutes, 0),
      existingMinutes: slots.reduce((sum: number, slot: any) => sum + slot.existingMinutes, 0),
    },
    replacedReviewMinutes,
    existingLinkedItems: existingKeys.size,
    reserveRatio: ratio,
    reason: plannedMinutes ? null : 'Não há capacidade ou itens novos para distribuir.',
  };
}

export function applyDailyPlanProposal({
  dailyPlans = [],
  proposal,
  operationId,
  now,
  idGenerator,
}: any = {}) {
  if (proposal?.state !== 'proposal' || !operationId || typeof idGenerator !== 'function')
    return { createdItems: 0, createdPlans: 0 };
  const existing = new Map<string, number>();
  for (const plan of dailyPlans)
    for (const item of plan.items || [])
      if (item.studyPlanId === proposal.studyPlanId && item.studyPlanItemId) {
        const key = `${item.studyPlanItemId}:${item.type}:${item.currentDate || plan.date}`;
        existing.set(key, (existing.get(key) || 0) + 1);
      }
  const occurrences = new Map<string, number>();
  let createdItems = 0,
    createdPlans = 0;
  proposal.days.forEach((day: any) => {
    let plan = dailyPlans.find((item: any) => item.date === day.date);
    if (!plan) {
      plan = {
        id: idGenerator('plan'),
        date: day.date,
        availableMinutes: day.availableMinutes,
        plannedMinutes: 0,
        flexMinutes: day.availableMinutes,
        createdAt: now,
        updatedAt: now,
        studyPlanId: proposal.studyPlanId,
        generationOperationId: operationId,
        items: [],
      };
      dailyPlans.push(plan);
      createdPlans++;
    }
    day.items.forEach((source: any) => {
      const key = `${source.studyPlanItemId}:${source.type}:${day.date}`;
      const occurrence = (occurrences.get(key) || 0) + 1;
      occurrences.set(key, occurrence);
      if (occurrence <= (existing.get(key) || 0)) return;
      plan.items.push({
        id: idGenerator('plan-item'),
        subjectId: source.subjectId,
        topicId: source.topicId,
        subjectName: source.subjectName,
        topicName: source.topicName,
        type: source.type,
        prioritySnapshot: source.prioritySnapshot ? structuredClone(source.prioritySnapshot) : null,
        plannedMinutes: source.minutes,
        executedSeconds: 0,
        status: 'planned',
        sessionIds: [],
        position: plan.items.length + 1,
        statusIcon: 'calendar',
        statusLabel: 'Plano semanal',
        reason:
          source.origin === 'review' ? 'Revisão prevista para o período' : WEEKLY_PLAN_ITEM_REASON,
        action:
          source.type === 'questions'
            ? 'Resolver questões'
            : source.type === 'review'
              ? source.origin === 'review'
                ? 'Revisar o tópico'
                : 'Fixar o tópico: resumo ou flashcards'
              : 'Estudar o tópico',
        recommendedQuestions: 0,
        originalDate: day.date,
        currentDate: day.date,
        rescheduleCount: 0,
        skippedReason: null,
        recommendationId: null,
        studyPlanId: proposal.studyPlanId,
        studyPlanItemId: source.studyPlanItemId,
        generationOperationId: operationId,
        createdAt: now,
      });
      freezePlanExecution(plan.items.at(-1), {
        date: day.date,
        activeExamTags: proposal.activeExamTags || [],
        examProfileId: proposal.examProfileId ?? null,
        capturedAt: now,
        studyPlanId: proposal.studyPlanId,
      });
      createdItems++;
    });
    plan.plannedMinutes = (plan.items || [])
      .filter((item: any) => !['skipped', 'replaced'].includes(item.status))
      .reduce((sum: any, item: any) => sum + clampMinutes(item.plannedMinutes), 0);
    plan.flexMinutes = Math.max(0, plan.availableMinutes - plan.plannedMinutes);
    plan.updatedAt = now;
  });
  return { createdItems, createdPlans, operationId };
}

export function undoDailyPlanGeneration({ dailyPlans = [], operationId }: any = {}) {
  let removedItems = 0;
  const protectedItems: any[] = [];
  for (let index = dailyPlans.length - 1; index >= 0; index--) {
    const plan = dailyPlans[index];
    plan.items = (plan.items || []).filter((item: any) => {
      if (item.generationOperationId !== operationId) return true;
      const executed =
        Number(item.executedSeconds) > 0 ||
        (item.sessionIds || []).length > 0 ||
        ['in_progress', 'partial', 'completed'].includes(item.status);
      if (executed) {
        protectedItems.push(item.id);
        return true;
      }
      removedItems++;
      return false;
    });
    plan.plannedMinutes = plan.items
      .filter((item: any) => !['skipped', 'replaced'].includes(item.status))
      .reduce((sum: any, item: any) => sum + clampMinutes(item.plannedMinutes), 0);
    plan.flexMinutes = Math.max(0, (Number(plan.availableMinutes) || 0) - plan.plannedMinutes);
    if (!plan.items.length && plan.generationOperationId === operationId)
      dailyPlans.splice(index, 1);
  }
  return { removedItems, protectedItems, complete: protectedItems.length === 0 };
}
