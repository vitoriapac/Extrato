import { EXAM_INTELLIGENCE_CONFIG } from '../exam-intelligence/config.js';
import { formatPlanMinutes } from '../../core/format-duration.js';
import { STRATEGY_THRESHOLDS } from '../strategy/config.js';
import { localDateFromTimestamp } from '../sessions/study-session.js';

export const ADAPTIVE_PLANNING_VERSION = 5;
export const ADAPTIVE_TRANSFER_MINUTES = EXAM_INTELLIGENCE_CONFIG.transferMinimumMinutes;
export const ADAPTIVE_TRANSFER_MAX_MINUTES = EXAM_INTELLIGENCE_CONFIG.transferMaximumMinutes;
export const ADAPTIVE_COOLDOWN_DAYS = EXAM_INTELLIGENCE_CONFIG.cooldownDays;
export const EXAM_PHASE_THRESHOLDS = Object.freeze({
  construction: 90,
  consolidation: 30,
  intensification: 14,
  finalStretch: 7,
});

/** Sem edital publicado, a falta de data é o normal: a fase vira Pré-edital em vez de cobrar a data. */
export function withPreEdital<T extends { state: string }>(phase: T, preEdital: unknown): T {
  return preEdital && phase.state === 'undated'
    ? {
        ...phase,
        label: 'Pré-edital',
        strategy:
          'Estude a base comum da área. Quando o edital sair, defina a data da prova e confira os tópicos que ficaram de fora.',
      }
    : phase;
}

/** Rótulo do cabeçalho: pré-edital sem data; com data, a fase até a prova (a data pode ser só estimada). */
export function editalPhaseLabel({
  examDate,
  preEdital,
  phaseLabel,
}: {
  examDate?: string | null;
  preEdital?: boolean | null;
  phaseLabel?: string | null;
}): string {
  if (examDate) return phaseLabel ? `Fase de ${phaseLabel.toLocaleLowerCase('pt-BR')}` : '';
  return preEdital ? 'Pré-edital' : '';
}

export function resolveExamPhase(daysToExam: unknown, thresholds = EXAM_PHASE_THRESHOLDS) {
  if (daysToExam == null || !Number.isFinite(Number(daysToExam)))
    return {
      state: 'undated',
      label: 'Prova sem data',
      strategy: 'Defina a data da prova para ajustar o foco do estudo.',
    };
  const days = Math.max(0, Math.floor(Number(daysToExam)));
  if (days > thresholds.construction)
    return {
      state: 'construction',
      label: 'Construção',
      strategy: 'Combine teoria, questões desde o início e revisões espaçadas.',
      days,
    };
  if (days > thresholds.consolidation)
    return {
      state: 'consolidation',
      label: 'Consolidação',
      strategy: 'Combine questões, revisão e tópicos ainda não cobertos.',
      days,
    };
  if (days > (thresholds.intensification ?? 14))
    return {
      state: 'intensification',
      label: 'Intensificação',
      strategy: 'Aumente o volume de questões da banca e feche lacunas prioritárias.',
      days,
    };
  if (days > thresholds.finalStretch)
    return {
      state: 'final_stretch',
      label: 'Reta final',
      strategy:
        'Concentre-se nas lacunas e nas revisões de maior impacto (85% questões e revisão).',
      days,
    };
  return {
    state: 'final_review',
    label: 'Revisão final',
    strategy: 'Priorize revisões críticas, questões e simulados.',
    days,
  };
}

const minutesValue = (value: unknown): number | null =>
  value == null || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0
    ? null
    : Math.round(Number(value));
const sameMinutes = (left: number, right: number): boolean => Math.abs(left - right) < 0.001;
const byIdentity = (left: any, right: any): number =>
  String(left.subjectId || '').localeCompare(String(right.subjectId || '')) ||
  String(left.topicId || '').localeCompare(String(right.topicId || '')) ||
  String(left.id || '').localeCompare(String(right.id || ''));
const decisionTime = (item: any) =>
  item.status === 'reverted'
    ? item.revertedAt || item.decidedAt || item.createdAt
    : item.decidedAt || item.createdAt;

