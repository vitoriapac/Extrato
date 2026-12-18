/**
 * Motor analítico "Raio-X do Caderno de Erros" (src/domain/notebook/error-notebook-analytics.ts)
 *
 * Cruza cartões de erro, histórico de revisões, bancas, diplomas normativos e pesos do edital
 * para medir taxa de cura real, reincidência cognitiva e gargalos prioritários.
 * Função 100% pura e determinística, sem dependência de DOM ou storage.
 */

import { daysBetweenCalendarDates } from '../../core/date-utils.js';
import type { ErrorFlashcard } from '../../core/types.js';
import {
  extractNormativeGroup,
  getCardIsLeech,
  getTopicRecurrenceKey,
} from './error-notebook-engine.js';

export interface AnalyticsSubjectInput {
  id: string;
  name: string;
  weight?: number | null;
  topics: Array<{ id: string; name: string }>;
}

export interface ErrorNotebookCureMetrics {
  totalCards: number;
  activeCards: number;
  suspendedCount: number;
  activeLeechCount: number;
  matureCount: number;
  curedCount: number;
  cureRatePct: number | null;
  totalReviewAttempts: number;
  overallReviewAccuracyPct: number | null;
}

export interface SameTrapMetrics {
  evaluatedWrongPicks: number;
  repeatedOriginalMarkCount: number;
  sameTrapRatePct: number | null;
}

export interface CauseHotspot {
  category: string;
  cardCount: number;
  reviewAttempts: number;
  failureCount: number;
  failureRatePct: number | null;
  leechCount: number;
}

export interface BancaHotspot {
  banca: string;
  isExamBanca: boolean;
  cardCount: number;
  pendingOrReviewingCount: number;
  leechCount: number;
  reviewAttempts: number;
  failureCount: number;
  failureRatePct: number | null;
}

export interface NormativeHotspot {
  group: string;
  cardCount: number;
  pendingOrReviewingCount: number;
  leechCount: number;
  reviewAttempts: number;
  failureCount: number;
  failureRatePct: number | null;
}

export interface TopicHotspot {
  subjectId: string;
  subjectName: string;
  topicId: string;
  topicName: string;
  cardCount: number;
  pendingOrReviewingCount: number;
  leechCount: number;
  subjectWeight: number;
  priorityScore: number;
}

export interface ErrorNotebookAnalyticsReport {
  cureMetrics: ErrorNotebookCureMetrics;
  sameTrapMetrics: SameTrapMetrics;
  causeBreakdown: CauseHotspot[];
  bancaHotspots: BancaHotspot[];
  normativeHotspots: NormativeHotspot[];
  topicHotspots: TopicHotspot[];
}

