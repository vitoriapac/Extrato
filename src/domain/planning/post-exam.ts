import { addLocalDays, parseLocalDate } from '../../core/date-utils.ts';
import { uid } from '../../core/utils.ts';
import { scorePercent, type SimulationScoring } from '../exams/simulation-score.ts';
import { cutoffPercent } from '../analytics/cutoff-reference.ts';
import { createExam } from '../exam-intelligence/exam.js';
import type {
  ArchivedExamCycle,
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
  const total = count(source.total);
  const correct = count(source.correct);
  const wrong = count(source.wrong);
  return {
    examDate,
    total: total || null,
    correct: correct != null && total ? Math.min(correct, total) : correct,
    wrong:
      wrong != null && total && correct != null
        ? Math.min(wrong, total - Math.min(correct, total))
        : wrong,
    appealDeadline: date(source.appealDeadline),
  };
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
}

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
}: {
  examDate: string | null;
  today: string;
  record?: PostExamRecord | null;
  scoring?: string | null;
  cutoff?: unknown;
  targetScore?: number | null;
  projectedRange?: ProjectedScoreRange | null;
}): PostExamModel | null {
  if (!date(examDate) || !date(today)) return null;
  const daysSince = daysBetween(examDate!, today);
  if (daysSince < 1 || daysSince > POST_EXAM_WINDOW_DAYS) return null;
  const own =
    record && record.examDate === examDate
      ? record
      : { examDate: examDate!, total: null, correct: null, wrong: null, appealDeadline: null };
  const net = scoring === 'certo-errado';
  const estimate =
    own.total && own.correct != null
      ? round1(
          scorePercent(
            { total: own.total, correct: own.correct, wrong: own.wrong ?? undefined },
            scoring
          )
        )
      : null;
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
  };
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
    expectedQuestionCount: input.totalQuestions && input.totalQuestions > 0 ? input.totalQuestions : null,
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
