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
  ImageOcclusionMask,
  QuestionRecord,
} from '../../core/types.js';

export type ErrorFlashcardSortBy = 'recent' | 'oldest' | 'difficulty' | 'accuracy';

export const LEARNING_GOOD_INTERVALS = Object.freeze([2, 5, 12] as const);
export const LEECH_LAPSE_THRESHOLD = 4;

export interface CreateFlashcardInput {
  id?: string;
  topicId: string;
  subjectId: string;
  questionId?: string | null;
  simulationId?: string | null;
  statementSummary: string;
  clozeText?: string | null;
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
  imageMasks?: ImageOcclusionMask[];
  createdAt?: string;
  todayDate?: string;
}

export interface UpdateFlashcardInput {
  topicId?: string;
  subjectId?: string;
  statementSummary?: string;
  clozeText?: string | null;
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
  imageMasks?: ImageOcclusionMask[];
  lapseCount?: number;
  isLeech?: boolean;
  suspendedAt?: string | null;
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
  suspendedCount: number;
  leechCount: number;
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
  onlyLeeches?: boolean;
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
    !filters.onlyLeeches &&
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
  if (!code || questionType === 'open' || questionType === 'cloze' || !questionType) return null;
  if (questionType === 'true_false') {
    return code === 'C' || code === 'E' ? code : null;
  }
  return ['A', 'B', 'C', 'D', 'E'].includes(code) ? code : null;
}

/** Normaliza máscaras de oclusão em coordenadas percentuais (0..100%) com teto seguro de 12 itens. */
export function normalizeImageMasks(
  masks: readonly ImageOcclusionMask[] | null | undefined
): ImageOcclusionMask[] | undefined {
  if (!Array.isArray(masks)) return undefined;
  const out: ImageOcclusionMask[] = [];
  for (const raw of masks) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 48);
    if (!id) continue;
    const xPct = Math.max(0, Math.min(99, Number(raw.xPct) || 0));
    const yPct = Math.max(0, Math.min(99, Number(raw.yPct) || 0));
    const wPct = Math.max(0, Math.min(100 - xPct, Number(raw.wPct) || 0));
    const hPct = Math.max(0, Math.min(100 - yPct, Number(raw.hPct) || 0));
    if (wPct <= 0.5 || hPct <= 0.5) continue;
    const label = raw.label ? String(raw.label).trim().slice(0, 80) : undefined;
    out.push({
      id,
      xPct: Number(xPct.toFixed(2)),
      yPct: Number(yPct.toFixed(2)),
      wPct: Number(wPct.toFixed(2)),
      hPct: Number(hPct.toFixed(2)),
      ...(label ? { label } : {}),
    });
    if (out.length >= 12) break;
  }
  return out;
}

