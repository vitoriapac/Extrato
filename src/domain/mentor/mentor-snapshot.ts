/**
 * Snapshot sanitizado somente-leitura para compartilhamento semanal com mentor/professor (Ideia 8).
 * Lista branca estrita de métricas agregadas: nunca inclui e-mail, anotações pessoais ou flashcards.
 */
import { addLocalDays } from '../../core/date-utils.js';
import { formatStudyDuration } from '../analytics/weekly-share-card.js';
import { classifyEvidenceScope, indexExamTopics, type Row } from '../exams/exam-evidence-scope.js';

export interface MentorSubjectSummary {
  name: string;
  minutes30d: number;
  questions30d: number;
  accuracyPercent30d: number | null;
  topicsTotal: number;
  topicsCompleted: number;
}

export interface SanitizedMentorSnapshot {
  version: 1;
  displayName: string;
  examTitle: string | null;
  examDateIso: string | null;
  generatedAtIso: string;
  last7dMinutes: number;
  last30dMinutes: number;
  activeDays7d: number;
  streakDays: number;
  questions30d: number;
  accuracyPercent30d: number | null;
  subjects: MentorSubjectSummary[];
}

export interface BuildMentorSnapshotOptions {
  displayName?: string | null;
  todayIso: string;
  generatedAtIso: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function computeStreak(dates: Set<string>, todayIso: string): number {
  if (!dates.size) return 0;
  let cursor = dates.has(todayIso) ? todayIso : addLocalDays(todayIso, -1);
  let streak = 0;
  while (cursor && dates.has(cursor)) {
    streak += 1;
    cursor = addLocalDays(cursor, -1);
  }
  return streak;
}

export function buildSanitizedMentorSnapshot(
  rawState: unknown,
  options: BuildMentorSnapshotOptions
): SanitizedMentorSnapshot {
  const state =
    rawState && typeof rawState === 'object' ? (rawState as Record<string, unknown>) : {};
  const todayIso = options.todayIso;
  const start7d = addLocalDays(todayIso, -6) ?? todayIso;
  const start30d = addLocalDays(todayIso, -29) ?? todayIso;

  const rawSubjects = Array.isArray(state.subjects) ? state.subjects : [];
  // Horas e questões no recorte do concurso em foco, como no app; a sequência conta qualquer estudo.
  const blueprint =
    state.examBlueprint && typeof state.examBlueprint === 'object'
      ? (state.examBlueprint as Record<string, unknown>)
      : {};
  const activeExamTags = Array.isArray(blueprint.activeExamTags)
    ? (blueprint.activeExamTags as string[])
    : [];
  const examIndex = indexExamTopics(rawSubjects as Row[]);
  const inExamScope = (record: unknown) =>
    !activeExamTags.length ||
    (Boolean(record) &&
      typeof record === 'object' &&
      classifyEvidenceScope(record as Row, rawSubjects as Row[], activeExamTags, examIndex)
        .includedInExamMetrics);
  const allSessions = Array.isArray(state.studySessions) ? state.studySessions : [];
  const rawSessions = allSessions.filter(inExamScope);
  const rawQuestions = (Array.isArray(state.questoes) ? state.questoes : []).filter(inExamScope);

  const subjectById = new Map<
    string,
    {
      name: string;
      minutes30d: number;
      questions30d: number;
      correct30d: number;
      topicsTotal: number;
      topicsCompleted: number;
    }
  >();

  for (const entry of rawSubjects) {
    if (!entry || typeof entry !== 'object') continue;
    const s = entry as Record<string, unknown>;
    if (s.archived) continue;
    const id = String(s.id || '').trim();
    const name = String(s.name || '')
      .trim()
      .slice(0, 80);
    if (!id || !name) continue;
    const topics = Array.isArray(s.topics) ? s.topics : [];
    const topicsCompleted = topics.filter(
      t => t && typeof t === 'object' && (t as { status?: unknown }).status === 'Concluído'
    ).length;
    subjectById.set(id, {
      name,
      minutes30d: 0,
      questions30d: 0,
      correct30d: 0,
      topicsTotal: topics.length,
      topicsCompleted,
    });
  }

  let last7dMinutes = 0;
  let last30dMinutes = 0;
  const activeDatesAll = new Set<string>();
  const activeDates7d = new Set<string>();

  for (const entry of allSessions) {
    const date = String((entry as { date?: unknown } | null)?.date || '').slice(0, 10);
    if (ISO_DATE_RE.test(date)) activeDatesAll.add(date);
  }
  for (const entry of rawSessions) {
    if (!entry || typeof entry !== 'object') continue;
    const ses = entry as Record<string, unknown>;
    const date = String(ses.date || '').slice(0, 10);
    if (!ISO_DATE_RE.test(date)) continue;
    const mins = Math.max(0, Math.round(Number(ses.durationMinutes ?? ses.minutes ?? 0) || 0));
    if (date >= start7d && date <= todayIso) {
      last7dMinutes += mins;
      if (mins > 0) activeDates7d.add(date);
    }
    if (date >= start30d && date <= todayIso) {
      last30dMinutes += mins;
      const sid = String(ses.subjectId || '');
      const bucket = subjectById.get(sid);
      if (bucket) bucket.minutes30d += mins;
    }
  }

  let questions30d = 0;
  let correct30d = 0;
  for (const entry of rawQuestions) {
    if (!entry || typeof entry !== 'object') continue;
    const q = entry as Record<string, unknown>;
    const date = String(q.date || '').slice(0, 10);
    if (!ISO_DATE_RE.test(date) || date < start30d || date > todayIso) continue;
    const resolved = Math.max(0, Math.round(Number(q.resolved ?? 0) || 0));
    const correct = Math.min(resolved, Math.max(0, Math.round(Number(q.correct ?? 0) || 0)));
    questions30d += resolved;
    correct30d += correct;
    const sid = String(q.subjectId || '');
    const bucket = subjectById.get(sid);
    if (bucket) {
      bucket.questions30d += resolved;
      bucket.correct30d += correct;
    }
  }

  const subjects: MentorSubjectSummary[] = Array.from(subjectById.values())
    .map(b => ({
      name: b.name,
      minutes30d: b.minutes30d,
      questions30d: b.questions30d,
      accuracyPercent30d:
        b.questions30d > 0 ? Math.round((b.correct30d / b.questions30d) * 100) : null,
      topicsTotal: b.topicsTotal,
      topicsCompleted: b.topicsCompleted,
    }))
    .sort((a, b) => b.minutes30d - a.minutes30d || b.questions30d - a.questions30d)
    .slice(0, 40);

  const rawExamDate = String(
    (state.examBlueprint && typeof state.examBlueprint === 'object'
      ? (state.examBlueprint as Record<string, unknown>).examDate
      : null) ||
      state.examDate ||
      ''
  ).slice(0, 10);

  const rawFocusProfile = Array.isArray(state.examProfiles)
    ? (state.examProfiles as Array<Record<string, unknown>>).find(
        p => p && p.id && p.id === state.examFocusId
      )
    : null;
  const examTitle = rawFocusProfile?.name
    ? String(rawFocusProfile.name).trim().slice(0, 100)
    : null;

  return {
    version: 1,
    displayName:
      String(options.displayName || 'Estudante')
        .trim()
        .slice(0, 60) || 'Estudante',
    examTitle,
    examDateIso: ISO_DATE_RE.test(rawExamDate) ? rawExamDate : null,
    generatedAtIso: options.generatedAtIso,
    last7dMinutes,
    last30dMinutes,
    activeDays7d: activeDates7d.size,
    streakDays: computeStreak(activeDatesAll, todayIso),
    questions30d,
    accuracyPercent30d: questions30d > 0 ? Math.round((correct30d / questions30d) * 100) : null,
    subjects,
  };
}

export function buildMentorShareUrl(
  token: string,
  origin = 'https://extratoestudos.com.br'
): string {
  const cleanOrigin = String(origin || 'https://extratoestudos.com.br').replace(/\/+$/, '');
  return `${cleanOrigin}/mentor?token=${encodeURIComponent(token.trim())}`;
}

export function formatMentorDuration(minutes: number): string {
  return formatStudyDuration(minutes);
}
