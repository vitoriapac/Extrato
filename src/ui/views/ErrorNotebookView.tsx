import { useEffect, useState } from 'preact/hooks';
import type { ErrorFlashcard, ErrorFlashcardStatus, FlashcardRating } from '../../core/types.js';
import {
  getDueFlashcards,
  calculateFlashcardDeckStats,
  filterFlashcards,
  groupFlashcardsByNorm,
  reviewErrorFlashcard,
  selectWarmupFlashcards,
  type CreateFlashcardInput,
  type FlashcardDraft,
} from '../../domain/notebook/error-notebook-engine.js';
import { KNOWN_BANCAS } from '../../domain/questions/bancas.js';
import { Dialog } from '../primitives/dialog.js';
import { Button } from '../primitives/button.js';
import { Badge } from '../primitives/badge.js';
import { Icon } from '../primitives/icon.js';
import { SegmentedControl } from '../primitives/tabs.js';

export interface SubjectWithTopics {
  id: string;
  name: string;
  topics: Array<{ id: string; name: string }>;
}

export interface ErrorNotebookViewProps {
  flashcards: ErrorFlashcard[];
  subjects: SubjectWithTopics[];
  onSaveFlashcard?: (input: CreateFlashcardInput) => void;
  onReviewFlashcard?: (cardId: string, rating: FlashcardRating) => void;
  onDeleteFlashcard?: (cardId: string) => void;
  /** Registros de questões com erros que ainda não geraram flashcard (sugestões, nunca criação automática). */
  questionDrafts?: FlashcardDraft[];
  todayDate?: string;
  finalStretchSweep?: boolean;
}

const MAX_VISIBLE_DRAFTS = 5;

const ERROR_CATEGORY_LABELS: Record<string, string> = {
  leiSeca: 'Lei seca',
  naoSabia: 'Não sabia a teoria',
  esqueci: 'Esqueci o conceito',
  interpretacao: 'Erro de interpretação',
  calculo: 'Erro de cálculo',
  desatencao: 'Desatenção',
  chute: 'Chute sem certeza',
  pegadinha: 'Pegadinha da banca',
  tempo: 'Falta de tempo',
};

