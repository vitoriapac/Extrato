import { addLocalDays } from '../../core/date-utils.js';

export type QuestionLogPeriod = 'all' | '30d' | '90d' | '180d';

export interface QuestionLogFilters {
  period: QuestionLogPeriod;
  subjectId: string;
  banca: string;
}

export const DEFAULT_QUESTION_LOG_FILTERS: Readonly<QuestionLogFilters> = Object.freeze({
  period: 'all',
  subjectId: '',
  banca: '',
});

const PERIOD_DAYS: Record<Exclude<QuestionLogPeriod, 'all'>, number> = {
  '30d': 30,
  '90d': 90,
  '180d': 180,
};

/**
 * Filtra lotes de questões por período civil local, disciplina e banca mantendo o estado imutável.
 */
export function filterQuestionLog<
  T extends {
    date?: string;
    subjectId?: string | null;
    subjectRef?: string | null;
    banca?: string | null;
  },
>(items: T[] = [], filters: QuestionLogFilters = DEFAULT_QUESTION_LOG_FILTERS, today = ''): T[] {
  const period = filters.period || 'all';
  const subjectId = filters.subjectId || '';
  const banca = filters.banca || '';
  const cutoff = period !== 'all' && today ? addLocalDays(today, 1 - PERIOD_DAYS[period]) : null;

  return items.filter(item => {
    if (cutoff && item.date) {
      if (item.date < cutoff || (today && item.date > today)) return false;
    } else if (cutoff && !item.date) {
      return false;
    }
    if (subjectId) {
      const itemSubject = item.subjectId ?? item.subjectRef ?? '';
      if (itemSubject !== subjectId) return false;
    }
    if (banca) {
      const normalized = String(item.banca || '').trim();
      if (normalized !== banca) return false;
    }
    return true;
  });
}

/** Lista ordenada de bancas distintas presentes no histórico para filtro. */
export function collectQuestionLogBancas(items: Array<{ banca?: string | null }> = []): string[] {
  const set = new Set<string>();
  for (const item of items) {
    const label = String(item?.banca || '').trim();
    if (label) set.add(label);
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
