/**
 * Erros viram revisão (Pro): os tópicos de "Onde vale insistir" ganham uma revisão na Agenda,
 * um por dia a partir de amanhã. Tópico com revisão pendente fica de fora, para não duplicar.
 */
export interface ErrorReviewTopic {
  topicId: string;
  subjectId: string | null;
  name: string;
  accuracy: number;
}

export interface PlannedErrorReview {
  topicId: string;
  subjectId: string | null;
  topicName: string;
  date: string;
  reason: string;
}

export function planErrorReviews({
  topics,
  reviews,
  today,
  addDays,
}: {
  topics: ErrorReviewTopic[];
  reviews: Array<{ topicId?: string | null; topicRef?: string | null; status?: string }>;
  today: string;
  addDays: (iso: string, days: number) => string;
}): PlannedErrorReview[] {
  const pending = new Set(
    reviews
      .filter(review => review.status !== 'Concluído')
      .map(review => review.topicId || review.topicRef)
      .filter(Boolean)
  );
  return topics
    .filter(topic => topic.topicId && !pending.has(topic.topicId))
    .map((topic, index) => ({
      topicId: topic.topicId,
      subjectId: topic.subjectId,
      topicName: topic.name,
      date: addDays(today, index + 1),
      reason: `Acerto de ${String(topic.accuracy).replace('.', ',')}% nas questões`,
    }));
}
