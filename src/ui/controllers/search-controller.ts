import { showQuestionsSection } from '../tabs/questions/questions-section-nav.js';
import { h } from 'preact';
import { openPerformanceSection } from '../performance/open-performance-section.js';
import { scrollBehavior } from '../accessibility.js';
import { subjectColorOf } from '../../domain/subjects/subject-color.js';
import { openCycleConfig, revealAdvanced } from '../essential-mode.js';
import { hydrateLazy } from '../lazy-details.js';
import { mountPreact } from '../preact-mount.js';
import { GlobalCommandPalette } from '../components/GlobalCommandPalette.js';
import { simulationTotals, type ScoredSimulation } from '../../domain/exams/simulation-score.js';

export interface SearchCommand {
  label: string;
  keywords: string;
  tab?: string;
  action?: string;
  icon?: string;
}

export const SEARCH_COMMANDS: SearchCommand[] = [
  {
    label: 'Visão Geral',
    keywords: 'inicio dashboard resumo prontidao saldo',
    tab: 'dashboard',
    icon: 'layout-dashboard',
  },
  {
    label: 'Abrir Desempenho',
    keywords:
      'evolucao historico tendencias comparacao progresso prontidao trajetoria consistencia inteligencia da prova incidencia dominio retencao',
    tab: 'desempenho',
    icon: 'chart-line',
  },
  {
    label: 'Ir para Hoje',
    keywords: 'hoje tarefa recomendacao estudo proxima melhor acao plano do dia',
    tab: 'hoje',
    icon: 'sun',
  },
  {
    label: 'Ver conquistas',
    keywords: 'conquistas emblemas medalhas desbloqueadas progresso metas de constancia',
    action: 'achievements',
    icon: 'award',
  },
  {
    label: 'Ir para a recomendação prioritária',
    keywords:
      'começar iniciar estudo primeiro item do plano próxima ação estudar recomendação prioritária',
    action: 'recommendation',
    icon: 'player-play',
  },
  {
    label: 'Abrir cronômetro',
    keywords: 'iniciar sessao timer estudar foco',
    action: 'timer',
    icon: 'clock',
  },
  {
    label: 'Abrir Disciplinas',
    keywords: 'materias edital topicos',
    tab: 'disciplinas',
    icon: 'books',
  },
  {
    label: 'Carregar edital do catálogo',
    keywords: 'importar edital concurso bb caixa',
    action: 'exam-import',
    icon: 'file-import',
  },
  {
    label: 'Importar JSON ou CSV',
    keywords: 'importar arquivo conteudo disciplinas',
    action: 'structured-import',
    icon: 'upload',
  },
  {
    label: 'Abrir Calendário (visão Mês da Agenda)',
    keywords: 'calendario sessoes datas mes',
    tab: 'agenda',
    icon: 'calendar-month',
  },
  {
    label: 'Abrir revisões na Agenda',
    keywords: 'agenda revisao atrasadas',
    tab: 'agenda',
    icon: 'repeat',
  },
  {
    label: 'Adicionar revisão',
    keywords: 'criar nova revisão agenda',
    action: 'add-review',
    icon: 'calendar-event',
  },
  {
    label: 'Abrir Questões & Simulados',
    keywords: 'questoes erros simulados desempenho',
    tab: 'questoes',
    icon: 'clipboard-text',
  },
  {
    label: 'Registrar questões',
    keywords: 'lancar registrar acertos erros',
    action: 'add-questions',
    icon: 'list-check',
  },
  {
    label: 'Registrar simulado',
    keywords: 'lancar novo simulado prova nota acertos',
    action: 'add-simulation',
    icon: 'clipboard-text',
  },
  {
    label: 'Abrir Planejamento e metas',
    keywords:
      'metas capacidade plano planejamento estrategia aderencia adaptacao semanal recuperacao',
    tab: 'metas',
    icon: 'target',
  },
  {
    label: 'Abrir fechamento semanal',
    keywords: 'fechamento semana retrato linha do tempo historico de decisoes',
    action: 'weekly-close',
    icon: 'circle-check',
  },
  {
    label: 'Desempenho: Resumo',
    keywords: 'resumo visao geral prontidao leitura alt 1',
    action: 'performance:overview',
    icon: 'chart-line',
  },
  {
    label: 'Desempenho: Por disciplina',
    keywords: 'disciplinas comparacao acerto precisao tendencia alt 2',
    action: 'performance:subjects',
    icon: 'chart-line',
  },
  {
    label: 'Desempenho: Diagnóstico',
    keywords: 'diagnostico lacunas prioridades matriz alt 3',
    action: 'performance:diagnosis',
    icon: 'chart-line',
  },
  {
    label: 'Desempenho: Análise de resultados',
    keywords: 'questoes simulados inteligencia da prova alt 4',
    action: 'performance:questions',
    icon: 'chart-line',
  },
  {
    label: 'Desempenho: Ritmo e aderência',
    keywords: 'consistencia aderencia calendario turno alt 5',
    action: 'performance:consistency',
    icon: 'chart-line',
  },
  {
    label: 'Ver Diagnóstico',
    keywords: 'diagnostico lacunas prioridades',
    action: 'diagnosis',
    icon: 'sparkles',
  },
  {
    label: 'Planejar semana',
    keywords: 'plano semanal distribuir carga',
    tab: 'metas',
    icon: 'calendar-event',
  },
  {
    label: 'Abrir Instruções',
    keywords: 'ajuda guia como usar instrucoes',
    tab: 'instrucoes',
    icon: 'help-circle',
  },
  {
    label: 'Exportar backup',
    keywords: 'backup salvar dados json',
    action: 'backup',
    icon: 'database',
  },
  {
    label: 'Exportar relatório PDF',
    keywords: 'pdf relatorio imprimir exportar',
    action: 'report',
    icon: 'file-type-pdf',
  },
  {
    label: 'Estudo rápido: escolher o tempo',
    keywords: 'estudo rapido minutos tempo livre 15 30 45 60 bloco curto',
    action: 'quick-study',
    icon: 'clock',
  },
  {
    label: 'Abrir Leitura do Extrato',
    keywords: 'leitura extrato copiloto orientacao guiada o que estudar agora duvida decisao',
    action: 'copilot',
    icon: 'compass',
  },
  {
    label: 'Abrir Diário de Aprendizagem',
    keywords: 'diario aprendizagem anotacoes duvidas pegadinhas revisao caderno',
    action: 'learning-journal',
    icon: 'book',
  },
  {
    label: 'Configurar Ciclo de Estudos',
    keywords: 'ciclo estudos sequencia flexivel blocos rotacao configurar central',
    action: 'study-cycle-center',
    icon: 'repeat',
  },
];