function validPlanBudget(plan: any): boolean {
  const budget = minutesValue(plan?.weeklyPlannedMinutes),
    subjects = Array.isArray(plan?.subjects) ? plan.subjects : [],
    items = Array.isArray(plan?.items) ? plan.items : [];
  if (!budget || !subjects.length || !items.length) return false;
  if (plan.weeklyAvailableMinutes != null) {
    const available = minutesValue(plan.weeklyAvailableMinutes);
    if (available == null || available === 0 || budget > available) return false;
  }
  const subjectIds = subjects.map((item: any) => item.subjectId).filter(Boolean);
  if (new Set(subjectIds).size < 2 || subjectIds.length !== subjects.length) return false;
  const subjectTotal = subjects.reduce(
    (sum: number, item: any) => sum + (minutesValue(item.minutes) ?? NaN),
    0
  );
  const itemTotal = items.reduce(
    (sum: number, item: any) => sum + (minutesValue(item.minutes) ?? NaN),
    0
  );
  if (
    !Number.isFinite(subjectTotal) ||
    !Number.isFinite(itemTotal) ||
    !sameMinutes(subjectTotal, budget) ||
    !sameMinutes(itemTotal, budget)
  )
    return false;
  const grouped = new Map<string, number>(subjectIds.map((id: string) => [id, 0]));
  for (const item of items) {
    const minutes = minutesValue(item.minutes),
      capacity = minutesValue(item.capacityMinutes);
    if (!grouped.has(item.subjectId) || minutes == null || capacity == null || minutes > capacity)
      return false;
    const mix = item.activityMix,
      activityTotal = ['theory', 'questions', 'reviews'].reduce(
        (sum, key) => sum + (minutesValue(mix?.[key]) ?? NaN),
        0
      );
    if (!Number.isFinite(activityTotal) || !sameMinutes(activityTotal, minutes)) return false;
    grouped.set(item.subjectId, (grouped.get(item.subjectId) ?? 0) + minutes);
  }
  return subjects.every((subject: any) =>
    sameMinutes(grouped.get(subject.subjectId) ?? -1, subject.minutes)
  );
}

