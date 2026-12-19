import type { AdaptiveReviewState } from '../domain/reviews.ts';
import type { SimulationScoring } from '../domain/exams/simulation-score.ts';
import type { ExamInterest } from '../domain/exams/exam-balance-policy.ts';
import type { StudyCycleQueue } from '../domain/planning/study-cycle-engine.ts';
/**
 * @fileoverview Definições de tipos centrais do StudyTrack para TypeScript e JSDoc.
 */

export type TopicStatus = 'Não iniciado' | 'Em andamento' | 'Revisão' | 'Concluído';

export type TopicDifficulty = 'Fácil' | 'Médio' | 'Difícil';

export type BookmarkResourceType = 'pdf' | 'video' | 'law' | 'other';

export interface TopicBookmark {
  readonly resourceType: BookmarkResourceType;
  readonly label: string;
  readonly currentUnit: number | null;
  readonly totalUnits: number | null;
  readonly positionText: string;
  readonly customPracticeUrl?: string;
  readonly updatedAt: string;
}

export interface TopicStageChecklist {
  theoryDone?: boolean;
  summaryDone?: boolean;
  lawOrNotesDone?: boolean;
  questionsDone?: boolean;
}

export interface Topic {
  id: string;
  name: string;
  link?: string;
  status: TopicStatus;
  archived?: boolean;
  archivedAt?: string | null;
  /** Left out by the syllabus triage: out of planning and suggestions, still counted in analytics. */
  outOfStrategy?: boolean;
  outOfStrategyAt?: string | null;
  notes?: string;
  tags?: string[];
  difficulty?: TopicDifficulty;
  createdAt?: string;
  firstCompletedAt?: string | null;
  lastCompletedAt?: string | null;
  completionCount?: number;
  lastReviewedAt?: string | null;
  reviewCount?: number;
  examImportance?: number | null;
  estimatedStudyMinutes?: number | null;
  prerequisites?: string[];
  fieldOrigins?: Record<string, string>;
  bookmark?: TopicBookmark | null;
  stageChecklist?: TopicStageChecklist | null;
  customPracticeUrl?: string;
  examTags?: string[];
  examMetrics?: Record<string, ExamMetric>;
  examImportanceEstimates?: Record<string, number>;
  adaptiveReview?: AdaptiveReviewState | null;
  completedAt?: string | null;
  /** Última leitura dedicada de Lei Seca / Jurisprudência (YYYY-MM-DD). */
  lastLawReadAt?: string | null;
  /** Sinalizador de alteração legislativa / súmula recente pendente de revisão. */
  legislativeUpdatePending?: boolean;
  /** Nota breve sobre a alteração legislativa ou súmula. */
  legislativeUpdateNote?: string | null;
}

export interface Subject {
  id: string;
  name: string;
  collapsed: boolean;
  archived: boolean;
  archivedAt: string | null;
  createdAt: string;
  topics: Topic[];
  examMetrics?: Record<string, ExamMetric>;
  /** Palette slot 1–8 (see domain/subjects/subject-color.ts). */
  color?: number;
}

export interface QuestionRecord {
  id: string;
  date: string;
  subjectId: string;
  topicId: string | null;
  resolved: number;
  correct: number;
  errorBreakdown?: Record<string, number>;
  errorCategory?: string | null;
  recommendationId?: string | null;
  createdAt?: string;
  studySessionId?: string | null;
  /** Banca das questões do bloco; ausente em registros antigos (banca não informada). */
  banca?: string | null;
  /** Tempo gasto no bloco, em minutos. */
  minutes?: number | null;
  /** Questões já resolvidas antes: o acerto delas não mede domínio novo. */
  retry?: boolean;
  /** Deixadas em branco (prova certo/errado): contam em `resolved`, não são erro. Ausente: não informado. */
  blank?: number | null;
}

