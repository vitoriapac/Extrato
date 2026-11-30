import { daysBetweenCalendarDates } from '../../core/date-utils.js';
import { FINAL_STRETCH_THRESHOLD_DAYS } from '../planning/final-stretch-policy.js';

export type ExamInterest = 'principal' | 'normal' | 'treino';

export const EXAM_INTEREST_FACTORS: Readonly<Record<ExamInterest, number>> = Object.freeze({
  principal: 1,
  normal: 0.7,
  treino: 0.4,
});
export const EXAM_URGENCY_DECAY_DAYS = 90;
export const PRE_EDITAL_URGENCY = 0.25;

interface ExamProfileLike {
  examDate: string | null;
  preEdital?: boolean;
  interest: ExamInterest;
}

/** null = data passada (prova fora do equilíbrio). */
export function examUrgency(
  examDate: string | null,
  today: string,
  _preEdital = false
): number | null {
  // sem data = pré-edital, com ou sem a flag; data inválida continua fora do equilíbrio
  if (examDate == null) return PRE_EDITAL_URGENCY;
  const days = daysBetweenCalendarDates(today, examDate);
  if (days == null || days < 0) return null;
  if (days <= FINAL_STRETCH_THRESHOLD_DAYS) return 1;
  return 1 / (1 + (days - FINAL_STRETCH_THRESHOLD_DAYS) / EXAM_URGENCY_DECAY_DAYS);
}

export function examWeight(profile: ExamProfileLike, today: string): number | null {
  const urgency = examUrgency(profile.examDate, today, profile.preEdital);
  return urgency == null ? null : urgency * EXAM_INTEREST_FACTORS[profile.interest];
}

export function combineExamImpacts(
  entries: Array<{ weight: number; impact: number | null; inScope: boolean }>
): number | null {
  let num = 0;
  let den = 0;
  for (const { weight, impact, inScope } of entries) {
    if (inScope && impact == null) continue; // fonte ausente: sai do cálculo
    num += inScope ? weight * (impact as number) : 0;
    den += weight;
  }
  return den > 0 ? num / den : null;
}

export function selectFocusExamId(
  profiles: Array<ExamProfileLike & { id: string; status: string }>,
  today: string
): string | null {
  const live = profiles
    .filter(p => p.status === 'ativa')
    .map(p => ({
      id: p.id,
      weight: examWeight(p, today),
      days: p.examDate ? daysBetweenCalendarDates(today, p.examDate) : null,
      interest: p.interest,
    }))
    .filter((p): p is typeof p & { weight: number } => p.weight != null);
  const byDate = (a: { days: number | null }, b: { days: number | null }) =>
    (a.days ?? Infinity) - (b.days ?? Infinity);
  const close = live
    .filter(
      p => p.interest !== 'treino' && p.days != null && p.days <= FINAL_STRETCH_THRESHOLD_DAYS
    )
    .sort(byDate);
  if (close.length) return close[0].id;
  live.sort((a, b) => b.weight - a.weight || byDate(a, b));
  return live[0]?.id ?? null;
}
