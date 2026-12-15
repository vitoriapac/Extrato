import type { CalendarItem } from '../../core/types.js';
import { isCalendarItemOverdue, type UnifiedCalendarItem } from './calendar-projection.js';

export interface CalendarRowFilters {
  subjectId?: string;
  /** Status exato, ou 'Atrasadas' para pendentes com data passada (eventos fora). */
  status?: string;
  activityKind?: string;
  month?: string;
  type?: string;
}

/** Linhas da tabela da Agenda: aplica os filtros da tela e ordena por data. */
export function filterCalendarRows(
  rows: CalendarItem[],
  filters: CalendarRowFilters,
  today: string,
  subjectIdOf: (item: CalendarItem) => string | null,
  monthKey: (date?: string) => string
): CalendarItem[] {
  const { subjectId, status, activityKind, month, type } = filters;
  return rows
    .filter(c => !subjectId || subjectIdOf(c) === subjectId)
    .filter(c => {
      if (!status) return true;
      if (status === 'Atrasadas') {
        return isCalendarItemOverdue(
          c as Pick<UnifiedCalendarItem, 'kind' | 'status' | 'date'>,
          today
        );
      }
      return c.status === status;
    })
    .filter(c => !activityKind || (c.kind || 'task') === activityKind)
    .filter(c => !month || monthKey(c.date) === month)
    .filter(c => !type || c.reviewType === type)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}
