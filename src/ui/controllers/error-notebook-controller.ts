/**
 * Controlador de Interface para o Caderno de Erros e Flashcards (src/ui/controllers/error-notebook-controller.ts)
 *
 * Orquestra a exibição declarativa Preact, edição/revisão ativa, exportação (CSV, Markdown, A4),
 * armazenamento isolado de imagens em IndexedDB e avisos de revisões pendentes nas abas Agenda e Hoje.
 */

import { h } from 'preact';
import { mountPreact, unmountPreact } from '../preact-mount.js';
import { lazyView } from '../lazy-view.js';

import { TodayReviewQueueCard } from '../components/TodayReviewQueueCard.js';
import { buildTodayReviewLoad } from '../../application/reviews/build-today-review-load.js';
import { formatPlanMinutes } from '../../core/format-duration.js';
import { ReviewQueueSummary } from '../components/ReviewQueueSummary.js';
import { buildReviewQueueSummary } from '../../application/reviews/build-review-queue-summary.js';
import { parseLocalDate } from '../../core/date-utils.js';
import { isFinalStretchActive } from '../../domain/planning/final-stretch-policy.js';
import {
  addErrorFlashcard,
  findQuestionsAwaitingFlashcard,
  getTopicRecurrenceMap,
  reviewErrorFlashcard,
  updateErrorFlashcard,
  type CreateFlashcardInput,
  type UpdateFlashcardInput,
} from '../../domain/notebook/error-notebook-engine.js';
import {
  buildErrorNotebookPrintModel,
  exportFlashcardsToCsv,
  exportFlashcardsToMarkdown,
} from '../../domain/notebook/error-notebook-export.js';
import { ErrorNotebookPrintSheet } from '../components/error-notebook/ErrorNotebookPrintSheet.js';
import { ERROR_CATEGORY_LABELS } from '../components/error-notebook/error-notebook-constants.js';
import {
  compressQuestionImage,
  createErrorCardImageId,
  createErrorCardImageStore,
  type ErrorCardImageStore,
} from '../../storage/error-card-image-store.js';
import { hasUndoConfigured, runUndoable } from '../undoable.js';
import type { AppState, ErrorFlashcard, FlashcardRating } from '../../core/types.js';
import {
  getFreePlanUsageMeter,
  guardEntitlementLimit,
} from '../../application/billing/paywall-triggers.js';

// Caderno de Erros: só baixa quando aberto.
const ErrorNotebookView = lazyView(() =>
  import('../views/ErrorNotebookView.js').then(module => module.ErrorNotebookView)
);

export interface ErrorNotebookControllerContext {
  getState: () => AppState;
  getMount: () => HTMLElement | null;
  getMainContainer: () => HTMLElement | null;
  getToggleBtn: () => HTMLElement | null;
  getDueAgendaMount: () => HTMLElement | null;
  getDueTodayMount: () => HTMLElement | null;
  getDailyGoalMinutes?: () => number;
  getTodayPlannedMinutes?: () => number;
  todayISO: () => string;
  nowISO: () => string;
  persistAndRender: () => void;
  showToast: (message: string) => void;
  activateTab: (tabName: string) => void;
  mount?: (component: any, container: HTMLElement) => void;
  unmount?: (container: HTMLElement) => void;
  imageStore?: ErrorCardImageStore;
}

