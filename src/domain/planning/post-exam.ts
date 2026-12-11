import { addLocalDays, parseLocalDate } from '../../core/date-utils.ts';
import { uid } from '../../core/utils.ts';
import {
  blocksBelowMinimum,
  scorePercent,
  subjectsBelowMinimum,
  weightedSimulationScore,
  type SimulationScoring,
} from '../exams/simulation-score.ts';
import { cutoffPercent } from '../analytics/cutoff-reference.ts';
import { createExam } from '../exam-intelligence/exam.js';
import type {
  ArchivedExamCycle,
  ExamBlockConfig,
  ExamBlueprintSubject,
  PostExamAppeal,
  PostExamAppealStatus,
  PostExamBreakdownItem,
  PostExamRecord,
  ProjectedScoreRange,
} from '../../core/types.ts';

/** Dias depois da prova em que o cartão "Depois da prova" aparece. */
export const POST_EXAM_WINDOW_DAYS = 60;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const date = (value: unknown) =>
  typeof value === 'string' && ISO_DATE.test(value) && parseLocalDate(value) ? value : null;
const count = (value: unknown) => {
  if (value === '' || value == null) return null;
  const number = Math.floor(Number(value));
  return Number.isFinite(number) && number >= 0 ? number : null;
};

/** Registro pós-prova válido: data da prova obrigatória; acertos nunca passam do total. */
export function normalizePostExam(raw: unknown): PostExamRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const examDate = date(source.examDate);
  if (!examDate) return null;
  let total = count(source.total);
  let correct = count(source.correct);
  let wrong = count(source.wrong);
  const breakdown = normalizeBreakdown(source.breakdown);
  if (breakdown.length) {
    total = breakdown.reduce((sum, item) => sum + item.total, 0);
    correct = breakdown.reduce((sum, item) => sum + item.correct, 0);
    // Erros só somam quando toda linha os informou; senão vale o campo bruto.
    if (breakdown.every(item => item.wrong != null)) {
      wrong = breakdown.reduce((sum, item) => sum + (item.wrong ?? 0), 0);
    }
  }
  const appeals = normalizeAppeals(source.appeals);
  return {
    examDate,
    total: total || null,
    correct: correct != null && total ? Math.min(correct, total) : correct,
    wrong:
      wrong != null && total && correct != null
        ? Math.min(wrong, total - Math.min(correct, total))
        : wrong,
    appealDeadline: date(source.appealDeadline),
    ...(breakdown.length ? { breakdown } : {}),
    ...(appeals.length ? { appeals } : {}),
  };
}

const APPEAL_STATUSES: PostExamAppealStatus[] = ['preparando', 'enviado', 'deferido', 'indeferido'];

function normalizeBreakdown(raw: unknown): PostExamBreakdownItem[] {
  if (!Array.isArray(raw)) return [];
  const items: PostExamBreakdownItem[] = [];
  for (const entry of raw) {
    const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const subjectId = typeof row.subjectId === 'string' ? row.subjectId.trim() : '';
    const total = count(row.total);
    if (!subjectId || !total) continue;
    const correct = Math.min(count(row.correct) ?? 0, total);
    const wrong = count(row.wrong);
    items.push({
      subjectId,
      total,
      correct,
      wrong: wrong == null ? null : Math.min(wrong, total - correct),
    });
  }
  return items;
}

function normalizeAppeals(raw: unknown): PostExamAppeal[] {
  if (!Array.isArray(raw)) return [];
  const items: PostExamAppeal[] = [];
  for (const entry of raw) {
    const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const question = typeof row.question === 'string' ? row.question.trim().slice(0, 40) : '';
    const status = row.status as PostExamAppealStatus;
    if (!question || !APPEAL_STATUSES.includes(status)) continue;
    items.push({
      id: typeof row.id === 'string' && row.id ? row.id : uid('appeal'),
      question,
      subjectId: typeof row.subjectId === 'string' && row.subjectId ? row.subjectId : null,
      reason: typeof row.reason === 'string' ? row.reason.slice(0, 280) : '',
      status,
    });
  }
  return items;
}

export interface PostExamModel {
  examDate: string;
  daysSince: number;
  record: PostExamRecord;
  /** Nota estimada pelo gabarito preliminar, em %; null sem acertos e total. */
  estimate: number | null;
  net: boolean;
  cutoff: number | null;
  cutoffGap: number | null;
  target: number | null;
  targetGap: number | null;
  /** Dias até o prazo de recurso (0 = hoje); null sem prazo ou já vencido. */
  appealDaysLeft: number | null;
  /** Comparação com a última faixa projetada antes da prova, se disponível. */
  projectionComparison: PostExamProjectionComparison | null;
  /** Há detalhamento e algum peso do edital entrou na conta. */
  weighted: boolean;
  /** Disciplinas do edital preenchidas; null sem detalhamento ou com todas preenchidas. */
  partial: { filled: number; total: number } | null;
  belowMinimum: PostExamBelowMinimum[];
  appeals: PostExamAppeal[];
}