export function buildAdaptivePlanningAdvice({
  plan = null,
  candidates = [],
  history = [],
  today = localDateFromTimestamp(new Date()),
  minimumEvidence = STRATEGY_THRESHOLDS.sufficientEvidence,
}: Record<string, any> = {}) {
  const budget = Math.max(0, Number(plan?.weeklyPlannedMinutes) || 0);
  if (!validPlanBudget(plan))
    return {
      state: 'insufficient',
      reasonCode: 'invalid_plan',
      reason: 'É necessário um plano consistente, com disponibilidade e ao menos duas disciplinas.',
      algorithmVersion: ADAPTIVE_PLANNING_VERSION,
    };
  const measured = (Array.isArray(candidates) ? candidates : [])
    .filter(
      item =>
        item.subjectId && item.mastery != null && Number(item.evidenceStrength) >= minimumEvidence
    )
    .sort(byIdentity);
  const groups = plan.subjects.map((subject: any) => {
    const rows = measured.filter((item: any) => item.subjectId === subject.subjectId),
      weight = rows.reduce(
        (sum: number, item: any) => sum + Math.max(0.1, Number(item.evidenceStrength) || 0),
        0
      );
    const mastery = weight
      ? Math.round(
          rows.reduce(
            (sum: number, item: any) =>
              sum + item.mastery * Math.max(0.1, Number(item.evidenceStrength) || 0),
            0
          ) / weight
        )
      : null;
    const impact = rows.length
      ? Math.max(...rows.map((item: any) => Number(item.examImpact) || 0))
      : null;
    const need = rows.length
      ? Math.max(
          ...rows.map(
            (item: any) =>
              ((Number(item.examImpact) || 0) * Math.max(0, 100 - Number(item.mastery || 0))) / 100
          )
        )
      : 0;
    const historical =
      rows
        .filter((item: any) => item.examIntelligence?.usedHistory)
        .sort(
          (a: any, b: any) =>
            (Number(b.examImpact) || 0) * (100 - (Number(b.mastery) || 0)) -
            (Number(a.examImpact) || 0) * (100 - (Number(a.mastery) || 0))
        )[0] || null;
    const incidences = rows
      .map((item: any) => item.examIntelligence?.presencePercent)
      .filter((value: any) => typeof value === 'number' && Number.isFinite(value));
    return {
      ...subject,
      incidence: incidences.length ? Math.max(...incidences) : null,
      mastery,
      impact,
      need,
      historical,
      falling: rows.some(
        (item: any) => item.trend?.direction === 'down' || item.trend?.key === 'down'
      ),
      severeDeterioration: rows.some(
        (item: any) =>
          (item.trend?.direction === 'down' || item.trend?.key === 'down') &&
          (item.trend?.state === 'strong_down' || Number(item.trend?.delta) <= -12) &&
          Number(item.evidenceStrength) >= 0.7
      ),
      measuredTopics: rows.length,
    };
  });
  const target = groups
    .filter(
      (item: any) =>
        item.impact >= EXAM_INTELLIGENCE_CONFIG.minimumAdaptiveImpact &&
        item.need >= EXAM_INTELLIGENCE_CONFIG.minimumAdaptiveNeed &&
        (item.mastery <= 60 || item.falling)
    )
    .sort(
      (a: any, b: any) =>
        b.need - a.need || (a.mastery ?? 100) - (b.mastery ?? 100) || byIdentity(a, b)
    )[0];
  const source = groups
    .filter(
      (item: any) =>
        target &&
        item.subjectId !== target.subjectId &&
        item.mastery >= 80 &&
        !item.falling &&
        item.minutes >= 45 &&
        (item.impact == null || item.impact <= target.impact)
    )
    .sort(
      (a: any, b: any) =>
        (a.impact ?? 0) - (b.impact ?? 0) || b.mastery - a.mastery || byIdentity(a, b)
    )[0];
  if (!source || !target)
    return groups.filter((item: any) => item.measuredTopics).length < 2
      ? {
          state: 'insufficient',
          reasonCode: 'insufficient_evidence',
          reason: 'Ainda não há evidência comparável em pelo menos duas disciplinas.',
          algorithmVersion: ADAPTIVE_PLANNING_VERSION,
        }
      : {
          state: 'stable',
          reasonCode: 'no_safe_pair',
          reason:
            'Seu plano continua adequado. Os indicadores atuais não justificam retirar tempo de uma disciplina consolidada para uma lacuna prioritária.',
          algorithmVersion: ADAPTIVE_PLANNING_VERSION,
        };
  const sourceItem = plan.items
    .filter(
      (item: any) => item.subjectId === source.subjectId && item.minutes > ADAPTIVE_TRANSFER_MINUTES
    )
    .sort((a: any, b: any) => b.minutes - a.minutes || byIdentity(a, b))[0];
  const targetItem = plan.items
    .filter(
      (item: any) => item.subjectId === target.subjectId && item.capacityMinutes > item.minutes
    )
    .sort(
      (a: any, b: any) =>
        b.capacityMinutes - b.minutes - (a.capacityMinutes - a.minutes) || byIdentity(a, b)
    )[0];
  const transferMinutes = Math.min(
    ADAPTIVE_TRANSFER_MAX_MINUTES,
    Math.floor(source.minutes * 0.25),
    source.minutes - 30,
    (sourceItem?.minutes ?? 0) - ADAPTIVE_TRANSFER_MINUTES,
    (targetItem?.capacityMinutes ?? 0) - (targetItem?.minutes ?? 0)
  );
  if (transferMinutes < ADAPTIVE_TRANSFER_MINUTES)
    return {
      state: 'stable',
      reasonCode: 'capacity_constraint',
      reason:
        'Seu plano continua adequado. A capacidade disponível não permite transferir ao menos 15 minutos sem comprometer a manutenção.',
      algorithmVersion: ADAPTIVE_PLANNING_VERSION,
    };
  const recentPair = (Array.isArray(history) ? history : [])
    .filter(
      item =>
        ['applied', 'reverted'].includes(item.status) &&
        [source.subjectId, target.subjectId].includes(item.sourceSubjectId) &&
        [source.subjectId, target.subjectId].includes(item.targetSubjectId)
    )
    .sort(
      (a, b) => String(decisionTime(b)).localeCompare(String(decisionTime(a))) || byIdentity(a, b)
    )[0];
  const decisionDate = recentPair ? localDateFromTimestamp(decisionTime(recentPair)) : null;
  const elapsed = decisionDate
    ? Math.floor(
        (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${decisionDate}T00:00:00Z`)) /
          (24 * 60 * 60 * 1000)
      )
    : Infinity;
  const previousAction = recentPair?.explanationSnapshot?.action;
  const previousTarget = [previousAction?.from, previousAction?.to].find(
    item => item?.subjectId === target.subjectId
  );
  // Reusing the same decline must not repeatedly bypass the cooldown.
  const relevantDeterioration =
    recentPair?.status !== 'reverted' &&
    target.severeDeterioration &&
    target.mastery <= 45 &&
    Number.isFinite(previousTarget?.mastery) &&
    previousTarget.mastery - target.mastery >= 12;
  if (elapsed >= 0 && elapsed < ADAPTIVE_COOLDOWN_DAYS && !relevantDeterioration)
    return {
      state: 'stable',
      reasonCode: 'cooldown',
      reason:
        'Seu plano continua adequado. Um ajuste entre essas disciplinas foi aplicado há menos de duas semanas; aguarde novas evidências antes de outra transferência.',
      algorithmVersion: ADAPTIVE_PLANNING_VERSION,
    };
  const rationale = [
    `Disciplina de origem consolidada: domínio ${source.mastery}/100; impacto ${source.impact == null ? 'sem dados' : `${source.impact}/100`}.`,
    target.falling
      ? 'Disciplina de destino com tendência recente em queda.'
      : `Disciplina de destino com domínio ${target.mastery}/100.`,
    `Impacto da disciplina de destino na prova: ${target.impact}/100.`,
    ...(target.historical
      ? [
          `Histórico validado em ${target.historical.topicName || 'tópico da disciplina'}: ${target.historical.examIntelligence.presentExamCount} de ${target.historical.examIntelligence.analyzedExamCount} provas; base histórica ${target.historical.examIntelligence.confidenceLabel.toLowerCase()}.`,
        ]
      : []),
    `A transferência mantém a carga semanal em ${formatPlanMinutes(budget)}. O bloco fica entre ${formatPlanMinutes(ADAPTIVE_TRANSFER_MINUTES)} e ${formatPlanMinutes(ADAPTIVE_TRANSFER_MAX_MINUTES)}.`,
    ...(elapsed >= 0 && elapsed < ADAPTIVE_COOLDOWN_DAYS && relevantDeterioration
      ? [
          'Exceção ao intervalo de duas semanas: queda relevante de domínio, confirmada por evidência forte.',
        ]
      : []),
  ];
  return {
    state: 'proposal',
    reasonCode: 'transfer_proposed',
    algorithmVersion: ADAPTIVE_PLANNING_VERSION,
    transferMinutes,
    weeklyBudgetMinutes: budget,
    from: {
      subjectId: source.subjectId,
      name: source.subjectName,
      beforeMinutes: source.minutes,
      afterMinutes: source.minutes - transferMinutes,
      mastery: source.mastery,
      impact: source.impact,
      incidence: source.incidence,
    },
    to: {
      subjectId: target.subjectId,
      name: target.subjectName,
      beforeMinutes: target.minutes,
      afterMinutes: target.minutes + transferMinutes,
      mastery: target.mastery,
      impact: target.impact,
      incidence: target.incidence,
      falling: target.falling,
    },
    reason:
      'A proposta move tempo de um conteúdo consolidado para uma lacuna relevante sem aumentar a carga semanal.',
    rationale,
    applied: false,
  };
}

const scaleMix = (mix: any, minutes: number) => {
  const keys = ['theory', 'questions', 'reviews'],
    total = keys.reduce((sum, key) => sum + (Number(mix?.[key]) || 0), 0);
  if (!total) return { theory: minutes, questions: 0, reviews: 0 };
  const next: Record<string, number> = Object.fromEntries(
    keys.map(key => [key, Math.floor((minutes * (Number(mix[key]) || 0)) / total)])
  );
  next[keys.sort((a, b) => (Number(mix[b]) || 0) - (Number(mix[a]) || 0))[0]] +=
    minutes - Object.values(next).reduce((sum, value) => sum + value, 0);
  return next;
};

export function applyAdaptivePlanningAdvice(plan: any, advice: any) {
  if (
    advice?.state !== 'proposal' ||
    advice.applied ||
    !validPlanBudget(plan) ||
    !advice.from?.subjectId ||
    !advice.to?.subjectId ||
    advice.from.subjectId === advice.to.subjectId
  )
    return null;
  const budget = minutesValue(plan.weeklyPlannedMinutes),
    requested = minutesValue(advice.transferMinutes);
  if (
    budget == null ||
    requested == null ||
    requested < ADAPTIVE_TRANSFER_MINUTES ||
    requested > ADAPTIVE_TRANSFER_MAX_MINUTES ||
    !sameMinutes(minutesValue(advice.weeklyBudgetMinutes) ?? -1, budget)
  )
    return null;
  const fromSubject = plan.subjects.find((item: any) => item.subjectId === advice.from.subjectId),
    toSubject = plan.subjects.find((item: any) => item.subjectId === advice.to.subjectId);
  if (
    !fromSubject ||
    !toSubject ||
    !sameMinutes(fromSubject.minutes, advice.from.beforeMinutes) ||
    !sameMinutes(toSubject.minutes, advice.to.beforeMinutes)
  )
    return null;
  const from = plan.items
    .filter(
      (item: any) =>
        item.subjectId === advice.from.subjectId && item.minutes > ADAPTIVE_TRANSFER_MINUTES
    )
    .sort((a: any, b: any) => b.minutes - a.minutes || byIdentity(a, b))[0];
  const to = plan.items
    .filter(
      (item: any) => item.subjectId === advice.to.subjectId && item.capacityMinutes > item.minutes
    )
    .sort(
      (a: any, b: any) =>
        b.capacityMinutes - b.minutes - (a.capacityMinutes - a.minutes) || byIdentity(a, b)
    )[0];
  if (
    !from ||
    !to ||
    requested > from.minutes - ADAPTIVE_TRANSFER_MINUTES ||
    requested > to.capacityMinutes - to.minutes
  )
    return null;
  if (
    !sameMinutes(advice.from.afterMinutes, fromSubject.minutes - requested) ||
    !sameMinutes(advice.to.afterMinutes, toSubject.minutes + requested)
  )
    return null;
  const moved = requested;
  const next = structuredClone(plan),
    source = next.items.find((item: any) => item.id === from.id),
    target = next.items.find((item: any) => item.id === to.id);
  source.minutes -= moved;
  target.minutes += moved;
  source.activityMix = scaleMix(source.activityMix, source.minutes);
  target.activityMix = scaleMix(target.activityMix, target.minutes);
  next.subjects = next.subjects.map((item: any) =>
    item.subjectId === advice.from.subjectId
      ? { ...item, minutes: item.minutes - moved }
      : item.subjectId === advice.to.subjectId
        ? { ...item, minutes: item.minutes + moved }
        : item
  );
  next.maintenanceMinutes = next.items
    .filter((item: any) => item.covered)
    .reduce((sum: number, item: any) => sum + item.minutes, 0);
  next.adaptiveAdvice = { ...advice, transferMinutes: moved, applied: true };
  return validPlanBudget(next) &&
    sameMinutes(next.weeklyPlannedMinutes, budget) &&
    sameMinutes(next.weeklyAvailableMinutes ?? budget, plan.weeklyAvailableMinutes ?? budget)
    ? next
    : null;
}
