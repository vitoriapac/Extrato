import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { formatLocalDate } from '../../core/date-utils.js';
import type {
  ErrorFlashcard,
  ErrorFlashcardDifficulty,
  ErrorFlashcardStatus,
  FlashcardRating,
} from '../../core/types.js';
import { buildErrorNotebookAnalytics } from '../../domain/notebook/error-notebook-analytics.js';
import { hasClozeTokens } from '../../domain/notebook/cloze-parser.js';
import {
  calculateFlashcardDeckStats,
  filterFlashcards,
  FINAL_STRETCH_NOTEBOOK_FILTER,
  getAllFlashcardTags,
  getCardIsLeech,
  getCardRecurrenceCount,
  getDueFlashcards,
  getFlashcardAccuracyRate,
  getTopicRecurrenceMap,
  groupFlashcardsByNorm,
  isFinalStretchNotebookFilter,
  selectWarmupFlashcards,
  type CreateFlashcardInput,
  type ErrorFlashcardSortBy,
  type FlashcardDraft,
  type FlashcardFilters,
  type UpdateFlashcardInput,
} from '../../domain/notebook/error-notebook-engine.js';
import {
  applySessionCardReview,
  buildReviewSessionSummary,
  createFlashcardReviewSession,
  getActiveSessionCardId,
  insertCardIntoSession,
  isRelearningTurn,
  markSessionTimeLogged,
  resolveActiveSessionCursor,
  shuffleRemainingSessionQueue,
  undoSessionCardReview,
  type FlashcardReviewSessionState,
  type SessionSubjectAllocation,
} from '../../domain/notebook/flashcard-review-session.js';
import type { FreePlanUsageMeter } from '../../application/billing/paywall-triggers.js';
import { PlanLimitMeter } from '../components/PlanLimitMeter.js';
import { Badge } from '../primitives/badge.js';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';
import { InputField } from '../primitives/input-field.js';
import { SelectField } from '../primitives/select-field.js';
import { SegmentedControl } from '../primitives/tabs.js';
import {
  DIFFICULTY_OPTIONS,
  ERROR_CATEGORY_LABELS,
  formatCardDateBr,
} from '../components/error-notebook/error-notebook-constants.js';
import { ClozeTextRenderer } from '../components/error-notebook/ClozeTextRenderer.js';
import { ErrorFlashcardDeck } from '../components/error-notebook/ErrorFlashcardDeck.js';
import {
  ErrorFlashcardFormModal,
  type ErrorFlashcardFormInitialDraft,
  type ErrorNotebookSubject,
} from '../components/error-notebook/ErrorFlashcardFormModal.js';
import { ErrorFlashcardDetailModal } from '../components/error-notebook/ErrorFlashcardDetailModal.js';
import { ErrorFlashcardImagePreview } from '../components/error-notebook/ErrorFlashcardImagePreview.js';
import { ErrorFlashcardImportModal } from '../components/error-notebook/ErrorFlashcardImportModal.js';
import { ErrorNotebookInsightsPanel } from '../components/error-notebook/ErrorNotebookInsightsPanel.js';

export type SubjectWithTopics = ErrorNotebookSubject & { weight?: number | null };

export interface ErrorNotebookViewProps {
  flashcards: ErrorFlashcard[];
  subjects: SubjectWithTopics[];
  onSaveFlashcard?: (input: CreateFlashcardInput) => void;
  onUpdateFlashcard?: (cardId: string, patch: UpdateFlashcardInput) => void;
  onReviewFlashcard?: (
    cardId: string,
    rating: FlashcardRating,
    options?: { pickedOption?: string | null; wasGuess?: boolean }
  ) => void;
  onRestoreFlashcard?: (snapshot: ErrorFlashcard) => void;
  onLogReviewSessionTime?: (allocations: SessionSubjectAllocation[], totalMinutes: number) => void;
  onDeleteFlashcard?: (cardId: string) => void;
  onSuspendFlashcard?: (cardId: string) => void;
  onResumeFlashcard?: (cardId: string) => void;
  onScheduleTopicReview?: (card: ErrorFlashcard) => void;
  onExportCsv?: (cards: ErrorFlashcard[], filterSummary: string) => void;
  onExportMarkdown?: (cards: ErrorFlashcard[], filterSummary: string, title: string) => void;
  onExportAnkiTsv?: (cards: ErrorFlashcard[]) => void;
  onPrintNotebook?: (cards: ErrorFlashcard[], filterSummary: string, title: string) => void;
  onImportFlashcards?: (items: CreateFlashcardInput[]) => void;
  onUnlockImport?: () => void;
  onUnlockAnalytics?: () => void;
  canImportFlashcards?: boolean;
  canUseAnalyticsPro?: boolean;
  maxFlashcards?: number;
  examBanca?: string | null;
  onSaveCardImage?: (
    blob: Blob
  ) => Promise<{ imageId: string; width: number; height: number } | null>;
  onLoadCardImage?: (imageId: string) => Promise<Blob | null>;
  onDeleteCardImage?: (imageId: string) => Promise<void>;
  /** Registros de questões/simulados com erros que ainda não geraram flashcard (sugestões, nunca criação automática). */
  questionDrafts?: FlashcardDraft[];
  externalDraft?: ErrorFlashcardFormInitialDraft | null;
  onExternalDraftConsumed?: () => void;
  onDismissDraft?: (draftKey: string) => void;
  todayDate?: string;
  /** Meta de retenção das revisões; só muda o intervalo mostrado nos botões. */
  retentionTarget?: number | null;
  finalStretchSweep?: boolean;
  flashcardLimitMeter?: FreePlanUsageMeter | null;
  onOpenUpgrade?: () => void;
}

const MAX_VISIBLE_DRAFTS = 5;

const SORT_OPTIONS: Array<{ value: ErrorFlashcardSortBy; label: string }> = [
  { value: 'recent', label: 'Mais recentes' },
  { value: 'oldest', label: 'Mais antigos' },
  { value: 'difficulty', label: 'Maior dificuldade' },
  { value: 'accuracy', label: 'Menor acerto' },
];

