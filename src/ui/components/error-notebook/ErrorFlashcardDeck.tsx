import { useEffect, useRef, useState } from 'preact/hooks';
import { scheduledReviewDays } from '../../../domain/review-retention.js';
import type { ErrorFlashcard, FlashcardRating } from '../../../core/types.js';
import {
  getCardIsLeech,
  getCardRecurrenceCount,
  reviewErrorFlashcard,
} from '../../../domain/notebook/error-notebook-engine.js';
import { hasClozeTokens } from '../../../domain/notebook/cloze-parser.js';
import type {
  FlashcardSessionSummary,
  SessionSubjectAllocation,
} from '../../../domain/notebook/flashcard-review-session.js';
import { Badge } from '../../primitives/badge.js';
import { Button } from '../../primitives/button.js';
import { Icon } from '../../primitives/icon.js';
import { SegmentedControl } from '../../primitives/tabs.js';
import { ClozeTextRenderer } from './ClozeTextRenderer.js';
import { ErrorFlashcardImagePreview } from './ErrorFlashcardImagePreview.js';
import { ErrorFlashcardSessionSummary } from './ErrorFlashcardSessionSummary.js';
import {
  DIFFICULTY_OPTIONS,
  ERROR_CATEGORY_LABELS,
  formatOptionDisplay,
  getSelectableOptionsForCard,
} from './error-notebook-constants.js';

export interface ErrorFlashcardDeckProps {
  cards: ErrorFlashcard[];
  totalCards?: number;
  dueCount: number;
  filteredCount: number;
  queueSource: 'due' | 'filtered';
  onChangeQueueSource: (source: 'due' | 'filtered') => void;
  onShuffleQueue: () => void;
  activeIndex: number;
  onChangeIndex: (index: number) => void;
  activeCard?: ErrorFlashcard | null;
  sessionPosition?: number;
  sessionTotal?: number;
  isRelearning?: boolean;
  canUndo?: boolean;
  onUndoLast?: () => void;
  sessionFinishedSummary?: FlashcardSessionSummary | null;
  sessionTimeLogged?: boolean;
  onLogSessionTime?: (allocations: SessionSubjectAllocation[], totalMinutes: number) => void;
  onRestartFiltered?: () => void;
  onReviewCard: (
    cardId: string,
    rating: FlashcardRating,
    options?: { pickedOption?: string | null; wasGuess?: boolean; elapsedSeconds?: number }
  ) => void;
  onLoadCardImage?: (imageId: string) => Promise<Blob | null>;
  onOpenCatalog: () => void;
  onCreateFirstCard?: () => void;
  onEditCard?: (card: ErrorFlashcard) => void;
  onScheduleTopicReview?: (card: ErrorFlashcard) => void;
  resolveSubjectName: (subjectId: string) => string;
  resolveTopicName: (subjectId: string, topicId: string) => string;
  recurrenceMap: Map<string, number>;
  todayDate?: string;
  retentionTarget?: number | null;
  modalOpen?: boolean;
  onAnnounce?: (message: string) => void;
}

const RATING_LABELS: Record<FlashcardRating, string> = {
  again: 'Errei',
  hard: 'Difícil',
  good: 'Bom',
  easy: 'Fácil',
};

