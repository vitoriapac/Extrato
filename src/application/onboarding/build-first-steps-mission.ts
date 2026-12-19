export interface MissionItem {
  id: 'plan' | 'session' | 'questions' | 'review' | 'weekly-close';
  label: string;
  description: string;
  done: boolean;
  ctaLabel: string;
  ctaAction: string;
  quickActionLabel?: string;
  quickAction?: string;
  /** Sem plano, estudar e registrar ainda não têm o que usar: a missão aparece sem botões. */
  locked?: boolean;
}

export interface FirstStepsMissionModel {
  visible: boolean;
  canRestore: boolean;
  /** 1: primeiros passos do dia 1; 2: marcos dos dias seguintes (revisão e fechamento). */
  stage: 1 | 2;
  completedCount: number;
  totalCount: number;
  progressPercent: number;
  missions: readonly MissionItem[];
  activeMission: MissionItem | null;
}

interface PlanState {
  studyPlans?: unknown[];
  dailyPlans?: Array<{ items?: unknown[] } | null>;
  studySessions?: unknown[];
  questoes?: unknown[];
}

/** Mesma regra do assistente de configuração: o plano diário automático não conta. */
export function hasStudyPlan(state: PlanState): boolean {
  return Array.isArray(state.studyPlans)
    ? state.studyPlans.length > 0
    : (state.dailyPlans || []).some(p => Array.isArray(p?.items) && p.items.length > 0);
}

/** Primeiro acesso: sem plano e sem nada registrado. Telas mostram só o essencial. */
export function isFirstRun(state: PlanState): boolean {
  return !hasStudyPlan(state) && !state.studySessions?.length && !state.questoes?.length;
}

export function buildFirstStepsMission({
  hasPlan = false,
  sessionsCount = 0,
  questionsCount = 0,
  reviewsDoneCount = 0,
  weeklyClosesCount = 0,
  nextReviewDate = null,
  dismissed = false,
}: {
  hasPlan?: boolean;
  sessionsCount?: number;
  questionsCount?: number;
  reviewsDoneCount?: number;
  weeklyClosesCount?: number;
  /** Data (AAAA-MM-DD) da próxima revisão pendente; com ela, o marco diz quando é. */
  nextReviewDate?: string | null;
  dismissed?: boolean;
} = {}): FirstStepsMissionModel {
  const firstSteps: readonly MissionItem[] = [
    {
      id: 'plan',
      label: 'Criar seu primeiro plano semanal',
      description: 'Responda 4 perguntas: prova, horas por dia, matérias e prévia.',
      done: hasPlan,
      ctaLabel: 'Configurar plano',
      ctaAction: 'open-onboarding',
    },
    {
      id: 'session',
      label: 'Concluir a 1ª sessão no cronômetro',
      description: 'Aperte Iniciar na 1ª atividade do plano; os minutos contam sozinhos.',
      done: sessionsCount > 0,
      locked: !hasPlan,
      ctaLabel: 'Iniciar 1ª atividade',
      ctaAction: 'start-first-session',
    },
    {
      id: 'questions',
      label: 'Anotar suas primeiras questões',
      description:
        'Resolveu questões em qualquer site ou livro? Anote quantas fez e quantas acertou.',
      done: questionsCount > 0,
      locked: !hasPlan,
      ctaLabel: 'Registrar questões',
      ctaAction: 'open-questions',
    },
  ];
  const nextMilestones: readonly MissionItem[] = [
    {
      id: 'review',
      label: nextReviewDate
        ? `Sua 1ª revisão é em ${nextReviewDate.slice(8, 10)}/${nextReviewDate.slice(5, 7)}`
        : 'Fazer sua 1ª revisão',
      description: nextReviewDate
        ? 'No dia, ela aparece em Hoje. Revisar ajuda a não esquecer o que estudou.'
        : 'Marque "Terminei este tópico" ao salvar uma sessão: a revisão aparece em Hoje 1 dia depois.',
      done: reviewsDoneCount > 0,
      ctaLabel: 'Ver revisões',
      ctaAction: 'open-agenda',
    },
    {
      id: 'weekly-close',
      label: 'Fechar sua 1ª semana',
      description: 'No fim da semana, compare o planejado com o feito e ajuste a próxima.',
      done: weeklyClosesCount > 0,
      ctaLabel: 'Abrir fechamento',
      ctaAction: 'open-weekly-close',
    },
  ];

  const stage = firstSteps.every(m => m.done) ? 2 : 1;
  const missions = Object.freeze(stage === 1 ? firstSteps : nextMilestones);
  const completedCount = missions.filter(m => m.done).length;
  const activeMission = missions.find(m => !m.done) || null;
  const pending = Boolean(activeMission);

  return Object.freeze({
    // Visível desde o 1º acesso: o Hoje sem plano mostra o caminho inteiro, com o plano como passo 1.
    visible: pending && !dismissed,
    canRestore: pending && dismissed,
    stage,
    completedCount,
    totalCount: missions.length,
    progressPercent: Math.round((completedCount / missions.length) * 100),
    missions,
    activeMission,
  });
}