export function ErrorNotebookView({
  flashcards = [],
  subjects = [],
  onSaveFlashcard,
  onUpdateFlashcard,
  onReviewFlashcard,
  onRestoreFlashcard,
  onLogReviewSessionTime,
  onDeleteFlashcard,
  onSuspendFlashcard,
  onResumeFlashcard,
  onScheduleTopicReview,
  onExportCsv,
  onExportMarkdown,
  onExportAnkiTsv,
  onPrintNotebook,
  onImportFlashcards,
  onUnlockImport,
  onUnlockAnalytics,
  canImportFlashcards = true,
  canUseAnalyticsPro = true,
  maxFlashcards,
  examBanca = null,
  onSaveCardImage,
  onLoadCardImage,
  onDeleteCardImage,
  questionDrafts = [],
  externalDraft = null,
  onExternalDraftConsumed,
  onDismissDraft,
  todayDate,
  retentionTarget = null,
  finalStretchSweep = false,
  flashcardLimitMeter = null,
  onOpenUpgrade,
}: ErrorNotebookViewProps) {
  const [viewMode, setViewMode] = useState<'deck' | 'warmup' | 'insights' | 'catalog'>('deck');
  const [queueSource, setQueueSource] = useState<'due' | 'filtered'>('due');
  const [singleReviewCardId, setSingleReviewCardId] = useState<string | null>(null);
  const pendingInsertAfterCreateRef = useRef<boolean>(false);
  const prevFlashcardIdsRef = useRef<Set<string>>(new Set(flashcards.map(c => c.id)));

  // Aquecimento pré-prova (sem mutar SM-2)
  const [warmupSubjectId, setWarmupSubjectId] = useState<string>('all');
  const [warmupBanca, setWarmupBanca] = useState<string>('all');
  const [warmupCategory, setWarmupCategory] = useState<string>('all');
  const [warmupIndex, setWarmupIndex] = useState<number>(0);
  const [warmupRevealed, setWarmupRevealed] = useState<boolean>(false);

  // Filtros e ordenação do catálogo
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [filterTopicId, setFilterTopicId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<ErrorFlashcardStatus | 'all'>('all');
  const [filterBanca, setFilterBanca] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterNormGroup, setFilterNormGroup] = useState<string>('all');
  const [filterTag, setFilterTag] = useState<string>('all');
  const [filterDifficulty, setFilterDifficulty] = useState<ErrorFlashcardDifficulty | 'all'>('all');
  const [filterPeriodDays, setFilterPeriodDays] = useState<'' | '7' | '30'>('');
  const [filterOnlyRecurring, setFilterOnlyRecurring] = useState<boolean>(false);
  const [filterOnlyLeeches, setFilterOnlyLeeches] = useState<boolean>(false);
  const [filterExcludeMastered, setFilterExcludeMastered] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<ErrorFlashcardSortBy>('recent');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modais e acessibilidade
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);
  const [editingCard, setEditingCard] = useState<ErrorFlashcard | null>(null);
  const [formDraft, setFormDraft] = useState<ErrorFlashcardFormInitialDraft | null>(null);
  const [detailCardId, setDetailCardId] = useState<string | null>(null);
  const [ariaAnnouncement, setAriaAnnouncement] = useState<string>('');

  useEffect(() => {
    if (!externalDraft) return;
    setEditingCard(null);
    setFormDraft(externalDraft);
    setModalOpen(true);
    onExternalDraftConsumed?.();
  }, [externalDraft, onExternalDraftConsumed]);

  const recurrenceMap = useMemo(() => getTopicRecurrenceMap(flashcards), [flashcards]);
  const allTags = useMemo(() => getAllFlashcardTags(flashcards), [flashcards]);
  const normGroups = useMemo(() => groupFlashcardsByNorm(flashcards), [flashcards]);

  const stats = calculateFlashcardDeckStats(flashcards, todayDate, { finalStretchSweep });
  const dueCards = getDueFlashcards(flashcards, todayDate, { finalStretchSweep });
  const analyticsReport = useMemo(
    () =>
      buildErrorNotebookAnalytics({
        cards: flashcards,
        subjects,
        todayDate: todayDate || formatLocalDate(new Date()) || '',
        examBanca,
      }),
    [flashcards, subjects, todayDate, examBanca]
  );

  const catalogFilters: FlashcardFilters = {
    subjectId: filterSubjectId === 'all' ? undefined : filterSubjectId,
    topicId: filterTopicId === 'all' ? undefined : filterTopicId,
    status: filterStatus,
    excludeMastered: filterExcludeMastered,
    banca: filterBanca,
    errorCategory: filterCategory === 'all' ? undefined : filterCategory,
    normGroup: filterNormGroup,
    tag: filterTag,
    difficulty: filterDifficulty,
    onlyRecurring: filterOnlyRecurring,
    onlyLeeches: filterOnlyLeeches,
    periodDays: filterPeriodDays ? (Number(filterPeriodDays) as 7 | 30) : null,
    todayDate,
    sortBy,
    query: searchQuery,
  };

  const catalogFiltered = filterFlashcards(flashcards, catalogFilters);
  const isFinalStretchPresetActive = isFinalStretchNotebookFilter(catalogFilters);

  const cardsById = useMemo(() => new Map(flashcards.map(card => [card.id, card])), [flashcards]);
  const existingCardIds = useMemo(() => new Set(cardsById.keys()), [cardsById]);

  const baseQueueCards = useMemo(() => {
    if (singleReviewCardId) {
      const single = cardsById.get(singleReviewCardId);
      return single ? [single] : [];
    }
    return queueSource === 'due' ? dueCards : catalogFiltered;
  }, [singleReviewCardId, cardsById, queueSource, dueCards, catalogFiltered]);

  const sessionScopeKey = singleReviewCardId
    ? `single:${singleReviewCardId}`
    : queueSource === 'due'
      ? 'due'
      : `filtered:${JSON.stringify(catalogFilters)}`;

  const [reviewSession, setReviewSession] = useState<FlashcardReviewSessionState>(() =>
    createFlashcardReviewSession(baseQueueCards, sessionScopeKey)
  );

  const activeSession = useMemo(() => {
    if (reviewSession.sessionKey !== sessionScopeKey) {
      return createFlashcardReviewSession(baseQueueCards, sessionScopeKey);
    }
    if (reviewSession.queueIds.length === 0 && baseQueueCards.length > 0) {
      return createFlashcardReviewSession(baseQueueCards, sessionScopeKey);
    }
    if (
      reviewSession.firstAttemptIds.length === 0 &&
      reviewSession.undoStack.length === 0 &&
      baseQueueCards.some(card => !reviewSession.queueIds.includes(card.id))
    ) {
      return createFlashcardReviewSession(baseQueueCards, sessionScopeKey);
    }
    return reviewSession;
  }, [reviewSession, sessionScopeKey, baseQueueCards]);

  useEffect(() => {
    if (activeSession !== reviewSession) {
      setReviewSession(activeSession);
    }
  }, [activeSession, reviewSession]);

  useEffect(() => {
    const prevIds = prevFlashcardIdsRef.current;
    const addedIds = flashcards.map(c => c.id).filter(id => !prevIds.has(id));
    prevFlashcardIdsRef.current = new Set(flashcards.map(c => c.id));
    if (pendingInsertAfterCreateRef.current && addedIds.length > 0) {
      pendingInsertAfterCreateRef.current = false;
      setReviewSession(prev => {
        let next = prev;
        for (const id of addedIds) {
          next = insertCardIntoSession(next, id);
        }
        return next;
      });
    } else if (addedIds.length === 0) {
      pendingInsertAfterCreateRef.current = false;
    }
  }, [flashcards]);

  const deckCards = useMemo(() => {
    return activeSession.queueIds
      .map(id => cardsById.get(id))
      .filter((card): card is ErrorFlashcard => Boolean(card));
  }, [activeSession.queueIds, cardsById]);

  const activeSessionCursor = resolveActiveSessionCursor(activeSession, existingCardIds);
  const activeSessionCardId = getActiveSessionCardId(activeSession, existingCardIds);
  const activeSessionCard = activeSessionCardId ? cardsById.get(activeSessionCardId) || null : null;
  const activeCardIsRelearning = isRelearningTurn(activeSession, activeSessionCardId);
  const isSessionFinished = !activeSessionCard && activeSession.firstAttemptIds.length > 0;
  const sessionFinishedSummary = useMemo(
    () => (isSessionFinished ? buildReviewSessionSummary(activeSession, cardsById) : null),
    [isSessionFinished, activeSession, cardsById]
  );

  const warmupCards = selectWarmupFlashcards(flashcards, {
    subjectId: warmupSubjectId,
    banca: warmupBanca,
    errorCategory: warmupCategory,
    limit: 20,
  });
  const activeWarmupCard = warmupCards[warmupIndex] || warmupCards[0] || null;
  const availableCardBancas = Array.from(
    new Set(flashcards.map(c => (c.banca ? String(c.banca).trim() : '')).filter(Boolean))
  ).sort();

  const availableTopicsForFilter = useMemo(() => {
    if (filterSubjectId === 'all') return [];
    return subjects.find(s => s.id === filterSubjectId)?.topics || [];
  }, [subjects, filterSubjectId]);

  const detailCard = detailCardId ? flashcards.find(c => c.id === detailCardId) || null : null;

  function resolveSubjectName(id: string) {
    return subjects.find(s => s.id === id)?.name || 'Disciplina';
  }

  function resolveTopicName(subjId: string, topId: string) {
    const s = subjects.find(item => item.id === subjId);
    return s?.topics.find(t => t.id === topId)?.name || 'Tópico';
  }

  function buildFilterSummary(): string {
    const parts: string[] = [];
    if (filterSubjectId !== 'all') parts.push(resolveSubjectName(filterSubjectId));
    if (filterTopicId !== 'all' && filterSubjectId !== 'all') {
      parts.push(resolveTopicName(filterSubjectId, filterTopicId));
    }
    if (filterTag !== 'all') parts.push(`#${filterTag}`);
    if (filterDifficulty !== 'all') {
      const diffLabel = DIFFICULTY_OPTIONS.find(d => d.value === filterDifficulty)?.label;
      if (diffLabel) parts.push(diffLabel);
    }
    if (filterCategory !== 'all') {
      parts.push(ERROR_CATEGORY_LABELS[filterCategory] || filterCategory);
    }
    if (filterStatus !== 'all') parts.push(filterStatus);
    if (filterBanca !== 'all') parts.push(filterBanca);
    if (filterNormGroup !== 'all') parts.push(filterNormGroup);
    if (filterPeriodDays) parts.push(`últimos ${filterPeriodDays} dias`);
    if (filterOnlyRecurring) parts.push('recorrentes');
    if (filterOnlyLeeches) parts.push('gargalos');
    if (searchQuery.trim()) parts.push(`"${searchQuery.trim()}"`);
    return parts.length > 0 ? parts.join(' · ') : 'todos os cartões';
  }

  function clearCatalogFilters() {
    setFilterSubjectId('all');
    setFilterTopicId('all');
    setFilterStatus('all');
    setFilterBanca('all');
    setFilterCategory('all');
    setFilterNormGroup('all');
    setFilterTag('all');
    setFilterDifficulty('all');
    setFilterPeriodDays('');
    setFilterOnlyRecurring(false);
    setFilterOnlyLeeches(false);
    setFilterExcludeMastered(false);
    setSortBy('recent');
    setSearchQuery('');
  }

  function toggleFinalStretchPreset() {
    if (isFinalStretchPresetActive) {
      clearCatalogFilters();
      return;
    }
    clearCatalogFilters();
    setFilterDifficulty(FINAL_STRETCH_NOTEBOOK_FILTER.difficulty || 'hard');
    setFilterExcludeMastered(true);
    setFilterPeriodDays('30');
    setSortBy('difficulty');
  }

  function filterByTopic(subjId: string, topId: string) {
    clearCatalogFilters();
    setFilterSubjectId(subjId);
    setFilterTopicId(topId);
    setViewMode('catalog');
  }

  function openNewCardModal(draft: ErrorFlashcardFormInitialDraft | null = null) {
    setEditingCard(null);
    setFormDraft(draft);
    setModalOpen(true);
  }

  function openEditCardModal(card: ErrorFlashcard) {
    setEditingCard(card);
    setFormDraft(null);
    setModalOpen(true);
  }

  const hasActiveCatalogFilters =
    filterSubjectId !== 'all' ||
    filterTopicId !== 'all' ||
    filterStatus !== 'all' ||
    filterBanca !== 'all' ||
    filterCategory !== 'all' ||
    filterNormGroup !== 'all' ||
    filterTag !== 'all' ||
    filterDifficulty !== 'all' ||
    Boolean(filterPeriodDays) ||
    filterOnlyRecurring ||
    filterOnlyLeeches ||
    filterExcludeMastered ||
    Boolean(searchQuery.trim());

  const exportTitle = isFinalStretchPresetActive ? 'Caderno de Véspera' : 'Caderno de Erros';
  const filterSummary = buildFilterSummary();

  return (
    <div class="space-y-6">
      <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {ariaAnnouncement}
      </div>

      {/* Cabeçalho do Caderno de Erros */}
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-border-default pb-4">
        <div>
          <h2 class="text-xl font-semibold font-display text-content-primary m-0 flex items-center gap-2">
            <Icon name="book" size={20} class="text-content-primary shrink-0" />
            <span>Caderno de Erros Ativo &amp; Flashcards</span>
          </h2>
          <p class="text-sm text-content-secondary mt-1">
            Transforme suas questões incorretas em treino ativo com repetição espaçada.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <SegmentedControl
            size="sm"
            label="Modo de visualização do caderno"
            value={viewMode}
            onChange={mode => {
              const nextMode = mode as 'deck' | 'warmup' | 'insights' | 'catalog';
              setViewMode(nextMode);
              setSingleReviewCardId(null);
              if (nextMode === 'warmup') {
                setWarmupIndex(0);
                setWarmupRevealed(false);
              }
            }}
            options={[
              { value: 'deck', label: `Deck (${stats.dueCount})`, icon: 'cards' },
              { value: 'warmup', label: 'Aquecimento', icon: 'flame' },
              { value: 'insights', label: 'Raio-X', icon: 'chart-bar' },
              { value: 'catalog', label: `Todos (${stats.total})`, icon: 'file-text' },
            ]}
          />

          {(onImportFlashcards || onUnlockImport) && (
            <Button
              variant="secondary"
              size="small"
              iconLeft="file-import"
              onClick={() => setImportModalOpen(true)}
            >
              Importar
            </Button>
          )}

          <Button variant="primary" size="small" iconLeft="plus" onClick={() => openNewCardModal()}>
            Novo Card
          </Button>
        </div>
      </div>

      {flashcardLimitMeter && onOpenUpgrade && (
        <PlanLimitMeter meter={flashcardLimitMeter} onOpenUpgrade={onOpenUpgrade} />
      )}

      {/* Resumo de Métricas do Deck */}
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div class="p-card rounded-default border border-border-default bg-surface-card">
          <span class="text-content-secondary block font-medium">Revisões hoje</span>
          <span class="text-lg font-mono tabular-nums font-semibold text-amber mt-1 block">
            {stats.dueCount} {stats.dueCount === 1 ? 'card' : 'cards'}
          </span>
        </div>
        <div class="p-card rounded-default border border-border-default bg-surface-card">
          <span class="text-content-secondary block font-medium">Novos / pendentes</span>
          <span class="text-lg font-mono tabular-nums font-semibold text-brand-secondary mt-1 block">
            {stats.pendingCount}
          </span>
        </div>
        <div class="p-card rounded-default border border-border-default bg-surface-card">
          <span class="text-content-secondary block font-medium">Em Fixação</span>
          <span class="text-lg font-mono tabular-nums font-semibold text-content-primary mt-1 block">
            {stats.reviewingCount}
          </span>
        </div>
        <div class="p-card rounded-default border border-border-default bg-surface-card">
          <span class="text-content-secondary block font-medium">Dominados</span>
          <span class="text-lg font-mono tabular-nums font-semibold text-green mt-1 block">
            {stats.masteredCount}
          </span>
        </div>
      </div>

      {/* VISÃO 1: MODO DECK / ESTUDO INTERATIVO */}
      {viewMode === 'deck' && (
        <ErrorFlashcardDeck
          cards={deckCards}
          totalCards={flashcards.length}
          dueCount={dueCards.length}
          filteredCount={catalogFiltered.length}
          queueSource={queueSource}
          onChangeQueueSource={source => {
            setSingleReviewCardId(null);
            setQueueSource(source);
          }}
          onShuffleQueue={() => {
            setReviewSession(prev => shuffleRemainingSessionQueue(prev));
          }}
          activeIndex={activeSessionCursor}
          onChangeIndex={() => {}}
          activeCard={activeSessionCard}
          sessionPosition={activeSessionCursor + 1}
          sessionTotal={activeSession.queueIds.length}
          isRelearning={activeCardIsRelearning}
          canUndo={activeSession.undoStack.length > 0}
          onUndoLast={() => {
            const undone = undoSessionCardReview(activeSession);
            if (!undone) return;
            setReviewSession(undone.session);
            if (undone.didMutateCard) {
              onRestoreFlashcard?.(undone.previousCard);
            }
          }}
          sessionFinishedSummary={sessionFinishedSummary}
          sessionTimeLogged={activeSession.timeLogged}
          onLogSessionTime={(allocations, totalMinutes) => {
            onLogReviewSessionTime?.(allocations, totalMinutes);
            setReviewSession(prev => markSessionTimeLogged(prev));
          }}
          onRestartFiltered={() => {
            setSingleReviewCardId(null);
            setQueueSource('filtered');
            setReviewSession(createFlashcardReviewSession(catalogFiltered, 'filtered:restart'));
          }}
          onReviewCard={(cardId, rating, options) => {
            const targetCard = cardsById.get(cardId);
            if (!targetCard) return;
            const result = applySessionCardReview(activeSession, targetCard, rating, {
              todayDate,
              pickedOption: options?.pickedOption,
              wasGuess: options?.wasGuess,
              retentionTarget,
              elapsedSeconds: options?.elapsedSeconds,
            });
            setReviewSession(result.session);
            if (result.didMutateCard) {
              onReviewFlashcard?.(cardId, rating, {
                pickedOption: options?.pickedOption,
                wasGuess: options?.wasGuess,
              });
            }
            if (result.isFinished && singleReviewCardId) {
              setSingleReviewCardId(null);
            }
          }}
          onLoadCardImage={onLoadCardImage}
          onOpenCatalog={() => setViewMode('catalog')}
          onCreateFirstCard={() => openNewCardModal(null)}
          onEditCard={card => openEditCardModal(card)}
          onScheduleTopicReview={onScheduleTopicReview}
          resolveSubjectName={resolveSubjectName}
          resolveTopicName={resolveTopicName}
          recurrenceMap={recurrenceMap}
          todayDate={todayDate}
          retentionTarget={retentionTarget}
          modalOpen={modalOpen || importModalOpen || Boolean(detailCard)}
          onAnnounce={setAriaAnnouncement}
        />
      )}

      {/* VISÃO 1C: RAIO-X ANALÍTICO DO CADERNO */}
      {viewMode === 'insights' && (
        <ErrorNotebookInsightsPanel
          report={analyticsReport}
          canUseAnalyticsPro={canUseAnalyticsPro}
          onUnlockAnalytics={onUnlockAnalytics}
          onCreateFirstCard={() => openNewCardModal(null)}
          onTrainTopic={(subjectId, topicId) => {
            clearCatalogFilters();
            setFilterSubjectId(subjectId);
            setFilterTopicId(topicId);
            setSingleReviewCardId(null);
            setQueueSource('filtered');
            setViewMode('deck');
          }}
          onFilterByNorm={norm => {
            clearCatalogFilters();
            setFilterNormGroup(norm);
            setViewMode('catalog');
          }}
          onFilterByBanca={banca => {
            clearCatalogFilters();
            setFilterBanca(banca);
            setViewMode('catalog');
          }}
          onFilterLeeches={() => {
            clearCatalogFilters();
            setFilterOnlyLeeches(true);
            setViewMode('catalog');
          }}
        />
      )}

      {/* VISÃO 1B: AQUECIMENTO PRÉ-PROVA (SEM ALTERAR SM-2) */}
      {viewMode === 'warmup' && (
        <div class="space-y-4" data-testid="error-notebook-warmup">
          <div class="rounded-default border border-border-subtle bg-surface-subtle p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="flex items-center gap-2 text-content-secondary">
              <Icon name="flame" size={16} class="text-amber shrink-0" />
              <span>
                <strong>Aquecimento Pré-Prova:</strong> revise pegadinhas recentes por disciplina ou
                banca sem alterar a agenda SM-2.
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <SelectField
                label="Filtrar aquecimento por disciplina"
                hideLabel
                size="compact"
                aria-label="Filtrar aquecimento por disciplina"
                value={warmupSubjectId}
                onChange={e => {
                  setWarmupSubjectId((e.target as HTMLSelectElement).value);
                  setWarmupIndex(0);
                  setWarmupRevealed(false);
                }}
                options={[
                  { value: 'all', label: 'Todas as disciplinas' },
                  ...subjects.map(s => ({ value: s.id, label: s.name })),
                ]}
              />

              <SelectField
                label="Filtrar aquecimento por banca"
                hideLabel
                size="compact"
                aria-label="Filtrar aquecimento por banca"
                value={warmupBanca}
                onChange={e => {
                  setWarmupBanca((e.target as HTMLSelectElement).value);
                  setWarmupIndex(0);
                  setWarmupRevealed(false);
                }}
                options={[
                  { value: 'all', label: 'Todas as bancas' },
                  ...availableCardBancas.map(b => ({ value: b, label: b })),
                ]}
              />

              <SelectField
                label="Filtrar aquecimento por tipo de erro"
                hideLabel
                size="compact"
                aria-label="Filtrar aquecimento por tipo de erro"
                value={warmupCategory}
                onChange={e => {
                  setWarmupCategory((e.target as HTMLSelectElement).value);
                  setWarmupIndex(0);
                  setWarmupRevealed(false);
                }}
                options={[
                  { value: 'all', label: 'Todos os motivos' },
                  ...Object.entries(ERROR_CATEGORY_LABELS).map(([k, label]) => ({
                    value: k,
                    label,
                  })),
                ]}
              />
            </div>
          </div>

          {!activeWarmupCard ? (
            <div class="rounded-default border border-border-default bg-surface-card p-8 text-center text-sm text-content-secondary">
              Nenhum cartão encontrado para os filtros selecionados.
            </div>
          ) : (
            <div class="max-w-2xl mx-auto space-y-3">
              <div class="flex items-center justify-between text-xs text-content-secondary px-1">
                <span>
                  Aquecimento {Math.min(warmupIndex + 1, warmupCards.length)} de{' '}
                  {warmupCards.length}
                </span>
                <span class="font-medium text-content-primary">
                  {resolveSubjectName(activeWarmupCard.subjectId)} ·{' '}
                  {resolveTopicName(activeWarmupCard.subjectId, activeWarmupCard.topicId)}
                </span>
              </div>

              <div class="rounded-default border border-border-default bg-surface-card overflow-hidden">
                <div class="p-panel space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-semibold uppercase tracking-wider text-content-secondary">
                      Revisão Rápida (SM-2 intacto)
                    </span>
                    <div class="flex flex-wrap items-center gap-1.5">
                      {activeWarmupCard.banca && (
                        <Badge variant="info">{activeWarmupCard.banca}</Badge>
                      )}
                      {activeWarmupCard.reference && (
                        <Badge variant="default">{activeWarmupCard.reference}</Badge>
                      )}
                      {activeWarmupCard.errorCategory && (
                        <Badge variant="warning">
                          {ERROR_CATEGORY_LABELS[activeWarmupCard.errorCategory] ||
                            activeWarmupCard.errorCategory}
                        </Badge>
                      )}
                    </div>
                  </div>
                  {activeWarmupCard.questionType === 'cloze' ||
                  hasClozeTokens(
                    activeWarmupCard.clozeText || activeWarmupCard.statementSummary
                  ) ? (
                    <ClozeTextRenderer
                      text={activeWarmupCard.clozeText || activeWarmupCard.statementSummary}
                      revealed={warmupRevealed}
                    />
                  ) : (
                    <p class="text-base font-medium text-content-primary leading-relaxed whitespace-pre-wrap m-0">
                      {activeWarmupCard.statementSummary}
                    </p>
                  )}
                  <ErrorFlashcardImagePreview
                    imageId={activeWarmupCard.imageId}
                    onLoadCardImage={onLoadCardImage}
                    masks={activeWarmupCard.imageMasks}
                    masksRevealed={warmupRevealed}
                  />
                </div>

                {warmupRevealed ? (
                  <div class="border-t border-border-default p-panel space-y-3 bg-surface-subtle">
                    {activeWarmupCard.bancaTrap && (
                      <div class="rounded-default p-3 bg-amber-bg border border-border-subtle text-xs">
                        <span class="font-semibold text-amber block mb-1">
                          Pegadinha da Banca / Armadilha:
                        </span>
                        <p class="text-content-primary leading-relaxed m-0">
                          {activeWarmupCard.bancaTrap}
                        </p>
                      </div>
                    )}
                    <div class="rounded-default p-3 bg-green-bg border border-border-subtle text-xs">
                      <span class="font-semibold text-green block mb-1">
                        Conceito Correto / Fundamento:
                      </span>
                      <p class="text-content-primary leading-relaxed whitespace-pre-wrap m-0">
                        {activeWarmupCard.correctConcept}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div class="border-t border-border-default p-card bg-surface-subtle text-center">
                    <Button variant="primary" size="small" onClick={() => setWarmupRevealed(true)}>
                      Revelar Pegadinha &amp; Conceito
                    </Button>
                  </div>
                )}
              </div>

              <div class="flex items-center justify-between">
                <Button
                  variant="ghost"
                  size="small"
                  disabled={warmupIndex <= 0}
                  onClick={() => {
                    setWarmupIndex(Math.max(0, warmupIndex - 1));
                    setWarmupRevealed(false);
                  }}
                >
                  Anterior
                </Button>
                <Button
                  variant="secondary"
                  size="small"
                  disabled={warmupIndex >= warmupCards.length - 1}
                  onClick={() => {
                    setWarmupIndex(Math.min(warmupCards.length - 1, warmupIndex + 1));
                    setWarmupRevealed(false);
                  }}
                >
                  Próximo cartão
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VISÃO 2: CATÁLOGO COMPLETO DE FLASHCARDS */}
      {viewMode === 'catalog' && (
        <div class="space-y-4">
          <div class="rounded-default border border-border-subtle bg-surface-subtle p-3 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <Button
                  variant={isFinalStretchPresetActive ? 'danger' : 'tonal'}
                  size="small"
                  iconLeft="flame"
                  aria-pressed={isFinalStretchPresetActive}
                  onClick={toggleFinalStretchPreset}
                >
                  Caderno de véspera (difíceis · 30 dias)
                </Button>

                <label class="inline-flex items-center gap-1.5 text-xs font-medium text-content-primary cursor-pointer px-2 py-1 rounded border border-border-default bg-surface-card min-h-control">
                  <input
                    type="checkbox"
                    checked={filterOnlyRecurring}
                    onChange={e => setFilterOnlyRecurring((e.target as HTMLInputElement).checked)}
                  />
                  <span>Só tópicos recorrentes</span>
                </label>

                <label class="inline-flex items-center gap-1.5 text-xs font-medium text-content-primary cursor-pointer px-2 py-1 rounded border border-border-default bg-surface-card min-h-control">
                  <input
                    type="checkbox"
                    checked={filterOnlyLeeches}
                    onChange={e => setFilterOnlyLeeches((e.target as HTMLInputElement).checked)}
                  />
                  <span>Só gargalos (4+ quedas)</span>
                </label>

                {hasActiveCatalogFilters && (
                  <Button variant="tertiary" size="small" onClick={clearCatalogFilters}>
                    Limpar filtros
                  </Button>
                )}
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <SelectField
                  label="Ordenar flashcards"
                  hideLabel
                  size="compact"
                  aria-label="Ordenar flashcards"
                  value={sortBy}
                  onChange={e =>
                    setSortBy((e.target as HTMLSelectElement).value as ErrorFlashcardSortBy)
                  }
                  options={SORT_OPTIONS}
                />

                {onExportCsv && (
                  <Button
                    variant="secondary"
                    size="small"
                    iconLeft="download"
                    disabled={catalogFiltered.length === 0}
                    onClick={() => onExportCsv(catalogFiltered, filterSummary)}
                  >
                    CSV
                  </Button>
                )}
                {onExportMarkdown && (
                  <Button
                    variant="secondary"
                    size="small"
                    iconLeft="file-text"
                    disabled={catalogFiltered.length === 0}
                    onClick={() => onExportMarkdown(catalogFiltered, filterSummary, exportTitle)}
                  >
                    Markdown
                  </Button>
                )}
                {onExportAnkiTsv && (
                  <Button
                    variant="secondary"
                    size="small"
                    iconLeft="download"
                    disabled={catalogFiltered.length === 0}
                    onClick={() => onExportAnkiTsv(catalogFiltered)}
                  >
                    Anki (.tsv)
                  </Button>
                )}
                {onPrintNotebook && (
                  <Button
                    variant="secondary"
                    size="small"
                    iconLeft="file-export"
                    disabled={catalogFiltered.length === 0}
                    onClick={() => onPrintNotebook(catalogFiltered, filterSummary, exportTitle)}
                  >
                    Imprimir / PDF A4
                  </Button>
                )}
              </div>
            </div>

            {isFinalStretchPresetActive && (
              <div class="rounded-default border border-red bg-red-bg p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="text-content-primary font-medium">
                  <strong>Caderno de Véspera ativo:</strong> exibindo erros difíceis ainda não
                  dominados dos últimos 30 dias ({catalogFiltered.length}{' '}
                  {catalogFiltered.length === 1 ? 'cartão' : 'cartões'}).
                </span>
                {onPrintNotebook && catalogFiltered.length > 0 && (
                  <Button
                    variant="primary"
                    size="small"
                    onClick={() =>
                      onPrintNotebook(catalogFiltered, filterSummary, 'Caderno de Véspera')
                    }
                  >
                    Gerar PDF de véspera
                  </Button>
                )}
              </div>
            )}

            <div class="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
              <div class="flex flex-wrap items-center gap-2">
                <SelectField
                  label="Filtrar por disciplina"
                  hideLabel
                  size="compact"
                  aria-label="Filtrar por disciplina"
                  value={filterSubjectId}
                  onChange={e => {
                    setFilterSubjectId((e.target as HTMLSelectElement).value);
                    setFilterTopicId('all');
                  }}
                  options={[
                    { value: 'all', label: 'Todas as disciplinas' },
                    ...subjects.map(s => ({ value: s.id, label: s.name })),
                  ]}
                />

                {availableTopicsForFilter.length > 0 && (
                  <SelectField
                    label="Filtrar por tópico"
                    hideLabel
                    size="compact"
                    aria-label="Filtrar por tópico"
                    value={filterTopicId}
                    onChange={e => setFilterTopicId((e.target as HTMLSelectElement).value)}
                    options={[
                      { value: 'all', label: 'Todos os tópicos' },
                      ...availableTopicsForFilter.map(t => ({ value: t.id, label: t.name })),
                    ]}
                  />
                )}

                <SelectField
                  label="Filtrar por status"
                  hideLabel
                  size="compact"
                  aria-label="Filtrar por status"
                  value={filterStatus}
                  onChange={e => setFilterStatus((e.target as HTMLSelectElement).value as any)}
                  options={[
                    { value: 'all', label: 'Todos os status' },
                    { value: 'pending', label: 'Pendentes' },
                    { value: 'reviewing', label: 'Em fixação' },
                    { value: 'mastered', label: 'Dominados' },
                    { value: 'suspended', label: 'Suspensos' },
                  ]}
                />

                <SelectField
                  label="Filtrar por dificuldade"
                  hideLabel
                  size="compact"
                  aria-label="Filtrar por dificuldade"
                  value={filterDifficulty}
                  onChange={e =>
                    setFilterDifficulty(
                      (e.target as HTMLSelectElement).value as ErrorFlashcardDifficulty | 'all'
                    )
                  }
                  options={[
                    { value: 'all', label: 'Todas dificuldades' },
                    ...DIFFICULTY_OPTIONS.map(d => ({ value: d.value, label: d.label })),
                  ]}
                />

                <SelectField
                  label="Filtrar por motivo do erro"
                  hideLabel
                  size="compact"
                  aria-label="Filtrar por motivo do erro"
                  value={filterCategory}
                  onChange={e => setFilterCategory((e.target as HTMLSelectElement).value)}
                  options={[
                    { value: 'all', label: 'Todos os motivos' },
                    ...Object.entries(ERROR_CATEGORY_LABELS).map(([key, label]) => ({
                      value: key,
                      label,
                    })),
                  ]}
                />

                <SelectField
                  label="Filtrar por período"
                  hideLabel
                  size="compact"
                  aria-label="Filtrar por período"
                  value={filterPeriodDays}
                  onChange={e =>
                    setFilterPeriodDays((e.target as HTMLSelectElement).value as '' | '7' | '30')
                  }
                  options={[
                    { value: '', label: 'Qualquer data' },
                    { value: '7', label: 'Últimos 7 dias' },
                    { value: '30', label: 'Últimos 30 dias' },
                  ]}
                />

                {allTags.length > 0 && (
                  <SelectField
                    label="Filtrar por tag"
                    hideLabel
                    size="compact"
                    aria-label="Filtrar por tag"
                    value={filterTag}
                    onChange={e => setFilterTag((e.target as HTMLSelectElement).value)}
                    options={[
                      { value: 'all', label: 'Todas as tags' },
                      ...allTags.map(tag => ({ value: tag, label: `#${tag}` })),
                    ]}
                  />
                )}

                {availableCardBancas.length > 0 && (
                  <SelectField
                    label="Filtrar por banca"
                    hideLabel
                    size="compact"
                    aria-label="Filtrar por banca"
                    value={filterBanca}
                    onChange={e => setFilterBanca((e.target as HTMLSelectElement).value)}
                    options={[
                      { value: 'all', label: 'Todas as bancas' },
                      ...availableCardBancas.map(b => ({ value: b, label: b })),
                    ]}
                  />
                )}

                {normGroups.length > 0 && (
                  <SelectField
                    label="Filtrar por norma ou súmula"
                    hideLabel
                    size="compact"
                    aria-label="Filtrar por norma ou súmula"
                    value={filterNormGroup}
                    onChange={e => setFilterNormGroup((e.target as HTMLSelectElement).value)}
                    options={[
                      { value: 'all', label: 'Todas as normas/súmulas' },
                      ...normGroups.map(item => ({
                        value: item.group,
                        label: `${item.group} (${item.pendingOrReviewing} pend. / ${item.total})`,
                      })),
                    ]}
                  />
                )}
              </div>

              <InputField
                label="Buscar flashcard"
                hideLabel
                size="compact"
                type="text"
                className="w-full sm:w-64"
                placeholder="Buscar em enunciados, regras ou tags..."
                value={searchQuery}
                onInput={e => setSearchQuery((e.target as HTMLInputElement).value)}
                aria-label="Buscar flashcard"
              />
            </div>
          </div>

          {catalogFiltered.length === 0 ? (
            <div class="text-center py-8 border border-dashed border-border-default rounded-default text-content-secondary text-xs space-y-2">
              <p class="m-0">Nenhum flashcard encontrado com os filtros selecionados.</p>
              {hasActiveCatalogFilters && (
                <Button variant="tertiary" size="small" onClick={clearCatalogFilters}>
                  Limpar filtros
                </Button>
              )}
            </div>
          ) : (
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              {catalogFiltered.map(card => {
                const recurrence = getCardRecurrenceCount(card, recurrenceMap);
                const diffMeta = DIFFICULTY_OPTIONS.find(
                  d => d.value === (card.difficulty || 'medium')
                );
                const accuracy = getFlashcardAccuracyRate(card);
                return (
                  <div
                    key={card.id}
                    class="p-card rounded-default border border-border-default bg-surface-card space-y-2 relative text-xs"
                  >
                    <div class="flex justify-between items-start gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailCardId(card.id)}
                        class="text-left font-semibold text-content-primary hover:underline cursor-pointer"
                      >
                        {resolveSubjectName(card.subjectId)} ·{' '}
                        {resolveTopicName(card.subjectId, card.topicId)}
                      </button>
                      <div class="flex items-center gap-1 shrink-0">
                        <Badge
                          variant={
                            card.status === 'mastered'
                              ? 'success'
                              : card.status === 'pending'
                                ? 'info'
                                : card.status === 'suspended'
                                  ? 'default'
                                  : 'warning'
                          }
                        >
                          {card.status === 'mastered'
                            ? 'Dominado'
                            : card.status === 'pending'
                              ? 'Pendente'
                              : card.status === 'suspended'
                                ? 'Suspenso'
                                : 'Em revisão'}
                        </Badge>
                        {onUpdateFlashcard && (
                          <button
                            type="button"
                            class="text-content-tertiary hover:text-content-primary min-h-control min-w-control p-1.5 rounded hover:bg-surface-subtle flex items-center justify-center cursor-pointer"
                            onClick={() => openEditCardModal(card)}
                            aria-label="Editar flashcard"
                          >
                            <Icon name="pencil" size={14} />
                          </button>
                        )}
                        {onDeleteFlashcard && (
                          <button
                            type="button"
                            class="text-content-tertiary hover:text-red min-h-control min-w-control p-1.5 rounded hover:bg-red-bg flex items-center justify-center cursor-pointer"
                            onClick={() => onDeleteFlashcard(card.id)}
                            aria-label="Excluir flashcard"
                          >
                            <Icon name="trash" size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5">
                      {diffMeta && <Badge variant={diffMeta.badgeVariant}>{diffMeta.label}</Badge>}
                      {getCardIsLeech(card) && (
                        <button
                          type="button"
                          onClick={() => setDetailCardId(card.id)}
                          class="cursor-pointer"
                          title="Card com 4+ recaídas"
                        >
                          <Badge variant="danger" icon="alert-circle">
                            Gargalo ×{Math.max(4, Number(card.lapseCount) || 0)}
                          </Badge>
                        </button>
                      )}
                      {recurrence > 1 && (
                        <button
                          type="button"
                          onClick={() => filterByTopic(card.subjectId, card.topicId)}
                          class="cursor-pointer"
                          title="Filtrar erros deste tópico recorrente"
                        >
                          <Badge variant="danger" icon="repeat">
                            Recorrente ×{recurrence}
                          </Badge>
                        </button>
                      )}
                      {(card.tags || []).map(tag => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setFilterTag(tag)}
                          class="text-xs px-2 py-0.5 rounded bg-surface-subtle border border-border-subtle text-brand-secondary hover:border-accent cursor-pointer"
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>

                    {card.questionType === 'cloze' ||
                    hasClozeTokens(card.clozeText || card.statementSummary) ? (
                      <ClozeTextRenderer
                        text={card.clozeText || card.statementSummary}
                        revealed={true}
                        className="text-content-primary font-medium m-0"
                      />
                    ) : (
                      <p class="text-content-primary font-medium m-0">
                        {card.statementSummary || '(questão registrada com imagem)'}
                      </p>
                    )}

                    {card.bancaTrap && (
                      <div class="p-2 rounded bg-amber-bg text-amber text-xs">
                        <strong>Pegadinha:</strong> {card.bancaTrap}
                      </div>
                    )}

                    <div class="p-2 rounded bg-green-bg text-green text-xs">
                      <strong>Fundamento:</strong> {card.correctConcept}
                    </div>

                    <div class="flex flex-wrap justify-between items-center gap-2 text-xs font-mono tabular-nums text-content-tertiary pt-1 border-t border-border-subtle">
                      <span>
                        Revisões: {card.reviewCount}
                        {accuracy !== null ? ` · ${Math.round(accuracy * 100)}%` : ''}
                      </span>
                      <div class="flex items-center gap-2">
                        <span>Próxima: {formatCardDateBr(card.nextReviewDate)}</span>
                        <Button
                          variant="tertiary"
                          size="small"
                          onClick={() => setDetailCardId(card.id)}
                        >
                          Detalhes
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sugestões: registros de questões e simulados com erros ainda sem flashcard */}
      {questionDrafts.length > 0 &&
        (() => {
          const hasSimulationDraft = questionDrafts.some(d => d.sourceType === 'simulation');
          const headingText = hasSimulationDraft
            ? questionDrafts.length === 1
              ? '1 registro com erros ainda não virou flashcard'
              : `${questionDrafts.length} registros com erros ainda não viraram flashcard`
            : questionDrafts.length === 1
              ? '1 registro de questões com erros ainda não virou flashcard'
              : `${questionDrafts.length} registros de questões com erros ainda não viraram flashcard`;

          return (
            <section
              class="rounded-default border border-border-subtle bg-amber-bg p-3 text-xs space-y-2"
              aria-label="Erros registrados sem flashcard"
              data-testid="error-notebook-drafts"
            >
              <p class="m-0 font-semibold text-content-primary">{headingText}</p>
              <ul class="m-0 p-0 list-none space-y-2">
                {questionDrafts.slice(0, MAX_VISIBLE_DRAFTS).map(draft => {
                  const draftKey =
                    draft.draftKey ||
                    (draft.simulationId
                      ? `sim:${draft.simulationId}:${draft.subjectId}`
                      : `q:${draft.questionId || ''}`);
                  const hasPartial = (draft.linkedCount ?? 0) > 0 && draft.remainingCount != null;
                  const countLabel = hasPartial
                    ? `restam ${draft.remainingCount} de ${draft.errorCount} erros`
                    : draft.errorCount === 1
                      ? '1 erro'
                      : `${draft.errorCount} erros`;

                  return (
                    <li key={draftKey} class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-content-secondary">
                        <span class="font-mono tabular-nums">
                          {draft.date ? draft.date.split('-').reverse().join('/') : '—'}
                        </span>
                        {draft.simulationName ? ` · ${draft.simulationName}` : ''} ·{' '}
                        {resolveSubjectName(draft.subjectId)}
                        {draft.topicId
                          ? ` · ${resolveTopicName(draft.subjectId, draft.topicId)}`
                          : ''}{' '}
                        · {countLabel}
                      </span>
                      <div class="flex items-center gap-1.5">
                        {onDismissDraft && (
                          <Button
                            variant="ghost"
                            size="small"
                            onClick={() => onDismissDraft(draftKey)}
                          >
                            Dispensar
                          </Button>
                        )}
                        <Button
                          variant="tonal"
                          size="small"
                          onClick={() =>
                            openNewCardModal({
                              subjectId: draft.subjectId,
                              topicId: draft.topicId || undefined,
                              errorCategory: draft.errorCategory,
                              questionId: draft.questionId,
                              simulationId: draft.simulationId || undefined,
                              banca: draft.banca || undefined,
                              errorDate: draft.date || undefined,
                            })
                          }
                        >
                          Criar flashcard
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {questionDrafts.length > MAX_VISIBLE_DRAFTS && (
                <p class="m-0 font-mono tabular-nums text-content-tertiary">
                  +{questionDrafts.length - MAX_VISIBLE_DRAFTS} registros
                </p>
              )}
            </section>
          );
        })()}

      <ErrorFlashcardFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingCard(null);
          setFormDraft(null);
        }}
        subjects={subjects}
        editingCard={editingCard}
        initialDraft={formDraft}
        availableTags={allTags}
        recurrenceMap={recurrenceMap}
        todayDate={todayDate}
        canCreateAnother={!flashcardLimitMeter || flashcards.length + 1 < flashcardLimitMeter.limit}
        onCreate={input => {
          pendingInsertAfterCreateRef.current = true;
          onSaveFlashcard?.(input);
        }}
        onUpdate={onUpdateFlashcard}
        onSaveCardImage={onSaveCardImage}
        onLoadCardImage={onLoadCardImage}
        onDeleteCardImage={onDeleteCardImage}
      />

      <ErrorFlashcardDetailModal
        card={detailCard}
        allCards={flashcards}
        recurrenceMap={recurrenceMap}
        resolveSubjectName={resolveSubjectName}
        resolveTopicName={resolveTopicName}
        onClose={() => setDetailCardId(null)}
        onEdit={card => openEditCardModal(card)}
        onReviewSingle={card => {
          setSingleReviewCardId(card.id);
          setViewMode('deck');
        }}
        onDelete={cardId => onDeleteFlashcard?.(cardId)}
        onSuspendCard={onSuspendFlashcard}
        onResumeCard={onResumeFlashcard}
        onScheduleTopicReview={onScheduleTopicReview}
        onSelectCard={card => setDetailCardId(card.id)}
        onLoadCardImage={onLoadCardImage}
      />

      <ErrorFlashcardImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        subjects={subjects}
        existingCards={flashcards}
        maxFlashcards={maxFlashcards ?? flashcardLimitMeter?.limit ?? 5000}
        canImportFlashcards={canImportFlashcards}
        todayDate={todayDate}
        onConfirmImport={items => onImportFlashcards?.(items)}
        onUnlockImport={onUnlockImport}
      />
    </div>
  );
}
