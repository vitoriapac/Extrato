import { pluralize } from '../../core/utils.js';
import { parseLocalDate } from '../../core/date-utils.js';
import { STARTER_PACKS, type StarterPack } from '../../domain/onboarding/starter-packs.js';
import {
  validateRoutineSustainability,
  type RoutineSustainabilityResult,
} from '../../domain/onboarding/routine-sustainability.js';
import {
  CANDIDATE_PROFILE_LIST,
  normalizeCandidateProfile,
  resolveEffectiveExamPhase,
} from '../../domain/onboarding/candidate-profile.js';
import { KNOWN_BANCAS } from '../../domain/questions/bancas.js';
import { suggestBancaRatios } from '../../domain/planning/banca-strategy-policy.js';

export type { StarterPack, RoutineSustainabilityResult };

export interface ExamDateShortcut {
  offsetDays: number;
  label: string;
  sublabel: string;
}

export const EXAM_DATE_SHORTCUTS: readonly ExamDateShortcut[] = Object.freeze([
  { offsetDays: 90, label: '3 meses', sublabel: 'Reta curta' },
  { offsetDays: 180, label: '6 meses', sublabel: 'Prazo longo' },
  { offsetDays: 365, label: '1 ano', sublabel: 'Base longa' },
]);

export interface AvailabilityPreset {
  id: string;
  label: string;
  weeklyHours: number;
  hoursByDay: Record<string, number>;
}

export const AVAILABILITY_PRESETS: readonly AvailabilityPreset[] = Object.freeze([
  {
    id: 'work_study',
    label: 'Trabalho + Estudo (14h/sem)',
    weeklyHours: 14,
    hoursByDay: { '0': 0, '1': 2, '2': 2, '3': 2, '4': 2, '5': 2, '6': 4 },
  },
  {
    id: 'intensive',
    label: 'Dedicação Intensa (28h/sem)',
    weeklyHours: 28,
    hoursByDay: { '0': 0, '1': 4.5, '2': 4.5, '3': 4.5, '4': 4.5, '5': 5, '6': 5 },
  },
  {
    id: 'light_habit',
    label: 'Ritmo Leve (10h30/sem)',
    weeklyHours: 10.5,
    hoursByDay: { '0': 1.5, '1': 1.5, '2': 1.5, '3': 1.5, '4': 1.5, '5': 1.5, '6': 1.5 },
  },
]);

export function formatWeeklyAvailabilitySummary(
  hoursByDay: Record<string, unknown> | null | undefined
): string {
  const labels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const fmt = (h: number) => {
    const rounded = Math.round(h * 100) / 100;
    return `${String(rounded).replace('.', ',')}h`;
  };
  const values = order.map(d => ({
    day: d,
    label: labels[d],
    hours: Math.max(0, Number(hoursByDay?.[String(d)]) || 0),
  }));
  if (values.every(v => v.hours === 0)) return 'Nenhum dia definido ainda';

  const segments: string[] = [];
  let i = 0;
  while (i < values.length) {
    const curr = values[i];
    let j = i;
    while (j + 1 < values.length && values[j + 1].hours === curr.hours) {
      j++;
    }
    const rangeLabel = i === j ? curr.label : `${curr.label}–${values[j].label}`;
    segments.push(curr.hours > 0 ? `${rangeLabel} ${fmt(curr.hours)}` : `${rangeLabel} folga`);
    i = j + 1;
  }
  return segments.join(' · ');
}

