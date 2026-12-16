import {
  EXAM_TAGS,
  INSTITUTION_BADGES,
  institutionForExamTag,
} from '../../domain/exams/exam-constants.js';

/** Selos de banca de um tópico (HTML). Fora da aba Disciplinas: a importação de edital usa sem carregá-la. */
export function examBadges(topic: { examTags?: string[] | null }): string {
  const tags = topic.examTags || [];
  return `${tags.includes(EXAM_TAGS.CAIXA) ? '<span class="exam-tag exam-tag--caixa">CAIXA</span>' : ''}${tags.includes(EXAM_TAGS.CAIXA_TI) ? '<span class="exam-tag exam-tag--caixa">CAIXA TI</span>' : ''}${[...new Set(tags.map((tag: string) => INSTITUTION_BADGES[institutionForExamTag(tag) || '']).filter(Boolean))].map(badge => `<span class="exam-tag exam-tag--bb">${badge}</span>`).join('')}`;
}
