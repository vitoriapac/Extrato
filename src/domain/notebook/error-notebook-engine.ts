import { questionErrorCount } from '../diagnostics/error-categories.js';
import { scheduledReviewDays } from '../review-retention.js';
import { addLocalDays, daysBetweenCalendarDates, formatLocalDate } from '../../core/date-utils.js';
/**
 * Motor do Caderno de Erros Ativo & Flashcards de Bolso (src/domain/notebook/error-notebook-engine.ts)
 *
 * Transforma erros em questões e simulados em flashcards de fixação imediata com:
 * - Enunciado resumido / contexto da questão
 * - Pegadinha da Banca / distrator identificado
 * - Conceito Correto / fundamento da resposta
 * - Treino ativo com alternativas (A–E ou Certo/Errado), recorrência e tags
 *
 * Utiliza algoritmo de repetição espaçada adaptativo para agendamento automático.
 */

import type {
  ErrorFlashcard,
  ErrorFlashcardDifficulty,
  ErrorFlashcardQuestionType,
  ErrorFlashcardReviewEntry,
  ErrorFlashcardStatus,
  FlashcardRating,
  QuestionRecord,
} from '../../core/types.js';

export type ErrorFlashcardSortBy = 'recent' | 'oldest' | 'difficulty' | 'accuracy';

export interface CreateFlashcardInput {
  id?: string;
  topicId: string;
  subjectId: string;
  questionId?: string | null;
  statementSummary: string;
  bancaTrap?: string;
  correctConcept: string;
  errorCategory?: string;
  reference?: string | null;
  banca?: string | null;
  questionType?: ErrorFlashcardQuestionType;
  alternatives?: string[];
  correctOption?: string | null;
  markedOption?: string | null;
  difficulty?: ErrorFlashcardDifficulty;
  tags?: string[];
  errorDate?: string | null;
  imageId?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
  createdAt?: string;
  todayDate?: string;
}

export interface UpdateFlashcardInput {
  topicId?: string;
  subjectId?: string;
  statementSummary?: string;
  bancaTrap?: string | undefined;
  correctConcept?: string;
  errorCategory?: string | undefined;
  reference?: string | null;
  banca?: string | null;
  questionType?: ErrorFlashcardQuestionType;
  alternatives?: string[];
  correctOption?: string | null;
  markedOption?: string | null;
  difficulty?: ErrorFlashcardDifficulty;
  tags?: string[];
  errorDate?: string | null;
  imageId?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
  status?: ErrorFlashcardStatus;
}

export interface ReviewFlashcardOptions {
  todayDate?: string;
  nowISO?: string;
  pickedOption?: string | null;
  wasGuess?: boolean;
  /** Meta de retenção (85, 90 ou 95%); ajusta só a data da próxima revisão. */
  retentionTarget?: number | null;
}

export interface FlashcardDeckStats {
  total: number;
  dueCount: number;
  pendingCount: number;
  reviewingCount: number;
  masteredCount: number;
}

export interface FlashcardFilters {
  subjectId?: string;
  topicId?: string;
  errorCategory?: string;
  banca?: string | 'all';
  status?: ErrorFlashcardStatus | 'all';
  normGroup?: string | 'all';
  tag?: string | 'all';
  difficulty?: ErrorFlashcardDifficulty | 'all';
  onlyRecurring?: boolean;
  excludeMastered?: boolean;
  periodDays?: 7 | 30 | null;
  todayDate?: string;
  sortBy?: ErrorFlashcardSortBy;
  query?: string;
}

export const FINAL_STRETCH_NOTEBOOK_FILTER: Readonly<FlashcardFilters> = Object.freeze({
  difficulty: 'hard',
  excludeMastered: true,
  periodDays: 30,
  sortBy: 'difficulty',
});

export function isFinalStretchNotebookFilter(filters: FlashcardFilters = {}): boolean {
  return (
    filters.difficulty === 'hard' &&
    Boolean(filters.excludeMastered) &&
    filters.periodDays === 30 &&
    !filters.subjectId &&
    !filters.topicId &&
    !filters.errorCategory &&
    (!filters.banca || filters.banca === 'all') &&
    (!filters.status || filters.status === 'all') &&
    (!filters.normGroup || filters.normGroup === 'all') &&
    (!filters.tag || filters.tag === 'all') &&
    !filters.onlyRecurring &&
    !String(filters.query || '').trim()
  );
}