function resolveCardCreatedIso(card: ErrorFlashcard): string {
  const raw = String(card.createdAt || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const err = String(card.errorDate || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(err) ? err : '';
}

function normalizeBancaLabel(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
}

function toRatePct(numerator: number, denominator: number): number | null {
  if (!denominator) return null;
  return Math.round((numerator / denominator) * 100);
}

export function buildErrorNotebookAnalytics({
  cards = [],
  subjects = [],
  todayDate,
  examBanca = null,
}: {
  cards?: readonly ErrorFlashcard[];
  subjects?: readonly AnalyticsSubjectInput[];
  todayDate: string;
  examBanca?: string | null;
}): ErrorNotebookAnalyticsReport {
  const subjectById = new Map(subjects.map(s => [s.id, s]));
  const topicNameByPair = new Map<string, string>();
  for (const subj of subjects) {
    for (const topic of subj.topics || []) {
      topicNameByPair.set(getTopicRecurrenceKey(subj.id, topic.id), topic.name);
    }
  }

  let activeCards = 0;
  let suspendedCount = 0;
  let activeLeechCount = 0;
  let matureCount = 0;
  let curedCount = 0;
  let totalReviewAttempts = 0;
  let totalReviewCorrect = 0;

  let evaluatedWrongPicks = 0;
  let repeatedOriginalMarkCount = 0;

  const causeAcc = new Map<
    string,
    {
      category: string;
      cardCount: number;
      reviewAttempts: number;
      failureCount: number;
      leechCount: number;
    }
  >();
  const bancaAcc = new Map<
    string,
    {
      banca: string;
      cardCount: number;
      pendingOrReviewingCount: number;
      leechCount: number;
      reviewAttempts: number;
      failureCount: number;
    }
  >();
  const normAcc = new Map<
    string,
    {
      group: string;
      cardCount: number;
      pendingOrReviewingCount: number;
      leechCount: number;
      reviewAttempts: number;
      failureCount: number;
    }
  >();
  const topicAcc = new Map<
    string,
    {
      subjectId: string;
      topicId: string;
      cardCount: number;
      pendingOrReviewingCount: number;
      leechCount: number;
    }
  >();

  const normalizedExamBanca = normalizeBancaLabel(examBanca).toLowerCase();

  for (const card of cards) {
    const isSuspended = card.status === 'suspended';
    const isLeech = getCardIsLeech(card);
    const history = Array.isArray(card.reviewHistory) ? card.reviewHistory : [];

    if (isSuspended) {
      suspendedCount += 1;
    } else {
      activeCards += 1;
      if (isLeech) activeLeechCount += 1;

      const createdIso = resolveCardCreatedIso(card);
      const ageDays = createdIso ? daysBetweenCalendarDates(createdIso, todayDate) : null;
      if (ageDays !== null && ageDays >= 14) {
        matureCount += 1;
        if (card.status === 'mastered' && !isLeech) {
          curedCount += 1;
        }
      }
    }

    let cardFailures = 0;
    for (const entry of history) {
      if (!entry) continue;
      totalReviewAttempts += 1;
      if (entry.correct) {
        totalReviewCorrect += 1;
      } else {
        cardFailures += 1;
        if (card.markedOption && entry.pickedOption) {
          evaluatedWrongPicks += 1;
          if (entry.pickedOption === card.markedOption) {
            repeatedOriginalMarkCount += 1;
          }
        }
      }
    }

    const categoryKey = String(card.errorCategory || '').trim() || 'sem_categoria';
    const causeRow = causeAcc.get(categoryKey) || {
      category: categoryKey,
      cardCount: 0,
      reviewAttempts: 0,
      failureCount: 0,
      leechCount: 0,
    };
    causeRow.cardCount += 1;
    causeRow.reviewAttempts += history.length;
    causeRow.failureCount += cardFailures;
    if (!isSuspended && isLeech) causeRow.leechCount += 1;
    causeAcc.set(categoryKey, causeRow);

    const bancaLabel = normalizeBancaLabel(card.banca);
    if (bancaLabel) {
      const bancaKey = bancaLabel.toLowerCase();
      const bancaRow = bancaAcc.get(bancaKey) || {
        banca: bancaLabel,
        cardCount: 0,
        pendingOrReviewingCount: 0,
        leechCount: 0,
        reviewAttempts: 0,
        failureCount: 0,
      };
      bancaRow.cardCount += 1;
      if (!isSuspended && card.status !== 'mastered') bancaRow.pendingOrReviewingCount += 1;
      if (!isSuspended && isLeech) bancaRow.leechCount += 1;
      bancaRow.reviewAttempts += history.length;
      bancaRow.failureCount += cardFailures;
      bancaAcc.set(bancaKey, bancaRow);
    }

    const normGroup = extractNormativeGroup(card.reference);
    if (normGroup) {
      const normRow = normAcc.get(normGroup) || {
        group: normGroup,
        cardCount: 0,
        pendingOrReviewingCount: 0,
        leechCount: 0,
        reviewAttempts: 0,
        failureCount: 0,
      };
      normRow.cardCount += 1;
      if (!isSuspended && card.status !== 'mastered') normRow.pendingOrReviewingCount += 1;
      if (!isSuspended && isLeech) normRow.leechCount += 1;
      normRow.reviewAttempts += history.length;
      normRow.failureCount += cardFailures;
      normAcc.set(normGroup, normRow);
    }

    if (!isSuspended) {
      const pairKey = getTopicRecurrenceKey(card.subjectId, card.topicId);
      const topicRow = topicAcc.get(pairKey) || {
        subjectId: card.subjectId,
        topicId: card.topicId,
        cardCount: 0,
        pendingOrReviewingCount: 0,
        leechCount: 0,
      };
      topicRow.cardCount += 1;
      if (card.status !== 'mastered') topicRow.pendingOrReviewingCount += 1;
      if (isLeech) topicRow.leechCount += 1;
      topicAcc.set(pairKey, topicRow);
    }
  }

  const causeBreakdown: CauseHotspot[] = [...causeAcc.values()]
    .map(row => ({
      ...row,
      failureRatePct: toRatePct(row.failureCount, row.reviewAttempts),
    }))
    .sort(
      (a, b) =>
        (b.failureRatePct ?? -1) - (a.failureRatePct ?? -1) ||
        b.leechCount - a.leechCount ||
        b.cardCount - a.cardCount ||
        a.category.localeCompare(b.category)
    );

  const bancaHotspots: BancaHotspot[] = [...bancaAcc.values()]
    .map(row => ({
      ...row,
      isExamBanca: Boolean(normalizedExamBanca) && row.banca.toLowerCase() === normalizedExamBanca,
      failureRatePct: toRatePct(row.failureCount, row.reviewAttempts),
    }))
    .sort(
      (a, b) =>
        b.leechCount - a.leechCount ||
        (b.failureRatePct ?? -1) - (a.failureRatePct ?? -1) ||
        b.pendingOrReviewingCount - a.pendingOrReviewingCount ||
        b.cardCount - a.cardCount ||
        a.banca.localeCompare(b.banca)
    );

  const normativeHotspots: NormativeHotspot[] = [...normAcc.values()]
    .map(row => ({
      ...row,
      failureRatePct: toRatePct(row.failureCount, row.reviewAttempts),
    }))
    .sort(
      (a, b) =>
        b.leechCount - a.leechCount ||
        b.pendingOrReviewingCount - a.pendingOrReviewingCount ||
        (b.failureRatePct ?? -1) - (a.failureRatePct ?? -1) ||
        b.cardCount - a.cardCount ||
        a.group.localeCompare(b.group)
    );

  const topicHotspots: TopicHotspot[] = [...topicAcc.values()]
    .map(row => {
      const subject = subjectById.get(row.subjectId);
      const rawWeight = Number(subject?.weight);
      const subjectWeight = Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 1;
      const urgency = row.pendingOrReviewingCount + row.leechCount * 2;
      const priorityScore = Number((urgency * subjectWeight).toFixed(2));
      return {
        subjectId: row.subjectId,
        subjectName: subject?.name || 'Disciplina',
        topicId: row.topicId,
        topicName:
          topicNameByPair.get(getTopicRecurrenceKey(row.subjectId, row.topicId)) || 'Tópico',
        cardCount: row.cardCount,
        pendingOrReviewingCount: row.pendingOrReviewingCount,
        leechCount: row.leechCount,
        subjectWeight,
        priorityScore,
      };
    })
    .filter(item => item.pendingOrReviewingCount > 0 || item.leechCount > 0)
    .sort(
      (a, b) =>
        b.priorityScore - a.priorityScore ||
        b.cardCount - a.cardCount ||
        a.topicName.localeCompare(b.topicName)
    )
    .slice(0, 8);

  return {
    cureMetrics: {
      totalCards: cards.length,
      activeCards,
      suspendedCount,
      activeLeechCount,
      matureCount,
      curedCount,
      cureRatePct: toRatePct(curedCount, matureCount),
      totalReviewAttempts,
      overallReviewAccuracyPct: toRatePct(totalReviewCorrect, totalReviewAttempts),
    },
    sameTrapMetrics: {
      evaluatedWrongPicks,
      repeatedOriginalMarkCount,
      sameTrapRatePct: toRatePct(repeatedOriginalMarkCount, evaluatedWrongPicks),
    },
    causeBreakdown,
    bancaHotspots,
    normativeHotspots,
    topicHotspots,
  };
}
