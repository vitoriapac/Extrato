import type { ErrorFlashcard, FlashcardRating } from '../../core/types.js';
import {
  reviewErrorFlashcard,
  shuffleFlashcards,
  type ReviewFlashcardOptions,
} from './error-notebook-engine.js';

export const MAX_ACTIVE_SECONDS_PER_TURN = 180;
export const DEFAULT_FALLBACK_SECONDS_PER_CARD = 45;
export const MAX_SESSION_UNDO_STACK = 30;

export interface SessionUndoEntry {
  previousCursor: number;
  previousQueueIds: string[];
  previousFirstAttemptIds: string[];
  previousFirstTryCorrectIds: string[];
  previousCompletedIds: string[];
  previousGuessIds: string[];
  previousSameTrapIds: string[];
  previousPromotedToMasteredIds: string[];
  previousNewLeechIds: string[];
  previousAccumulatedSeconds: number;
  previousCard: ErrorFlashcard;
  didMutateCard: boolean;
}

export interface FlashcardReviewSessionState {
  sessionKey: string;
  queueIds: string[];
  cursor: number;
  firstAttemptIds: string[];
  firstTryCorrectIds: string[];
  completedIds: string[];
  guessIds: string[];
  sameTrapIds: string[];
  promotedToMasteredIds: string[];
  newLeechIds: string[];
  accumulatedSeconds: number;
  timeLogged: boolean;
  undoStack: SessionUndoEntry[];
}

export interface ApplySessionReviewResult {
  session: FlashcardReviewSessionState;
  updatedCard: ErrorFlashcard;
  didMutateCard: boolean;
  isFinished: boolean;
}

export interface UndoSessionReviewResult {
  session: FlashcardReviewSessionState;
  previousCard: ErrorFlashcard;
  didMutateCard: boolean;
}

export interface SessionSubjectAllocation {
  subjectId: string;
  cardCount: number;
  durationSeconds: number;
}

export interface FlashcardSessionSummary {
  uniqueReviewedCount: number;
  firstTryCorrectCount: number;
  retentionPct: number;
  guessCount: number;
  sameTrapCount: number;
  promotedToMasteredCount: number;
  newLeechesCount: number;
  effectiveTotalSeconds: number;
  suggestedMinutes: number;
  subjectAllocations: SessionSubjectAllocation[];
}

export function createFlashcardReviewSession(
  cards: readonly ErrorFlashcard[] = [],
  sessionKey = 'default'
): FlashcardReviewSessionState {
  return {
    sessionKey,
    queueIds: cards.map(card => card.id),
    cursor: 0,
    firstAttemptIds: [],
    firstTryCorrectIds: [],
    completedIds: [],
    guessIds: [],
    sameTrapIds: [],
    promotedToMasteredIds: [],
    newLeechIds: [],
    accumulatedSeconds: 0,
    timeLogged: false,
    undoStack: [],
  };
}

/**
 * Resolve o cursor válido saltando apenas cartões excluídos externamente do catálogo.
 */
export function resolveActiveSessionCursor(
  session: FlashcardReviewSessionState,
  existingCardIds?: ReadonlySet<string>
): number {
  let cursor = session.cursor;
  if (!existingCardIds) return cursor;
  while (cursor < session.queueIds.length && !existingCardIds.has(session.queueIds[cursor])) {
    cursor += 1;
  }
  return cursor;
}

export function getActiveSessionCardId(
  session: FlashcardReviewSessionState,
  existingCardIds?: ReadonlySet<string>
): string | null {
  const cursor = resolveActiveSessionCursor(session, existingCardIds);
  return session.queueIds[cursor] ?? null;
}

export function isRelearningTurn(
  session: FlashcardReviewSessionState,
  cardId?: string | null
): boolean {
  if (!cardId) return false;
  return session.firstAttemptIds.includes(cardId);
}

/**
 * Insere um cartão recém-criado durante uma sessão em andamento logo no ponto atual da fila.
 */