export type ErrorFlashcardStatus = 'pending' | 'reviewing' | 'mastered' | 'suspended';
export type FlashcardRating = 'again' | 'hard' | 'good' | 'easy';
export type ErrorFlashcardQuestionType = 'open' | 'multiple_choice' | 'true_false' | 'cloze';
export type ErrorFlashcardDifficulty = 'easy' | 'medium' | 'hard';

export interface ImageOcclusionMask {
  id: string;
  /** Coordenadas normalizadas (0..100%) relativas às dimensões da imagem, independentes de viewport. */
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  label?: string;
}

export interface ErrorFlashcardReviewEntry {
  date: string;
  rating: FlashcardRating;
  correct: boolean;
  pickedOption?: string | null;
  wasGuess?: boolean;
}

export interface ErrorFlashcard {
  id: string;
  topicId: string;
  subjectId: string;
  questionId?: string | null;
  simulationId?: string | null;
  statementSummary: string;
  clozeText?: string | null;
  bancaTrap?: string;
  correctConcept: string;
  errorCategory?: string;
  /** Referência normativa ou ID da questão (ex.: CF art. 37 §6º, TEC #123456). */
  reference?: string | null;
  /** Banca examinadora associada ao erro (para aquecimento pré-prova). */
  banca?: string | null;
  questionType?: ErrorFlashcardQuestionType;
  alternatives?: string[];
  correctOption?: string | null;
  markedOption?: string | null;
  difficulty?: ErrorFlashcardDifficulty;
  tags?: string[];
  errorDate?: string | null;
  reviewHistory?: ErrorFlashcardReviewEntry[];
  imageId?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
  imageMasks?: ImageOcclusionMask[];
  imageCloudPath?: string | null;
  imageSha256?: string | null;
  lapseCount?: number;
  isLeech?: boolean;
  suspendedAt?: string | null;
  status: ErrorFlashcardStatus;
  reviewCount: number;
  consecutiveSuccesses: number;
  lastReviewedAt?: string | null;
  nextReviewDate?: string | null;
  intervalDays: number;
  easeFactor: number;
  createdAt: string;
}

export interface SimulationBreakdownItem {
  id: string;
  subjectId: string | null;
  /** Nome antigo de subjectId, ainda presente em backups antigos. */
  disciplinaId?: string | null;
  correct: number;
  total: number;
  /** Erradas; sem o campo, nenhuma questão ficou em branco. */
  wrong?: number | null;
  /** Minutos gastos especificamente nesta disciplina durante o simulado. */
  durationMinutes?: number | null;
}

export interface SimulationRecord {
  id: string;
  nome: string;
  date: string;
  correct: number;
  total: number;
  wrong?: number | null;
  /** 'certo-errado': um erro anula um acerto (Cebraspe). Ausente: acerto simples. */
  scoring?: SimulationScoring;
  /** Tempo gasto na prova, em minutos. */
  durationMinutes?: number | null;
  /** Questões respondidas no chute e quantas delas acertaram. */
  guessed?: number | null;
  guessedCorrect?: number | null;
  breakdown?: SimulationBreakdownItem[];
  /** Ordem em que os blocos ou disciplinas foram resolvidos (ids de bloco ou de disciplina). */
  blockOrder?: string[] | null;
  /** Bloco ou disciplina em que o tempo acabou; null quando não faltou tempo. */
  timeShortageId?: string | null;
  /** Itens deixados em branco por falta de tempo, distintos do branco estratégico. */
  blankByTimeCount?: number | null;
  createdAt?: string;
}

export type StudyActivityType = 'study' | 'review' | 'questions' | 'simulation';

export type StudySessionOrigin = 'regular' | 'cycle' | 'quick' | 'copilot';

export type LearningJournalTag = 'entendi' | 'duvida' | 'pegadinha' | 'revisar' | 'estrategia';

export interface LearningJournalEntry {
  id: string;
  examId: string | null;
  sessionId: string | null;
  subjectId: string | null;
  subjectNameSnapshot: string;
  topicId: string | null;
  topicNameSnapshot: string;
  localDate: string;
  difficultyRating: 'easy' | 'medium' | 'hard' | null;
  energyRating: 'high' | 'normal' | 'low' | null;
  tags: LearningJournalTag[];
  note: string;
  nextStep: string;
  createdAt: string;
  updatedAt: string;
}

