import type { AppState } from '../../core/types.js';
import { localDateRange } from '../../core/date-utils.js';
import { simulationTotals, weightedSimulationScore } from '../exams/simulation-score.js';

export interface StudyDaySubject {
  subjectId: string;
  minutes: number;
  questions: number;
  correct: number;
}

export interface StudyDaySummary {
  date: string;
  minutes: number;
  questions: number;
  correct: number;
  subjects: StudyDaySubject[];
  simulations: Array<{ id: string; scorePct: number | null }>;
}

/** Resumo por dia civil local (`date` dos registros, sem conversão de fuso); dias vazios ficam fora. */
export function summarizeStudyByDay(
  state: AppState,
  fromISO: string,
  toISO: string
): Map<string, StudyDaySummary> {
  const inRange = new Set(localDateRange(fromISO, toISO));
  const days = new Map<string, StudyDaySummary & { seconds: number }>();
  const day = (date: string) => {
    let entry = days.get(date);
    if (!entry)
      days.set(
        date,
        (entry = {
          date,
          minutes: 0,
          questions: 0,
          correct: 0,
          subjects: [],
          simulations: [],
          seconds: 0,
        })
      );
    return entry;
  };
  const subjectsByDay = new Map<string, Map<string, StudyDaySubject & { seconds: number }>>();
  const subject = (date: string, subjectId: string) => {
    const bySubject = subjectsByDay.get(date) ?? new Map();
    subjectsByDay.set(date, bySubject);
    let entry = bySubject.get(subjectId);
    if (!entry)
      bySubject.set(
        subjectId,
        (entry = { subjectId, minutes: 0, questions: 0, correct: 0, seconds: 0 })
      );
    return entry;
  };

  for (const s of state.studySessions || []) {
    if (!s.date || !inRange.has(s.date)) continue;
    const seconds = Math.max(0, Number(s.durationSeconds) || 0);
    day(s.date).seconds += seconds;
    if (s.subjectId) subject(s.date, s.subjectId).seconds += seconds;
  }
  for (const q of state.questoes || []) {
    if (!q.date || !inRange.has(q.date)) continue;
    const resolved = Math.max(0, Number(q.resolved) || 0);
    const correct = Math.max(0, Number(q.correct) || 0);
    const d = day(q.date);
    d.questions += resolved;
    d.correct += correct;
    if (q.subjectId) {
      const sub = subject(q.date, q.subjectId);
      sub.questions += resolved;
      sub.correct += correct;
    }
  }
  for (const sim of state.simulados || []) {
    if (!sim.date || !inRange.has(sim.date)) continue;
    // Mesma regra do app (simuladoNota): nota ponderada pelo edital, arredondada.
    const scorePct = simulationTotals(sim).total
      ? Math.round(weightedSimulationScore(sim, state.examBlueprint?.subjects))
      : null;
    day(sim.date).simulations.push({ id: sim.id, scorePct });
  }

  const result = new Map<string, StudyDaySummary>();
  for (const [date, { seconds, ...summary }] of days) {
    summary.minutes = Math.round(seconds / 60);
    summary.subjects = [...(subjectsByDay.get(date)?.values() ?? [])]
      .map(({ seconds: sec, ...sub }) => ({ ...sub, minutes: Math.round(sec / 60) }))
      .sort((a, b) => b.minutes - a.minutes);
    result.set(date, summary);
  }
  return result;
}

export function formatStudyDayShort(summary: StudyDaySummary, compact: boolean): string {
  const h = Math.floor(summary.minutes / 60);
  const m = summary.minutes % 60;
  const time = !summary.minutes
    ? ''
    : h === 0
      ? `${m}min`
      : `${h}h${m ? String(m).padStart(2, '0') : ''}`;
  const q = !compact && summary.questions ? `${summary.questions}q` : '';
  return [time, q].filter(Boolean).join(' · ');
}