export type PostExamBelowMinimum =
  | { kind: 'subject'; subjectId: string; score: number; minimum: number }
  | { kind: 'block'; blockName: string; score: number; minimum: number };

const daysBetween = (from: string, to: string) =>
  Math.round(
    (parseLocalDate(to)!.getTime() - parseLocalDate(from)!.getTime()) / (24 * 60 * 60 * 1000)
  );
const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * Cartão dos 60 dias depois da prova: gabarito preliminar contra corte e meta, e prazo de recurso.
 * Um registro de outra data de prova é ignorado.
 */
export function buildPostExamModel({
  examDate,
  today,
  record = null,
  scoring = null,
  cutoff = null,
  targetScore = null,
  projectedRange = null,
  blueprintSubjects = [],
  blocks = [],
}: {
  examDate: string | null;
  today: string;
  record?: PostExamRecord | null;
  scoring?: string | null;
  cutoff?: unknown;
  targetScore?: number | null;
  projectedRange?: ProjectedScoreRange | null;
  blueprintSubjects?: ExamBlueprintSubject[];
  blocks?: ExamBlockConfig[];
}): PostExamModel | null {
  if (!date(examDate) || !date(today)) return null;
  const daysSince = daysBetween(examDate!, today);
  if (daysSince < 1 || daysSince > POST_EXAM_WINDOW_DAYS) return null;
  const own =
    record && record.examDate === examDate
      ? record
      : { examDate: examDate!, total: null, correct: null, wrong: null, appealDeadline: null };
  const net = scoring === 'certo-errado';
  const breakdown = own.breakdown ?? [];
  const sim = { total: own.total, correct: own.correct, wrong: own.wrong, scoring, breakdown };
  const estimate = breakdown.length
    ? round1(weightedSimulationScore(sim, blueprintSubjects))
    : own.total && own.correct != null
      ? round1(
          scorePercent(
            { total: own.total, correct: own.correct, wrong: own.wrong ?? undefined },
            scoring
          )
        )
      : null;
  const weighted =
    breakdown.length > 0 &&
    breakdown.some(row =>
      blueprintSubjects.some(
        item => item.subjectId === row.subjectId && (item.questionWeight ?? 1) !== 1
      )
    );
  const editalIds = new Set(blueprintSubjects.map(item => item.subjectId).filter(Boolean));
  const filled = new Set(breakdown.map(row => row.subjectId).filter(id => editalIds.has(id))).size;
  const partial =
    breakdown.length && filled < editalIds.size ? { filled, total: editalIds.size } : null;
  const belowMinimum: PostExamBelowMinimum[] = [
    ...subjectsBelowMinimum(sim, blueprintSubjects).map(miss => ({
      kind: 'subject' as const,
      subjectId: miss.subjectId,
      score: miss.score,
      minimum: miss.minimum,
    })),
    ...blocksBelowMinimum(sim, blocks, blueprintSubjects).map(miss => ({
      kind: 'block' as const,
      blockName: miss.blockName,
      score: miss.score,
      minimum: miss.minimum,
    })),
  ];
  const cutoffValue = cutoffPercent(cutoff);
  const target =
    targetScore != null && Number.isFinite(Number(targetScore)) ? Number(targetScore) : null;
  const appealDaysLeft = own.appealDeadline ? daysBetween(today, own.appealDeadline) : null;
  const projectionComparison = comparePostExamWithProjection(estimate, projectedRange);
  return {
    examDate: examDate!,
    daysSince,
    record: own,
    estimate,
    net,
    cutoff: cutoffValue,
    cutoffGap: estimate !== null && cutoffValue !== null ? round1(estimate - cutoffValue) : null,
    target,
    targetGap: estimate !== null && target !== null ? round1(estimate - target) : null,
    appealDaysLeft: appealDaysLeft !== null && appealDaysLeft >= 0 ? appealDaysLeft : null,
    projectionComparison,
    weighted,
    partial,
    belowMinimum,
    appeals: own.appeals ?? [],
  };
}

/** Resumo dos recursos para o cartão: "3 recursos · 1 enviado · prazo em 2 dias". */
export function summarizeAppeals(
  appeals: PostExamAppeal[],
  appealDaysLeft: number | null
): string | null {
  if (!appeals.length) return null;
  const sent = appeals.filter(item => item.status === 'enviado').length;
  const parts = [`${appeals.length} ${appeals.length === 1 ? 'recurso' : 'recursos'}`];
  if (sent) parts.push(`${sent} ${sent === 1 ? 'enviado' : 'enviados'}`);
  if (appealDaysLeft != null) {
    parts.push(
      appealDaysLeft === 0
        ? 'prazo hoje'
        : `prazo em ${appealDaysLeft} ${appealDaysLeft === 1 ? 'dia' : 'dias'}`
    );
  }
  return parts.join(' · ');
}