export interface TopicEquivalenceRecord {
  id: string;
  topicId: string;
  preservedOriginalName: string;
  canonicalTopicId: string;
  canonicalName: string;
  source: 'manual' | 'catalog';
  confirmedAt: string;
}

export type StudyMaterialKind = 'pdf' | 'video' | 'article' | 'questions' | 'other';

export interface StudyMaterial {
  id: string;
  examId?: string | null;
  subjectId: string;
  topicId?: string | null;
  title: string;
  kind: StudyMaterialKind;
  url?: string | null;
  isPrimary: boolean;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StudySession {
  id: string;
  date: string;
  subjectId: string;
  topicId: string | null;
  durationSeconds: number;
  type?: StudyActivityType;
  source?: string;
  origin?: StudySessionOrigin | null;
  cycleId?: string | null;
  cycleVersion?: number | null;
  cycleBlockId?: string | null;
  planItemId?: string | null;
  recommendationId?: string | null;
  createdAt?: string;
  startedAt?: string | null;
  questionsResolved?: number;
  focusLevel?: 'deep' | 'normal' | 'distracted';
  energyLevel?: 'high' | 'normal' | 'low';
  pagesRead?: number;
  videoBlocksCompleted?: number;
  endUnit?: number | null;
}

export interface ReadinessSnapshot {
  date: string;
  score: number;
  confidence: number;
  factors: Record<string, number>;
  algorithmVersion: string;
  /** Ausente nos registros anteriores às várias provas: valem como a primeira prova. */
  examProfileId?: string | null;
}

export interface Clock {
  readonly now: () => Date;
  readonly nowISO: () => string;
  readonly today: () => string;
  readonly timestamp: () => number;
}

export type ExamPriority = 'low' | 'normal' | 'high';

export interface ExamBlockConfig {
  id: string;
  name: string;
  /** Nota mínima eliminatória do bloco, em % (0–100). */
  minScore?: number | null;
}

export interface ExamBlueprintSubject {
  subjectId: string | null;
  expectedQuestions: number;
  questionWeight: number;
  priority: ExamPriority;
  masteryTarget: number | null;
  accuracyTarget?: number | null;
  sourceRef?: string | null;
  official?: boolean;
  mappingType?: string | null;
  /** Nota mínima eliminatória da disciplina, em % (mesma escala da nota do simulado). */
  minScore?: number | null;
  /** Identificador opcional do bloco eliminatório (ex.: P1 Básicos, P2 Específicos). */
  blockId?: string | null;
}

export type ExamExtraPhaseKind = 'taf' | 'titulos' | 'oral' | 'psicotecnico' | 'outro';

export interface ExamExtraPhase {
  id: string;
  kind: ExamExtraPhaseKind;
  title: string;
  date?: string | null;
  targetMark?: string;
  completed: boolean;
}

export interface ExamBlueprint {
  examDate: string | null;
  targetScore: number;
  masteryTarget: number;
  activeExamTags: string[];
  configuredAt: string | null;
  subjects: ExamBlueprintSubject[];
  /** Blocos eliminatórios opcionais da prova (ex.: Básicos / Específicos). */
  blocks?: ExamBlockConfig[];
  /** Tipo de prova usado como padrão nos simulados novos. */
  scoringMode?: SimulationScoring;
  /** Edital ainda não publicado: estudo da base comum, sem data nem prazo. */
  preEdital?: boolean;
  /** Nota mínima eliminatória da discursiva, em %. */
  essayMinPercent?: number | null;
  /** Pontuação máxima da prova discursiva (ex.: 40 ou 100). */
  essayMaxScore?: number | null;
  /** Peso percentual da discursiva na nota final composta (0 a 100). */
  essayWeightPercent?: number | null;
  /** Banca que aplica a prova, na grafia de normalizeBanca. */
  banca?: string | null;
  /** Duração total da prova objetiva, em minutos. */
  durationMinutes?: number | null;
  /** Reserva estimada (min) para discursiva e marcação do cartão-resposta. */
  overheadMinutes?: number | null;
  /** Nota de corte de referência informada pelo aluno, na escala em que ele a conhece. */
  cutoff?: ExamCutoff | null;
  /** Itens marcados do protocolo da semana da prova, válidos só para esta data de prova. */
  protocolChecks?: { examDate: string; keys: string[] } | null;
  /** Gabarito preliminar e prazo de recurso da prova de `examDate`. */
  postExam?: PostExamRecord | null;
  /** Outras fases do concurso (TAF, títulos, prova oral), em checklist simples. */
  extraPhases?: ExamExtraPhase[];
}

export type ExamProfileStatus = 'ativa' | 'realizada' | 'arquivada';

/** Prova-alvo; reaproveita os campos do plano de prova, sem as tags legadas. */
export interface ExamProfile extends Omit<ExamBlueprint, 'activeExamTags'> {
  id: string;
  name: string;
  interest: ExamInterest;
  status: ExamProfileStatus;
  /** Prova sem edital: considera todo o conteúdo cadastrado. */
  allContent?: boolean;
}

export type PostExamAppealStatus = 'preparando' | 'enviado' | 'deferido' | 'indeferido';

export interface PostExamBreakdownItem {
  subjectId: string;
  total: number;
  correct: number;
  wrong: number | null;
}

export interface PostExamAppeal {
  id: string;
  question: string;
  subjectId: string | null;
  reason: string;
  status: PostExamAppealStatus;
}

export interface PostExamRecord {
  examDate: string;
  total: number | null;
  correct: number | null;
  wrong: number | null;
  appealDeadline: string | null;
  breakdown?: PostExamBreakdownItem[];
  appeals?: PostExamAppeal[];
}

/** Faixa da projeção de nota (em %) emitida antes da prova. */
export interface ProjectedScoreRange {
  date: string;
  low: number;
  central: number;
  high: number;
}

/**
 * Retrato imutável de uma preparação encerrada depois da prova. Nunca é recalculado:
 * mudanças posteriores em metas, pesos ou algoritmos não o alteram.
 */
export interface ArchivedExamCycle {
  id: string;
  examDate: string;
  /** Data civil local do arquivamento (AAAA-MM-DD). */
  archivedAt: string;
  banca: string | null;
  scoring: SimulationScoring | null;
  activeExamTags: string[];
  total: number | null;
  correct: number | null;
  wrong: number | null;
  /** Nota estimada pelo gabarito preliminar, em %. */
  estimate: number | null;
  cutoff: number | null;
  targetScore: number | null;
  projectedRange: ProjectedScoreRange | null;
  readinessAtClose: number | null;
  /** Prova registrada na Inteligência de Provas a partir deste ciclo, se houver. */
  historicalExamId: string | null;
  breakdown?: PostExamBreakdownItem[];
  appeals?: PostExamAppeal[];
}

export type SleepQuality = 'good' | 'ok' | 'poor';

/** Como foi a noite antes de `date`: um toque por dia, na aba Hoje. */
export interface SleepEntry {
  date: string;
  quality: SleepQuality;
}

/** Lei do Caderno de leis: progresso por artigo e voltas de leitura. */
export interface LawRecord {
  id: string;
  name: string;
  subjectId: string | null;
  totalArticles: number | null;
  /** Último artigo lido na volta atual; 0 antes de começar a volta. */
  currentArticle: number;
  /** Voltas completas. */
  laps: number;
  lastReadAt: string | null;
  lapCompletedAt: string | null;
  createdAt: string;
  /** Recorte inicial e final de artigos cobrados no edital (ex.: Arts. 37 a 41). */
  startArticle?: number | null;
  endArticle?: number | null;
  /** Artigos de maior incidência da norma. */
  hotArticles?: string | null;
  /** Tópicos do edital vinculados a esta norma. */
  topicIds?: string[];
}

export type JurisprudenceKind =
  | 'informativo_stf'
  | 'informativo_stj'
  | 'sumula_vinculante'
  | 'sumula_stj'
  | 'sumula_stf'
  | 'sumula_tst'
  | 'tema_repetitivo';

/** Registro de Informativo STF/STJ, Súmula ou Tema Repetitivo com revisão espaçada. */
export interface JurisprudenceRecord {
  id: string;
  kind: JurisprudenceKind;
  code: string;
  title: string;
  thesisSummary: string;
  subjectId: string | null;
  topicId: string | null;
  laps: number;
  lastReadAt: string | null;
  nextReviewDate: string | null;
  createdAt: string;
}

export interface ExamCutoff {
  score: number;
  maxScore: number;
  year?: number | null;
}

export interface TimerStrategy {
  label: string;
  steps: Array<{ label: string; minutes: number; status?: string }>;
}

export interface ActiveTimerState {
  startedAt: string | null;
  runStartedAt: string | null;
  accumulatedSeconds: number;
  isRunning: boolean;
  subjectId: string | null;
  topicId: string | null;
  type: StudyActivityType | string;
  hiddenAt: string | null;
  planItemId: string | null;
  targetMinutes: number | null;
  strategy: TimerStrategy | null;
  strategyStep: number;
  recommendationId: string | null;
  recommendationSource: string | null;
  recommendationType: string | null;
  prioritySnapshot: number | null;
  sessionOrigin?: StudySessionOrigin | null;
  cycleId?: string | null;
  cycleBlockId?: string | null;
}

export type CalendarActivityKind = 'task' | 'mock_exam' | 'essay' | 'event' | 'manual_review';

export type CalendarRecurrenceRule = 'none' | 'weekly' | 'biweekly' | 'monthly';

export type EssayKind = 'redacao' | 'questao_discursiva' | 'estudo_caso' | 'peca_tecnica';
export type EssayScoringMode = 'padrao' | 'cebraspe_linhas';

export interface CalendarItem {
  id: string;
  date: string;
  status: string;
  kind?: CalendarActivityKind;
  title?: string | null;
  description?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  estimatedMinutes?: number | null;
  recurrence?: CalendarRecurrenceRule | null;
  subjectId?: string | null;
  topicId?: string | null;
  reviewType?: string | null;
  location?: string | null;
  externalUrl?: string | null;
  linkedSimulationId?: string | null;
  essayTheme?: string | null;
  essayScore?: number | null;
  essayMaxScore?: number | null;
  essayStatus?: 'draft' | 'written' | 'graded' | null;
  /** Nota por critério da discursiva, em % (conteúdo, estrutura, linguagem). */
  essayContent?: number | null;
  essayStructure?: number | null;
  essayLanguage?: number | null;
  essayKind?: EssayKind | null;
  essayScoringMode?: EssayScoringMode | null;
  essayLinesWritten?: number | null;
  essayGrammarErrors?: number | null;
  essayErrorWeight?: number | null;
  examId?: string | null;
  week?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ReviewAgendaItem {
  id: string;
  date: string;
  status: string;
  subjectId?: string | null;
  topicId?: string | null;
  /** Legacy reference kept by old backups. */
  topicRef?: string | null;
  /** Legacy topic label kept by old backups. */
  topic?: string | null;
  tipo?: string | null;
  suggestedDate?: string | null;
  baseIntervalDays?: number | null;
  adaptive?: boolean;
  manualDate?: boolean;
  adaptiveReason?: string | null;
  adaptiveState?: AdaptiveReviewState | null;
  lastRating?: string | null;
  createdAt?: string | null;
  completedAt?: string | null;
}

export interface ExamRecord {
  id: string;
}

export interface ExamQuestionRecord {
  id: string;
}

export interface PlanningCapacityEntry {
  id?: string;
}

export interface ProgressHistoryEntry {
  date: string;
  pct: number;
}

export interface ProjectionSnapshot {
  id: string;
}

export interface DailyPlanItem {
  id: string;
  subjectId: string | null;
  topicId: string | null;
  type: StudyActivityType | string;
  plannedMinutes: number;
  executedSeconds: number;
  status: string;
  sessionIds: string[];
  recommendationId?: string | null;
  studyPlanId?: string | null;
  studyPlanItemId?: string | null;
  generationOperationId?: string | null;
  rescheduleOperationId?: string | null;
  rescheduledFromId?: string | null;
  rescheduleCount?: number;
  originalDate?: string | null;
  currentDate?: string | null;
  skippedReason?: string | null;
  startedAt?: string | null;
  subjectName?: string;
  topicName?: string;
  score?: number;
  tier?: string;
  position?: number;
  statusIcon?: string;
  statusLabel?: string;
  reason?: string;
  action?: string;
  recommendedQuestions?: number;
  createdAt?: string | null;
  prioritySnapshot?: Record<string, unknown> | null;
  executionSnapshot?: Record<string, unknown> | null;
  /** Minutos de teoria encerrados antes do previsto ao marcar "Terminei este tópico". */
  closedEarlyMinutes?: number;
}

export interface StudyPlanOperation {
  id?: string;
}

export interface DailyPlan {
  id: string;
  date: string;
  availableMinutes: number;
  plannedMinutes: number;
  items: DailyPlanItem[];
  studyPlanId?: string | null;
  generationOperationId?: string | null;
  flexMinutes?: number;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface StudyPlan {
  id: string;
  number?: string;
  undoneAt?: string | null;
  dailyPlanOperations?: StudyPlanOperation[];
}

export interface PlanAdjustment {
  id: string;
  status: string;
  changes: Record<string, unknown>[];
  redistributedMinutes?: number;
  discardedMinutes?: number;
  confirmedAt?: string | null;
  undoneAt?: string | null;
}

export interface AdaptivePlanningEntry {
  id: string;
  status: string;
  planId?: string | null;
  createdAt?: string | null;
  decidedAt?: string | null;
  reasons?: string[];
  sourceSubjectId?: string | null;
  sourceName?: string | null;
  sourceBefore?: number | null;
  sourceAfter?: number | null;
  targetSubjectId?: string | null;
  targetName?: string | null;
  targetBefore?: number | null;
  targetAfter?: number | null;
  explanationSnapshot?: Record<string, unknown> | null;
}

export interface RecommendationFeedback {
  recommendationId: string;
  subjectId?: string | null;
  topicId?: string | null;
  recommendedAction?: string;
  accepted?: boolean;
  completed?: boolean;
  useful?: boolean | null;
  score?: number | null;
  confidence?: number | null;
  algorithmVersion?: number;
  createdAt?: string | null;
  shownAt?: string | null;
  ratedAt?: string | null;
  snapshot?: Record<string, unknown> | null;
  baseline?: ({ measuredAt?: string } & Record<string, unknown>) | null;
  outcome?: ({ state?: string } & Record<string, unknown>) | null;
}

export interface RecommendationHistoryEntry {
  id: string;
  subjectId?: string | null;
  topicId?: string | null;
}

export interface WeeklyCloseSnapshot {
  id?: string;
  examProfileId?: string | null;
}

export interface AlertState {
  alertId: string;
  dismissedUntil: string | null;
  resolvedAt: string | null;
}

export interface TopicHistoryEvent {
  id?: string;
  type?: string;
  date?: string;
  localDate?: string;
  subjectId?: string | null;
  topicId?: string | null;
}

export interface SubjectGoal {
  id: string;
  subjectId?: string;
  meta: number;
}

export interface Metas {
  /** Banca escolhida no assistente; prevalece sobre examBlueprint.banca. */
  examBanca?: string | null;
  semanal: number;
  mensal: number;
  questoesSemanal: number;
  simuladosSemanal: number;
  metaAprovacao: number;
  consistenciaSemanal: number;
  aderenciaSemanal: number | null;
  orcamentoRevisaoPct?: number | null;
  /** Meta de retenção das revisões (85, 90 ou 95%); ausente vale 90%. */
  retencaoAlvo?: number | null;
  horasDiarias: number;
  horasPorDia: Record<string, number>;
}

export interface ExamMetric {
  expectedQuestions?: number;
  questionWeight?: number;
  mappingType?: string;
  delta?: number;
  available?: boolean;
  official?: boolean;
  raw?: unknown;
}

export interface AppState {
  schemaVersion: number;
  subjects: Subject[];
  calendar: CalendarItem[];
  reviewAgenda: ReviewAgendaItem[];
  questoes: QuestionRecord[];
  simulados: SimulationRecord[];
  exams: ExamRecord[];
  examQuestions: ExamQuestionRecord[];
  planningCapacityHistory: PlanningCapacityEntry[];
  executionMode: string;
  metas: Metas;
  examDate: string;
  examBlueprint: ExamBlueprint;
  examProfiles: ExamProfile[];
  examFocusId: string | null;
  /** Prova escolhida a mão para o foco; null = automático. */
  examFocusOverride: string | null;
  algorithmVersions: Record<string, number>;
  progressHistory: ProgressHistoryEntry[];
  readinessSnapshots: ReadinessSnapshot[];
  projectionSnapshots: ProjectionSnapshot[];
  studySessions: StudySession[];
  dailyPlans: DailyPlan[];
  studyPlans: StudyPlan[];
  planAdjustments: PlanAdjustment[];
  adaptivePlanningHistory: AdaptivePlanningEntry[];
  recommendationFeedback: RecommendationFeedback[];
  recommendationHistory: RecommendationHistoryEntry[];
  weeklyCloseSnapshots: WeeklyCloseSnapshot[];
  alertStates: AlertState[];
  activeTimer: ActiveTimerState;
  topicHistory: TopicHistoryEvent[];
  /** Campo legado, sem uso: chaves antigas que não correspondem às conquistas atuais. */
  achievementsUnlocked: Record<string, unknown>;
  /** Quando cada conquista foi desbloqueada (gravado uma vez, nunca recalculado). */
  achievementUnlocks: Record<
    string,
    { unlockedAt: string | null; source: 'live' | 'migrated'; recordedAt?: string }
  >;
  /** Falso até a primeira leitura: o que já estava cumprido entra como migrado, sem aviso. */
  achievementsBaselined: boolean;
  metasPorDisciplina: SubjectGoal[];
  errorFlashcards?: ErrorFlashcard[];
  dismissedFlashcardDraftIds?: string[];
  learningJournal?: LearningJournalEntry[];
  topicEquivalences?: TopicEquivalenceRecord[];
  studyMaterials?: StudyMaterial[];
  lawNotebook?: LawRecord[];
  jurisprudenceNotebook?: JurisprudenceRecord[];
  sleepLog?: SleepEntry[];
  studyCycle?: StudyCycleQueue | null;
  /** Ciclos de preparação encerrados depois da prova (v38). */
  archivedExamCycles?: ArchivedExamCycle[];
  lastBackupAt: string | null;
  /** When the user last downloaded a backup file (F7); lastBackupAt is the automatic in-browser copy. */
  lastExportAt?: string | null;
  updatedAt: string | null;
}

export interface DocumentPictureInPictureOptions {
  width?: number;
  height?: number;
}

export interface DocumentPictureInPicture {
  requestWindow(options?: DocumentPictureInPictureOptions): Promise<Window>;
  readonly window?: Window | null;
}

declare global {
  // Preserva compatibilidade com JSDoc nos arquivos .js ainda não migrados
  type TopicStatusGlobal = TopicStatus;
  var documentPictureInPicture: DocumentPictureInPicture | undefined;
}