export const normalizeSearchText = (value: string | null | undefined): string =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');

export interface SearchResultItem {
  subjectId: string;
  subjectName: string;
  topicId: string;
  topicName: string;
  colorSlot?: number;
}

export function performGlobalSearch(query: string, subjects: any[]): SearchResultItem[] {
  const q = normalizeSearchText(query.trim());
  if (!q) return [];
  const results: SearchResultItem[] = [];
  subjects.forEach(s => {
    (s.topics || []).forEach((t: any) => {
      const hay = normalizeSearchText([t.name || '', t.notes || '', ...(t.tags || [])].join(' '));
      if (hay.includes(q)) {
        results.push({
          subjectId: s.id,
          subjectName: s.name,
          topicId: t.id,
          topicName: t.name || '(sem nome)',
          colorSlot: subjectColorOf(s, subjects),
        });
      }
    });
  });
  return results.slice(0, 8);
}

export interface SearchRecordItem {
  id: string;
  label: string;
  description: string;
}

/** Simulados registrados, por nome ou data (dd/mm ou dd/mm/aaaa); os mais recentes primeiro. */
type RecordSimulation = ScoredSimulation & {
  id?: unknown;
  nome?: string | null;
  date?: string | null;
};

export function performRecordSearch(
  query: string,
  simulados: RecordSimulation[] = []
): SearchRecordItem[] {
  const q = normalizeSearchText(query.trim());
  if (!q) return [];
  return simulados
    .filter(sim => sim?.id)
    .map(sim => {
      const [y, m, d] = String(sim.date || '').split('-');
      const date = d ? `${d}/${m}/${y}` : '';
      const { correct, total } = simulationTotals(sim);
      return { sim, date, correct, total };
    })
    .filter(({ sim, date }) => normalizeSearchText(`${sim.nome || ''} ${date}`).includes(q))
    .sort((a, b) => String(b.sim.date || '').localeCompare(String(a.sim.date || '')))
    .slice(0, 5)
    .map(({ sim, date, correct, total }) => ({
      id: String(sim.id),
      label: sim.nome || 'Simulado sem nome',
      description: [date, total ? `${correct}/${total} acertos` : ''].filter(Boolean).join(' · '),
    }));
}

export interface SearchControllerOptions {
  document: Document;
  window: Window;
  getState: () => any;
  activateTab: (tab: string) => boolean | void;
  showToast: (msg: string) => void;
  openExamImport?: () => void;
  getRecommendations?: () => any[];
  onExecuteRecommendation?: (id: string) => void;
  onOpenQuickStudy?: () => void;
  onOpenCopilot?: () => void;
  onOpenJournal?: () => void;
  onOpenStudyCycleCenter?: () => void;
  jumpToTopic: (subjectId: string, topicId: string) => void;
  escapeHtml?: (str: string) => string;
  escapeAttr?: (str: string) => string;
}