export function insertCardIntoSession(
  session: FlashcardReviewSessionState,
  cardId: string
): FlashcardReviewSessionState {
  if (!cardId || session.queueIds.includes(cardId)) return session;
  const cursor = Math.min(session.cursor, session.queueIds.length);
  const nextQueueIds = [
    ...session.queueIds.slice(0, cursor),
    cardId,
    ...session.queueIds.slice(cursor),
  ];
  return {
    ...session,
    queueIds: nextQueueIds,
    timeLogged: false,
  };
}

function appendUnique(list: readonly string[], item: string): string[] {
  return list.includes(item) ? [...list] : [...list, item];
}

export function applySessionCardReview(
  session: FlashcardReviewSessionState,
  card: ErrorFlashcard,
  rating: FlashcardRating,
  options: ReviewFlashcardOptions & { elapsedSeconds?: number } = {}
): ApplySessionReviewResult {
  const effectiveRating: FlashcardRating = options.wasGuess ? 'again' : rating;
  const isFirstAttempt = !session.firstAttemptIds.includes(card.id);
  const updatedCard = isFirstAttempt ? reviewErrorFlashcard(card, rating, options) : card;

  const undoEntry: SessionUndoEntry = {
    previousCursor: session.cursor,
    previousQueueIds: [...session.queueIds],
    previousFirstAttemptIds: [...session.firstAttemptIds],
    previousFirstTryCorrectIds: [...session.firstTryCorrectIds],
    previousCompletedIds: [...session.completedIds],
    previousGuessIds: [...session.guessIds],
    previousSameTrapIds: [...session.sameTrapIds],
    previousPromotedToMasteredIds: [...session.promotedToMasteredIds],
    previousNewLeechIds: [...(session.newLeechIds || [])],
    previousAccumulatedSeconds: session.accumulatedSeconds,
    previousCard: card,
    didMutateCard: isFirstAttempt,
  };

  let firstAttemptIds = session.firstAttemptIds;
  let firstTryCorrectIds = session.firstTryCorrectIds;
  let guessIds = session.guessIds;
  let sameTrapIds = session.sameTrapIds;
  let promotedToMasteredIds = session.promotedToMasteredIds;
  let newLeechIds = session.newLeechIds || [];

  if (isFirstAttempt) {
    firstAttemptIds = appendUnique(firstAttemptIds, card.id);
    if (effectiveRating !== 'again') {
      firstTryCorrectIds = appendUnique(firstTryCorrectIds, card.id);
    }
    if (options.wasGuess) {
      guessIds = appendUnique(guessIds, card.id);
    }
    if (
      effectiveRating === 'again' &&
      options.pickedOption &&
      card.markedOption &&
      options.pickedOption === card.markedOption
    ) {
      sameTrapIds = appendUnique(sameTrapIds, card.id);
    }
    if (card.status !== 'mastered' && updatedCard.status === 'mastered') {
      promotedToMasteredIds = appendUnique(promotedToMasteredIds, card.id);
    }
    if (!card.isLeech && Boolean(updatedCard.isLeech)) {
      newLeechIds = appendUnique(newLeechIds, card.id);
    }
  }

  const nextQueueIds =
    effectiveRating === 'again' ? [...session.queueIds, card.id] : [...session.queueIds];
  const completedIds =
    effectiveRating === 'again'
      ? [...session.completedIds]
      : appendUnique(session.completedIds, card.id);

  const rawElapsed = Number(options.elapsedSeconds) || 0;
  const clampedElapsed = Math.max(0, Math.min(MAX_ACTIVE_SECONDS_PER_TURN, Math.round(rawElapsed)));
  const nextCursor = Math.min(session.cursor + 1, nextQueueIds.length);
  const nextUndoStack = [...session.undoStack, undoEntry].slice(-MAX_SESSION_UNDO_STACK);

  const nextSession: FlashcardReviewSessionState = {
    sessionKey: session.sessionKey,
    queueIds: nextQueueIds,
    cursor: nextCursor,
    firstAttemptIds,
    firstTryCorrectIds,
    completedIds,
    guessIds,
    sameTrapIds,
    promotedToMasteredIds,
    newLeechIds,
    accumulatedSeconds: session.accumulatedSeconds + clampedElapsed,
    timeLogged: false,
    undoStack: nextUndoStack,
  };

  return {
    session: nextSession,
    updatedCard,
    didMutateCard: isFirstAttempt,
    isFinished: nextCursor >= nextQueueIds.length,
  };
}