/**
 * Normaliza lista de tags: remove `#` inicial, espaços extras e duplicatas (case-insensitive).
 */
export function normalizeFlashcardTags(tags: unknown): string[] {
  const rawList = Array.isArray(tags) ? tags : typeof tags === 'string' ? tags.split(',') : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawList) {
    const clean = String(raw ?? '')
      .trim()
      .replace(/^#+/, '')
      .slice(0, 60);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 20) break;
  }
  return out;
}

function normalizeAlternatives(
  questionType: ErrorFlashcardQuestionType | undefined,
  alternatives: unknown
): string[] | undefined {
  if (questionType !== 'multiple_choice') return undefined;
  const list = Array.isArray(alternatives) ? alternatives : [];
  return Array.from({ length: 5 }, (_, idx) =>
    String(list[idx] ?? '')
      .trim()
      .slice(0, 2000)
  );
}

function normalizeOptionCode(
  questionType: ErrorFlashcardQuestionType | undefined,
  value: unknown
): string | null {
  const code = String(value ?? '')
    .trim()
    .toUpperCase();
  if (!code || questionType === 'open' || !questionType) return null;
  if (questionType === 'true_false') {
    return code === 'C' || code === 'E' ? code : null;
  }
  return ['A', 'B', 'C', 'D', 'E'].includes(code) ? code : null;
}

/**
 * Adiciona dias a uma data no formato YYYY-MM-DD mantendo consistência de calendário local.
 */
function addDaysToDate(dateStr: string, days: number): string {
  return addLocalDays(dateStr, days) || dateStr;
}

function getTodayString(): string {
  const now = new Date();
  return (
    formatLocalDate(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0)) || ''
  );
}

/**
 * Cria um novo card de erro formatado e pronto para repetição espaçada.
 */
export function createErrorFlashcard(input: CreateFlashcardInput): ErrorFlashcard {
  const today = input.todayDate || getTodayString();
  const now = input.createdAt || new Date().toISOString();
  const questionType: ErrorFlashcardQuestionType = input.questionType || 'open';
  const alternatives = normalizeAlternatives(questionType, input.alternatives);
  const correctOption = normalizeOptionCode(questionType, input.correctOption);
  const markedOption = normalizeOptionCode(questionType, input.markedOption);
  const tags = normalizeFlashcardTags(input.tags);
  const errorDate =
    input.errorDate && /^\d{4}-\d{2}-\d{2}$/.test(input.errorDate) ? input.errorDate : today;

  return {
    id: input.id || 'efc_' + Math.random().toString(36).slice(2, 9),
    topicId: input.topicId,
    subjectId: input.subjectId,
    questionId: input.questionId || null,
    statementSummary: String(input.statementSummary || '').trim(),
    bancaTrap: input.bancaTrap ? String(input.bancaTrap).trim() : undefined,
    correctConcept: String(input.correctConcept || '').trim(),
    errorCategory: input.errorCategory ? String(input.errorCategory).trim() : undefined,
    reference: input.reference ? String(input.reference).trim() : null,
    banca: input.banca ? String(input.banca).trim() : null,
    questionType,
    ...(alternatives ? { alternatives } : {}),
    ...(correctOption !== null ? { correctOption } : {}),
    ...(markedOption !== null ? { markedOption } : {}),
    difficulty: input.difficulty || 'medium',
    tags,
    errorDate,
    reviewHistory: [],
    ...(input.imageId ? { imageId: input.imageId } : {}),
    ...(input.imageWidth != null ? { imageWidth: input.imageWidth } : {}),
    ...(input.imageHeight != null ? { imageHeight: input.imageHeight } : {}),
    status: 'pending',
    reviewCount: 0,
    consecutiveSuccesses: 0,
    intervalDays: 1,
    easeFactor: 2.5,
    nextReviewDate: today,
    createdAt: now,
  };
}

/**
 * Atualiza os campos editáveis de um card sem alterar seu histórico nem agendamento SM-2.
 */
