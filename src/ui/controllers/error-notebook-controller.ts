/**
 * Controlador de Interface para o Caderno de Erros e Flashcards (src/ui/controllers/error-notebook-controller.ts)
 *
 * Responsável por orquestrar a exibição da tela declarativa Preact, a sincronização do toggle de visão
 * na aba de Questões e os avisos de revisões pendentes nas abas Agenda e Hoje.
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
  reviewErrorFlashcard,
  findQuestionsAwaitingFlashcard,
  type CreateFlashcardInput,
} from '../../domain/notebook/error-notebook-engine.js';
import type { AppState, FlashcardRating } from '../../core/types.js';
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
}

export function createErrorNotebookController(context: ErrorNotebookControllerContext) {
  const mountComponent = context.mount || mountPreact;
  const unmountComponent = context.unmount || unmountPreact;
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
        questionDrafts: findQuestionsAwaitingFlashcard(
          state.questoes || [],
          flashcardsList
        ),
        todayDate: context.todayISO(),
        finalStretchSweep: isFinalStretchSweepActive(state),
        flashcardLimitMeter,
        onOpenUpgrade: () =>
          guardEntitlementLimit({ kind: 'flashcard', currentCount: flashcardsList.length }),
        onSaveFlashcard: (input: CreateFlashcardInput) => {
          const cardCount = (state.errorFlashcards || []).length;
          if (!guardEntitlementLimit({ kind: 'flashcard', currentCount: cardCount }).allowed) return;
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
        onReviewFlashcard: (cardId: string, rating: FlashcardRating) => {
          if (!Array.isArray(state.errorFlashcards)) return;
          const index = state.errorFlashcards.findIndex(c => c.id === cardId);
          if (index >= 0) {
            state.errorFlashcards[index] = reviewErrorFlashcard(
              state.errorFlashcards[index],
              rating,
              { todayDate: context.todayISO(), nowISO: context.nowISO() }
            );
            context.persistAndRender();
          }
        },
        onDeleteFlashcard: (cardId: string) => {
          if (!Array.isArray(state.errorFlashcards)) return;
          const index = state.errorFlashcards.findIndex(c => c.id === cardId);
          if (index >= 0) {
            state.errorFlashcards.splice(index, 1);
            context.persistAndRender();
            context.showToast('Card de erro removido.');
          }
        },
      }),
      mount
    );
  }

  function syncView(): boolean {
    const mount = context.getMount();
    const mainContainer = context.getMainContainer();
    const toggleBtn = context.getToggleBtn();
    const subtabsNav = (mount || mainContainer || toggleBtn)?.ownerDocument?.querySelector(
      '#panel-questoes .overview-nav'
    ) as HTMLElement | null;

    if (active && mount) {
      if (mainContainer) mainContainer.hidden = true;
      if (subtabsNav) subtabsNav.hidden = true;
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
