/**
 * Handoffs puros das ferramentas gratuitas (/ferramentas/*) para o /app.
 * Nenhum módulo aqui lê ou escreve storage; todos usam TTL de 24 h e carregam apenas prévia no app.
 */

export const FREE_TOOL_HANDOFF_TTL_MS = 24 * 60 * 60 * 1000;

export const QUESTION_GOAL_HANDOFF_PARAM = 'questoes_calc';
export const QUESTION_GOAL_HANDOFF_STORAGE_KEY = 'extrato_tool_qgoal_handoff_v1';

export const EXAM_WEIGHT_HANDOFF_PARAM = 'pesos_calc';
export const EXAM_WEIGHT_HANDOFF_STORAGE_KEY = 'extrato_tool_weights_handoff_v1';

export const SM2_HANDOFF_PARAM = 'revisao_sim';
export const SM2_HANDOFF_STORAGE_KEY = 'extrato_tool_sm2_handoff_v1';

export type QuestionPaceStatus = 'sustentavel' | 'intenso' | 'muito_alto';

export interface QuestionGoalHandoff {
  version: 1;
  questionsPerWeek: number;
  questionsPerStudyDay: number;
  totalQuestions: number;
  daysRemaining: number;
  studyDaysPerWeek: number;
  paceStatus: QuestionPaceStatus;
  createdAt: number;
}

export interface ExamWeightHandoffRow {
  name: string;
  questions: number;
  questionWeight: number;
}

export interface ExamWeightHandoff {
  version: 1;
  presetId: string | null;
  examTitle: string;
  rows: ExamWeightHandoffRow[];
  createdAt: number;
}

export interface Sm2Handoff {
  version: 1;
  newTopicsPerWeek: number;
  minutesPerReview: number;
  weeks: number;
  difficulty: 'facil' | 'medio' | 'dificil';
  peakSm2Reviews: number;
  savedReviewsPercent: number;
  createdAt: number;
}

function isFreshTimestamp(value: unknown, nowMs: number): value is number {
  return (
    typeof value === 'number' && Number.isFinite(value) && nowMs - value <= FREE_TOOL_HANDOFF_TTL_MS
  );
}

function parseJsonRecord(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function serializeQuestionGoalHandoff(
  input: Omit<QuestionGoalHandoff, 'version' | 'createdAt'>,
  nowMs = Date.now()
): string {
  const payload: QuestionGoalHandoff = {
    version: 1,
    questionsPerWeek: Math.max(1, Math.round(input.questionsPerWeek)),
    questionsPerStudyDay: Math.max(1, Math.round(input.questionsPerStudyDay)),
    totalQuestions: Math.max(1, Math.round(input.totalQuestions)),
    daysRemaining: Math.max(1, Math.round(input.daysRemaining)),
    studyDaysPerWeek: Math.min(7, Math.max(1, Math.round(input.studyDaysPerWeek))),
    paceStatus: input.paceStatus,
    createdAt: nowMs,
  };
  return JSON.stringify(payload);
}

export function parseQuestionGoalHandoff(
  raw: string | null | undefined,
  nowMs = Date.now()
): QuestionGoalHandoff | null {
  const parsed = parseJsonRecord(raw);
  if (!parsed || parsed.version !== 1 || !isFreshTimestamp(parsed.createdAt, nowMs)) return null;
  const qWeek = Number(parsed.questionsPerWeek);
  const qDay = Number(parsed.questionsPerStudyDay);
  const totalQ = Number(parsed.totalQuestions);
  const days = Number(parsed.daysRemaining);
  const studyDays = Number(parsed.studyDaysPerWeek);
  const paceStatus = parsed.paceStatus;
  if (
    !Number.isFinite(qWeek) ||
    qWeek <= 0 ||
    !Number.isFinite(qDay) ||
    qDay <= 0 ||
    !Number.isFinite(totalQ) ||
    totalQ <= 0 ||
    !Number.isFinite(days) ||
    days <= 0 ||
    !Number.isFinite(studyDays) ||
    studyDays < 1 ||
    studyDays > 7 ||
    (paceStatus !== 'sustentavel' && paceStatus !== 'intenso' && paceStatus !== 'muito_alto')
  ) {
    return null;
  }
  return {
    version: 1,
    questionsPerWeek: Math.round(qWeek),
    questionsPerStudyDay: Math.round(qDay),
    totalQuestions: Math.round(totalQ),
    daysRemaining: Math.round(days),
    studyDaysPerWeek: Math.round(studyDays),
    paceStatus,
    createdAt: parsed.createdAt as number,
  };
}

export function serializeExamWeightHandoff(
  input: Omit<ExamWeightHandoff, 'version' | 'createdAt'>,
  nowMs = Date.now()
): string {
  const payload: ExamWeightHandoff = {
    version: 1,
    presetId: input.presetId ? String(input.presetId).trim() : null,
    examTitle: String(input.examTitle || 'Edital simulado')
      .trim()
      .slice(0, 120),
    rows: input.rows
      .filter(r => String(r.name || '').trim().length > 0)
      .slice(0, 30)
      .map(r => ({
        name: String(r.name).trim().slice(0, 120),
        questions: Math.max(1, Math.round(Number(r.questions) || 1)),
        questionWeight: Math.max(0.5, Number(r.questionWeight) || 1),
      })),
    createdAt: nowMs,
  };
  return JSON.stringify(payload);
}

export function parseExamWeightHandoff(
  raw: string | null | undefined,
  nowMs = Date.now()
): ExamWeightHandoff | null {
  const parsed = parseJsonRecord(raw);
  if (!parsed || parsed.version !== 1 || !isFreshTimestamp(parsed.createdAt, nowMs)) return null;
  if (!Array.isArray(parsed.rows) || parsed.rows.length === 0) return null;
  const rows: ExamWeightHandoffRow[] = [];
  for (const item of parsed.rows) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const name = String(rec.name || '')
      .trim()
      .slice(0, 120);
    const questions = Number(rec.questions);
    const questionWeight = Number(rec.questionWeight);
    if (
      !name ||
      !Number.isFinite(questions) ||
      questions <= 0 ||
      !Number.isFinite(questionWeight) ||
      questionWeight <= 0
    ) {
      continue;
    }
    rows.push({ name, questions: Math.round(questions), questionWeight });
  }
  if (!rows.length) return null;
  return {
    version: 1,
    presetId:
      typeof parsed.presetId === 'string' && parsed.presetId.trim() ? parsed.presetId.trim() : null,
    examTitle:
      typeof parsed.examTitle === 'string' && parsed.examTitle.trim()
        ? parsed.examTitle.trim().slice(0, 120)
        : 'Edital simulado',
    rows,
    createdAt: parsed.createdAt as number,
  };
}