export function updateErrorFlashcard(
  cards: ErrorFlashcard[] = [],
  cardId: string,
  patch: UpdateFlashcardInput
): ErrorFlashcard[] {
  return cards.map(card => {
    if (card.id !== cardId) return card;
    const questionType: ErrorFlashcardQuestionType =
      patch.questionType ?? card.questionType ?? 'open';
    const alternatives =
      questionType === 'multiple_choice'
        ? normalizeAlternatives(questionType, patch.alternatives ?? card.alternatives)
        : undefined;
    const correctOption =
      questionType === 'open'
        ? null
        : normalizeOptionCode(
            questionType,
            patch.correctOption !== undefined ? patch.correctOption : card.correctOption
          );
    const markedOption =
      questionType === 'open'
        ? null
        : normalizeOptionCode(
            questionType,
            patch.markedOption !== undefined ? patch.markedOption : card.markedOption
          );
    const nextTags =
      patch.tags !== undefined ? normalizeFlashcardTags(patch.tags) : card.tags || [];
    const nextImageId = patch.imageId !== undefined ? patch.imageId : (card.imageId ?? null);

    return {
      ...card,
      subjectId: patch.subjectId !== undefined ? patch.subjectId : card.subjectId,
      topicId: patch.topicId !== undefined ? patch.topicId : card.topicId,
      statementSummary:
        patch.statementSummary !== undefined
          ? String(patch.statementSummary || '').trim()
          : card.statementSummary,
      bancaTrap:
        patch.bancaTrap !== undefined
          ? String(patch.bancaTrap || '').trim() || undefined
          : card.bancaTrap,
      correctConcept:
        patch.correctConcept !== undefined
          ? String(patch.correctConcept || '').trim()
          : card.correctConcept,
      errorCategory:
        patch.errorCategory !== undefined
          ? String(patch.errorCategory || '').trim() || undefined
          : card.errorCategory,
      reference:
        patch.reference !== undefined
          ? String(patch.reference || '').trim() || null
          : card.reference,
      banca: patch.banca !== undefined ? String(patch.banca || '').trim() || null : card.banca,
      questionType,
      alternatives,
      correctOption,
      markedOption,
      difficulty: patch.difficulty !== undefined ? patch.difficulty : (card.difficulty ?? 'medium'),
      tags: nextTags,
      errorDate:
        patch.errorDate !== undefined
          ? patch.errorDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.errorDate)
            ? patch.errorDate
            : null
          : card.errorDate,
      imageId: nextImageId,
      imageWidth:
        nextImageId === null
          ? null
          : patch.imageWidth !== undefined
            ? patch.imageWidth
            : (card.imageWidth ?? null),
      imageHeight:
        nextImageId === null
          ? null
          : patch.imageHeight !== undefined
            ? patch.imageHeight
            : (card.imageHeight ?? null),
      status: patch.status !== undefined ? patch.status : card.status,
    };
  });
}

export const MASTERED_LONG_INTERVALS = Object.freeze([30, 60, 120] as const);

function resolveMasteredIntervalDays(card: ErrorFlashcard): number {
  if (card.status !== 'mastered') {
    return MASTERED_LONG_INTERVALS[0];
  }
  const current = Number(card.intervalDays) || 0;
  if (current < MASTERED_LONG_INTERVALS[0]) return MASTERED_LONG_INTERVALS[0];
  if (current < MASTERED_LONG_INTERVALS[1]) return MASTERED_LONG_INTERVALS[1];
  return MASTERED_LONG_INTERVALS[2];
}

export interface DueFlashcardsOptions {
  finalStretchSweep?: boolean;
}

/**
 * Processa a avaliação de um flashcard (Again, Hard, Good, Easy) e calcula o próximo agendamento.
 */
