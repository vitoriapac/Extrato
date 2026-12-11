import { ORIGIN_LABELS } from '../../../domain/calendar/calendar-projection.js';
import type { JSX } from 'preact';

export interface UpcomingReviewItem {
  id: string;
  date: string;
  dateFormatted: string;
  subject: string;
  label: string;
  status: string;
  origem: string;
}

export interface UpcomingReviewsListProps {
  items: UpcomingReviewItem[];
}

export function UpcomingReviewsList({ items }: UpcomingReviewsListProps): JSX.Element {
  if (items.length === 0) {
    return (
      <li class="upcoming-empty">
        Nenhuma tarefa ou revisão futura cadastrada. Adicione uma atividade ou uma revisão espaçada
        na Agenda.
      </li>
    );
  }

  return (
    <>
      {items.map((item, idx) => (
        <li key={`${item.id}-${idx}`}>
          <span class="upcoming-date">{item.dateFormatted}</span>
          <span style={{ flex: '1' }}>
            <strong>{item.subject || '—'}</strong> — {item.label}
            <span class="item-origin">{ORIGIN_LABELS[item.origem] ?? item.origem}</span>
          </span>
          <span class="subject-progress-pill">{item.status || 'Não iniciado'}</span>
        </li>
      ))}
    </>
  );
}