export function createSearchController(options: SearchControllerOptions) {
  const { document, window, getState, activateTab, showToast, jumpToTopic } = options;

  let paletteOpen = false;
  let paletteQuery = '';

  function filterCommandsForQuery(q: string) {
    const normalized = normalizeSearchText(q.trim());
    const commands = (
      normalized
        ? SEARCH_COMMANDS.filter(item =>
            normalizeSearchText(`${item.label} ${item.keywords}`).includes(normalized)
          )
        : SEARCH_COMMANDS
    ).slice(0, 32);
    const topics = normalized ? performGlobalSearch(q, getState().subjects || []) : [];
    const records = normalized ? performRecordSearch(q, getState().simulados || []) : [];
    return {
      normalized,
      commands,
      actionCommands: commands.filter(item => Boolean(item.action)),
      navCommands: commands.filter(item => Boolean(item.tab)),
      topics,
      records,
    };
  }

  // Abre Questões & Simulados na linha do simulado, com o desempenho aberto.
  function openSimulationRecord(id: string): void {
    activateTab('questoes');
    showQuestionsSection(document, 'simulados');
    const row = [
      ...document.querySelectorAll<HTMLElement>(`#simuladosBody tr[data-id="${CSS.escape(id)}"]`),
    ].find(item => item.offsetParent !== null);
    if (!row) return;
    const toggle = row.querySelector<HTMLElement>(
      '[aria-expanded="false"][data-delegated-click^="toggleBreakdown"]'
    );
    toggle?.click();
    const target =
      document.querySelector<HTMLElement>(
        `#simuladosBody tr[data-id="${CSS.escape(id)}"]:not([hidden])`
      ) || row;
    target.tabIndex = -1;
    target.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
    target.focus({ preventScroll: true });
  }

  function executeCommandSpec(command: { action?: string | null; tab?: string | null }): void {
    const action = command.action || '';
    if (action === 'report') {
      (document.getElementById('exportReportBtn') as HTMLElement | null)?.click();
    } else if (action === 'backup') {
      (document.getElementById('exportBackupBtn') as HTMLElement | null)?.click();
    } else if (action === 'exam-import') {
      activateTab('disciplinas');
      if (options.openExamImport) options.openExamImport();
    } else if (action === 'structured-import') {
      activateTab('disciplinas');
      (document.getElementById('structuredContentImportBtn') as HTMLElement | null)?.click();
    } else if (action === 'add-review') {
      activateTab('agenda');
      (document.getElementById('addAgendaRowBtn') as HTMLElement | null)?.click();
    } else if (action === 'add-simulation') {
      activateTab('questoes');
      (document.getElementById('addSimuladoRowBtn') as HTMLElement | null)?.click();
    } else if (action === 'add-questions') {
      activateTab('questoes');
      (document.getElementById('addQuestaoRowBtn') as HTMLElement | null)?.click();
    } else if (action === 'achievements') {
      activateTab('hoje');
      (document.getElementById('todayTab-conquistas') as HTMLElement | null)?.click();
    } else if (action === 'timer') {
      activateTab('dashboard');
      document.getElementById('timerSubjectSelect')?.focus();
    } else if (action === 'weekly-close') {
      activateTab('metas');
      (
        document.querySelector('[data-delegated-click="openWeeklyClose()"]') as HTMLElement | null
      )?.click();
    } else if (typeof action === 'string' && action.startsWith('performance:')) {
      activateTab('desempenho');
      openPerformanceSection(document, action.slice('performance:'.length));
      const sectionTarget = document.getElementById(
        'performanceSectionContent'
      ) as HTMLElement | null;
      if (sectionTarget) {
        sectionTarget.tabIndex = -1;
        sectionTarget.focus({ preventScroll: true });
      }
    } else if (action === 'diagnosis') {
      // A central fica num <details> fechado em Desempenho, que o modo Essencial também esconde: abrir, liberar, rolar e focar.
      activateTab('desempenho');
      openPerformanceSection(document, 'diagnosis');
      const center = document.getElementById('diagnosisCenter');
      const details = center?.closest('details') as HTMLDetailsElement | null;
      if (details) {
        details.open = true;
        revealAdvanced(details, false);
      }
      if (center) hydrateLazy(center);
      const heading = center?.closest('section')?.querySelector('h3') as HTMLElement | null;
      const target = heading || details;
      if (target) {
        target.tabIndex = -1;
        target.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
        target.focus({ preventScroll: true });
      }
    } else if (action === 'recommendation') {
      // Só leva ao botão de iniciar em Hoje: começar um estudo muda o dia e não deve acontecer num clique da paleta.
      const recommendations = options.getRecommendations ? options.getRecommendations() : [];
      if (recommendations[0]) {
        activateTab('hoje');
        const start = document.querySelector<HTMLElement>(
          '#panel-hoje [data-delegated-click^="executeStudyRecommendation"]'
        );
        (start || document.getElementById('timerSubjectSelect'))?.focus();
      } else {
        activateTab('hoje');
        document.getElementById('timerSubjectSelect')?.focus();
        showToast(
          'Ainda não há uma recomendação elegível. Você pode iniciar uma sessão livre ou revisar o planejamento.'
        );
      }
    } else if (action === 'quick-study') {
      if (options.onOpenQuickStudy) {
        options.onOpenQuickStudy();
      } else {
        activateTab('hoje');
        (
          document.querySelector(
            '[data-today-assistant-bar="true"] [aria-controls="todayQuickStudyPanel"]'
          ) as HTMLElement | null
        )?.click();
      }
    } else if (action === 'copilot') {
      if (options.onOpenCopilot) {
        options.onOpenCopilot();
      } else {
        activateTab('hoje');
        (
          document.querySelector(
            '[data-today-assistant-bar="true"] [aria-controls="todayCopilotPanel"]'
          ) as HTMLElement | null
        )?.click();
      }
    } else if (action === 'learning-journal') {
      if (options.onOpenJournal) {
        options.onOpenJournal();
      } else {
        activateTab('hoje');
        const journal = document.querySelector(
          '#todayJournalSidebarMount, [data-today-journal-sidebar="true"]'
        ) as HTMLElement | null;
        const fold = journal?.closest('details');
        if (fold) {
          fold.open = true;
          fold.setAttribute('data-focus-reveal', ''); // o Modo Foco não esconde o que foi buscado
        }
        journal?.scrollIntoView?.({ block: 'center', behavior: scrollBehavior() });
      }
    } else if (action === 'study-cycle-center') {
      if (options.onOpenStudyCycleCenter) {
        options.onOpenStudyCycleCenter();
      } else {
        activateTab('metas');
        (document.getElementById('metasTab-semana') as HTMLElement | null)?.click?.();
        const cycleMount = document.getElementById('metasCycleCenterMount') as HTMLElement | null;
        if (cycleMount) {
          revealAdvanced(cycleMount);
          openCycleConfig(cycleMount);
          cycleMount.scrollIntoView?.({ block: 'start', behavior: scrollBehavior() });
        }
      }
    } else if (command.tab) {
      activateTab(command.tab);
    }
  }

  function mount(): void {
    const paletteMount =
      typeof globalThis.document !== 'undefined' &&
      document === (globalThis.document as unknown) &&
      typeof document.getElementById === 'function'
        ? document.getElementById('globalCommandPaletteMount')
        : null;
    if (!paletteMount) return;

    const openButton =
      typeof document.getElementById === 'function'
        ? document.getElementById('globalSearchOpenBtn')
        : null;

    const syncTriggerAria = (open: boolean) => {
      openButton?.setAttribute('aria-expanded', String(open));
    };

    const isMac = Boolean(window?.navigator?.platform?.toUpperCase().includes('MAC'));
    if (openButton && isMac) {
      const kbdEl = openButton.querySelector('.global-search-trigger__kbd');
      if (kbdEl) kbdEl.textContent = '⌘K';
      openButton.setAttribute('aria-keyshortcuts', 'Meta+K');
    }

    const renderPalette = () => {
      const { actionCommands, navCommands, topics, records } = filterCommandsForQuery(paletteQuery);
      syncTriggerAria(paletteOpen);
      mountPreact(
        h(GlobalCommandPalette, {
          open: paletteOpen,
          query: paletteQuery,
          actionCommands,
          navCommands,
          topics,
          records,
          onSelectRecord: openSimulationRecord,
          onOpenChange: nextOpen => {
            paletteOpen = nextOpen;
            renderPalette();
          },
          onQueryChange: nextQuery => {
            paletteQuery = nextQuery;
            renderPalette();
          },
          onExecuteCommand: command => {
            executeCommandSpec(command);
          },
          onSelectTopic: (subjectId, topicId) => {
            jumpToTopic(subjectId, topicId);
          },
        }),
        paletteMount
      );
    };

    openButton?.addEventListener('click', () => {
      if (
        typeof document.querySelector === 'function' &&
        document.querySelector('dialog[open], .modal-overlay.show, .overlay.show')
      ) {
        return;
      }
      paletteOpen = true;
      renderPalette();
    });

    renderPalette();
  }

  return {
    mount,
    performSearch: (q: string) => performGlobalSearch(q, getState().subjects || []),
  };
}