export function reviewErrorFlashcard(
  card: ErrorFlashcard,
  rating: FlashcardRating,
  options: ReviewFlashcardOptions = {}
): ErrorFlashcard {
  const today = options.todayDate || getTodayString();
  const now = options.nowISO || new Date().toISOString();
  const effectiveRating: FlashcardRating = options.wasGuess ? 'again' : rating;

  let intervalDays = 1;
  let easeFactor = card.easeFactor || 2.5;
  let consecutiveSuccesses = card.consecutiveSuccesses || 0;
  let status: ErrorFlashcardStatus = 'reviewing';

  switch (effectiveRating) {
    case 'again':
      intervalDays = 1;
      consecutiveSuccesses = 0;
      easeFactor = Math.max(1.3, easeFactor - 0.2);
      status = 'reviewing';
      break;

    case 'hard':
      intervalDays = Math.max(1, Math.round((card.intervalDays || 1) * 1.2));
      consecutiveSuccesses = consecutiveSuccesses + 1;
      easeFactor = Math.max(1.3, easeFactor - 0.15);
      status = 'reviewing';
      break;

    case 'good':
      if (consecutiveSuccesses === 0) {
        intervalDays = 2;
      } else if (consecutiveSuccesses === 1) {
        intervalDays = 4;
      } else {
        intervalDays = Math.max(1, Math.round((card.intervalDays || 1) * easeFactor));
      }
      consecutiveSuccesses += 1;
      status = consecutiveSuccesses >= 3 ? 'mastered' : 'reviewing';
      if (status === 'mastered') {
        intervalDays = resolveMasteredIntervalDays(card);
      }
      break;

    case 'easy':
      if (consecutiveSuccesses === 0) {
        intervalDays = 4;
      } else {
        intervalDays = Math.max(1, Math.round((card.intervalDays || 1) * (easeFactor + 0.5)));
      }
      consecutiveSuccesses += 1;
      easeFactor = Math.min(3.5, easeFactor + 0.15);
      status = consecutiveSuccesses >= 2 ? 'mastered' : 'reviewing';
      if (status === 'mastered') {
        intervalDays = resolveMasteredIntervalDays(card);
      }
      break;
  }

  const nextReviewDate = addDaysToDate(
    today,
    scheduledReviewDays(intervalDays, options.retentionTarget, Number.MAX_SAFE_INTEGER)
  );
  const historyEntry: ErrorFlashcardReviewEntry = {
    date: today,
    rating: effectiveRating,
    correct: effectiveRating !== 'again',
    ...(options.pickedOption !== undefined ? { pickedOption: options.pickedOption } : {}),
    ...(options.wasGuess ? { wasGuess: true } : {}),
  };

  return {
    ...card,
    status,
    reviewCount: (card.reviewCount || 0) + 1,
    consecutiveSuccesses,
    intervalDays,
    easeFactor: Number(easeFactor.toFixed(2)),
    lastReviewedAt: now,
    nextReviewDate,
    reviewHistory: [...(card.reviewHistory || []), historyEntry],
  };
}

/**
 * Retorna os flashcards prontos para revisão na data estipulada (vencidos ou pendentes).
 * Cartões dominados retornam quando atingem seu intervalo longo (30/60/120 dias), ou
 * imediatamente durante a varredura de Reta Final (exceto os já revisados hoje).
 */
export function getDueFlashcards(
  cards: ErrorFlashcard[] = [],
  todayDate = getTodayString(),
  options: DueFlashcardsOptions = {}
): ErrorFlashcard[] {
  return cards.filter(card => {
    if (card.status === 'pending') return true;
    if (!card.nextReviewDate || card.nextReviewDate <= todayDate) return true;
    if (options.finalStretchSweep) {
      const reviewedToday = card.lastReviewedAt && card.lastReviewedAt.slice(0, 10) === todayDate;
      return !reviewedToday;
    }
    return false;
  });
}

/**
 * Calcula o sumário estatístico do deck de flashcards.
 */
export function calculateFlashcardDeckStats(
  cards: ErrorFlashcard[] = [],
  todayDate = getTodayString(),
  options: DueFlashcardsOptions = {}
): FlashcardDeckStats {
  const dueCards = getDueFlashcards(cards, todayDate, options);
  let pendingCount = 0;
  let reviewingCount = 0;
  let masteredCount = 0;

  for (const card of cards) {
    if (card.status === 'mastered') masteredCount++;
    else if (card.status === 'pending') pendingCount++;
    else reviewingCount++;
  }

  return {
    total: cards.length,
    dueCount: dueCards.length,
    pendingCount,
    reviewingCount,
    masteredCount,
  };
}

export interface NormativeGroupSummary {
  group: string;
  total: number;
  pendingOrReviewing: number;
}

/**
 * Extrai o diploma normativo ou súmula de uma referência (ex.: "CF art. 37" -> "CF",
 * "Súmula 473 STF" -> "Súmula STF", "Lei 14.133/21" -> "Lei 14.133/21").
 * Referências não reconhecidas vão para "Outras"; ausentes retornam null.
 */