function triggerFileDownload(filename: string, content: string, mimeType: string): boolean {
  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body?.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export const NOTEBOOK_HASH = '#questoes/caderno';

export function createErrorNotebookController(context: ErrorNotebookControllerContext) {
  const mountComponent = context.mount || mountPreact;
  const unmountComponent = context.unmount || unmountPreact;
  const imageStore = context.imageStore || createErrorCardImageStore();
  let active = false;

  function isActive(): boolean {
    return active;
  }

  function setActive(value: boolean): void {
    active = value;
  }

  function toggle(): void {
    active = !active;
  }

  function open(): void {
    active = true;
    context.activateTab('questoes');
    syncView();
  }

  function isFinalStretchSweepActive(state: AppState): boolean {
    if (!state.examDate) return false;
    const todayObj = parseLocalDate(context.todayISO());
    const examObj = parseLocalDate(state.examDate);
    if (!todayObj || !examObj) return false;
    const days = Math.ceil((examObj.getTime() - todayObj.getTime()) / 86400000);
    return isFinalStretchActive(days);
  }

  function buildExportResolvers(state: AppState) {
    const subjects = state.subjects || [];
    return {
      resolveSubjectName: (subjectId: string) =>
        subjects.find(s => s.id === subjectId)?.name || 'Disciplina',
      resolveTopicName: (subjectId: string, topicId: string) => {
        const subject = subjects.find(s => s.id === subjectId);
        return subject?.topics?.find(t => t.id === topicId)?.name || 'Tópico';
      },
      resolveCategoryLabel: (categoryKey?: string) =>
        (categoryKey && ERROR_CATEGORY_LABELS[categoryKey]) || categoryKey || '',
    };
  }

  function renderView(): void {
    const mount = context.getMount();
    if (!mount) return;

    const state = context.getState();
    const subjectsData = (state.subjects || []).map(s => ({
      id: s.id,
      name: s.name,
      topics: (s.topics || []).map(t => ({
        id: t.id,
        name: t.name,
      })),
    }));

    const flashcardsList = state.errorFlashcards || [];
    const flashcardLimitMeter = getFreePlanUsageMeter('flashcard', flashcardsList.length);

    mountComponent(
      h(ErrorNotebookView, {
        flashcards: flashcardsList,
        subjects: subjectsData,
        questionDrafts: findQuestionsAwaitingFlashcard(state.questoes || [], flashcardsList),
        todayDate: context.todayISO(),
        retentionTarget: state.metas?.retencaoAlvo ?? null,
        finalStretchSweep: isFinalStretchSweepActive(state),
        flashcardLimitMeter,
        onOpenUpgrade: () =>
          guardEntitlementLimit({ kind: 'flashcard', currentCount: flashcardsList.length }),
        onSaveFlashcard: (input: CreateFlashcardInput) => {
          const cardCount = (state.errorFlashcards || []).length;
          if (!guardEntitlementLimit({ kind: 'flashcard', currentCount: cardCount }).allowed)
            return;
          const result = addErrorFlashcard(state.errorFlashcards || [], {
            ...input,
            todayDate: context.todayISO(),
          });
          if (!result.created) {
            context.showToast('Este card já existe no caderno.');
            return;
          }
          state.errorFlashcards = result.cards;
          context.persistAndRender();
          context.showToast('Card de erro salvo no caderno.');
        },
        onUpdateFlashcard: (cardId: string, patch: UpdateFlashcardInput) => {
          if (!Array.isArray(state.errorFlashcards)) return;
          state.errorFlashcards = updateErrorFlashcard(state.errorFlashcards, cardId, patch);
          context.persistAndRender();
          context.showToast('Card de erro atualizado.');
        },
        onReviewFlashcard: (
          cardId: string,
          rating: FlashcardRating,
          options?: { pickedOption?: string | null; wasGuess?: boolean }
        ) => {
          if (!Array.isArray(state.errorFlashcards)) return;
          const index = state.errorFlashcards.findIndex(c => c.id === cardId);
          if (index >= 0) {
            state.errorFlashcards[index] = reviewErrorFlashcard(
              state.errorFlashcards[index],
              rating,
              {
                todayDate: context.todayISO(),
                nowISO: context.nowISO(),
                pickedOption: options?.pickedOption,
                wasGuess: options?.wasGuess,
                retentionTarget: state.metas?.retencaoAlvo,
              }
            );
            context.persistAndRender();
          }
        },
        onDeleteFlashcard: (cardId: string) => {
          if (!Array.isArray(state.errorFlashcards)) return;
          const index = state.errorFlashcards.findIndex(c => c.id === cardId);
          if (index < 0) return;
          if (hasUndoConfigured()) {
            runUndoable(
              'Card de erro removido.',
              () => {
                const live = context.getState();
                if (!Array.isArray(live.errorFlashcards)) return;
                const liveIndex = live.errorFlashcards.findIndex(c => c.id === cardId);
                if (liveIndex >= 0) live.errorFlashcards.splice(liveIndex, 1);
              },
              'Exclusão do card desfeita.'
            );
          } else {
            state.errorFlashcards.splice(index, 1);
            context.persistAndRender();
            context.showToast('Card de erro removido.');
          }
        },
        onExportCsv: (cards: ErrorFlashcard[]) => {
          if (!cards.length) return;
          const resolvers = buildExportResolvers(context.getState());
          const csv = exportFlashcardsToCsv(cards, resolvers, {
            recurrenceMap: getTopicRecurrenceMap(context.getState().errorFlashcards || cards),
          });
          const ok = triggerFileDownload(
            `caderno-erros-${context.todayISO()}.csv`,
            csv,
            'text/csv;charset=utf-8'
          );
          if (ok) context.showToast('CSV do Caderno de Erros exportado.');
        },
        onExportMarkdown: (cards: ErrorFlashcard[], filterSummary: string, title: string) => {
          if (!cards.length) return;
          const current = context.getState();
          const md = exportFlashcardsToMarkdown(cards, buildExportResolvers(current), {
            title,
            filterSummary,
            generatedDate: context.todayISO(),
            recurrenceMap: getTopicRecurrenceMap(current.errorFlashcards || cards),
          });
          const baseName = title.toLowerCase().includes('véspera')
            ? 'caderno-vespera'
            : 'caderno-erros';
          const ok = triggerFileDownload(
            `${baseName}-${context.todayISO()}.md`,
            md,
            'text/markdown;charset=utf-8'
          );
          if (ok) context.showToast('Markdown do Caderno de Erros exportado.');
        },
        onPrintNotebook: (cards: ErrorFlashcard[], filterSummary: string, title: string) => {
          if (!cards.length || typeof document === 'undefined' || typeof window === 'undefined') {
            return;
          }
          const container = document.getElementById('strategicPrintReport');
          if (!container || typeof window.print !== 'function') {
            context.showToast('Ambiente de impressão indisponível.');
            return;
          }
          const current = context.getState();
          const model = buildErrorNotebookPrintModel(cards, buildExportResolvers(current), {
            title,
            filterSummary,
            generatedDate: context.todayISO(),
            recurrenceMap: getTopicRecurrenceMap(current.errorFlashcards || cards),
          });
          mountComponent(h(ErrorNotebookPrintSheet, { model }), container);
          container.dataset.ready = 'true';
          const cleanup = () => {
            unmountComponent(container);
            delete container.dataset.ready;
          };
          window.addEventListener?.('afterprint', cleanup, { once: true });
          window.requestAnimationFrame(() => window.print());
        },
        onSaveCardImage: async (blob: Blob) => {
          const compressed = await compressQuestionImage(blob);
          const targetBlob = compressed?.blob || blob;
          const width = compressed?.width || 0;
          const height = compressed?.height || 0;
          const imageId = createErrorCardImageId();
          const ok = await imageStore.saveImage(imageId, targetBlob);
          return ok ? { imageId, width, height } : null;
        },
        onLoadCardImage: (imageId: string) => imageStore.loadImage(imageId),
        onDeleteCardImage: async (imageId: string) => {
          await imageStore.deleteImage(imageId);
        },
      }),
      mount
    );
  }

  // Endereço próprio: "#questoes/caderno" abre o Caderno; sair dele volta a "#questoes". Sem nova entrada no histórico.
  function syncHash(doc: Document | undefined, open: boolean): void {
    const win = doc?.defaultView;
    if (!win?.history?.replaceState || doc?.body?.dataset?.activeTab !== 'questoes') return;
    const hash = win.location.hash;
    if (open && hash !== NOTEBOOK_HASH) win.history.replaceState(null, '', NOTEBOOK_HASH);
    else if (!open && hash === NOTEBOOK_HASH) win.history.replaceState(null, '', '#questoes');
  }

  function syncView(): boolean {
    const mount = context.getMount();
    const mainContainer = context.getMainContainer();
    const toggleBtn = context.getToggleBtn();
    const doc = (mount || mainContainer || toggleBtn)?.ownerDocument;
    const subtabsNav = doc?.querySelector?.('#panel-questoes .overview-nav') as HTMLElement | null;
    const heading = doc?.getElementById?.('questoesSectionHeading');
    syncHash(doc, Boolean(active && mount));

    if (active && mount) {
      if (mainContainer) mainContainer.hidden = true;
      if (subtabsNav) subtabsNav.hidden = true;
      if (heading) heading.textContent = 'Caderno de Erros';
      mount.hidden = false;
      if (toggleBtn) {
        toggleBtn.textContent = 'Visão de questões';
        toggleBtn.setAttribute?.('aria-pressed', 'true');
        toggleBtn.classList.add('btn-primary');
      }
      renderView();
      return true;
    }

    if (mount) {
      unmountComponent(mount);
      mount.hidden = true;
    }
    if (mainContainer) mainContainer.hidden = false;
    if (subtabsNav) subtabsNav.hidden = false;
    if (heading) heading.textContent = 'Questões resolvidas';
    if (toggleBtn) {
      toggleBtn.textContent = 'Caderno de Erros (Flashcards)';
      toggleBtn.setAttribute?.('aria-pressed', 'false');
      toggleBtn.classList.remove('btn-primary');
    }
    return false;
  }

  function renderDueNotices(): void {
    const state = context.getState();
    const summary = buildReviewQueueSummary({
      reviews: state.reviewAgenda || [],
      flashcards: state.errorFlashcards || [],
      today: context.todayISO(),
      finalStretchSweep: isFinalStretchSweepActive(state),
    });
    const agenda = context.getDueAgendaMount();
    if (agenda)
      mountComponent(
        h(ReviewQueueSummary, {
          summary,
          onFlashcards: open,
          onTopics: () => {
            const target = agenda.ownerDocument.getElementById('agendaBody');
            if (!target) return;
            const fold = target.closest?.('details');
            if (fold) fold.open = true;
            target.tabIndex = -1;
            target.focus();
            target.scrollIntoView({ block: 'start' });
          },
        }),
        agenda
      );
    const today = context.getDueTodayMount();
    if (today)
      mountComponent(
        h(TodayReviewQueueCard, {
          load: buildTodayReviewLoad({
            reviews: state.reviewAgenda || [],
            flashcards: state.errorFlashcards || [],
            today: context.todayISO(),
            dailyGoalMinutes: context.getDailyGoalMinutes?.() || 0,
            budgetPct: state.metas?.orcamentoRevisaoPct ?? null,
            finalStretchSweep: isFinalStretchSweepActive(state),
          }),
          plannedMinutes: context.getTodayPlannedMinutes?.() ?? 0,
          formatMinutes: formatPlanMinutes,
          onFlashcards: open,
          onTopics: () => context.activateTab?.('agenda'),
        }),
        today
      );
  }

  return {
    isActive,
    setActive,
    toggle,
    open,
    syncView,
    renderView,
    renderDueNotices,
  };
}
