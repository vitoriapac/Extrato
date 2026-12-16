import {
  createPerformanceViewState,
  updatePerformanceViewState,
} from '../../../application/performance/performance-view-state.js';
import { routeOfSection, sectionFromRoute } from '../../performance/performance-route.js';

// URL por subaba: "#desempenho/diagnosis" abre a subaba direto; "#desempenho" abre a Visão geral.
const PERFORMANCE_SECTIONS = [
  'overview',
  'subjects',
  'diagnosis',
  'questions',
  'simulations',
  'exam',
  'consistency',
];

/**
 * Estado de visão de Desempenho (seção, período, filtros), fora do controlador da aba: outras abas e a
 * navegação leem e mudam esse estado antes de o código pesado da aba carregar.
 */
export function createPerformanceViewStore({
  document: doc,
  onSectionChange,
}: {
  document?: any;
  /** Chamado quando o hash troca a seção com a aba Desempenho aberta. */
  onSectionChange: () => void;
}) {
  let viewState = createPerformanceViewState();
  const rawHashSection = /^#desempenho\/([a-z]+)/.exec(doc?.defaultView?.location?.hash || '')?.[1];
  const hashSection = rawHashSection ? sectionFromRoute(rawHashSection) : rawHashSection;
  if (hashSection && PERFORMANCE_SECTIONS.includes(hashSection)) {
    viewState = updatePerformanceViewState(viewState, { section: hashSection });
  }
  // Voltar e URLs coladas mudam o hash sem recarregar: a seção acompanha.
  doc?.defaultView?.addEventListener?.('hashchange', () => {
    const hash = doc?.defaultView?.location?.hash || '';
    if (!/^#desempenho(\/|$)/.test(hash)) return;
    const nextRoute = /^#desempenho\/([a-z]+)/.exec(hash)?.[1];
    const next = nextRoute ? sectionFromRoute(nextRoute) : 'overview';
    if (!PERFORMANCE_SECTIONS.includes(next)) return;
    // Endereço antigo ("#desempenho/exams") vira o novo, mesmo quando a seção já é a aberta.
    const canonical = hash.replace(/^#desempenho\/[a-z]+/, `#desempenho/${routeOfSection(next)}`);
    if (nextRoute && canonical !== hash)
      doc?.defaultView?.history?.replaceState(null, '', canonical);
    if (next === viewState.section) return;
    viewState = updatePerformanceViewState(viewState, { section: next });
    if ((doc.querySelector('.tab-btn.active') as HTMLElement | null)?.dataset.tab === 'desempenho')
      onSectionChange();
  });
  return {
    get: () => viewState,
    set: (next: any) => {
      viewState = next;
    },
  };
}

/** Guarda o progresso do dia no histórico (um ponto por dia, no máximo 180). */
export function recordProgressSnapshot(state: any, today: string, pct: number) {
  if (!state.progressHistory) state.progressHistory = [];
  const existing = state.progressHistory.find((p: any) => p.date === today);
  if (existing) {
    existing.pct = pct;
  } else {
    state.progressHistory.push({ date: today, pct });
  }
  state.progressHistory.sort((a: any, b: any) => a.date.localeCompare(b.date));
  if (state.progressHistory.length > 180) {
    state.progressHistory = state.progressHistory.slice(-180);
  }
}