export function ErrorFlashcardDeck({
  cards,
  totalCards,
  dueCount,
  filteredCount,
  queueSource,
  onChangeQueueSource,
  onShuffleQueue,
  activeIndex,
  onChangeIndex,
  activeCard: controlledActiveCard,
  sessionPosition,
  sessionTotal,
  isRelearning = false,
  canUndo = false,
  onUndoLast,
  sessionFinishedSummary = null,
  sessionTimeLogged = false,
  onLogSessionTime,
  onRestartFiltered,
  onReviewCard,
  onLoadCardImage,
  onOpenCatalog,
  onCreateFirstCard,
  onEditCard,
  onScheduleTopicReview,
  resolveSubjectName,
  resolveTopicName,
  recurrenceMap,
  todayDate,
  retentionTarget = null,
  modalOpen = false,
  onAnnounce,
}: ErrorFlashcardDeckProps) {
  const [isRevealed, setIsRevealed] = useState(false);
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [peekedBlanks, setPeekedBlanks] = useState<number[]>([]);
  const [peekedMaskIds, setPeekedMaskIds] = useState<string[]>([]);
  const turnStartedAtRef = useRef<number>(Date.now());

  const isControlledSession = controlledActiveCard !== undefined;
  const safeIndex = cards.length > 0 ? Math.min(activeIndex, cards.length - 1) : 0;
  const activeCard = isControlledSession ? controlledActiveCard : cards[safeIndex] || null;
  const displayPosition = sessionPosition ?? safeIndex + 1;
  const displayTotal = sessionTotal ?? cards.length;

  useEffect(() => {
    setIsRevealed(false);
    setPickedOption(null);
    setPeekedBlanks([]);
    setPeekedMaskIds([]);
    turnStartedAtRef.current = Date.now();
  }, [activeCard?.id, displayPosition]);

  const selectableOptions =
    activeCard && activeCard.correctOption ? getSelectableOptionsForCard(activeCard) : [];
  const hasInteractiveOptions = selectableOptions.length > 0;
  const hasPicked = pickedOption !== null;
  const pickedCorrect =
    hasPicked && activeCard?.correctOption ? pickedOption === activeCard.correctOption : false;
  const showBack = isRevealed || hasPicked;

  function formatIntervalDays(rating: FlashcardRating): string {
    if (!activeCard) return '';
    if (isRelearning) {
      return rating === 'again' ? 'Rever hoje' : 'Concluir hoje';
    }
    const days = scheduledReviewDays(
      reviewErrorFlashcard(activeCard, rating, { todayDate }).intervalDays,
      retentionTarget,
      Number.MAX_SAFE_INTEGER
    );
    return days === 1 ? '1 dia' : `${days} dias`;
  }

  function handleAnswer(rating: FlashcardRating, wasGuess = false) {
    if (!activeCard) return;
    const elapsedSeconds = Math.max(0, Math.round((Date.now() - turnStartedAtRef.current) / 1000));
    onReviewCard(activeCard.id, rating, {
      pickedOption: pickedOption ?? undefined,
      wasGuess: wasGuess || undefined,
      elapsedSeconds,
    });
    const effectiveRating: FlashcardRating = wasGuess ? 'again' : rating;
    onAnnounce?.(
      isRelearning
        ? `Reforço registrado: ${RATING_LABELS[effectiveRating]}.`
        : `Card avaliado: ${RATING_LABELS[effectiveRating]}, agendado para ${formatIntervalDays(effectiveRating)}.`
    );
    setIsRevealed(false);
    setPickedOption(null);
    turnStartedAtRef.current = Date.now();
    if (!isControlledSession) {
      if (safeIndex < cards.length - 1) {
        onChangeIndex(safeIndex + 1);
      } else {
        onChangeIndex(0);
      }
    }
  }

  useEffect(() => {
    if (typeof window === 'undefined' || modalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }

      if (event.key.toLowerCase() === 'z' && canUndo && onUndoLast) {
        event.preventDefault();
        onUndoLast();
        onAnnounce?.('Última avaliação desfeita.');
        return;
      }

      if (!activeCard) return;

      if (!showBack && hasInteractiveOptions) {
        const keyCode = event.key.toUpperCase();
        if (selectableOptions.some(opt => opt.code === keyCode)) {
          event.preventDefault();
          setPickedOption(keyCode);
          return;
        }
      }

      if (event.key === ' ' && !showBack) {
        event.preventDefault();
        setIsRevealed(true);
        return;
      }

      if (!showBack) return;

      if (hasPicked && !pickedCorrect && event.key === 'Enter') {
        event.preventDefault();
        handleAnswer('again');
        return;
      }

      const ratingByKey: Record<string, FlashcardRating> = {
        '1': 'again',
        '2': 'hard',
        '3': 'good',
        '4': 'easy',
      };
      const rating = ratingByKey[event.key];
      if (rating && !(hasPicked && !pickedCorrect)) {
        event.preventDefault();
        handleAnswer(rating);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    modalOpen,
    activeCard,
    showBack,
    hasInteractiveOptions,
    hasPicked,
    pickedCorrect,
    safeIndex,
    displayPosition,
    canUndo,
    onUndoLast,
  ]);

  const recurrenceCount = activeCard ? getCardRecurrenceCount(activeCard, recurrenceMap) : 0;
  const difficultyMeta = activeCard
    ? DIFFICULTY_OPTIONS.find(d => d.value === (activeCard.difficulty || 'medium'))
    : null;

  return (
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          size="sm"
          label="Fila de revisão"
          value={queueSource}
          onChange={next => {
            onChangeQueueSource(next as 'due' | 'filtered');
            onChangeIndex(0);
            setIsRevealed(false);
            setPickedOption(null);
          }}
          options={[
            { value: 'due', label: `Pendentes hoje (${dueCount})`, icon: 'cards' },
            { value: 'filtered', label: `Todos filtrados (${filteredCount})`, icon: 'list-check' },
          ]}
        />

        <div class="flex flex-wrap items-center gap-2">
          {canUndo && onUndoLast && (
            <Button
              variant="ghost"
              size="small"
              iconLeft="arrow-back-up"
              aria-label="Desfazer última avaliação"
              onClick={() => {
                onUndoLast();
                onAnnounce?.('Última avaliação desfeita.');
              }}
            >
              Desfazer <span class="hidden sm:inline text-content-tertiary">(Z)</span>
            </Button>
          )}
          {displayTotal - displayPosition > 0 && (
            <Button variant="ghost" size="small" iconLeft="arrows-shuffle" onClick={onShuffleQueue}>
              Embaralhar fila
            </Button>
          )}
        </div>
      </div>

      {!activeCard && sessionFinishedSummary && sessionFinishedSummary.uniqueReviewedCount > 0 ? (
        <ErrorFlashcardSessionSummary
          summary={sessionFinishedSummary}
          timeLogged={sessionTimeLogged}
          canUndo={canUndo}
          hasFilteredCards={filteredCount > 0}
          onUndoLast={onUndoLast}
          onLogSessionTime={onLogSessionTime}
          onRestartFiltered={onRestartFiltered}
          onOpenCatalog={onOpenCatalog}
        />
      ) : !activeCard ? (
        <div class="text-center py-12 px-4 rounded-default border border-dashed border-border-default bg-surface-card space-y-3">
          <h3 class="text-base font-semibold text-content-primary m-0">
            {totalCards === 0
              ? 'Nenhum card de erro cadastrado ainda'
              : queueSource === 'due'
                ? 'Nenhum cartão para revisar hoje'
                : 'Nenhum cartão nos filtros atuais'}
          </h3>
          <p class="text-xs text-content-secondary max-w-md mx-auto m-0">
            {totalCards === 0
              ? 'Registre erros e pegadinhas das suas questões em flashcards para revisar no momento certo e consolidar o aprendizado.'
              : queueSource === 'due'
                ? 'Sua fila diária está em dia. Você pode treinar todos os filtrados ou explorar o catálogo completo.'
                : 'Ajuste os filtros do catálogo ou cadastre um novo cartão de erro.'}
          </p>
          <div class="flex flex-wrap justify-center gap-2 pt-1">
            {totalCards === 0 && onCreateFirstCard ? (
              <Button variant="primary" size="small" iconLeft="plus" onClick={onCreateFirstCard}>
                Criar primeiro card
              </Button>
            ) : (
              <>
                {queueSource === 'due' && filteredCount > 0 && (
                  <Button
                    variant="primary"
                    size="small"
                    onClick={() => onChangeQueueSource('filtered')}
                  >
                    Revisar todos filtrados ({filteredCount})
                  </Button>
                )}
                <Button variant="secondary" size="small" onClick={onOpenCatalog}>
                  Ver Catálogo Completo
                </Button>
              </>
            )}
          </div>
        </div>
      ) : activeCard ? (
        <div class="max-w-2xl mx-auto space-y-4">
          <div class="flex flex-wrap justify-between items-center gap-2 text-xs text-content-secondary px-1">
            <span>
              Card{' '}
              <strong class="font-mono tabular-nums text-content-primary">{displayPosition}</strong>{' '}
              de <strong class="font-mono tabular-nums text-content-primary">{displayTotal}</strong>
            </span>
            <span class="flex flex-wrap items-center gap-2">
              {isRelearning && (
                <Badge variant="warning" icon="repeat">
                  Reaprendizagem hoje
                </Badge>
              )}
              <Badge variant="default">{resolveSubjectName(activeCard.subjectId)}</Badge>
              <span class="text-content-tertiary">·</span>
              <span>{resolveTopicName(activeCard.subjectId, activeCard.topicId)}</span>
              {recurrenceCount > 1 && (
                <Badge variant="danger" icon="repeat">
                  Recorrente ×{recurrenceCount}
                </Badge>
              )}
              {getCardIsLeech(activeCard) && (
                <Badge variant="danger" icon="alert-circle">
                  Gargalo ×{Math.max(4, Number(activeCard.lapseCount) || 0)}
                </Badge>
              )}
            </span>
          </div>

          <div class="rounded-default border border-border-default bg-surface-card overflow-hidden">
            <div class="p-panel space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-semibold uppercase tracking-wider text-content-secondary">
                  Enunciado / Contexto da Questão
                </span>
                <div class="flex flex-wrap items-center gap-1.5">
                  {difficultyMeta && (
                    <Badge variant={difficultyMeta.badgeVariant}>{difficultyMeta.label}</Badge>
                  )}
                  {activeCard.errorCategory && (
                    <Badge variant="default">
                      {ERROR_CATEGORY_LABELS[activeCard.errorCategory] || activeCard.errorCategory}
                    </Badge>
                  )}
                  {activeCard.banca && <Badge variant="info">{activeCard.banca}</Badge>}
                  {activeCard.reference && <Badge variant="default">{activeCard.reference}</Badge>}
                </div>
              </div>

              {activeCard.questionType === 'cloze' ||
              hasClozeTokens(activeCard.clozeText || activeCard.statementSummary) ? (
                <ClozeTextRenderer
                  text={activeCard.clozeText || activeCard.statementSummary}
                  revealed={showBack}
                  revealedIndices={new Set(peekedBlanks)}
                  onToggleBlank={index =>
                    setPeekedBlanks(prev =>
                      prev.includes(index) ? prev.filter(item => item !== index) : [...prev, index]
                    )
                  }
                />
              ) : (
                activeCard.statementSummary && (
                  <p class="text-base font-medium text-content-primary leading-relaxed whitespace-pre-wrap m-0">
                    {activeCard.statementSummary}
                  </p>
                )
              )}

              <ErrorFlashcardImagePreview
                imageId={activeCard.imageId}
                onLoadCardImage={onLoadCardImage}
                masks={activeCard.imageMasks}
                masksRevealed={showBack}
                revealedMaskIds={new Set(peekedMaskIds)}
                onToggleMask={maskId =>
                  setPeekedMaskIds(prev =>
                    prev.includes(maskId) ? prev.filter(item => item !== maskId) : [...prev, maskId]
                  )
                }
              />

              {activeCard.tags && activeCard.tags.length > 0 && (
                <div class="flex flex-wrap gap-1.5 pt-1">
                  {activeCard.tags.map(tag => (
                    <span
                      key={tag}
                      class="text-xs px-2 py-0.5 rounded bg-surface-subtle border border-border-subtle text-brand-secondary font-medium"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {hasInteractiveOptions && (
                <div
                  class={`grid gap-2 pt-2 ${activeCard.questionType === 'true_false' ? 'grid-cols-2' : 'grid-cols-1'}`}
                  role="group"
                  aria-label="Alternativas da questão"
                >
                  {selectableOptions.map(option => {
                    const isRight = showBack && option.code === activeCard.correctOption;
                    const isWrongPick =
                      showBack && hasPicked && option.code === pickedOption && !isRight;
                    const wasOriginalMark =
                      showBack &&
                      activeCard.markedOption &&
                      option.code === activeCard.markedOption;
                    const buttonClass = isRight
                      ? 'border-green bg-green-bg text-content-primary'
                      : isWrongPick
                        ? 'border-red bg-red-bg text-content-primary'
                        : 'border-border-default bg-surface-card text-content-primary hover:border-accent';
                    const letterClass = isRight
                      ? 'border-green bg-green-bg text-green'
                      : isWrongPick
                        ? 'border-red bg-red-bg text-red'
                        : 'border-border-default text-brand-secondary';
                    return (
                      <button
                        key={option.code}
                        type="button"
                        disabled={showBack}
                        onClick={() => setPickedOption(option.code)}
                        class={`w-full min-h-touch px-3 py-2.5 rounded-default border text-left flex items-start gap-3 transition-colors cursor-pointer disabled:cursor-default ${buttonClass}`}
                      >
                        <span
                          class={`w-7 h-7 rounded-full border shrink-0 grid place-items-center text-xs font-bold ${letterClass}`}
                        >
                          {option.code}
                        </span>
                        <span class="text-sm leading-snug flex-1">
                          <span class="block">{option.label}</span>
                          {wasOriginalMark && (
                            <span class="block text-xs text-content-secondary mt-0.5">
                              {option.code === pickedOption
                                ? 'Você marcou de novo esta alternativa'
                                : 'Sua marcação no dia do erro'}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {showBack ? (
              <div class="border-t border-border-default p-panel space-y-4 bg-surface-subtle">
                {hasPicked && activeCard.correctOption && (
                  <div
                    role="status"
                    class={`rounded-default p-3 border text-xs ${
                      pickedCorrect
                        ? 'bg-green-bg border-green text-content-primary'
                        : 'bg-red-bg border-red text-content-primary'
                    }`}
                  >
                    <p class={`font-semibold m-0 ${pickedCorrect ? 'text-green' : 'text-red'}`}>
                      {pickedCorrect
                        ? `Acertou: ${formatOptionDisplay(activeCard.questionType, activeCard.correctOption)}.`
                        : `Errou de novo: marcou ${formatOptionDisplay(activeCard.questionType, pickedOption)}, o gabarito é ${formatOptionDisplay(activeCard.questionType, activeCard.correctOption)}.`}
                    </p>
                    {pickedCorrect &&
                      activeCard.markedOption &&
                      activeCard.markedOption !== activeCard.correctOption && (
                        <p class="m-0 mt-1 text-content-secondary">
                          No dia do erro você marcou{' '}
                          {formatOptionDisplay(activeCard.questionType, activeCard.markedOption)}.
                        </p>
                      )}
                    {!pickedCorrect && (
                      <p class="m-0 mt-1 text-content-secondary">
                        {activeCard.markedOption && pickedOption === activeCard.markedOption
                          ? 'Mesma armadilha do dia do erro: releia o fundamento com calma.'
                          : 'Erro diferente do original: vale revisar o fundamento do tópico.'}
                      </p>
                    )}
                  </div>
                )}

                {activeCard.bancaTrap && (
                  <div class="rounded-default p-3 bg-amber-bg border border-border-subtle text-xs">
                    <span class="font-semibold text-amber flex items-center gap-2 mb-1">
                      <Icon name="alert-triangle" size={14} class="shrink-0" />
                      <span>Pegadinha da Banca / Armadilha:</span>
                    </span>
                    <p class="text-content-primary leading-relaxed m-0">{activeCard.bancaTrap}</p>
                  </div>
                )}

                <div class="rounded-default p-3 bg-green-bg border border-border-subtle text-xs">
                  <span class="font-semibold text-green flex items-center gap-2 mb-1">
                    <Icon name="circle-check" size={14} class="shrink-0" />
                    <span>Conceito Correto / Fundamento:</span>
                  </span>
                  <p class="text-content-primary leading-relaxed whitespace-pre-wrap m-0">
                    {activeCard.correctConcept}
                  </p>
                </div>

                {getCardIsLeech(activeCard) && (onEditCard || onScheduleTopicReview) && (
                  <div class="rounded-default p-3 bg-red-bg border border-red text-xs flex flex-wrap items-center justify-between gap-2">
                    <span class="text-content-primary font-medium">
                      Card gargalo (4+ recaídas): simplifique em lacunas ou reforce o tópico na
                      Agenda.
                    </span>
                    <div class="flex flex-wrap gap-1.5">
                      {onEditCard && (
                        <Button
                          variant="secondary"
                          size="small"
                          onClick={() => onEditCard(activeCard)}
                        >
                          Reescrever card
                        </Button>
                      )}
                      {onScheduleTopicReview && (
                        <Button
                          variant="tonal"
                          size="small"
                          onClick={() => onScheduleTopicReview(activeCard)}
                        >
                          Agendar revisão teórica
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {hasPicked && !pickedCorrect ? (
                  <div class="flex flex-col gap-2 pt-1">
                    <Button variant="danger" onClick={() => handleAnswer('again')}>
                      Registrar erro e seguir (volta amanhã)
                    </Button>
                  </div>
                ) : (
                  <div class="pt-1 space-y-2">
                    <span class="block text-center text-xs text-content-secondary">
                      Como foi sua recuperação deste conceito?{' '}
                      <span class="hidden sm:inline text-content-tertiary">(Atalhos: 1–4)</span>
                    </span>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <button
                        type="button"
                        class="min-h-touch px-3 py-2 text-xs font-medium rounded-default border border-red bg-red-bg text-red hover:opacity-90 transition-colors cursor-pointer flex flex-col items-center justify-center gap-1"
                        onClick={() => handleAnswer('again')}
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
                        onClick={() => handleAnswer('hard')}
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
                        onClick={() => handleAnswer('good')}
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
                        onClick={() => handleAnswer('easy')}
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
                    {hasPicked && pickedCorrect && (
                      <div class="text-center pt-1">
                        <Button
                          variant="tertiary"
                          size="small"
                          onClick={() => handleAnswer('again', true)}
                        >
                          Foi chute: contar como erro
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div class="border-t border-border-default p-card bg-surface-subtle text-center space-y-1">
                {hasInteractiveOptions ? (
                  <>
                    <Button variant="tertiary" size="small" onClick={() => setIsRevealed(true)}>
                      Revelar sem responder
                    </Button>
                    <p class="text-xs text-content-tertiary m-0">
                      Escolha uma alternativa acima · atalhos:{' '}
                      {activeCard.questionType === 'true_false' ? 'C ou E' : 'A–E'} · Espaço para
                      revelar
                    </p>
                  </>
                ) : (
                  <Button variant="primary" iconLeft="search" onClick={() => setIsRevealed(true)}>
                    <span>Revelar pegadinha e resposta</span>
                    <span class="hidden sm:inline text-xs opacity-75 ml-1">(Espaço)</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
