import { scoreStudyDecision } from './study-decision.js';
import { usableMinutes } from './planning/plan-reserve.js';
import { describeScoreEvidence } from '../domain/analytics/score-evidence.js';
import {
  canStudy,
  needsMaintenance,
  sessionMinutes,
  resolveStudyEligibility,
} from '../domain/study-eligibility.js';

// Same block the review queue and the recovery mission use.
const REVIEW_BLOCK_MINUTES = 15;

const positive = (value: unknown) =>
  Number.isFinite(Number(value)) && Number(value) > 0 ? Math.round(Number(value)) : 0;

export function buildStudyPlan({
  topics = [],
  weeklyAvailableMinutes = 0,
  weeksUntilExam = 0,
  prerequisiteTopics,
}: any = {}) {
  const candidates = resolveStudyEligibility(topics, prerequisiteTopics);
  const active = candidates.filter(
    item =>
      item &&
      !item.archived &&
      (!item.completed || item.covered) &&
      (!item.covered || needsMaintenance(item))
  );
  const blockedTopics = active
    .filter(item => item.blockedPrerequisites?.length)
    .map(item => ({
      id: item.id,
      topicName: item.topicName,
      prerequisites: item.blockedPrerequisites,
    }));
  const effort = (item: any) =>
    item.covered
      ? sessionMinutes(item, 60)
      : positive(item.remainingMinutes ?? item.estimatedMinutes);
  const missingEffort = active
    .filter(item => !item.covered && (item.remainingMinutes ?? item.estimatedMinutes) == null)
    .map(item => item.id);
  const configured = active.filter(
    item => effort(item) > 0 && canStudy(item, { ignoreToday: true })
  );
  const availability = positive(weeklyAvailableMinutes),
    weeks = Math.max(0, Math.ceil(Number(weeksUntilExam) || 0));
  const remainingMinutes = active
    .filter(item => !item.covered)
    .reduce((sum, item) => sum + effort(item), 0);
  // Weekly maintenance: fragile topics (low mastery) keep their weekly session; the others count only
  // when a review is actually due (overdue or today), one review block each. Spaced review does not
  // revisit every covered topic every week, so retention signals alone wait for the review to come due.
  // shortcut: reviews due later this week are not counted until they come due; pass the agenda if that matters.
  const maintenanceMinutes = configured
    .filter(item => item.covered)
    .reduce(
      (sum, item) =>
        sum +
        (item.masteryGap != null && item.masteryGap > 40
          ? effort(item)
          : Number(item.reviewUrgency) >= 40
            ? REVIEW_BLOCK_MINUTES
            : 0),
      0
    );
  const weeklyNeedMinutes =
    weeks > 0 ? Math.ceil(remainingMinutes / weeks) + maintenanceMinutes : null;
  const weeklyBalanceMinutes = weeklyNeedMinutes === null ? null : availability - weeklyNeedMinutes;
  const paceState =
    weeklyBalanceMinutes === null
      ? 'insufficient'
      : weeklyBalanceMinutes < 0
        ? 'deficit'
        : weeklyBalanceMinutes > 0
          ? 'surplus'
          : 'balanced';
  const base = {
    weeklyAvailableMinutes: availability,
    weeksUntilExam: weeks,
    remainingMinutes,
    maintenanceMinutes,
    weeklyNeedMinutes,
    weeklyBalanceMinutes,
    paceState,
    missingEffort,
    blockedTopics,
  };
  if (!configured.length || availability <= 0 || weeks <= 0)
    return {
      ...base,
      state: 'insufficient',
      items: [] as any[],
      subjects: [] as any[],
      activityMix: { theory: 0, questions: 0, reviews: 0 },
      confidence: 0,
    };
  // Reserve one usable block when the average weekly need is smaller, without exceeding total remaining effort.
  const minimumUsefulMinutes = Math.min(15, remainingMinutes + maintenanceMinutes);
  // O plano ocupa a capacidade informada (menos a reserva), não só o ritmo mínimo até a prova: com
  // folga, quem disse ter 17 h por semana recebia ~3 h e achava o plano quebrado. Adiantar o edital
  // deixa a reta final para revisão. Nunca passa do esforço que ainda falta.
  const weeklyBudget = Math.min(
    usableMinutes(availability),
    Math.max(weeklyNeedMinutes!, minimumUsefulMinutes, remainingMinutes + maintenanceMinutes)
  );
  // Empate desfeito pela ordem do edital (a lista chega nela): o id é um UUID, e quem começa do zero
  // recebia um tópico sorteado (ex.: INSS abria com "Pensão especial – Talidomida").
  const scored = configured
    .map((item, order) => ({ ...scoreStudyDecision(item), capacityMinutes: effort(item), order }))
    .sort((a, b) => b.score - a.score || a.order - b.order);
  const totalScore = scored.reduce((sum, item) => sum + Math.max(1, item.score), 0);
  // Slices under one study block go back to the budget (unless the whole topic is that short); the queue below reassigns them by priority.
  const MIN_BLOCK_MINUTES = 15;
  const NEW_TOPIC_MIN_MINUTES = 40;
  const allocations = new Map<string, number>(
    scored.map(item => {
      const share = Math.min(
        item.capacityMinutes,
        Math.floor((weeklyBudget * Math.max(1, item.score)) / totalScore)
      );
      // Tópico novo pede teoria + questões no mesmo bloco: abaixo de 40 min virava 25 min só de teoria
      // espalhados por 20+ tópicos na semana, sem nenhuma questão. A sobra concentra em menos tópicos.
      const minBlock = item.covered ? MIN_BLOCK_MINUTES : NEW_TOPIC_MIN_MINUTES;
      return [item.id, share < minBlock && share < item.capacityMinutes ? 0 : share];
    })
  );
  let unallocated =
    weeklyBudget - [...allocations.values()].reduce((sum: number, value: number) => sum + value, 0);
  // A sobra vai em rodadas de um bloco, alternando disciplinas (melhor tópico de cada uma, depois o
  // segundo...): sem isso, a semana inteira ia para os tópicos de maior nota, quase sempre da mesma matéria.
  const rankInSubject = new Map<string, number>();
  const seen = new Map<string, number>();
  for (const item of scored) {
    const key = String(item.subjectId ?? item.id);
    const rank = seen.get(key) || 0;
    rankInSubject.set(item.id, rank);
    seen.set(key, rank + 1);
  }
  const fillOrder = scored
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) => rankInSubject.get(a.item.id)! - rankInSubject.get(b.item.id)! || a.index - b.index
    )
    .map(entry => entry.item);
  const LEFTOVER_BLOCK_MINUTES = 60;
  for (let progressed = true; unallocated > 0 && progressed;) {
    progressed = false;
    for (const item of fillOrder) {
      if (unallocated <= 0) break;
      const current = allocations.get(item.id) || 0,
        extra = Math.min(item.capacityMinutes - current, unallocated, LEFTOVER_BLOCK_MINUTES);
      if (extra <= 0) continue;
      const total = current + extra;
      const tooShort = total < NEW_TOPIC_MIN_MINUTES && total < item.capacityMinutes;
      if (!item.covered && tooShort && weeklyBudget >= NEW_TOPIC_MIN_MINUTES) continue;
      allocations.set(item.id, total);
      unallocated -= extra;
      progressed = true;
    }
  }
  const items = scored
    .map(item => {
      const minutes: number = allocations.get(item.id) || 0;
      const retentionNeed = item.retentionRisk ?? item.retentionNeed;
      const reviewShare = item.covered
        ? retentionNeed >= 40 || item.reviewUrgency >= 40
          ? 0.6
          : 0.3
        : retentionNeed >= 60
          ? 0.35
          : 0.2;
      const reviews =
        item.covered && minutes >= 30
          ? Math.max(15, Math.min(minutes - 15, Math.round(minutes * reviewShare)))
          : Math.round(minutes * reviewShare);
      const questions = item.covered
        ? minutes - reviews
        : Math.min(minutes - reviews, Math.round(minutes * (item.masteryGap >= 60 ? 0.4 : 0.3)));
      const activityMix: Record<string, number> = {
        theory: minutes - reviews - questions,
        questions,
        reviews,
      };
      // Avoid creating fragments that the daily distributor cannot schedule.
      const largest = Object.keys(activityMix).sort((a, b) => activityMix[b] - activityMix[a])[0];
      for (const key of Object.keys(activityMix))
        if (key !== largest && activityMix[key] > 0 && activityMix[key] < 15) {
          activityMix[largest] += activityMix[key];
          activityMix[key] = 0;
        }
      return { ...item, minutes, activityMix };
    })
    .filter(item => item.minutes > 0);
  const subjectMap = new Map();
  items.forEach(item => {
    const current = subjectMap.get(item.subjectId) || {
      subjectId: item.subjectId,
      subjectName: item.subjectName,
      minutes: 0,
    };
    current.minutes += item.minutes;
    subjectMap.set(item.subjectId, current);
  });
  const activityMix = items.reduce(
    (sum, item) => ({
      theory: sum.theory + item.activityMix.theory,
      questions: sum.questions + item.activityMix.questions,
      reviews: sum.reviews + item.activityMix.reviews,
    }),
    { theory: 0, questions: 0, reviews: 0 }
  );
  const coverage = active.length ? configured.length / active.length : 0;
  const strategicCoverage =
    configured.filter(item => item.examImpact != null).length / configured.length;
  const confidence = Math.round((coverage * 0.65 + strategicCoverage * 0.35) * 100) / 100;
  const measured = configured.filter(item => item.evidenceStrength != null);
  const evidence = describeScoreEvidence({
    completeness: confidence,
    evidenceStrength: measured.length
      ? measured.reduce((sum, item) => sum + item.evidenceStrength, 0) / configured.length
      : null,
  });
  return {
    ...base,
    maintenanceMinutes: items
      .filter(item => item.covered)
      .reduce((sum, item) => sum + item.minutes, 0),
    state: confidence >= 0.75 ? 'ready' : 'estimated',
    weeklyPlannedMinutes: items.reduce((sum, item) => sum + item.minutes, 0),
    items,
    subjects: [...subjectMap.values()].sort((a, b) => b.minutes - a.minutes),
    activityMix,
    confidence,
    confidenceLabel: evidence.completenessLabel,
    evidence,
  };
}