/** Retorna verdadeiro quando o cartão atingiu o limiar de gargalo recorrente (leech). */
export function getCardIsLeech(card: Pick<ErrorFlashcard, 'isLeech' | 'lapseCount'>): boolean {
  return Boolean(card.isLeech) || (Number(card.lapseCount) || 0) >= LEECH_LAPSE_THRESHOLD;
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
  const rawStatement = String(input.statementSummary || '').trim();
  const clozeText =
    questionType === 'cloze' ? String(input.clozeText || rawStatement).trim() || null : null;
  const statementSummary = rawStatement || (clozeText ?? '');
  const alternatives = normalizeAlternatives(questionType, input.alternatives);
  const correctOption = normalizeOptionCode(questionType, input.correctOption);
  const markedOption = normalizeOptionCode(questionType, input.markedOption);
  const tags = normalizeFlashcardTags(input.tags);
  const imageMasks = input.imageId ? normalizeImageMasks(input.imageMasks) : undefined;
  const errorDate =
    input.errorDate && /^\d{4}-\d{2}-\d{2}$/.test(input.errorDate) ? input.errorDate : today;

  return {
    id: input.id || 'efc_' + Math.random().toString(36).slice(2, 9),
    topicId: input.topicId,
    subjectId: input.subjectId,
    questionId: input.questionId || null,
    ...(input.simulationId ? { simulationId: input.simulationId } : {}),
    statementSummary,
    ...(clozeText ? { clozeText } : {}),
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
    ...(imageMasks && imageMasks.length > 0 ? { imageMasks } : {}),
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
    const nextStatement =
      patch.statementSummary !== undefined
        ? String(patch.statementSummary || '').trim()
        : card.statementSummary;
    const nextClozeText =
      questionType === 'cloze'
        ? String(
            patch.clozeText !== undefined
              ? patch.clozeText || nextStatement
              : card.clozeText || nextStatement
          ).trim() || null
        : null;
    const alternatives =
      questionType === 'multiple_choice'
        ? normalizeAlternatives(questionType, patch.alternatives ?? card.alternatives)
        : undefined;
    const correctOption =
      questionType === 'open' || questionType === 'cloze'
        ? null
        : normalizeOptionCode(
            questionType,
            patch.correctOption !== undefined ? patch.correctOption : card.correctOption
          );
    const markedOption =
      questionType === 'open' || questionType === 'cloze'
        ? null
        : normalizeOptionCode(
            questionType,
            patch.markedOption !== undefined ? patch.markedOption : card.markedOption
          );
    const nextTags =
      patch.tags !== undefined ? normalizeFlashcardTags(patch.tags) : card.tags || [];
    const nextImageId = patch.imageId !== undefined ? patch.imageId : (card.imageId ?? null);
    const nextImageMasks =
      nextImageId === null
        ? undefined
        : patch.imageMasks !== undefined
          ? normalizeImageMasks(patch.imageMasks)
          : card.imageMasks;

    return {
      ...card,
      subjectId: patch.subjectId !== undefined ? patch.subjectId : card.subjectId,
      topicId: patch.topicId !== undefined ? patch.topicId : card.topicId,
      statementSummary: nextStatement || (nextClozeText ?? ''),
      clozeText: nextClozeText,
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
      imageMasks: nextImageMasks,
      ...(nextImageId !== card.imageId ? { imageCloudPath: null, imageSha256: null } : {}),
      ...(patch.lapseCount !== undefined ? { lapseCount: patch.lapseCount } : {}),
      ...(patch.isLeech !== undefined ? { isLeech: patch.isLeech } : {}),
      ...(patch.suspendedAt !== undefined ? { suspendedAt: patch.suspendedAt } : {}),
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
        intervalDays = LEARNING_GOOD_INTERVALS[0];
      } else if (consecutiveSuccesses === 1) {
        intervalDays = LEARNING_GOOD_INTERVALS[1];
      } else if (consecutiveSuccesses === 2) {
        intervalDays = LEARNING_GOOD_INTERVALS[2];
      } else {
        intervalDays = Math.max(1, Math.round((card.intervalDays || 12) * easeFactor));
      }
      consecutiveSuccesses += 1;
      status = card.status === 'mastered' || consecutiveSuccesses >= 4 ? 'mastered' : 'reviewing';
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
      status = card.status === 'mastered' || consecutiveSuccesses >= 2 ? 'mastered' : 'reviewing';
      if (status === 'mastered') {
        intervalDays = resolveMasteredIntervalDays(card);
      }
      break;
  }

  const prevLapses = Math.max(0, Math.floor(Number(card.lapseCount) || 0));
  const nextLapses =
    effectiveRating === 'again' && (card.reviewCount || 0) >= 1 ? prevLapses + 1 : prevLapses;
  const nextIsLeech = Boolean(card.isLeech) || nextLapses >= LEECH_LAPSE_THRESHOLD;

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
    lapseCount: nextLapses,
    isLeech: nextIsLeech,
    suspendedAt: null,
    reviewHistory: [...(card.reviewHistory || []), historyEntry],
  };
}

/** Suspende um cartão sem apagar seu histórico (sai das filas diária e de aquecimento). */
export function suspendErrorFlashcard(
  cards: ErrorFlashcard[] = [],
  cardId: string,
  todayDate = getTodayString()
): ErrorFlashcard[] {
  return cards.map(card => {
    if (card.id !== cardId || card.status === 'suspended') return card;
    return {
      ...card,
      status: 'suspended',
      suspendedAt: todayDate,
    };
  });
}