export function applyOnboardingDateShortcut(todayStr: string, offsetDays: number): string {
  const parsed = parseLocalDate(todayStr) || new Date();
  const target = new Date(parsed.getTime());
  target.setDate(target.getDate() + Math.max(0, Number(offsetDays) || 0));
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface PlanFeasibilityResult {
  status: 'comfortable' | 'balanced' | 'tight' | 'deficit';
  totalAvailableHours: number;
  totalNeededHours: number;
  coverageRatio: number;
  badgeText: string;
  verdictMessage: string;
}

export function calculatePlanFeasibility({
  availableWeeklyMinutes = 0,
  estimatedNeedMinutes = 0,
  weeksUntilExam = null,
}: {
  availableWeeklyMinutes?: number;
  estimatedNeedMinutes?: number;
  weeksUntilExam?: number | null;
}): PlanFeasibilityResult | null {
  if (
    !weeksUntilExam ||
    weeksUntilExam <= 0 ||
    availableWeeklyMinutes <= 0 ||
    estimatedNeedMinutes <= 0
  ) {
    return null;
  }
  const totalAvailableMinutes = availableWeeklyMinutes * weeksUntilExam;
  const coverageRatio = totalAvailableMinutes / estimatedNeedMinutes;
  const totalAvailableHours = Math.round((totalAvailableMinutes / 60) * 10) / 10;
  const totalNeededHours = Math.round((estimatedNeedMinutes / 60) * 10) / 10;

  if (coverageRatio >= 1.25) {
    return {
      status: 'comfortable',
      totalAvailableHours,
      totalNeededHours,
      coverageRatio: Math.round(coverageRatio * 100) / 100,
      badgeText: 'Com folga',
      verdictMessage:
        'O prazo cobre o edital com folga. Usando suas horas, você termina a teoria antes da prova e chega à reta final só revisando.',
    };
  }
  if (coverageRatio >= 1.0) {
    return {
      status: 'balanced',
      totalAvailableHours,
      totalNeededHours,
      coverageRatio: Math.round(coverageRatio * 100) / 100,
      badgeText: 'Equilibrado',
      verdictMessage: 'Ritmo equilibrado. A carga cobre o edital até a data prevista.',
    };
  }
  if (coverageRatio >= 0.75) {
    const missingHours = Math.max(
      1,
      Math.round((estimatedNeedMinutes - totalAvailableMinutes) / 60)
    );
    return {
      status: 'tight',
      totalAvailableHours,
      totalNeededHours,
      coverageRatio: Math.round(coverageRatio * 100) / 100,
      badgeText: 'Atenção',
      verdictMessage: `Ritmo apertado. Recomenda-se reservar ~${missingHours}h a mais para não acumular revisões.`,
    };
  }
  const coveredPercent = Math.min(99, Math.max(10, Math.round(coverageRatio * 100)));
  return {
    status: 'deficit',
    totalAvailableHours,
    totalNeededHours,
    coverageRatio: Math.round(coverageRatio * 100) / 100,
    badgeText: 'Priorização Crítica',
    verdictMessage: `Déficit de prazo. Com sua disponibilidade, cerca de ${coveredPercent}% do edital será coberto. O Extrato de Estudos concentrará suas horas nos assuntos de maior peso para maximizar sua nota.`,
  };
}

const CONTENT_PATHS = Object.freeze([
  { action: 'import', label: 'Carregar edital do catálogo', primary: true },
  { action: 'paste-syllabus', label: 'Colar texto do edital (PDF)' },
  { action: 'structured', label: 'Importar JSON ou CSV' },
  { action: 'manual', label: 'Cadastrar manualmente' },
]);

export const isValidOnboardingTopic = (topic: { archived?: boolean; name?: unknown }) =>
  !topic.archived && typeof topic.name === 'string' && topic.name.trim().length > 0;

export function buildOnboardingViewModel({
  examDate = null,
  hoursByDay = {},
  subjects = [],
  sessions = [],
  questions = [],
  dailyPlans = [],
  studyPlans = null,
  planPreview = null,
  currentStep = null,
  today = null,
  presets = [],
  presetId = null,
  customExamName = null,
  candidateProfile = 'iniciante',
  examBanca = null,
  activityMixOverride = null,
}: any = {}) {
  type Row = Record<string, any>;
  const hasGoal = Boolean(examDate),
    goalSkipped = !examDate && ['availability', 'content', 'plan'].includes(currentStep),
    availableMinutes = (Object.values(hoursByDay || {}) as any[]).reduce(
      (sum, hours) => sum + Math.max(0, Number(hours) || 0) * 60,
      0
    ),
    hasAvailability = availableMinutes > 0,
    hasContent = (subjects || []).some(
      (subject: Row) => !subject.archived && (subject.topics || []).some(isValidOnboardingTopic)
    ),
    hasPlan = Array.isArray(studyPlans)
      ? studyPlans.length > 0
      : (dailyPlans || []).some((plan: Row) => (plan.items || []).length > 0),
    hasHistory = (sessions || []).length > 0 || (questions || []).length > 0;
  const steps: Array<{
    id: string;
    label: string;
    complete: boolean;
    skipped?: boolean;
    status?: string;
  }> = [
    {
      id: 'goal',
      label: 'Concurso e prova',
      complete: hasGoal || goalSkipped,
      skipped: goalSkipped,
    },
    { id: 'availability', label: 'Disponibilidade', complete: hasAvailability },
    { id: 'content', label: 'Edital ou matérias', complete: hasContent },
    { id: 'plan', label: 'Prévia e Hoje', complete: hasPlan || hasHistory },
  ];
  // Prefilled defaults must not show later steps as done before the user reaches them.
  steps.forEach((step, index) => {
    if (index > 0 && !steps[index - 1].complete) step.complete = false;
  });
  const next = steps.find(step => !step.complete) || null;
  for (const step of steps)
    step.status = step.skipped
      ? 'skipped'
      : step.complete
        ? 'complete'
        : step === next
          ? 'current'
          : 'pending';
  const requestedIndex = steps.findIndex(step => step.id === currentStep),
    currentIndex =
      requestedIndex >= 0
        ? requestedIndex
        : Math.max(
            0,
            steps.findIndex(step => step === next)
          ),
    current = steps[currentIndex];
  const selectedPreset = (presets || []).find((preset: Row) => preset.id === presetId) || null;
  const examDay = parseLocalDate(examDate),
    currentDay = parseLocalDate(today);
  const activeSubjects = (subjects || []).filter(
      (subject: Row) => !subject.archived && (subject.topics || []).some(isValidOnboardingTopic)
    ),
    topicCount = activeSubjects.reduce(
      (sum: number, subject: Row) => sum + subject.topics.filter(isValidOnboardingTopic).length,
      0
    ),
    estimatedNeedMinutes = activeSubjects.reduce(
      (sum: number, subject: Row) =>
        sum +
        subject.topics
          .filter(isValidOnboardingTopic)
          .reduce(
            (total: number, topic: Row) =>
              total + Math.max(15, Number(topic.estimatedStudyMinutes) || 60),
            0
          ),
      0
    ),
    days =
      examDay && currentDay
        ? Math.max(0, Math.ceil((examDay.getTime() - currentDay.getTime()) / 86400000))
        : null;
  const subjectModels = activeSubjects.map((subject: Row) => {
    const levels: string[] = subject.topics
        .filter(isValidOnboardingTopic)
        .map((topic: Row) => topic.difficulty || 'Médio'),
      level = levels.includes('Difícil')
        ? 'Difícil'
        : levels.every(value => value === 'Fácil')
          ? 'Fácil'
          : 'Médio';
    return { id: subject.id, name: subject.name, level };
  });
  // Um tópico por disciplina antes de repetir matéria: a amostra mostra que o plano varia as disciplinas.
  const previewItems: Row[] = planPreview?.items || [];
  const seenSubjects = new Set<unknown>();
  const sampleItems = [
    ...previewItems.filter(
      item => !seenSubjects.has(item.subjectId) && seenSubjects.add(item.subjectId)
    ),
    ...previewItems,
  ].filter((item, index, list) => list.indexOf(item) === index);
  const firstActivities = sampleItems.slice(0, 5).map((item: Row) => ({
    subject: item.subjectName || 'Sem disciplina',
    topic: item.topicName || item.name || 'Tópico sem nome',
    minutes: Math.max(0, Number(item.minutes) || 0),
  }));
  // A lista mostra 5; o resto vira "e mais N tópicos" para o total alocado bater com o que se lê.
  const moreActivitiesCount = Math.max(0, sampleItems.length - firstActivities.length);
  // Matérias do edital escolhido que não entraram (ex.: limite do plano gratuito): a prévia avisa.
  const activeKeys = new Set(
    activeSubjects.flatMap((subject: Row) => [subject.catalogId, subject.name].filter(Boolean))
  );
  const leftOutSubjects: string[] = activeSubjects.length
    ? (selectedPreset?.subjects || [])
        .filter(
          (subject: Row) => !activeKeys.has(subject.catalogId) && !activeKeys.has(subject.name)
        )
        .map((subject: Row) => String(subject.name))
    : [];
  const weeklyPlannedMinutes = (planPreview?.items || []).reduce(
    (sum: number, item: Row) => sum + Math.max(0, Number(item.minutes) || 0),
    0
  );
  const canConfigurePlan = hasGoal && hasAvailability && hasContent,
    hasEligibleActivities = planPreview?.state !== 'insufficient' && firstActivities.length > 0,
    hasLightStarterAllocation =
      canConfigurePlan &&
      hasEligibleActivities &&
      availableMinutes > 0 &&
      weeklyPlannedMinutes > 0 &&
      weeklyPlannedMinutes < Math.min(180, availableMinutes * 0.25);
  const planReasons = [...(planPreview?.reasons || [])];
  if (!hasEligibleActivities && canConfigurePlan) {
    if (planPreview?.reason) planReasons.push(planPreview.reason);
    if (planPreview?.missingEffort?.length)
      planReasons.push(
        `${pluralize(planPreview.missingEffort.length, 'tópico', 'tópicos')} sem esforço estimado.`
      );
    if (planPreview?.blockedTopics?.length)
      planReasons.push(
        `${pluralize(planPreview.blockedTopics.length, 'tópico', 'tópicos')} aguardam pré-requisitos.`
      );
    if (!planReasons.length)
      planReasons.push('Revise esforço, pré-requisitos e disponibilidade para liberar atividades.');
  }

  let activeDateShortcut: number | null = null;
  if (examDate && today) {
    for (const shortcut of EXAM_DATE_SHORTCUTS) {
      if (applyOnboardingDateShortcut(today, shortcut.offsetDays) === examDate) {
        activeDateShortcut = shortcut.offsetDays;
        break;
      }
    }
  }

  let activeAvailabilityPreset: string | null = null;
  if (hoursByDay && typeof hoursByDay === 'object') {
    for (const preset of AVAILABILITY_PRESETS) {
      const matches = Object.entries(preset.hoursByDay).every(([d, h]) => {
        return (Number(hoursByDay[d]) || 0) === h;
      });
      if (matches) {
        activeAvailabilityPreset = preset.id;
        break;
      }
    }
  }

  const weeksUntilExam = days == null ? null : Math.ceil(days / 7);
  const planFeasibility = calculatePlanFeasibility({
    availableWeeklyMinutes: availableMinutes,
    estimatedNeedMinutes,
    weeksUntilExam,
  });

  const routineSustainability = validateRoutineSustainability({
    hoursByDay,
    weeklyHours: availableMinutes / 60,
  });

  const normalizedCandidateProfile = normalizeCandidateProfile(candidateProfile);
  const effectivePhase = resolveEffectiveExamPhase(days, normalizedCandidateProfile);
  const bancaStrategy = suggestBancaRatios({
    banca: examBanca,
    phaseState: effectivePhase.state,
    candidateProfile: normalizedCandidateProfile,
  });
  const activityMixRatios = activityMixOverride || bancaStrategy.ratios;

  return {
    visible: !hasHistory && !hasPlan && Boolean(next),
    steps,
    next,
    current,
    currentIndex,
    completed: steps.filter(step => step.status === 'complete' && !step.skipped).length,
    availableMinutes,
    hasGoal,
    hasAvailability,
    hasContent,
    canAdvance:
      current.id === 'goal' ? true : current.id === 'availability' ? hasAvailability : true,
    canConfigurePlan,
    canExploreWithoutPlan: !hasGoal && hasAvailability && hasContent,
    hasEligibleActivities,
    canCreatePlan: canConfigurePlan && hasEligibleActivities,
    topicCount,
    estimatedNeedMinutes,
    weeksUntilExam,
    examDate,
    today,
    presets,
    presetId,
    customExamName,
    candidateProfile: normalizedCandidateProfile,
    candidateProfiles: CANDIDATE_PROFILE_LIST,
    examBanca: bancaStrategy.banca,
    knownBancas: KNOWN_BANCAS,
    effectivePhase,
    bancaStrategy,
    activityMixRatios,
    dateShortcuts: EXAM_DATE_SHORTCUTS,
    availabilityPresets: AVAILABILITY_PRESETS,
    starterPacks: STARTER_PACKS,
    routineSustainability,
    activeDateShortcut,
    activeAvailabilityPreset,
    availabilitySummary: formatWeeklyAvailabilitySummary(hoursByDay),
    planFeasibility,
    subjects: subjectModels,
    // A chosen catalog exam leads with its own edital; otherwise the starter packs lead.
    contentPaths: selectedPreset
      ? CONTENT_PATHS.map(path =>
          path.action === 'import'
            ? { ...path, label: `Carregar edital: ${selectedPreset.name}` }
            : path
        )
      : CONTENT_PATHS.map(path => ({ ...path, primary: false })),
    packsFirst: !selectedPreset,
    firstActivities,
    moreActivitiesCount,
    leftOutSubjects,
    weeklyPlannedMinutes,
    hasLightStarterAllocation,
    planPreviewState: planPreview?.state || null,
    planReasons,
    weekdays: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((label, day) => ({
      day,
      label,
      hours: Math.max(0, Number(hoursByDay?.[String(day)]) || 0),
    })),
  };
}