export function extractNormativeGroup(reference?: string | null): string | null {
  const raw = String(reference ?? '').trim();
  if (!raw) return null;

  const sumulaMatch = raw.match(/\bS[uú]mula(?:\s+Vinculante)?\b.*?\b(STF|STJ|TST|TSE)\b/i);
  if (sumulaMatch) return `Súmula ${sumulaMatch[1].toUpperCase()}`;
  if (/\bS[uú]mula\b/i.test(raw)) return 'Súmula';

  const leiMatch = raw.match(
    /\bLei(?:\s+(?:Complementar|Delegada|n[º°.]*))?\s*([\d.]+(?:\/\d{2,4})?)/i
  );
  if (leiMatch) return `Lei ${leiMatch[1]}`;
  if (/\bLei\b/i.test(raw)) return 'Lei';

  const decretoMatch = raw.match(/\bDecreto(?:\s+n[º°.]*)?\s*([\d.]+(?:\/\d{2,4})?)/i);
  if (decretoMatch) return `Decreto ${decretoMatch[1]}`;
  if (/\bDecreto\b/i.test(raw)) return 'Decreto';

  if (/\b(CF|Constitui[çc][ãa]o\s+Federal|CRFB)\b/i.test(raw)) return 'CF';

  const codeMatch = raw.match(/\b(CPC|CPP|CTN|CLT|CDC|ECA|CP|CC)\b/);
  if (codeMatch) return codeMatch[1];

  return 'Outras';
}

/** Agrupa flashcards que possuem referência normativa por diploma/súmula. */
export function groupFlashcardsByNorm(cards: ErrorFlashcard[] = []): NormativeGroupSummary[] {
  const map = new Map<string, NormativeGroupSummary>();
  for (const card of cards) {
    const group = extractNormativeGroup(card.reference);
    if (!group) continue;
    const entry = map.get(group) || { group, total: 0, pendingOrReviewing: 0 };
    entry.total += 1;
    if (card.status !== 'mastered') {
      entry.pendingOrReviewing += 1;
    }
    map.set(group, entry);
  }
  return [...map.values()].sort(
    (a, b) =>
      b.pendingOrReviewing - a.pendingOrReviewing ||
      b.total - a.total ||
      a.group.localeCompare(b.group)
  );
}

/** Retorna a chave normalizada de recorrência (disciplina + tópico). */
export function getTopicRecurrenceKey(subjectId: string, topicId: string): string {
  return `${subjectId}|${topicId || ''}`;
}

