export interface GuidedTourStep {
  id: string;
  order: number;
  tab: 'dashboard' | 'hoje' | 'questoes' | 'desempenho' | 'metas' | 'agenda';
  selector: string;
  title: string;
  message: string;
  badgeLabel?: string;
  ctaAction?: 'start-warmup' | 'finish';
  /** Glossário da parada: termos que o iniciante encontra nesta tela, em uma frase cada. */
  terms?: ReadonlyArray<readonly [term: string, meaning: string]>;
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
    terms: [
      [
        'Prontidão',
        'Um resumo de 0 a 100 do quanto do edital você cobriu e domina. Não é chance de aprovação.',
      ],
      ['Evidência', 'Quanto dado sustenta um número. Com pouco registro, a leitura é provisória.'],
    ],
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
    message: 'A Visão geral resume a próxima ação e os pontos de atenção da sua preparação.',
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

// Um passo por parte do ciclo diário: planejar, estudar, registrar, revisar, voltar amanhã.
export const NEW_USER_TOUR_STEPS: readonly GuidedTourStep[] = Object.freeze([
  {
    id: 'today-execution',
    order: 1,
    tab: 'hoje',
    selector: '.plano-hoje-card .plano-item, .plano-hoje-card',
    title: 'Todo dia começa aqui',
    message:
      'Esta é a lista do que estudar hoje. O tempo de cada atividade já cabe nas horas que você informou.',
    badgeLabel: '1 de 5 · Hoje',
    terms: [
      ['Estudar o tópico', 'A parte de teoria: ler, assistir ou resumir o conteúdo.'],
      ['Questões', 'Resolver exercícios do tópico para fixar e medir o que aprendeu.'],
      ['Fixar', 'No fim do dia, um resumo curto ou flashcards do que estudou, para não esquecer.'],
    ],
  },
  {
    id: 'first-session-warmup',
    order: 2,
    tab: 'hoje',
    selector: '.plano-hoje-card .plano-item, #study-timer',
    title: 'Estude com o cronômetro',
    message:
      'Aperte Iniciar numa atividade do plano. Ao parar o cronômetro, os minutos ficam registrados sozinhos.',
    badgeLabel: '2 de 5 · Cronômetro',
  },
  {
    id: 'questions-log',
    order: 3,
    tab: 'questoes',
    selector: '#quickQuestionEntryMount, #panel-questoes .section-head',
    title: 'Anote acertos e erros',
    message:
      'Depois de resolver questões, registre quantas acertou. É assim que o app descobre onde você precisa de mais tempo.',
    badgeLabel: '3 de 5 · Questões',
  },
  {
    id: 'agenda-reviews',
    order: 4,
    tab: 'agenda',
    selector: '#panel-agenda .page-header',
    title: 'As revisões vêm até você',
    message:
      'Ao terminar um tópico, marque "Terminei este tópico" no registro da sessão: o app agenda as revisões espaçadas (a primeira para o dia seguinte). Elas aparecem no Hoje no dia certo.',
    badgeLabel: '4 de 5 · Agenda',
    terms: [
      [
        'Revisão espaçada',
        'Rever o conteúdo em intervalos crescentes para não esquecer o que já estudou.',
      ],
    ],
  },
  {
    id: 'overview-action',
    order: 5,
    tab: 'dashboard',
    selector: '#overviewNextAction',
    title: 'Na dúvida, siga a próxima ação',
    message:
      'Nos próximos dias, a Visão geral mostra uma única prioridade, escolhida pelo peso na prova, pelos seus erros e pelas revisões.',
    badgeLabel: '5 de 5 · Visão geral',
    ctaAction: 'start-warmup',
    terms: [
      ['Peso na prova', 'Quanto o tópico costuma cair. Tópicos com mais peso ganham prioridade.'],
    ],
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