/** Reativa um cartão suspenso colocando-o de volta em fixação a partir da data informada. */
export function resumeErrorFlashcard(
  cards: ErrorFlashcard[] = [],
  cardId: string,
  todayDate = getTodayString()
): ErrorFlashcard[] {
  return cards.map(card => {
    if (card.id !== cardId || card.status !== 'suspended') return card;
    const restoredStatus: ErrorFlashcardStatus =
      (card.reviewCount || 0) === 0
        ? 'pending'
        : (card.consecutiveSuccesses || 0) >= 4
          ? 'mastered'
          : 'reviewing';
    return {
      ...card,
      status: restoredStatus,
      suspendedAt: null,
      nextReviewDate:
        !card.nextReviewDate || card.nextReviewDate < todayDate ? todayDate : card.nextReviewDate,
    };
  });
}

/**
 * Retorna os flashcards prontos para revisão na data estipulada (vencidos ou pendentes).
 * Cartões suspensos ficam fora da fila; dominados retornam no intervalo longo (30/60/120 dias)
 * ou na varredura de Reta Final (exceto os já revisados hoje).
 */
export function getDueFlashcards(
  cards: ErrorFlashcard[] = [],
  todayDate = getTodayString(),
  options: DueFlashcardsOptions = {}
): ErrorFlashcard[] {
  return cards.filter(card => {
    if (card.status === 'suspended') return false;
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
  let suspendedCount = 0;
  let leechCount = 0;

  for (const card of cards) {
    if (card.status === 'suspended') suspendedCount++;
    else if (card.status === 'mastered') masteredCount++;
    else if (card.status === 'pending') pendingCount++;
    else reviewingCount++;

    if (card.status !== 'suspended' && getCardIsLeech(card)) {
      leechCount++;
    }
  }

  return {
    total: cards.length,
    dueCount: dueCards.length,
    pendingCount,
    reviewingCount,
    masteredCount,
    suspendedCount,
    leechCount,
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
    if (card.status !== 'mastered' && card.status !== 'suspended') {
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
    if (filters.excludeMastered && (card.status === 'mastered' || card.status === 'suspended'))
      return false;
    if (filters.onlyLeeches && !getCardIsLeech(card)) return false;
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
      const matchCloze = card.clozeText ? card.clozeText.toLowerCase().includes(q) : false;
      const matchTrap = card.bancaTrap ? card.bancaTrap.toLowerCase().includes(q) : false;
      const matchConcept = card.correctConcept.toLowerCase().includes(q);
      const matchRef = card.reference ? card.reference.toLowerCase().includes(q) : false;
      const matchTags = (card.tags || []).some(tag => tag.toLowerCase().includes(q));
      const matchAlts = (card.alternatives || []).some(alt => alt.toLowerCase().includes(q));
      if (
        !matchStatement &&
        !matchCloze &&
        !matchTrap &&
        !matchConcept &&
        !matchRef &&
        !matchTags &&
        !matchAlts
      ) {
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
  draftKey?: string;
  sourceType?: 'question' | 'simulation';
  questionId: string | null;
  simulationId?: string | null;
  simulationName?: string | null;
  subjectId: string;
  topicId: string | null;
  date: string;
  errorCount: number;
  linkedCount?: number;
  remainingCount?: number;
  errorCategory?: string;
  banca?: string | null;
}

export interface FindAwaitingDraftsOptions {
  dismissedDraftIds?: readonly string[];
  includePartial?: boolean;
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
 * Lista, do mais recente para o mais antigo, os registros de questões com erro sem flashcard
 * completo vinculado. Por padrão (`includePartial = false`), oculta registros com ao menos 1 card;
 * com `includePartial = true`, mantém visível enquanto `linkedCount < errorCount`.
 */
export function findQuestionsAwaitingFlashcard(
  questions: QuestionRecord[] = [],
  cards: ErrorFlashcard[] = [],
  options: FindAwaitingDraftsOptions = {}
): FlashcardDraft[] {
  const linkedCounts = new Map<string, number>();
  for (const card of cards) {
    if (card.questionId) {
      linkedCounts.set(card.questionId, (linkedCounts.get(card.questionId) || 0) + 1);
    }
  }
  const dismissed = new Set(options.dismissedDraftIds || []);
  const includePartial = Boolean(options.includePartial);

  return questions
    .filter(question => {
      const resolved = Number(question.resolved);
      const correct = Number(question.correct);
      if (!Number.isFinite(resolved) || !Number.isFinite(correct) || resolved <= correct) {
        return false;
      }
      const errorCount = questionErrorCount(question);
      if (errorCount <= 0) return false;
      const linkedCount = linkedCounts.get(question.id) || 0;
      const draftKey = `q:${question.id}`;
      if (dismissed.has(draftKey) || dismissed.has(question.id)) return false;
      return includePartial ? linkedCount < errorCount : linkedCount === 0;
    })
    .map(question => {
      const errorCount = questionErrorCount(question);
      const linkedCount = linkedCounts.get(question.id) || 0;
      return {
        draftKey: `q:${question.id}`,
        sourceType: 'question' as const,
        questionId: question.id,
        simulationId: null,
        subjectId: question.subjectId,
        topicId: question.topicId ?? null,
        date: question.date,
        errorCount,
        linkedCount,
        remainingCount: Math.max(0, errorCount - linkedCount),
        errorCategory: dominantErrorCategory(question),
        banca: question.banca ?? null,
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export interface SimulationDraftInput {
  id: string;
  nome?: string;
  date?: string;
  unsaved?: boolean;
  breakdown?: Array<{
    id?: string;
    subjectId?: string | null;
    disciplinaId?: string | null;
    correct?: number;
    total?: number;
    wrong?: number | null;
  }>;
}

/**
 * Sugere rascunhos de flashcards a partir das disciplinas com erro nos simulados salvos.
 */
export function findSimulationErrorsAwaitingFlashcard(
  simulations: SimulationDraftInput[] = [],
  cards: ErrorFlashcard[] = [],
  options: { dismissedDraftIds?: readonly string[]; defaultBanca?: string | null } = {}
): FlashcardDraft[] {
  const linkedCounts = new Map<string, number>();
  for (const card of cards) {
    if (card.simulationId && card.subjectId) {
      const key = `${card.simulationId}|${card.subjectId}`;
      linkedCounts.set(key, (linkedCounts.get(key) || 0) + 1);
    }
  }
  const dismissed = new Set(options.dismissedDraftIds || []);
  const drafts: FlashcardDraft[] = [];

  for (const sim of simulations) {
    if (!sim || sim.unsaved || !Array.isArray(sim.breakdown)) continue;
    for (const item of sim.breakdown) {
      const subjectId = item?.subjectId || item?.disciplinaId || null;
      if (!subjectId) continue;
      const total = Math.max(0, Number(item.total) || 0);
      const correct = Math.max(0, Number(item.correct) || 0);
      const errorCount =
        item.wrong != null
          ? Math.max(0, Math.floor(Number(item.wrong) || 0))
          : Math.max(0, total - correct);
      if (errorCount <= 0) continue;

      const draftKey = `sim:${sim.id}:${subjectId}`;
      if (dismissed.has(draftKey)) continue;
      const linkedCount = linkedCounts.get(`${sim.id}|${subjectId}`) || 0;
      const remainingCount = Math.max(0, errorCount - linkedCount);
      if (remainingCount <= 0) continue;

      drafts.push({
        draftKey,
        sourceType: 'simulation',
        questionId: null,
        simulationId: sim.id,
        simulationName: sim.nome || 'Simulado',
        subjectId,
        topicId: null,
        date: sim.date || '',
        errorCount,
        linkedCount,
        remainingCount,
        banca: options.defaultBanca ?? null,
      });
    }
  }

  return drafts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function findAllAwaitingFlashcardDrafts({
  questions = [],
  simulations = [],
  cards = [],
  dismissedDraftIds = [],
  defaultBanca = null,
}: {
  questions?: QuestionRecord[];
  simulations?: SimulationDraftInput[];
  cards?: ErrorFlashcard[];
  dismissedDraftIds?: readonly string[];
  defaultBanca?: string | null;
}): FlashcardDraft[] {
  const questionDrafts = findQuestionsAwaitingFlashcard(questions, cards, {
    dismissedDraftIds,
    includePartial: true,
  });
  const simulationDrafts = findSimulationErrorsAwaitingFlashcard(simulations, cards, {
    dismissedDraftIds,
    defaultBanca,
  });
  return [...questionDrafts, ...simulationDrafts].sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : 0
  );
}

function flashcardKey(card: {
  questionId?: string | null;
  simulationId?: string | null;
  subjectId: string;
  topicId: string;
  statementSummary: string;
}): string {
  const statement = String(card.statementSummary || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  return [card.questionId || card.simulationId || '', card.subjectId, card.topicId, statement].join(
    '|'
  );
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
      if (card.status === 'suspended') return false;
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
