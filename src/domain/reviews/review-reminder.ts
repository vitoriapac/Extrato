// Local daily reminder: the page saves only dates (no topic names or answers) and the service
// worker counts what is due on the day it wakes. service-worker.template.js mirrors countDue,
// reminderText and studyNudgeText; keep the three in sync.
import type { ErrorFlashcard, ReviewAgendaItem, StudySession } from '../../core/types.js';

export interface ReminderDigest {
  reviewDates: string[];
  flashcardDates: string[];
  /** Último dia com sessão registrada; sem nenhuma sessão, o lembrete de estudo não aparece. */
  lastStudyDate?: string | null;
}

// A pending (never reviewed) card or one without a date is due right away.
const ALWAYS_DUE = '0000-00-00';
// O aviso de estudo só faz sentido no fim do dia; de manhã ainda não estudar é normal.
export const STUDY_NUDGE_HOUR = 18;

export function buildReminderDigest({
  reviews = [],
  flashcards = [],
  sessions = [],
}: {
  reviews?: ReviewAgendaItem[];
  flashcards?: ErrorFlashcard[];
  sessions?: Pick<StudySession, 'date'>[];
}): ReminderDigest {
  return {
    reviewDates: reviews
      .filter(item => item.status !== 'Concluído' && item.date)
      .map(item => item.date)
      .sort(),
    flashcardDates: flashcards
      .filter(card => card.status !== 'suspended')
      .map(card =>
        card.status === 'pending' || !card.nextReviewDate ? ALWAYS_DUE : card.nextReviewDate
      )
      .sort(),
    lastStudyDate: sessions.reduce<string | null>(
      (last, session) => (session.date && (!last || session.date > last) ? session.date : last),
      null
    ),
  };
}

export function countDue(digest: ReminderDigest, today: string) {
  return {
    reviews: (digest.reviewDates || []).filter(date => date <= today).length,
    flashcards: (digest.flashcardDates || []).filter(date => date <= today).length,
  };
}

export function reminderText({ reviews, flashcards }: { reviews: number; flashcards: number }) {
  if (!reviews && !flashcards) return null;
  const parts = [
    reviews ? `${reviews} ${reviews === 1 ? 'revisão de tópico' : 'revisões de tópico'}` : '',
    flashcards ? `${flashcards} ${flashcards === 1 ? 'flashcard' : 'flashcards'}` : '',
  ].filter(Boolean);
  return `${parts.join(' e ')} para hoje. Abra a Revisão de hoje no Extrato.`;
}

/** Sem revisão vencida, lembra do plano quando o dia passou das 18h sem sessão registrada. */
export function studyNudgeText(digest: ReminderDigest, today: string, hour: number) {
  if (!digest.lastStudyDate || digest.lastStudyDate >= today || hour < STUDY_NUDGE_HOUR)
    return null;
  return 'Nenhum estudo registrado hoje. Abra o plano de hoje no Extrato.';
}
