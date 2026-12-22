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
import { addLocalDays, parseLocalDate } from '../../core/date-utils.js';
import { isFinalStretchActive } from '../../domain/planning/final-stretch-policy.js';
import {
  addErrorFlashcard,
  findAllAwaitingFlashcardDrafts,
  getTopicRecurrenceMap,
  resumeErrorFlashcard,
  reviewErrorFlashcard,
  suspendErrorFlashcard,
  updateErrorFlashcard,
  type CreateFlashcardInput,
  type UpdateFlashcardInput,
} from '../../domain/notebook/error-notebook-engine.js';
import type { ErrorFlashcardFormInitialDraft } from '../components/error-notebook/ErrorFlashcardFormModal.js';
import {
  buildErrorNotebookPrintModel,
  exportFlashcardsToAnkiTsv,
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
import { createErrorCardImageSyncService } from '../../storage/error-card-image-sync.js';
import { hasUndoConfigured, runUndoable } from '../undoable.js';
import type { AppState, ErrorFlashcard, FlashcardRating } from '../../core/types.js';
import { PRO_TIER_LIMITS } from '../../domain/billing/entitlements.js';
import {
  getFreePlanUsageMeter,
  guardEntitlementLimit,
  isEntitlementAllowed,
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
  sessionService?: { complete: (input: Record<string, unknown>) => unknown };
  reviewService?: { createManualReview?: (input: Record<string, unknown>) => unknown };
  document?: Document;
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
  const resolvedDoc =
    context.document ||
    (typeof globalThis.document !== 'undefined' ? globalThis.document : undefined);
  let pruneOrphansTimer: ReturnType<typeof setTimeout> | null = null;
  const schedulePruneOrphans = () => {
    if (pruneOrphansTimer) clearTimeout(pruneOrphansTimer);
    pruneOrphansTimer = setTimeout(() => {
      pruneOrphansTimer = null;
      const cards = context.getState()?.errorFlashcards;
      if (Array.isArray(cards)) {
        void imageSync.pruneOrphanedImages(cards);
      }
    }, 30_000);
    (pruneOrphansTimer as { unref?: () => void }).unref?.();
  };

  const applyCloudPathEntries = (
    items: Array<{ imageId: string; cloudPath: string; sha256: string | null }>
  ) => {
    const liveCards = context.getState()?.errorFlashcards;
    if (!Array.isArray(liveCards) || items.length === 0) return;
    const byId = new Map(items.map(item => [item.imageId, item]));
    let changed = false;
    for (const card of liveCards) {
      if (!card.imageId) continue;
      const entry = byId.get(card.imageId);
      if (entry && card.imageCloudPath !== entry.cloudPath) {
        card.imageCloudPath = entry.cloudPath;
        if (entry.sha256) card.imageSha256 = entry.sha256;
        changed = true;
      }
    }
    if (changed) context.persistAndRender();
  };

  const imageSync = createErrorCardImageSyncService({
    imageStore,
    document: resolvedDoc,
    onCloudPathSynced: (imageId, cloudPath, sha256) => {
      applyCloudPathEntries([{ imageId, cloudPath, sha256 }]);
    },
    onCloudPathsBatchSynced: applyCloudPathEntries,
  });
  if (resolvedDoc && typeof resolvedDoc.addEventListener === 'function') {
    resolvedDoc.addEventListener('extrato:cloud-provider', (event: Event) => {
      const provider = (event as CustomEvent<{ provider?: unknown }>).detail?.provider;
      if (provider) {
        void imageSync.syncPendingCards(context.getState()?.errorFlashcards || []).then(() => {
          const cards = context.getState()?.errorFlashcards;
          if (Array.isArray(cards)) {
            void imageSync.pruneOrphanedImages(cards);
          }
        });
      }
    });
    resolvedDoc.addEventListener('extrato:media-restored', () => {
      void imageSync.syncPendingCards(context.getState()?.errorFlashcards || []);
    });
    const win = resolvedDoc.defaultView || (typeof window !== 'undefined' ? window : null);
    if (win && typeof win.addEventListener === 'function') {
      win.addEventListener('online', () => {
        void imageSync.syncPendingCards(context.getState()?.errorFlashcards || []);
      });
    }
  }
  let active = false;
  let pendingExternalDraft: ErrorFlashcardFormInitialDraft | null = null;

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

  function openWithDraft(draft: ErrorFlashcardFormInitialDraft): void {
    pendingExternalDraft = draft;
    open();
  }

  function openForQuestion(questionId: string): void {
    const state = context.getState();
    const question = (state.questoes || []).find(q => q?.id === questionId);
    if (!question || !question.subjectId) {
      open();
      return;
    }
    let dominantCategory = question.errorCategory;
    let bestCount = 0;
    for (const [key, value] of Object.entries(question.errorBreakdown || {})) {
      const count = Number(value);
      if (Number.isFinite(count) && count > bestCount) {
        dominantCategory = key;
        bestCount = count;
      }
    }
    openWithDraft({
      subjectId: question.subjectId,
      topicId: question.topicId || undefined,
      errorCategory: dominantCategory || undefined,
      questionId: question.id,
      banca: question.banca || state.metas?.examBanca || state.examBlueprint?.banca || undefined,
      errorDate: question.date || undefined,
    });
  }

  function openForSimulation(simulationId: string, subjectId?: string | null): void {
    const state = context.getState();
    const sim = (state.simulados || []).find(s => s?.id === simulationId);
    if (!sim) {
      open();
      return;
    }
    const breakdown = Array.isArray(sim.breakdown) ? sim.breakdown : [];
    const targetBreakdown =
      (subjectId ? breakdown.find(b => (b.subjectId || b.disciplinaId) === subjectId) : null) ||
      breakdown.find(b => {
        const sid = b.subjectId || b.disciplinaId;
        if (!sid) return false;
        const err =
          b.wrong != null
            ? Math.max(0, Number(b.wrong) || 0)
            : Math.max(0, (Number(b.total) || 0) - (Number(b.correct) || 0));
        return err > 0;
      });
    const resolvedSubjectId =
      subjectId ||
      targetBreakdown?.subjectId ||
      targetBreakdown?.disciplinaId ||
      state.subjects?.[0]?.id ||
      undefined;
    openWithDraft({
      subjectId: resolvedSubjectId,
      simulationId: sim.id,
      banca: state.metas?.examBanca || state.examBlueprint?.banca || undefined,
      errorDate: sim.date || undefined,
    });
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
    const subjectsData = (state.subjects || []).map(s => {
      const metricWeights = Object.values(s.examMetrics || {})
        .map(m => Number(m?.questionWeight))
        .filter(w => Number.isFinite(w) && w > 0);
      return {
        id: s.id,
        name: s.name,
        weight: metricWeights.length > 0 ? Math.max(...metricWeights) : null,
        topics: (s.topics || []).map(t => ({
          id: t.id,
          name: t.name,
        })),
      };
    });

    const flashcardsList = state.errorFlashcards || [];
    const flashcardLimitMeter = getFreePlanUsageMeter('flashcard', flashcardsList.length);
    const canImportFlashcards = isEntitlementAllowed({ kind: 'flashcard_import' });
    const canUseAnalyticsPro = isEntitlementAllowed({ kind: 'error_notebook_analytics' });
    const maxFlashcards = flashcardLimitMeter
      ? flashcardLimitMeter.limit
      : PRO_TIER_LIMITS.maxErrorFlashcards;

    mountComponent(
      h(ErrorNotebookView, {
        flashcards: flashcardsList,
        subjects: subjectsData,
        questionDrafts: findAllAwaitingFlashcardDrafts({
          questions: state.questoes || [],
          simulations: state.simulados || [],
          cards: flashcardsList,
          dismissedDraftIds: state.dismissedFlashcardDraftIds || [],
          defaultBanca: state.metas?.examBanca || state.examBlueprint?.banca || null,
        }),
        externalDraft: pendingExternalDraft,
        onExternalDraftConsumed: () => {
          pendingExternalDraft = null;
        },
        onDismissDraft: (draftKey: string) => {
          if (!draftKey) return;
          const applyDismiss = () => {
            const live = context.getState();
            if (!Array.isArray(live.dismissedFlashcardDraftIds)) {
              live.dismissedFlashcardDraftIds = [];
            }
            if (!live.dismissedFlashcardDraftIds.includes(draftKey)) {
              live.dismissedFlashcardDraftIds.push(draftKey);
            }
          };
          if (hasUndoConfigured()) {
            runUndoable(
              'Sugestão dispensada do caderno.',
              applyDismiss,
              'Sugestão restaurada no caderno.'
            );
          } else {
            applyDismiss();
            context.persistAndRender();
            context.showToast('Sugestão dispensada do caderno.');
          }
        },
        todayDate: context.todayISO(),
        retentionTarget: state.metas?.retencaoAlvo ?? null,
        finalStretchSweep: isFinalStretchSweepActive(state),
        flashcardLimitMeter,
        canImportFlashcards,
        canUseAnalyticsPro,
        maxFlashcards,
        examBanca: (state.metas?.examBanca || state.examBlueprint?.banca) ?? null,
        onOpenUpgrade: () =>
          guardEntitlementLimit({ kind: 'flashcard', currentCount: flashcardsList.length }),
        onUnlockImport: () => guardEntitlementLimit({ kind: 'flashcard_import' }),
        onUnlockAnalytics: () => guardEntitlementLimit({ kind: 'error_notebook_analytics' }),
        onImportFlashcards: (items: CreateFlashcardInput[]) => {
          if (!items.length) return;
          if (!guardEntitlementLimit({ kind: 'flashcard_import' }).allowed) return;
          const live = context.getState();
          let currentCards = live.errorFlashcards || [];
          let addedCount = 0;
          const today = context.todayISO();
          for (const item of items) {
            if (
              !guardEntitlementLimit({ kind: 'flashcard', currentCount: currentCards.length })
                .allowed
            ) {
              break;
            }
            const res = addErrorFlashcard(currentCards, { ...item, todayDate: today });
            if (res.created) {
              currentCards = res.cards;
              addedCount += 1;
            }
          }
          if (addedCount > 0) {
            live.errorFlashcards = currentCards;
            context.persistAndRender();
            context.showToast(`${addedCount} flashcard(s) importado(s) para o Caderno de Erros.`);
          } else {
            context.showToast('Nenhum cartão novo para importar.');
          }
        },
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
        onRestoreFlashcard: (snapshot: ErrorFlashcard) => {
          if (!Array.isArray(state.errorFlashcards)) return;
          const index = state.errorFlashcards.findIndex(c => c.id === snapshot.id);
          if (index >= 0) {
            state.errorFlashcards[index] = snapshot;
          } else {
            state.errorFlashcards.unshift(snapshot);
          }
          context.persistAndRender();
          context.showToast('Última avaliação desfeita.');
        },
        onLogReviewSessionTime: (
          allocations: Array<{ subjectId: string; cardCount: number; durationSeconds: number }>,
          totalMinutes: number
        ) => {
          if (!context.sessionService?.complete || !allocations.length) return;
          const endedAt = context.nowISO();
          const endMs = Date.parse(endedAt);
          const totalSec = allocations.reduce((sum, item) => sum + item.durationSeconds, 0);
          const startedAt = Number.isFinite(endMs)
            ? new Date(endMs - totalSec * 1000).toISOString()
            : endedAt;
          const today = context.todayISO();
          for (const item of allocations) {
            if (item.durationSeconds <= 0) continue;
            context.sessionService.complete({
              date: today,
              startedAt,
              endedAt,
              durationSeconds: item.durationSeconds,
              subjectId: item.subjectId,
              topicId: null,
              type: 'review',
              source: 'manual',
              origin: 'regular',
              notes: `Revisão ativa no Caderno de Erros (${item.cardCount} ${item.cardCount === 1 ? 'cartão' : 'cartões'})`,
            });
          }
          context.persistAndRender();
          context.showToast(`${totalMinutes} min de revisão registrados no Extrato.`);
        },
        onDeleteFlashcard: (cardId: string) => {
          if (!Array.isArray(state.errorFlashcards)) return;
          const index = state.errorFlashcards.findIndex(c => c.id === cardId);
          if (index < 0) return;
          const hadImage = Boolean(state.errorFlashcards[index]?.imageId);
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
          if (hadImage) schedulePruneOrphans();
        },
        onSuspendFlashcard: (cardId: string) => {
          const live = context.getState();
          if (!Array.isArray(live.errorFlashcards)) return;
          live.errorFlashcards = suspendErrorFlashcard(
            live.errorFlashcards,
            cardId,
            context.todayISO()
          );
          context.persistAndRender();
          context.showToast('Card suspenso das filas de revisão.');
        },
        onResumeFlashcard: (cardId: string) => {
          const live = context.getState();
          if (!Array.isArray(live.errorFlashcards)) return;
          live.errorFlashcards = resumeErrorFlashcard(
            live.errorFlashcards,
            cardId,
            context.todayISO()
          );
          context.persistAndRender();
          context.showToast('Card reativado na fila de fixação.');
        },
        onScheduleTopicReview: (card: ErrorFlashcard) => {
          if (!guardEntitlementLimit({ kind: 'error_review_plan' }).allowed) return;
          const live = context.getState();
          const alreadyPending = (live.reviewAgenda || []).some(
            item =>
              item.status !== 'Concluído' &&
              (item.topicId === card.topicId || item.topicRef === card.topicId)
          );
          if (alreadyPending) {
            context.showToast('Este tópico já tem revisão pendente na Agenda.');
            return;
          }
          const today = context.todayISO();
          const date = addLocalDays(today, 1) || today;
          context.reviewService?.createManualReview?.({
            subjectId: card.subjectId,
            topicId: card.topicId,
            date,
            suggestedDate: date,
            manualDate: true,
            adaptive: false,
            tipo: 'Revisão livre',
            adaptiveReason: 'Card gargalo no Caderno de Erros',
          });
          context.persistAndRender();
          context.showToast('Revisão teórica do tópico agendada para amanhã.');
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
        onExportAnkiTsv: (cards: ErrorFlashcard[]) => {
          if (!cards.length) return;
          const tsv = exportFlashcardsToAnkiTsv(cards, buildExportResolvers(context.getState()));
          const ok = triggerFileDownload(
            `caderno-erros-anki-${context.todayISO()}.tsv`,
            tsv,
            'text/tab-separated-values;charset=utf-8'
          );
          if (ok) context.showToast('Baralho Anki (.tsv) exportado.');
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
          const mountAndPrint = (
            imageSources?: Map<string, string>,
            createdUrls: string[] = []
          ) => {
            const current = context.getState();
            const model = buildErrorNotebookPrintModel(cards, buildExportResolvers(current), {
              title,
              filterSummary,
              generatedDate: context.todayISO(),
              recurrenceMap: getTopicRecurrenceMap(current.errorFlashcards || cards),
              imageSources,
            });
            mountComponent(h(ErrorNotebookPrintSheet, { model }), container);
            container.dataset.ready = 'true';
            const cleanup = () => {
              unmountComponent(container);
              delete container.dataset.ready;
              for (const url of createdUrls) {
                URL.revokeObjectURL?.(url);
              }
            };
            window.addEventListener?.('afterprint', cleanup, { once: true });

            if (createdUrls.length > 0) {
              const imgs = Array.from(container.querySelectorAll?.('img') || []);
              const decodeAll = Promise.all(
                imgs.map(img =>
                  typeof img.decode === 'function'
                    ? img.decode().catch(() => undefined)
                    : Promise.resolve()
                )
              );
              const timeout = new Promise<void>(resolve => setTimeout(resolve, 1200));
              void Promise.race([decodeAll, timeout]).then(() => {
                window.requestAnimationFrame(() => window.print());
              });
            } else {
              window.requestAnimationFrame(() => window.print());
            }
          };

          const imageIds = Array.from(
            new Set(cards.map(c => c.imageId).filter((id): id is string => Boolean(id)))
          );
          if (
            imageIds.length === 0 ||
            typeof URL === 'undefined' ||
            typeof URL.createObjectURL !== 'function'
          ) {
            mountAndPrint();
            return;
          }

          void Promise.all(
            imageIds.map(async imageId => ({
              imageId,
              blob: await imageSync.loadImage(imageId),
            }))
          ).then(results => {
            const imageSources = new Map<string, string>();
            const createdUrls: string[] = [];
            for (const entry of results) {
              if (!entry.blob) continue;
              const url = URL.createObjectURL(entry.blob);
              imageSources.set(entry.imageId, url);
              createdUrls.push(url);
            }
            mountAndPrint(imageSources, createdUrls);
          });
        },
        onSaveCardImage: async (blob: Blob) => {
          const compressed = await compressQuestionImage(blob);
          const targetBlob = compressed?.blob || blob;
          const width = compressed?.width || 0;
          const height = compressed?.height || 0;
          const imageId = createErrorCardImageId();
          const { savedLocally } = await imageSync.saveImage(imageId, targetBlob);
          return savedLocally ? { imageId, width, height } : null;
        },
        onLoadCardImage: (imageId: string) => imageSync.loadImage(imageId),
        onDeleteCardImage: async (imageId: string) => {
          await imageSync.deleteImage(imageId);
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
    openWithDraft,
    openForQuestion,
    openForSimulation,
    syncView,
    renderView,
    renderDueNotices,
  };
}
