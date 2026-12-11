import { uid as defaultUid } from '../../core/utils.ts';
import { scorePercent } from '../../domain/exams/simulation-score.ts';
import { cutoffPercent } from '../../domain/analytics/cutoff-reference.ts';
import {
  buildArchivedExamCycle,
  buildHistoricalExamFromPostExam,
  normalizePostExam,
} from '../../domain/planning/post-exam.ts';
import type {
  AppState,
  ArchivedExamCycle,
  ExamRecord,
  ProjectedScoreRange,
} from '../../core/types.ts';

export type PostExamTransitionMode = 'preEdital' | 'nextExam';

export interface HistoricalExamMetadataInput {
  institution: string;
  examName: string;
  role: string;
  board: string;
}

export interface ArchivePostExamCycleInput {
  state: AppState;
  today: string;
  transitionMode: PostExamTransitionMode;
  nextExamDate?: string | null;
  projectedRange?: ProjectedScoreRange | null;
  readinessAtClose?: number | null;
  registerHistoricalExam?: boolean;
  historicalExamMetadata?: HistoricalExamMetadataInput | null;
  createSafetyBackup?: () => Promise<unknown> | unknown;
  uid?: (prefix?: string) => string;
}

export interface ArchivePostExamCycleResult {
  ok: boolean;
  error?: string;
  cycle?: ArchivedExamCycle;
  historicalExamId?: string | null;
  duplicateExamSkipped?: boolean;
}

const norm = (value: unknown) =>
  String(value ?? '')
    .trim()
    .toLowerCase();

/**
 * Encerra o ciclo pós-prova atual: gera snapshot de segurança, arquiva o retrato imutável
 * em `state.archivedExamCycles`, opcionalmente registra a prova na Inteligência de Provas
 * (`coverage: 'unknown'`) e prepara a transição para pré-edital ou próxima prova-foco.
 */
export async function archivePostExamCycle(
  input: ArchivePostExamCycleInput
): Promise<ArchivePostExamCycleResult> {
  const {
    state,
    today,
    transitionMode,
    nextExamDate = null,
    projectedRange = null,
    readinessAtClose = null,
    registerHistoricalExam = false,
    historicalExamMetadata = null,
    createSafetyBackup,
    uid = defaultUid,
  } = input;

  const blueprint = state.examBlueprint;
  const examDate = state.examDate || blueprint?.examDate || null;
  if (!examDate) {
    return { ok: false, error: 'Nenhuma data de prova ativa para arquivar.' };
  }

  if (
    transitionMode === 'nextExam' &&
    (!nextExamDate || !/^\d{4}-\d{2}-\d{2}$/.test(nextExamDate))
  ) {
    return { ok: false, error: 'Informe uma data válida para a próxima prova.' };
  }

  const record = normalizePostExam(blueprint?.postExam);
  const scoring = blueprint?.scoringMode ?? null;
  const estimate =
    record?.total && record.correct != null
      ? Math.round(
          scorePercent(
            { total: record.total, correct: record.correct, wrong: record.wrong ?? undefined },
            scoring
          ) * 10
        ) / 10
      : null;

  let historicalExamId: string | null = null;
  let duplicateExamSkipped = false;

  if (registerHistoricalExam) {
    const meta = historicalExamMetadata;
    if (
      !meta ||
      !meta.institution?.trim() ||
      !meta.examName?.trim() ||
      !meta.role?.trim() ||
      !meta.board?.trim()
    ) {
      return {
        ok: false,
        error:
          'Preencha instituição, nome da prova, cargo e banca para registrar na Inteligência de Provas.',
      };
    }

    if (!Array.isArray(state.exams)) state.exams = [];
    const targetName = norm(meta.examName);
    const existing = state.exams.find(exam => {
      const record = exam as unknown as Record<string, unknown>;
      return norm(record?.examName) === targetName && record?.date === examDate;
    });

    if (existing) {
      historicalExamId = existing.id;
      duplicateExamSkipped = true;
    } else {
      const created = buildHistoricalExamFromPostExam({
        id: uid('exam'),
        institution: meta.institution,
        examName: meta.examName,
        role: meta.role,
        board: meta.board,
        examDate,
        totalQuestions: record?.total ?? null,
        examTags: blueprint?.activeExamTags || [],
      });
      state.exams.push(created as unknown as ExamRecord);
      historicalExamId = created.id;
    }
  }

  if (createSafetyBackup) {
    try {
      await createSafetyBackup();
    } catch {
      // Snapshot de segurança é melhor esforço; não bloqueia o arquivamento explícito do usuário.
    }
  }

  const cycle = buildArchivedExamCycle({
    id: uid('cycle'),
    examDate,
    archivedAt: today,
    banca: blueprint?.banca ?? null,
    scoring,
    activeExamTags: blueprint?.activeExamTags || [],
    record,
    estimate,
    cutoff: cutoffPercent(blueprint?.cutoff),
    targetScore: blueprint?.targetScore ?? null,
    projectedRange,
    readinessAtClose,
    historicalExamId,
  });

  if (!Array.isArray(state.archivedExamCycles)) {
    state.archivedExamCycles = [];
  }
  state.archivedExamCycles.push(cycle);

  if (blueprint) {
    blueprint.postExam = null;
    blueprint.protocolChecks = null;
    if (transitionMode === 'preEdital') {
      blueprint.preEdital = true;
      blueprint.examDate = null;
      state.examDate = '';
    } else {
      blueprint.preEdital = false;
      blueprint.examDate = nextExamDate;
      state.examDate = nextExamDate!;
    }
  }

  return {
    ok: true,
    cycle,
    historicalExamId,
    duplicateExamSkipped,
  };
}