/** Mapa de contagem de erros cadastrados por par (disciplina, tópico). */
export function getTopicRecurrenceMap(cards: ErrorFlashcard[] = []): Map<string, number> {
  const counts = new Map<string, number>();
  for (const card of cards) {
    const key = getTopicRecurrenceKey(card.subjectId, card.topicId);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

/** Quantidade de erros no mesmo tópico para o cartão informado. */
export function getCardRecurrenceCount(
  card: Pick<ErrorFlashcard, 'subjectId' | 'topicId'>,
  recurrenceMap: Map<string, number>
): number {
  return recurrenceMap.get(getTopicRecurrenceKey(card.subjectId, card.topicId)) || 0;
}

/** Lista todas as tags únicas dos flashcards, ordenadas alfabeticamente (pt-BR). */
export function getAllFlashcardTags(cards: ErrorFlashcard[] = []): string[] {
  const unique = new Map<string, string>();
  for (const card of cards) {
    for (const tag of card.tags || []) {
      const clean = String(tag || '').trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!unique.has(lower)) unique.set(lower, clean);
    }
  }
  return [...unique.values()].sort((a, b) => a.localeCompare(b, 'pt'));
}

/** Taxa de acerto registrada em `reviewHistory` (0..1) ou `null` quando não há revisões. */
export function getFlashcardAccuracyRate(card: ErrorFlashcard): number | null {
  const history = Array.isArray(card.reviewHistory) ? card.reviewHistory : [];
  if (!history.length) return null;
  const correctCount = history.filter(entry => entry.correct).length;
  return correctCount / history.length;
}

/** Embaralhamento puro Fisher-Yates (aceita gerador injetável para testes determinísticos). */
export function shuffleFlashcards<T>(
  cards: readonly T[],
  randomFn: () => number = Math.random
): T[] {
  const list = [...cards];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function getFlashcardReferenceDate(card: ErrorFlashcard): string {
  if (card.errorDate && /^\d{4}-\d{2}-\d{2}$/.test(card.errorDate)) return card.errorDate;
  const raw = String(card.createdAt || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
}

const DIFFICULTY_RANK: Record<ErrorFlashcardDifficulty, number> = {
  hard: 3,
  medium: 2,
  easy: 1,
};

/**
 * Aplica filtros e ordenação ao conjunto de flashcards.
 */
export function filterFlashcards(
  cards: ErrorFlashcard[] = [],
  filters: FlashcardFilters = {}
): ErrorFlashcard[] {
  const recurrenceMap = filters.onlyRecurring ? getTopicRecurrenceMap(cards) : null;
  const today = filters.todayDate || getTodayString();
  const tagFilter = filters.tag && filters.tag !== 'all' ? filters.tag.toLowerCase() : null;

  const matched = cards.filter(card => {
    if (filters.subjectId && card.subjectId !== filters.subjectId) return false;
    if (filters.topicId && card.topicId !== filters.topicId) return false;
    if (filters.errorCategory && card.errorCategory !== filters.errorCategory) return false;
    if (filters.banca && filters.banca !== 'all') {
      const cardBanca = String(card.banca || '')
        .trim()
        .toLowerCase();
      if (cardBanca !== filters.banca.trim().toLowerCase()) return false;
    }
    if (filters.status && filters.status !== 'all' && card.status !== filters.status) return false;
    if (filters.excludeMastered && card.status === 'mastered') return false;
    if (filters.normGroup && filters.normGroup !== 'all') {
      if (extractNormativeGroup(card.reference) !== filters.normGroup) return false;
    }
    if (tagFilter) {
      const hasTag = (card.tags || []).some(tag => tag.toLowerCase() === tagFilter);
      if (!hasTag) return false;
    }
    if (filters.difficulty && filters.difficulty !== 'all') {
      if ((card.difficulty || 'medium') !== filters.difficulty) return false;
    }
    if (recurrenceMap && getCardRecurrenceCount(card, recurrenceMap) <= 1) return false;
    if (filters.periodDays) {
      const refDate = getFlashcardReferenceDate(card);
      const diff = refDate ? daysBetweenCalendarDates(refDate, today) : null;
      if (diff === null || diff < 0 || diff > filters.periodDays) return false;
    }

    if (filters.query && filters.query.trim()) {
      const q = filters.query.toLowerCase().trim();
      const matchStatement = card.statementSummary.toLowerCase().includes(q);
      const matchTrap = card.bancaTrap ? card.bancaTrap.toLowerCase().includes(q) : false;
      const matchConcept = card.correctConcept.toLowerCase().includes(q);
      const matchRef = card.reference ? card.reference.toLowerCase().includes(q) : false;
      const matchTags = (card.tags || []).some(tag => tag.toLowerCase().includes(q));
      const matchAlts = (card.alternatives || []).some(alt => alt.toLowerCase().includes(q));
      if (!matchStatement && !matchTrap && !matchConcept && !matchRef && !matchTags && !matchAlts) {
        return false;
      }
    }

    return true;
  });

  if (!filters.sortBy) return matched;

  const sorted = [...matched];
  if (filters.sortBy === 'recent') {
    sorted.sort(
      (a, b) =>
        getFlashcardReferenceDate(b).localeCompare(getFlashcardReferenceDate(a)) ||
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  } else if (filters.sortBy === 'oldest') {
    sorted.sort(
      (a, b) =>
        getFlashcardReferenceDate(a).localeCompare(getFlashcardReferenceDate(b)) ||
        String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
    );
  } else if (filters.sortBy === 'difficulty') {
    sorted.sort(
      (a, b) =>
        DIFFICULTY_RANK[b.difficulty || 'medium'] - DIFFICULTY_RANK[a.difficulty || 'medium'] ||
        getFlashcardReferenceDate(b).localeCompare(getFlashcardReferenceDate(a))
    );
  } else if (filters.sortBy === 'accuracy') {
    sorted.sort((a, b) => {
      const ra = getFlashcardAccuracyRate(a);
      const rb = getFlashcardAccuracyRate(b);
      return (
        (ra === null ? -1 : ra) - (rb === null ? -1 : rb) ||
        getFlashcardReferenceDate(b).localeCompare(getFlashcardReferenceDate(a))
      );
    });
  }
  return sorted;
}

/**
 * Registro de questões com erros que ainda não originou nenhum flashcard.
 * O registro de questões é um agregado (resolvidas/acertos), sem enunciado nem conceito: por isso
 * o app apenas SUGERE o card e pré-preenche o contexto; o conteúdo é sempre escrito pelo estudante.
 */
export interface FlashcardDraft {
  questionId: string;
  subjectId: string;
  topicId: string | null;
  date: string;
  errorCount: number;
  errorCategory?: string;
}

function dominantErrorCategory(question: QuestionRecord): string | undefined {
  let best: string | undefined;
  let bestCount = 0;
  for (const [key, value] of Object.entries(question.errorBreakdown || {})) {
    const count = Number(value);
    if (Number.isFinite(count) && count > bestCount) {
      best = key;
      bestCount = count;
    }
  }
  return best || question.errorCategory || undefined;
}

/**
 * Lista, do mais recente para o mais antigo, os registros de questões com erro (resolvidas maior
 * que acertos) sem nenhum flashcard vinculado. Função pura: não altera as entradas.
 */
export function findQuestionsAwaitingFlashcard(
  questions: QuestionRecord[] = [],
  cards: ErrorFlashcard[] = []
): FlashcardDraft[] {
  const linked = new Set(cards.map(card => card.questionId).filter(Boolean));
  return questions
    .filter(question => {
      const resolved = Number(question.resolved);
      const correct = Number(question.correct);
      return (
        Number.isFinite(resolved) &&
        Number.isFinite(correct) &&
        resolved > correct &&
        !linked.has(question.id)
      );
    })
    .map(question => ({
      questionId: question.id,
      subjectId: question.subjectId,
      topicId: question.topicId ?? null,
      date: question.date,
      errorCount: questionErrorCount(question),
      errorCategory: dominantErrorCategory(question),
    }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function flashcardKey(card: {
  questionId?: string | null;
  subjectId: string;
  topicId: string;
  statementSummary: string;
}): string {
  const statement = String(card.statementSummary || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  return [card.questionId || '', card.subjectId, card.topicId, statement].join('|');
}

export interface AddFlashcardResult {
  cards: ErrorFlashcard[];
  card: ErrorFlashcard;
  created: boolean;
}

/**
 * Inclui um flashcard de forma idempotente, sem alterar a lista recebida. O mesmo enunciado para
 * o mesmo contexto (registro de questões, disciplina e tópico) ou o mesmo identificador não gera
 * um segundo cartão, o que também protege contra duplo clique ao salvar.
 */
export function addErrorFlashcard(
  cards: ErrorFlashcard[] = [],
  input: CreateFlashcardInput
): AddFlashcardResult {
  const candidate = createErrorFlashcard(input);
  const key = flashcardKey(candidate);
  const existing = cards.find(card => card.id === candidate.id || flashcardKey(card) === key);
  if (existing) return { cards, card: existing, created: false };
  return { cards: [candidate, ...cards], card: candidate, created: true };
}

export interface WarmupSelectionOptions {
  subjectId?: string;
  banca?: string;
  errorCategory?: string;
  limit?: number;
}

/**
 * Seleciona cartões para sessão livre de "Aquecimento Pré-Prova" por disciplina, banca ou
 * categoria de erro, ordenando pelos de menor facilidade e mais recentes.
 * Função pura: não altera `intervalDays`, `easeFactor` ou `nextReviewDate` (SM-2 intacto).
 */
export function selectWarmupFlashcards(
  cards: ErrorFlashcard[] = [],
  options: WarmupSelectionOptions = {}
): ErrorFlashcard[] {
  const { subjectId, banca, errorCategory, limit = 20 } = options;
  const bancaNorm = banca ? String(banca).trim().toLowerCase() : '';
  const maxItems = Math.max(1, Math.min(100, Math.floor(Number(limit) || 20)));

  return cards
    .filter(card => {
      if (subjectId && subjectId !== 'all' && card.subjectId !== subjectId) return false;
      if (errorCategory && errorCategory !== 'all' && card.errorCategory !== errorCategory) {
        return false;
      }
      if (bancaNorm && bancaNorm !== 'all') {
        const cardBanca = String(card.banca || '')
          .trim()
          .toLowerCase();
        if (!cardBanca || !cardBanca.includes(bancaNorm)) return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      const easeDiff = (Number(a.easeFactor) || 2.5) - (Number(b.easeFactor) || 2.5);
      if (Math.abs(easeDiff) > 0.01) return easeDiff;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    })
    .slice(0, maxItems);
}
