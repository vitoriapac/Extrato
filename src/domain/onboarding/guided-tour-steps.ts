export interface GuidedTourStep {
  id: string;
  order: number;
  tab: 'dashboard' | 'hoje' | 'questoes' | 'desempenho' | 'metas';
  selector: string;
  title: string;
  message: string;
  badgeLabel?: string;
  ctaAction?: 'start-warmup' | 'finish';
}

export interface GuidedTourState {
  active: boolean;
  currentIndex: number;
  steps: readonly GuidedTourStep[];
  currentStep: GuidedTourStep | null;
  totalSteps: number;
  isFirst: boolean;
  isLast: boolean;
}

export const GUIDED_TOUR_STEPS: readonly GuidedTourStep[] = Object.freeze([
  {
    id: 'overview-action',
    order: 1,
    tab: 'dashboard',
    selector: '#overviewNextAction',
    title: 'Sua única prioridade de agora',
    message:
      'O Extrato de Estudos cruza peso do edital, lacunas e revisões para destacar uma única próxima ação. Sem paralisia por excesso de escolha.',
    badgeLabel: '1 de 5 · Visão Geral',
  },
  {
    id: 'today-execution',
    order: 2,
    tab: 'hoje',
    selector: '.plano-hoje-card .plano-item, .plano-hoje-card',
    title: 'Execução guiada e cronômetro',
    message:
      'Este é o plano de hoje. Cada atividade traz tempo e prioridade prontos para iniciar no cronômetro.',
    badgeLabel: '2 de 5 · Hoje',
  },
  {
    id: 'questions-hub',
    order: 3,
    tab: 'questoes',
    selector: '#panel-questoes .section-head',
    title: 'Questões e Importador CSV',
    message:
      'Registre baterias manualmente ou importe relatórios CSV do QConcursos e Tec Concursos classificando o motivo cognitivo dos erros.',
    badgeLabel: '3 de 5 · Questões',
  },
  {
    id: 'exam-intelligence',
    order: 4,
    tab: 'desempenho',
    selector: '#performancePage, #panel-desempenho',
    title: 'Inteligência da Prova × Você',
    message:
      'Veja sua evolução de Prontidão, compare períodos e descubra onde você ganha mais pontos por hora investida.',
    badgeLabel: '4 de 5 · Desempenho',
  },
  {
    id: 'weekly-planning',
    order: 5,
    tab: 'metas',
    selector: '#metasPlanning',
    title: 'Planejamento vivo e Fechamento',
    message:
      'Redistribua atrasos sem estourar sua capacidade diária. Imprevistos acontecem: o motor reorganiza seus estudos sem plano quebrado.',
    badgeLabel: '5 de 5 · Planejamento',
  },
]);

export const ESSENTIAL_TOUR_STEPS: readonly GuidedTourStep[] = Object.freeze([
  {
    id: 'today-execution',
    order: 1,
    tab: 'hoje',
    selector: '.plano-hoje-card .plano-item, .plano-hoje-card',
    title: 'Comece pelo plano de hoje',
    message:
      'Este é o plano de hoje. Escolha a primeira atividade para abrir o cronômetro com o tempo já definido.',
    badgeLabel: '1 de 3 · Hoje',
  },
  {
    id: 'overview-action',
    order: 2,
    tab: 'dashboard',
    selector: '#overviewNextAction',
    title: 'Veja a próxima ação',
    message:
      'A Visão geral resume a próxima ação e os pontos de atenção da sua preparação.',
    badgeLabel: '2 de 3 · Visão Geral',
  },
  {
    id: 'performance-overview',
    order: 3,
    tab: 'desempenho',
    selector: '#performancePage, #panel-desempenho',
    title: 'Entenda sua evolução',
    message:
      'Em Desempenho, acompanhe sua evolução, compare períodos e consulte as evidências disponíveis.',
    badgeLabel: '3 de 3 · Desempenho',
  },
]);

export const NEW_USER_TOUR_STEPS: readonly GuidedTourStep[] = Object.freeze([
  {
    id: 'today-execution',
    order: 1,
    tab: 'hoje',
    selector: '.plano-hoje-card .plano-item, .plano-hoje-card',
    title: 'Comece pelo plano de hoje',
    message:
      'Cada bloco já vem com tempo e prioridade calculados para caber na sua rotina. Basta iniciar para abrir o cronômetro.',
    badgeLabel: '1 de 3 · Hoje',
  },
  {
    id: 'first-session-warmup',
    order: 2,
    tab: 'hoje',
    selector: '#firstStepsMissionCard, #study-timer',
    title: 'Dê o primeiro passo em 15 min',
    message:
      'Sem pressão: use o Aquecimento de 15 min ou a 1ª atividade. Cada minuto estudado entra no extrato e agenda revisões.',
    badgeLabel: '2 de 3 · Primeiros Passos',
  },
  {
    id: 'overview-action',
    order: 3,
    tab: 'dashboard',
    selector: '#overviewNextAction',
    title: 'Sempre uma única próxima ação',
    message:
      'Ao voltar nos próximos dias, a Visão Geral destaca sua prioridade nº 1 cruzando edital, erros e revisões.',
    badgeLabel: '3 de 3 · Visão Geral',
    ctaAction: 'start-warmup',
  },
]);

export function selectGuidedTourSteps({
  hasStudyData = false,
  isDemoMode = false,
  mode = 'auto',
}: {
  hasStudyData?: boolean;
  isDemoMode?: boolean;
  mode?: 'auto' | 'essential' | 'full' | 'new-user';
} = {}): readonly GuidedTourStep[] {
  if (mode === 'full') return GUIDED_TOUR_STEPS;
  if (mode === 'new-user') return NEW_USER_TOUR_STEPS;
  if (mode === 'essential' || isDemoMode || hasStudyData) return ESSENTIAL_TOUR_STEPS;
  return NEW_USER_TOUR_STEPS;
}

export function createGuidedTourState(
  initialIndex = 0,
  steps: readonly GuidedTourStep[] = GUIDED_TOUR_STEPS
): GuidedTourState {
  const total = steps.length;
  if (!total) {
    return Object.freeze({
      active: false,
      currentIndex: -1,
      steps: Object.freeze([]),
      currentStep: null,
      totalSteps: 0,
      isFirst: true,
      isLast: true,
    });
  }

  const boundedIndex = Math.max(0, Math.min(initialIndex, total - 1));
  const currentStep = steps[boundedIndex] || null;

  return Object.freeze({
    active: true,
    currentIndex: boundedIndex,
    steps,
    currentStep,
    totalSteps: total,
    isFirst: boundedIndex === 0,
    isLast: boundedIndex === total - 1,
  });
}

export function nextTourStep(state: GuidedTourState): GuidedTourState {
  if (!state.active || state.currentIndex >= state.totalSteps - 1) {
    return Object.freeze({
      ...state,
      active: false,
    });
  }
  return createGuidedTourState(state.currentIndex + 1, state.steps);
}

export function prevTourStep(state: GuidedTourState): GuidedTourState {
  if (!state.active || state.currentIndex <= 0) {
    return state;
  }
  return createGuidedTourState(state.currentIndex - 1, state.steps);
}

export function closeTour(state: GuidedTourState): GuidedTourState {
  return Object.freeze({
    ...state,
    active: false,
  });
}
