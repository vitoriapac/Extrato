import { parseLocalDate } from '../../core/date-utils.ts';
import { uid as defaultUid } from '../../core/utils.ts';
import {
  buildPostEditalDiff,
  type PostEditalDiffResult,
} from '../../domain/exams/post-edital-diff.ts';
import {
  parseRawSyllabusText,
  type ParsedSyllabusSubject,
} from '../subjects/raw-syllabus-parser.ts';
import type { AppState } from '../../core/types.ts';

export interface PreviewPublishEditalInput {
  state: AppState;
  examDate: string;
  today: string;
  rawSyllabusText?: string;
  weeklyAvailableMinutes?: number;
}

export interface PreviewPublishEditalResult {
  ok: boolean;
  error?: string;
  examDate?: string;
  daysToExam?: number | null;
  diff?: PostEditalDiffResult | null;
}

export interface ApplyPublishEditalInput {
  state: AppState;
  examDate: string;
  deltaSubjectsToAdd?: ParsedSyllabusSubject[];
  createSafetyBackup?: () => Promise<unknown> | unknown;
  nowISO?: () => string;
  uid?: (prefix?: string) => string;
}

export interface ApplyPublishEditalResult {
  ok: boolean;
  error?: string;
  addedTopicsCount: number;
}

const norm = (value: unknown) =>
  String(value ?? '')
    .trim()
    .toLowerCase();

/**
 * Gera uma prévia em memória da transição `preEdital` → pós-edital sem alterar o estado real.
 */
export function previewPublishEditalTransition({
  state,
  examDate,
  today,
  rawSyllabusText = '',
  weeklyAvailableMinutes = 1200,
}: PreviewPublishEditalInput): PreviewPublishEditalResult {
  if (!examDate || !/^\d{4}-\d{2}-\d{2}$/.test(examDate) || !parseLocalDate(examDate)) {
    return { ok: false, error: 'Informe uma data válida para a prova.' };
  }
  const todayDate = parseLocalDate(today);
  const targetDate = parseLocalDate(examDate);
  const daysToExam =
    todayDate && targetDate
      ? Math.round((targetDate.getTime() - todayDate.getTime()) / (24 * 60 * 60 * 1000))
      : null;

  let diff: PostEditalDiffResult | null = null;
  if (rawSyllabusText.trim()) {
    const parsed = parseRawSyllabusText(rawSyllabusText);
    diff = buildPostEditalDiff({
      incomingSubjects: parsed.subjects,
      existingSubjects: (state.subjects || []) as Parameters<
        typeof buildPostEditalDiff
      >[0]['existingSubjects'],
      equivalences: state.topicEquivalences || [],
      sessions: (state.studySessions || []) as Parameters<
        typeof buildPostEditalDiff
      >[0]['sessions'],
      questions: (state.questoes || []) as Parameters<typeof buildPostEditalDiff>[0]['questions'],
      blueprintSubjects: (state.examBlueprint?.subjects || []) as Parameters<
        typeof buildPostEditalDiff
      >[0]['blueprintSubjects'],
      daysToExam,
      weeklyAvailableMinutes,
    });
  }

  return {
    ok: true,
    examDate,
    daysToExam,
    diff,
  };
}

/**
 * Efetiva a saída do modo pré-edital após confirmação explícita do usuário:
 * gera snapshot de segurança, define a data da prova e incorpora eventuais tópicos inéditos.
 */
export async function applyPublishEditalTransition({
  state,
  examDate,
  deltaSubjectsToAdd = [],
  createSafetyBackup,
  nowISO = () => new Date().toISOString(),
  uid = defaultUid,
}: ApplyPublishEditalInput): Promise<ApplyPublishEditalResult> {
  if (!examDate || !/^\d{4}-\d{2}-\d{2}$/.test(examDate) || !parseLocalDate(examDate)) {
    return { ok: false, error: 'Informe uma data válida para a prova.', addedTopicsCount: 0 };
  }

  if (createSafetyBackup) {
    try {
      await createSafetyBackup();
    } catch {
      // Snapshot de segurança é melhor esforço; não bloqueia a confirmação explícita.
    }
  }

  if (state.examBlueprint) {
    state.examBlueprint.preEdital = false;
    state.examBlueprint.examDate = examDate;
  }
  state.examDate = examDate;

  let addedTopicsCount = 0;
  if (Array.isArray(deltaSubjectsToAdd) && deltaSubjectsToAdd.length) {
    if (!Array.isArray(state.subjects)) state.subjects = [];
    const now = nowISO();
    for (const incomingSubject of deltaSubjectsToAdd) {
      const targetName = norm(incomingSubject.name);
      if (!targetName || !Array.isArray(incomingSubject.topics)) continue;
      const existing = state.subjects.find(s => norm(s.name) === targetName);
      const subject =
        existing ||
        (() => {
          const created = {
            id: uid('subject'),
            name: incomingSubject.name.trim(),
            topics: [] as AppState['subjects'][number]['topics'],
            collapsed: false,
            archived: false,
            archivedAt: null,
            createdAt: now,
          };
          state.subjects.push(created);
          return created;
        })();
      if (!Array.isArray(subject.topics)) subject.topics = [];
      const existingTopicNames = new Set(subject.topics.map(t => norm(t.name)));
      for (const topic of incomingSubject.topics) {
        if (!topic.name?.trim() || existingTopicNames.has(norm(topic.name))) continue;
        existingTopicNames.add(norm(topic.name));
        subject.topics.push({
          id: uid('topic'),
          name: topic.name.trim(),
          status: 'Não iniciado',
          difficulty: 'Médio',
          tags: [],
          archived: false,
          createdAt: now,
        });
        addedTopicsCount += 1;
      }
    }
  }

  return { ok: true, addedTopicsCount };
}