export function undoSessionCardReview(
  session: FlashcardReviewSessionState
): UndoSessionReviewResult | null {
  if (!session.undoStack.length) return null;
  const last = session.undoStack[session.undoStack.length - 1];
  return {
    session: {
      sessionKey: session.sessionKey,
      queueIds: last.previousQueueIds,
      cursor: last.previousCursor,
      firstAttemptIds: last.previousFirstAttemptIds,
      firstTryCorrectIds: last.previousFirstTryCorrectIds,
      completedIds: last.previousCompletedIds,
      guessIds: last.previousGuessIds,
      sameTrapIds: last.previousSameTrapIds,
      promotedToMasteredIds: last.previousPromotedToMasteredIds,
      newLeechIds: last.previousNewLeechIds || [],
      accumulatedSeconds: last.previousAccumulatedSeconds,
      timeLogged: false,
      undoStack: session.undoStack.slice(0, -1),
    },
    previousCard: last.previousCard,
    didMutateCard: last.didMutateCard,
  };
}

export function shuffleRemainingSessionQueue(
  session: FlashcardReviewSessionState,
  randomFn: () => number = Math.random
): FlashcardReviewSessionState {
  if (session.cursor >= session.queueIds.length - 1) return session;
  const donePart = session.queueIds.slice(0, session.cursor);
  const remainingPart = shuffleFlashcards(session.queueIds.slice(session.cursor), randomFn);
  return {
    ...session,
    queueIds: [...donePart, ...remainingPart],
  };
}

export function markSessionTimeLogged(
  session: FlashcardReviewSessionState
): FlashcardReviewSessionState {
  return { ...session, timeLogged: true };
}

export function buildReviewSessionSummary(
  session: FlashcardReviewSessionState,
  cardsById: ReadonlyMap<string, ErrorFlashcard>
): FlashcardSessionSummary {
  const uniqueReviewedCount = session.firstAttemptIds.length;
  const firstTryCorrectCount = session.firstTryCorrectIds.length;
  const retentionPct =
    uniqueReviewedCount > 0 ? Math.round((firstTryCorrectCount / uniqueReviewedCount) * 100) : 0;

  const effectiveTotalSeconds =
    uniqueReviewedCount === 0
      ? 0
      : Math.max(
          60,
          session.accumulatedSeconds > 0
            ? session.accumulatedSeconds
            : uniqueReviewedCount * DEFAULT_FALLBACK_SECONDS_PER_CARD
        );
  const suggestedMinutes =
    uniqueReviewedCount === 0 ? 0 : Math.max(1, Math.round(effectiveTotalSeconds / 60));

  const countsBySubject = new Map<string, number>();
  let totalWithSubject = 0;
  for (const cardId of session.firstAttemptIds) {
    const subjectId = cardsById.get(cardId)?.subjectId;
    if (!subjectId) continue;
    countsBySubject.set(subjectId, (countsBySubject.get(subjectId) || 0) + 1);
    totalWithSubject += 1;
  }

  const totalRateableSeconds = suggestedMinutes * 60;
  const allocations: SessionSubjectAllocation[] = [];
  if (totalWithSubject > 0 && totalRateableSeconds > 0) {
    const ordered = [...countsBySubject.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
    );
    let distributed = 0;
    for (const [subjectId, cardCount] of ordered) {
      const durationSeconds = Math.floor((totalRateableSeconds * cardCount) / totalWithSubject);
      distributed += durationSeconds;
      allocations.push({ subjectId, cardCount, durationSeconds });
    }
    const remainder = totalRateableSeconds - distributed;
    if (remainder > 0 && allocations.length > 0) {
      allocations[0].durationSeconds += remainder;
    }
  }

  return {
    uniqueReviewedCount,
    firstTryCorrectCount,
    retentionPct,
    guessCount: session.guessIds.length,
    sameTrapCount: session.sameTrapIds.length,
    promotedToMasteredCount: session.promotedToMasteredIds.length,
    newLeechesCount: (session.newLeechIds || []).length,
    effectiveTotalSeconds,
    suggestedMinutes,
    subjectAllocations: allocations,
  };
}