export function serializeSm2Handoff(
  input: Omit<Sm2Handoff, 'version' | 'createdAt'>,
  nowMs = Date.now()
): string {
  const payload: Sm2Handoff = {
    version: 1,
    newTopicsPerWeek: Math.max(1, Math.round(input.newTopicsPerWeek)),
    minutesPerReview: Math.max(5, Math.round(input.minutesPerReview)),
    weeks: Math.max(1, Math.round(input.weeks)),
    difficulty: input.difficulty,
    peakSm2Reviews: Math.max(0, Math.round(input.peakSm2Reviews)),
    savedReviewsPercent: Math.round(input.savedReviewsPercent),
    createdAt: nowMs,
  };
  return JSON.stringify(payload);
}

export function parseSm2Handoff(
  raw: string | null | undefined,
  nowMs = Date.now()
): Sm2Handoff | null {
  const parsed = parseJsonRecord(raw);
  if (!parsed || parsed.version !== 1 || !isFreshTimestamp(parsed.createdAt, nowMs)) return null;
  const newTopicsPerWeek = Number(parsed.newTopicsPerWeek);
  const minutesPerReview = Number(parsed.minutesPerReview);
  const weeks = Number(parsed.weeks);
  const peakSm2Reviews = Number(parsed.peakSm2Reviews);
  const savedReviewsPercent = Number(parsed.savedReviewsPercent);
  const difficulty = parsed.difficulty;
  if (
    !Number.isFinite(newTopicsPerWeek) ||
    newTopicsPerWeek <= 0 ||
    !Number.isFinite(minutesPerReview) ||
    minutesPerReview <= 0 ||
    !Number.isFinite(weeks) ||
    weeks <= 0 ||
    !Number.isFinite(peakSm2Reviews) ||
    peakSm2Reviews < 0 ||
    !Number.isFinite(savedReviewsPercent) ||
    (difficulty !== 'facil' && difficulty !== 'medio' && difficulty !== 'dificil')
  ) {
    return null;
  }
  return {
    version: 1,
    newTopicsPerWeek: Math.round(newTopicsPerWeek),
    minutesPerReview: Math.round(minutesPerReview),
    weeks: Math.round(weeks),
    difficulty,
    peakSm2Reviews: Math.round(peakSm2Reviews),
    savedReviewsPercent: Math.round(savedReviewsPercent),
    createdAt: parsed.createdAt as number,
  };
}