/** Véspera do prazo de recurso, para a tarefa chegar antes de o prazo vencer; nunca antes de hoje. */
export function appealTaskDate(appealDeadline: string, today: string): string {
  const eve = addLocalDays(appealDeadline, -1) || appealDeadline;
  return eve < today ? today : eve;
}

export interface PostExamProjectionComparison {
  status: 'inside' | 'above' | 'below';
  /** Diferença em pontos percentuais até a borda mais próxima da faixa (0 quando dentro). */
  deltaPp: number;
  range: ProjectedScoreRange;
}

/** Compara a nota preliminar estimada com a última faixa projetada antes da prova. */
export function comparePostExamWithProjection(
  estimate: number | null | undefined,
  projectedRange: ProjectedScoreRange | null | undefined
): PostExamProjectionComparison | null {
  if (estimate == null || !Number.isFinite(estimate) || !projectedRange) return null;
  const { low, high } = projectedRange;
  if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
  if (estimate < low) {
    return { status: 'below', deltaPp: round1(low - estimate), range: projectedRange };
  }
  if (estimate > high) {
    return { status: 'above', deltaPp: round1(estimate - high), range: projectedRange };
  }
  return { status: 'inside', deltaPp: 0, range: projectedRange };
}

export interface BuildArchivedExamCycleInput {
  id?: string;
  examDate: string;
  archivedAt: string;
  banca?: string | null;
  scoring?: SimulationScoring | null;
  activeExamTags?: string[];
  record?: PostExamRecord | null;
  estimate?: number | null;
  cutoff?: number | null;
  targetScore?: number | null;
  projectedRange?: ProjectedScoreRange | null;
  readinessAtClose?: number | null;
  historicalExamId?: string | null;
}

/** Gera o retrato imutável de um ciclo encerrado depois da prova. */
export function buildArchivedExamCycle(input: BuildArchivedExamCycleInput): ArchivedExamCycle {
  const record = input.record;
  return {
    id: input.id || uid('cycle'),
    examDate: input.examDate,
    archivedAt: input.archivedAt,
    banca: input.banca ?? null,
    scoring: input.scoring ?? null,
    activeExamTags: Array.isArray(input.activeExamTags) ? [...input.activeExamTags] : [],
    total: record?.total ?? null,
    correct: record?.correct ?? null,
    wrong: record?.wrong ?? null,
    estimate: input.estimate ?? null,
    cutoff: input.cutoff ?? null,
    targetScore: input.targetScore ?? null,
    projectedRange: input.projectedRange ? { ...input.projectedRange } : null,
    readinessAtClose: input.readinessAtClose ?? null,
    historicalExamId: input.historicalExamId ?? null,
    breakdown: (record?.breakdown ?? []).map(item => ({ ...item })),
    appeals: (record?.appeals ?? []).map(item => ({ ...item })),
  };
}

export interface HistoricalExamFromPostExamInput {
  id?: string;
  institution: string;
  examName: string;
  role: string;
  board: string;
  examDate: string;
  totalQuestions?: number | null;
  examTags?: string[];
}

/**
 * Monta uma prova histórica em estado `coverage: 'unknown'` para a Inteligência de Provas.
 * Não distorce incidência de tópicos até o usuário importar o caderno de questões.
 */
export function buildHistoricalExamFromPostExam(input: HistoricalExamFromPostExamInput) {
  const year = Number(input.examDate.slice(0, 4));
  return createExam({
    id: input.id || uid('exam'),
    institution: input.institution.trim(),
    examName: input.examName.trim(),
    role: input.role.trim(),
    board: input.board.trim(),
    year,
    date: input.examDate,
    source: 'manual',
    coverage: 'unknown',
    declaredCoverage: 'unknown',
    expectedQuestionCount:
      input.totalQuestions && input.totalQuestions > 0 ? input.totalQuestions : null,
    examTags: Array.isArray(input.examTags) ? input.examTags : [],
  });
}

export interface ProjectionAccuracySummary {
  total: number;
  inside: number;
  above: number;
  below: number;
  summaryText: string;
}

/** Resume a acurácia histórica das projeções quando há pelo menos 2 ciclos arquivados comparáveis. */
export function summarizeProjectionAccuracy(
  archivedCycles: ArchivedExamCycle[] = []
): ProjectionAccuracySummary | null {
  const comparable = archivedCycles
    .map(cycle => comparePostExamWithProjection(cycle.estimate, cycle.projectedRange))
    .filter((item): item is PostExamProjectionComparison => item !== null);
  if (comparable.length < 2) return null;
  const inside = comparable.filter(item => item.status === 'inside').length;
  const above = comparable.filter(item => item.status === 'above').length;
  const below = comparable.filter(item => item.status === 'below').length;
  return {
    total: comparable.length,
    inside,
    above,
    below,
    summaryText: `Em ${inside} de ${comparable.length} provas sua nota real ficou dentro da faixa projetada.`,
  };
}