export function ErrorNotebookView({
  flashcards = [],
  subjects = [],
  onSaveFlashcard,
  onReviewFlashcard,
  onDeleteFlashcard,
  questionDrafts = [],
  todayDate,
  finalStretchSweep = false,
}: ErrorNotebookViewProps) {
  const [viewMode, setViewMode] = useState<'deck' | 'warmup' | 'catalog'>('deck');
  const [currentDeckIndex, setCurrentDeckIndex] = useState<number>(0);
  const [isRevealed, setIsRevealed] = useState<boolean>(false);

  // Aquecimento pré-prova (sem mutar SM-2)
  const [warmupSubjectId, setWarmupSubjectId] = useState<string>('all');
  const [warmupBanca, setWarmupBanca] = useState<string>('all');
  const [warmupCategory, setWarmupCategory] = useState<string>('all');
  const [warmupIndex, setWarmupIndex] = useState<number>(0);
  const [warmupRevealed, setWarmupRevealed] = useState<boolean>(false);

  // Filtros do catálogo
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<ErrorFlashcardStatus | 'all'>('all');
  const [filterBanca, setFilterBanca] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterNormGroup, setFilterNormGroup] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modal de novo card
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [newSubjectId, setNewSubjectId] = useState<string>(subjects[0]?.id || '');
  const [newTopicId, setNewTopicId] = useState<string>(subjects[0]?.topics[0]?.id || '');
  const [newStatement, setNewStatement] = useState<string>('');
  const [newBancaTrap, setNewBancaTrap] = useState<string>('');
  const [newCorrectConcept, setNewCorrectConcept] = useState<string>('');
  const [newErrorCategory, setNewErrorCategory] = useState<string>('desatencao');
  const [newReference, setNewReference] = useState<string>('');
  const [newBanca, setNewBanca] = useState<string>('');
  const [newQuestionId, setNewQuestionId] = useState<string | null>(null);
  const [ariaAnnouncement, setAriaAnnouncement] = useState<string>('');

  const stats = calculateFlashcardDeckStats(flashcards, todayDate, { finalStretchSweep });
  const dueCards = getDueFlashcards(flashcards, todayDate, { finalStretchSweep });

  const activeCard = dueCards[currentDeckIndex] || null;
  const formatIntervalDays = (rating: FlashcardRating): string => {
    if (!activeCard) return '';
    const days = reviewErrorFlashcard(activeCard, rating, { todayDate }).intervalDays;
    return days === 1 ? '1 dia' : `${days} dias`;
  };

  useEffect(() => {
    if (typeof window === 'undefined' || viewMode !== 'deck' || modalOpen || !activeCard) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (event.key === ' ' && !isRevealed) {
        event.preventDefault();
        setIsRevealed(true);
        return;
      }
      if (!isRevealed) return;
      const ratingByKey: Record<string, FlashcardRating> = {
        '1': 'again',
        '2': 'hard',
        '3': 'good',
        '4': 'easy',
      };
      const rating = ratingByKey[event.key];
      if (rating) {
        event.preventDefault();
        handleAnswerRating(rating);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, modalOpen, activeCard, isRevealed]);

  const currentSubjectTopics = subjects.find(s => s.id === newSubjectId)?.topics || [];

  function handleSubjectChange(subjId: string) {
    setNewSubjectId(subjId);
    const sub = subjects.find(s => s.id === subjId);
    if (sub && sub.topics.length > 0) {
      setNewTopicId(sub.topics[0].id);
    } else {
      setNewTopicId('');
    }
  }

  function closeModal() {
    setModalOpen(false);
    setNewQuestionId(null);
  }

  function openDraft(draft: FlashcardDraft) {
    const subject = subjects.find(s => s.id === draft.subjectId) || subjects[0];
    if (!subject) return;
    const topic = subject.topics.find(t => t.id === draft.topicId) || subject.topics[0];
    setNewSubjectId(subject.id);
    setNewTopicId(topic?.id || '');
    setNewErrorCategory(
      draft.errorCategory && ERROR_CATEGORY_LABELS[draft.errorCategory]
        ? draft.errorCategory
        : 'desatencao'
    );
    setNewQuestionId(draft.questionId);
    setModalOpen(true);
  }

  function handleCreateCard() {
    if (!newStatement.trim() || !newCorrectConcept.trim()) return;

    if (onSaveFlashcard) {
      onSaveFlashcard({
        subjectId: newSubjectId,
        topicId: newTopicId,
        questionId: newQuestionId,
        statementSummary: newStatement,
        bancaTrap: newBancaTrap.trim() || undefined,
        correctConcept: newCorrectConcept,
        errorCategory: newErrorCategory,
        reference: newReference.trim() || null,
        banca: newBanca.trim() || null,
        todayDate,
      });
    }

    setNewStatement('');
    setNewBancaTrap('');
    setNewCorrectConcept('');
    setNewReference('');
    setNewBanca('');
    setCurrentDeckIndex(0);
    setIsRevealed(false);
    closeModal();
  }

  function handleAnswerRating(rating: FlashcardRating) {
    if (!activeCard) return;

    if (onReviewFlashcard) {
      onReviewFlashcard(activeCard.id, rating);
    }

    const ratingNames: Record<FlashcardRating, string> = {
      again: 'Errei',
      hard: 'Difícil',
      good: 'Bom',
      easy: 'Fácil',
    };
    const nextInterval = formatIntervalDays(rating);
    setAriaAnnouncement(
      `Card avaliado: ${ratingNames[rating]}, agendado para ${nextInterval}.`
    );

    setIsRevealed(false);
    if (currentDeckIndex < dueCards.length - 1) {
      setCurrentDeckIndex(currentDeckIndex + 1);
    } else {
      setCurrentDeckIndex(0);
    }
  }

  function resolveSubjectName(id: string) {
    return subjects.find(s => s.id === id)?.name || 'Disciplina';
  }

  function resolveTopicName(subjId: string, topicId: string) {
    const s = subjects.find(item => item.id === subjId);
    return s?.topics.find(t => t.id === topicId)?.name || 'Tópico';
  }

  const normGroups = groupFlashcardsByNorm(flashcards);

  const catalogFiltered = filterFlashcards(flashcards, {
    subjectId: filterSubjectId === 'all' ? undefined : filterSubjectId,
    status: filterStatus,
    banca: filterBanca,
    errorCategory: filterCategory === 'all' ? undefined : filterCategory,
    normGroup: filterNormGroup,
    query: searchQuery,
  });

  const warmupCards = selectWarmupFlashcards(flashcards, {
    subjectId: warmupSubjectId,
    banca: warmupBanca,
    errorCategory: warmupCategory,
    limit: 20,
  });
  const activeWarmupCard = warmupCards[warmupIndex] || warmupCards[0] || null;
  const availableCardBancas = Array.from(
    new Set(
      flashcards
        .map(c => (c.banca ? String(c.banca).trim() : ''))
        .filter(Boolean)
    )
  ).sort();

  return (
    <div class="space-y-6">
      {/* Anúncio acessível para leitores de tela */}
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
            Transforme suas questões incorretas em fixação imediata com repetição espaçada.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <SegmentedControl
            size="sm"
            label="Modo de visualização do caderno"
            value={viewMode}
            onChange={mode => {
              const nextMode = mode as 'deck' | 'warmup' | 'catalog';
              setViewMode(nextMode);
              if (nextMode === 'deck') {
                setIsRevealed(false);
              } else if (nextMode === 'warmup') {
                setWarmupIndex(0);
                setWarmupRevealed(false);
              }
            }}
            options={[
              { value: 'deck', label: `Deck (${stats.dueCount})`, icon: 'cards' },
              { value: 'warmup', label: 'Aquecimento', icon: 'flame' },
              { value: 'catalog', label: `Todos (${stats.total})`, icon: 'file-text' },
            ]}
          />

          <Button
            variant="primary"
            size="small"
            className="inline-flex items-center gap-1"
            onClick={() => {
              if (subjects.length > 0 && !newSubjectId) {
                setNewSubjectId(subjects[0].id);
                setNewTopicId(subjects[0].topics[0]?.id || '');
              }
              setModalOpen(true);
            }}
          >
            <Icon name="plus" size={14} />
            <span>Novo Card</span>
          </Button>
        </div>
      </div>

      {/* Resumo de Métricas do Deck */}
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div class="p-card rounded-default border border-border-default bg-surface-card">
          <span class="text-content-secondary block font-medium">Revisões hoje</span>
          <span class="text-lg font-mono tabular-nums font-semibold text-amber font-display mt-1 block">
            {stats.dueCount} {stats.dueCount === 1 ? 'card' : 'cards'}
          </span>
        </div>
        <div class="p-card rounded-default border border-border-default bg-surface-card">
          <span class="text-content-secondary block font-medium">Novos / pendentes</span>
          <span class="text-lg font-mono tabular-nums font-semibold text-brand-secondary font-display mt-1 block">
            {stats.pendingCount}
          </span>
        </div>
        <div class="p-card rounded-default border border-border-default bg-surface-card">
          <span class="text-content-secondary block font-medium">Em Fixação</span>
          <span class="text-lg font-semibold text-content-primary font-display mt-1 block">
            {stats.reviewingCount}
          </span>
        </div>
        <div class="p-card rounded-default border border-border-default bg-surface-card">
          <span class="text-content-secondary block font-medium">Dominados</span>
          <span class="text-lg font-semibold text-green font-display mt-1 block">
            {stats.masteredCount}
          </span>
        </div>
      </div>

      {/* VISÃO 1: MODO DECK / ESTUDO INTERATIVO */}
      {viewMode === 'deck' && (
        <div class="space-y-4">
          {dueCards.length === 0 ? (
            <div class="text-center py-12 px-4 rounded-default border border-dashed border-border-default bg-surface-card">
              <h3 class="text-base font-semibold text-content-primary">Nenhum cartão para revisar hoje</h3>
              <p class="text-xs text-content-secondary max-w-md mx-auto mt-1">
                Adicione novas armadilhas de banca ou explore o catálogo completo.
              </p>
              <div class="mt-4">
                <Button variant="secondary" size="small" onClick={() => setViewMode('catalog')}>
                  Ver Catálogo Completo
                </Button>
              </div>
            </div>
          ) : activeCard ? (
            <div class="max-w-2xl mx-auto space-y-4">
              <div class="flex justify-between items-center text-xs text-content-secondary px-1">
                <span>
                  Card <strong class="font-mono tabular-nums text-content-primary">{currentDeckIndex + 1}</strong> de{' '}
                  <strong class="font-mono tabular-nums text-content-primary">{dueCards.length}</strong>
                </span>
                <span class="flex items-center gap-2">
                  <Badge variant="default">{resolveSubjectName(activeCard.subjectId)}</Badge>
                  <span class="text-content-tertiary">·</span>
                  <span>{resolveTopicName(activeCard.subjectId, activeCard.topicId)}</span>
                </span>
              </div>

              {/* CARD PRINCIPAL */}
              <div class="rounded-default border border-border-default bg-surface-card overflow-hidden">
                {/* Frente: Enunciado / Pergunta */}
                <div class="p-panel space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-semibold uppercase tracking-wider text-content-secondary">
                      Enunciado / Contexto da Questão
                    </span>
                    {activeCard.errorCategory && (
                      <span class="text-xs px-2 py-1 rounded bg-surface-subtle text-content-secondary font-medium">
                        {ERROR_CATEGORY_LABELS[activeCard.errorCategory] ||
                          activeCard.errorCategory}
                      </span>
                    )}
                    {activeCard.banca && <Badge variant="info">{activeCard.banca}</Badge>}
                    {activeCard.reference && (
                      <Badge variant="default">{activeCard.reference}</Badge>
                    )}
                  </div>
                  <p class="text-base font-medium text-content-primary leading-relaxed whitespace-pre-wrap">
                    {activeCard.statementSummary}
                  </p>
                </div>

                {/* Verso Revelado: Pegadinha e Conceito */}
                {isRevealed ? (
                  <div class="border-t border-border-default p-panel space-y-4 bg-surface-subtle">
                    {activeCard.bancaTrap && (
                      <div class="rounded-default p-3 bg-amber-bg border border-border-subtle text-xs">
                        <span class="font-semibold text-amber flex items-center gap-2 mb-1">
                          <Icon name="alert-triangle" size={14} class="shrink-0" />
                          <span>Pegadinha da Banca / Armadilha:</span>
                        </span>
                        <p class="text-content-primary leading-relaxed">{activeCard.bancaTrap}</p>
                      </div>
                    )}

                    <div class="rounded-default p-3 bg-green-bg border border-border-subtle text-xs">
                      <span class="font-semibold text-green flex items-center gap-2 mb-1">
                        <Icon name="circle-check" size={14} class="shrink-0" />
                        <span>Conceito Correto / Fundamento:</span>
                      </span>
                      <p class="text-content-primary leading-relaxed whitespace-pre-wrap">
                        {activeCard.correctConcept}
                      </p>
                    </div>

                    {/* Ações de Avaliação Espaçada */}
                    <div class="pt-2">
                      <span class="block text-center text-xs text-content-secondary mb-2">
                        Como foi sua recuperação deste conceito?{' '}
                        <span class="hidden sm:inline text-content-tertiary">
                          (Atalhos: 1–4)
                        </span>
                      </span>
                      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <button
                          type="button"
                          class="min-h-touch px-3 py-2 text-xs font-medium rounded-default border border-red bg-red-bg text-red hover:opacity-90 transition-colors cursor-pointer flex flex-col items-center justify-center gap-1"
                          onClick={() => handleAnswerRating('again')}
                        >
                          <span class="inline-flex items-center gap-1">
                            <Icon name="circle-x" size={13} class="shrink-0" />
                            <span>Errei</span>
                          </span>
                          <span class="block text-xs font-mono tabular-nums text-content-tertiary">
                            {formatIntervalDays('again')}
                          </span>
                        </button>
                        <button
                          type="button"
                          class="min-h-touch px-3 py-2 text-xs font-medium rounded-default border border-amber bg-amber-bg text-amber hover:opacity-90 transition-colors cursor-pointer flex flex-col items-center justify-center gap-1"
                          onClick={() => handleAnswerRating('hard')}
                        >
                          <span class="inline-flex items-center gap-1">
                            <Icon name="alert-triangle" size={13} class="shrink-0" />
                            <span>Difícil</span>
                          </span>
                          <span class="block text-xs font-mono tabular-nums text-content-tertiary">
                            {formatIntervalDays('hard')}
                          </span>
                        </button>
                        <button
                          type="button"
                          class="min-h-touch px-3 py-2 text-xs font-medium rounded-default border border-accent bg-info-bg text-brand-secondary hover:opacity-90 transition-colors cursor-pointer flex flex-col items-center justify-center gap-1"
                          onClick={() => handleAnswerRating('good')}
                        >
                          <span class="inline-flex items-center gap-1">
                            <Icon name="thumb-up" size={13} class="shrink-0" />
                            <span>Bom</span>
                          </span>
                          <span class="block text-xs font-mono tabular-nums text-content-tertiary">
                            {formatIntervalDays('good')}
                          </span>
                        </button>
                        <button
                          type="button"
                          class="min-h-touch px-3 py-2 text-xs font-medium rounded-default border border-green bg-green-bg text-green hover:opacity-90 transition-colors cursor-pointer flex flex-col items-center justify-center gap-1"
                          onClick={() => handleAnswerRating('easy')}
                        >
                          <span class="inline-flex items-center gap-1">
                            <Icon name="star" size={13} class="shrink-0" />
                            <span>Fácil</span>
                          </span>
                          <span class="block text-xs font-mono tabular-nums text-content-tertiary">
                            {formatIntervalDays('easy')}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div class="border-t border-border-default p-card bg-surface-subtle text-center">
                    <Button
                      variant="primary"
                      iconLeft="search"
                      onClick={() => setIsRevealed(true)}
                    >
                      <span>Revelar pegadinha e resposta</span>
                      <span class="hidden sm:inline text-xs opacity-75 ml-1">(Espaço)</span>
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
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
              <select
                aria-label="Filtrar aquecimento por disciplina"
                class="min-h-control text-xs px-2.5 py-1.5 rounded border border-border-default bg-surface-card text-content-primary"
                value={warmupSubjectId}
                onChange={e => {
                  setWarmupSubjectId((e.target as HTMLSelectElement).value);
                  setWarmupIndex(0);
                  setWarmupRevealed(false);
                }}
              >
                <option value="all">Todas as disciplinas</option>
                {subjects.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar aquecimento por banca"
                class="min-h-control text-xs px-2.5 py-1.5 rounded border border-border-default bg-surface-card text-content-primary"
                value={warmupBanca}
                onChange={e => {
                  setWarmupBanca((e.target as HTMLSelectElement).value);
                  setWarmupIndex(0);
                  setWarmupRevealed(false);
                }}
              >
                <option value="all">Todas as bancas</option>
                {availableCardBancas.map(b => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar aquecimento por tipo de erro"
                class="min-h-control text-xs px-2.5 py-1.5 rounded border border-border-default bg-surface-card text-content-primary"
                value={warmupCategory}
                onChange={e => {
                  setWarmupCategory((e.target as HTMLSelectElement).value);
                  setWarmupIndex(0);
                  setWarmupRevealed(false);
                }}
              >
                <option value="all">Todos os motivos</option>
                {Object.entries(ERROR_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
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
                  Aquecimento {Math.min(warmupIndex + 1, warmupCards.length)} de {warmupCards.length}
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
                  <p class="text-base font-medium text-content-primary leading-relaxed whitespace-pre-wrap">
                    {activeWarmupCard.statementSummary}
                  </p>
                </div>

                {warmupRevealed ? (
                  <div class="border-t border-border-default p-panel space-y-3 bg-surface-subtle">
                    {activeWarmupCard.bancaTrap && (
                      <div class="rounded-default p-3 bg-amber-bg border border-border-subtle text-xs">
                        <span class="font-semibold text-amber block mb-1">
                          Pegadinha da Banca / Armadilha:
                        </span>
                        <p class="text-content-primary leading-relaxed m-0">{activeWarmupCard.bancaTrap}</p>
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
                    <Button
                      variant="primary"
                      size="small"
                      onClick={() => setWarmupRevealed(true)}
                    >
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
          <div class="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
            <div class="flex flex-wrap items-center gap-2">
              <select
                class="min-h-control text-xs px-3 py-2 rounded border border-border-default bg-surface-card text-content-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                value={filterSubjectId}
                onChange={e => setFilterSubjectId((e.target as HTMLSelectElement).value)}
                aria-label="Filtrar por disciplina"
              >
                <option value="all">Todas as disciplinas</option>
                {subjects.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                class="min-h-control text-xs px-3 py-2 rounded border border-border-default bg-surface-card text-content-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                value={filterStatus}
                onChange={e => setFilterStatus((e.target as HTMLSelectElement).value as any)}
                aria-label="Filtrar por status"
              >
                <option value="all">Todos os status</option>
                <option value="pending">Pendentes</option>
                <option value="reviewing">Em fixação</option>
                <option value="mastered">Dominados</option>
              </select>

              <select
                class="min-h-control text-xs px-3 py-2 rounded border border-border-default bg-surface-card text-content-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                value={filterCategory}
                onChange={e => setFilterCategory((e.target as HTMLSelectElement).value)}
                aria-label="Filtrar por motivo do erro"
              >
                <option value="all">Todos os motivos</option>
                {Object.entries(ERROR_CATEGORY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>

              {availableCardBancas.length > 0 && (
                <select
                  class="min-h-control text-xs px-3 py-2 rounded border border-border-default bg-surface-card text-content-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                  value={filterBanca}
                  onChange={e => setFilterBanca((e.target as HTMLSelectElement).value)}
                  aria-label="Filtrar por banca"
                >
                  <option value="all">Todas as bancas</option>
                  {availableCardBancas.map(b => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              )}

              {normGroups.length > 0 && (
                <select
                  class="min-h-control text-xs px-3 py-2 rounded border border-border-default bg-surface-card text-content-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                  value={filterNormGroup}
                  onChange={e => setFilterNormGroup((e.target as HTMLSelectElement).value)}
                  aria-label="Filtrar por norma ou súmula"
                >
                  <option value="all">Todas as normas/súmulas</option>
                  {normGroups.map(item => (
                    <option key={item.group} value={item.group}>
                      {item.group} ({item.pendingOrReviewing} pend. / {item.total})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <input
              type="text"
              class="min-h-control text-xs px-3 py-2 rounded border border-border-default bg-surface-card text-content-primary w-full sm:w-64 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              placeholder="Buscar em enunciados e conceitos..."
              value={searchQuery}
              onInput={e => setSearchQuery((e.target as HTMLInputElement).value)}
              aria-label="Buscar flashcard"
            />
          </div>

          {catalogFiltered.length === 0 ? (
            <div class="text-center py-8 border border-dashed border-border-default rounded-default text-content-secondary text-xs">
              Nenhum flashcard encontrado com os filtros selecionados.
            </div>
          ) : (
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              {catalogFiltered.map(card => (
                <div
                  key={card.id}
                  class="p-card rounded-default border border-border-default bg-surface-card space-y-2 relative group text-xs"
                >
                  <div class="flex justify-between items-start gap-2">
                    <span class="font-semibold text-content-primary">
                      {resolveSubjectName(card.subjectId)} ·{' '}
                      {resolveTopicName(card.subjectId, card.topicId)}
                    </span>
                    <div class="flex items-center gap-2 shrink-0">
                      <Badge
                        variant={
                          card.status === 'mastered'
                            ? 'success'
                            : card.status === 'pending'
                              ? 'info'
                              : 'warning'
                        }
                      >
                        {card.status === 'mastered'
                          ? 'Dominado'
                          : card.status === 'pending'
                            ? 'Pendente'
                            : 'Em revisão'}
                      </Badge>
                      {onDeleteFlashcard && (
                        <button
                          type="button"
                          class="text-content-tertiary hover:text-red min-h-control min-w-control p-2 rounded hover:bg-red-bg flex items-center justify-center cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                          onClick={() => onDeleteFlashcard(card.id)}
                          aria-label="Excluir flashcard"
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  <p class="text-content-primary font-medium">{card.statementSummary}</p>

                  {card.bancaTrap && (
                    <div class="p-2 rounded bg-amber-bg text-amber text-xs">
                      <strong>Pegadinha:</strong> {card.bancaTrap}
                    </div>
                  )}

                  <div class="p-2 rounded bg-green-bg text-green text-xs">
                    <strong>Fundamento:</strong> {card.correctConcept}
                  </div>

                  <div class="flex justify-between items-center text-xs font-mono tabular-nums text-content-tertiary pt-1 border-t border-border-subtle">
                    <span>Revisões: {card.reviewCount}</span>
                    <span>
                      Próxima:{' '}
                      {card.nextReviewDate
                        ? card.nextReviewDate.split('-').reverse().join('/')
                        : 'Hoje'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sugestões: registros de questões com erros ainda sem flashcard */}
      {questionDrafts.length > 0 && (
        <section
          class="rounded-default border border-border-subtle bg-amber-bg p-3 text-xs space-y-2"
          aria-label="Erros registrados sem flashcard"
          data-testid="error-notebook-drafts"
        >
          <p class="m-0 font-semibold text-content-primary">
            {questionDrafts.length === 1
              ? '1 registro de questões com erros ainda não virou flashcard'
              : `${questionDrafts.length} registros de questões com erros ainda não viraram flashcard`}
          </p>
          <ul class="m-0 p-0 list-none space-y-2">
            {questionDrafts.slice(0, MAX_VISIBLE_DRAFTS).map(draft => (
              <li key={draft.questionId} class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-content-secondary">
                  <span class="font-mono tabular-nums">{draft.date.split('-').reverse().join('/')}</span> ·{' '}
                  {resolveSubjectName(draft.subjectId)}
                  {draft.topicId
                    ? ` · ${resolveTopicName(draft.subjectId, draft.topicId)}`
                    : ''}{' '}
                  · {draft.errorCount === 1 ? '1 erro' : `${draft.errorCount} erros`}
                </span>
                <Button variant="tonal" size="small" onClick={() => openDraft(draft)}>
                  Criar flashcard
                </Button>
              </li>
            ))}
          </ul>
          {questionDrafts.length > MAX_VISIBLE_DRAFTS && (
            <p class="m-0 font-mono tabular-nums text-content-tertiary">
              +{questionDrafts.length - MAX_VISIBLE_DRAFTS} registros
            </p>
          )}
        </section>
      )}

      {/* MODAL: CRIAR NOVO CARD DE ERRO */}
      <Dialog
        open={modalOpen}
        onClose={closeModal}
        closeOnBackdropClick={!(newStatement.trim() || newCorrectConcept.trim() || newBancaTrap.trim())}
        title="Novo card de erro e flashcard"
      >
        <div class="space-y-4 text-sm">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="errCardSubject" class="block text-xs font-medium text-content-primary mb-1">
                Disciplina:
              </label>
              <select
                id="errCardSubject"
                class="w-full min-h-control px-3 py-2 rounded border border-border-default bg-surface-card text-content-primary text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                value={newSubjectId}
                onChange={e => handleSubjectChange((e.target as HTMLSelectElement).value)}
              >
                {subjects.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="errCardTopic" class="block text-xs font-medium text-content-primary mb-1">
                Tópico:
              </label>
              <select
                id="errCardTopic"
                class="w-full min-h-control px-3 py-2 rounded border border-border-default bg-surface-card text-content-primary text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                value={newTopicId}
                onChange={e => setNewTopicId((e.target as HTMLSelectElement).value)}
              >
                {currentSubjectTopics.length === 0 ? (
                  <option value="">Sem tópico específico</option>
                ) : (
                  currentSubjectTopics.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="errCardCategory" class="block text-xs font-medium text-content-primary mb-1">
                Motivo do erro:
              </label>
              <select
                id="errCardCategory"
                class="w-full min-h-control px-3 py-2 rounded border border-border-default bg-surface-card text-content-primary text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                value={newErrorCategory}
                onChange={e => setNewErrorCategory((e.target as HTMLSelectElement).value)}
              >
                {Object.entries(ERROR_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="errCardBanca" class="block text-xs font-medium text-content-primary mb-1">
                Banca (opcional):
              </label>
              <input
                id="errCardBanca"
                type="text"
                list="errCardBancasList"
                placeholder="Ex.: FGV, Cebraspe, FCC"
                class="w-full min-h-control px-3 py-2 rounded border border-border-default bg-surface-card text-content-primary text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                value={newBanca}
                onInput={e => setNewBanca((e.target as HTMLInputElement).value)}
              />
              <datalist id="errCardBancasList">
                {KNOWN_BANCAS.map(b => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label htmlFor="errCardReference" class="block text-xs font-medium text-content-primary mb-1">
              Referência normativa / ID da questão (opcional):
            </label>
            <input
              id="errCardReference"
              type="text"
              placeholder="Ex.: CF art. 37 §6º, Súmula 473 STF ou TEC #123456"
              class="w-full min-h-control px-3 py-2 rounded border border-border-default bg-surface-card text-content-primary text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              value={newReference}
              onInput={e => setNewReference((e.target as HTMLInputElement).value)}
            />
          </div>

          <div>
            <label htmlFor="errCardStatement" class="block text-xs font-medium text-content-primary mb-1">
              Enunciado / contexto da questão:*
            </label>
            <textarea
              id="errCardStatement"
              class="w-full h-20 p-3 rounded border border-border-default bg-surface-card text-content-primary text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              placeholder="Ex.: Em contratos administrativos, a alteração unilateral quantitativa pode ultrapassar 25%?"
              value={newStatement}
              onInput={e => setNewStatement((e.target as HTMLTextAreaElement).value)}
            />
          </div>

          <div>
            <label htmlFor="errCardTrap" class="block text-xs font-medium text-amber mb-1">
              Pegadinha da banca / distrator (opcional):
            </label>
            <textarea
              id="errCardTrap"
              class="w-full h-16 p-3 rounded border border-border-default bg-surface-card text-content-primary text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              placeholder="Ex.: Confundir reforma de edifício (até 50%) com compras comuns de bens e serviços (limite de 25%)."
              value={newBancaTrap}
              onInput={e => setNewBancaTrap((e.target as HTMLTextAreaElement).value)}
            />
          </div>

          <div>
            <label htmlFor="errCardConcept" class="block text-xs font-medium text-green mb-1">
              Conceito correto / fundamento:*
            </label>
            <textarea
              id="errCardConcept"
              class="w-full h-20 p-3 rounded border border-border-default bg-surface-card text-content-primary text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              placeholder="Ex.: Não, para compras comuns o limite é estrito em 25%. Apenas reformas admitem até 50% (Lei 14.133/21)."
              value={newCorrectConcept}
              onInput={e => setNewCorrectConcept((e.target as HTMLTextAreaElement).value)}
            />
          </div>

          {(!newStatement.trim() || !newCorrectConcept.trim()) && (
            <p id="errCardRequiredHint" class="text-xs text-content-secondary m-0">
              Preencha enunciado e fundamento para salvar o card.
            </p>
          )}

          <div class="flex justify-end gap-2 pt-2 border-t border-border-default">
            <Button variant="ghost" onClick={closeModal}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={handleCreateCard}
              disabled={!newStatement.trim() || !newCorrectConcept.trim()}
              aria-describedby={
                !newStatement.trim() || !newCorrectConcept.trim()
                  ? 'errCardRequiredHint'
                  : undefined
              }
            >
              Salvar flashcard
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
