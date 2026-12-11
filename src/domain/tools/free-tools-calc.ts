/**
 * Regras puras e determinísticas das ferramentas gratuitas (/ferramentas/*).
 * Sem dependências de DOM, Preact, window ou timezone implícito.
 */

import { addLocalDays, daysBetweenCalendarDates, parseLocalDate } from '../../core/date-utils.js';

export interface HoursUntilExamInput {
  startDate: string;
  examDate: string;
  weekdayHours: number;
  weekendHours: number;
  bufferPercent?: number;
}

export interface HoursUntilExamResult {
  validRange: boolean;
  totalDays: number;
  weekdaysCount: number;
  weekendDaysCount: number;
  grossHours: number;
  netHours: number;
  weeklyAverageHours: number;
  blocks50Min: number;
  theoryHours: number;
  questionsHours: number;
  reviewHours: number;
}

const clampNumber = (value: number, min: number, max: number): number => {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
};

const round1 = (value: number): number => Math.round(value * 10) / 10;

/**
 * Calcula dias úteis, fins de semana e horas líquidas entre duas datas civis YYYY-MM-DD.
 */
export function calculateHoursUntilExam(input: HoursUntilExamInput): HoursUntilExamResult {
  const totalDays = daysBetweenCalendarDates(input.startDate, input.examDate);
  const start = parseLocalDate(input.startDate);
  if (totalDays === null || totalDays <= 0 || !start) {
    return {
      validRange: false,
      totalDays: Math.max(0, totalDays ?? 0),
      weekdaysCount: 0,
      weekendDaysCount: 0,
      grossHours: 0,
      netHours: 0,
      weeklyAverageHours: 0,
      blocks50Min: 0,
      theoryHours: 0,
      questionsHours: 0,
      reviewHours: 0,
    };
  }

  let weekdaysCount = 0;
  let weekendDaysCount = 0;
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12, 0, 0, 0);
  // Conta do dia inicial até a véspera da prova (exclui o dia da prova).
  for (let i = 0; i < totalDays; i++) {
    const day = cursor.getDay();
    if (day === 0 || day === 6) {
      weekendDaysCount += 1;
    } else {
      weekdaysCount += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  const weekdayHours = clampNumber(input.weekdayHours, 0, 16);
  const weekendHours = clampNumber(input.weekendHours, 0, 16);
  const bufferPercent = clampNumber(input.bufferPercent ?? 10, 0, 50);

  const grossHours = weekdaysCount * weekdayHours + weekendDaysCount * weekendHours;
  const netHours = grossHours * (1 - bufferPercent / 100);
  const weeks = Math.max(1 / 7, totalDays / 7);

  return {
    validRange: true,
    totalDays,
    weekdaysCount,
    weekendDaysCount,
    grossHours: round1(grossHours),
    netHours: round1(netHours),
    weeklyAverageHours: round1(netHours / weeks),
    blocks50Min: Math.floor((netHours * 60) / 50),
    theoryHours: round1(netHours * 0.6),
    questionsHours: round1(netHours * 0.25),
    reviewHours: round1(netHours * 0.15),
  };
}

export interface CycleSubjectInput {
  name: string;
  weight: number;
  difficulty: 1 | 2 | 3;
}

export interface CycleSubjectAllocation {
  name: string;
  weight: number;
  difficulty: 1 | 2 | 3;
  sharePercent: number;
  hoursPerWeek: number;
  blocks: number;
}

export interface WeightedStudyCycleResult {
  weeklyHours: number;
  blockMinutes: number;
  totalBlocks: number;
  /** Duração de uma volta completa; pode passar da carga semanal (mínimo 1 bloco por matéria). */
  cycleHours: number;
  /** Semanas necessárias para fechar uma volta com a carga informada. */
  weeksPerCycle: number;
  allocations: CycleSubjectAllocation[];
  sequence: string[];
}

const DIFFICULTY_MULTIPLIER: Record<1 | 2 | 3, number> = {
  1: 0.85,
  2: 1.0,
  3: 1.25,
};

/**
 * Distribui horas semanais em blocos proporcionais ao peso × dificuldade e intercala a fila.
 */
export function generateWeightedStudyCycle(input: {
  weeklyHours: number;
  blockMinutes: number;
  subjects: readonly CycleSubjectInput[];
}): WeightedStudyCycleResult {
  const weeklyHours = clampNumber(input.weeklyHours, 1, 80);
  const blockMinutes = clampNumber(input.blockMinutes, 25, 120);
  const cleanSubjects = input.subjects
    .map(subject => ({
      name: subject.name.trim() || 'Disciplina sem nome',
      weight: clampNumber(subject.weight, 0.1, 100),
      difficulty: subject.difficulty,
      score:
        clampNumber(subject.weight, 0.1, 100) * (DIFFICULTY_MULTIPLIER[subject.difficulty] ?? 1),
    }))
    .filter(item => item.name.length > 0);

  if (cleanSubjects.length === 0) {
    return {
      weeklyHours,
      blockMinutes,
      totalBlocks: 0,
      cycleHours: 0,
      weeksPerCycle: 0,
      allocations: [],
      sequence: [],
    };
  }

  const totalScore = cleanSubjects.reduce((sum, item) => sum + item.score, 0);
  const targetBlocks = Math.max(
    cleanSubjects.length,
    Math.round((weeklyHours * 60) / blockMinutes)
  );

  const rawBlocks = cleanSubjects.map(item => {
    const share = item.score / totalScore;
    const exact = share * targetBlocks;
    return {
      ...item,
      sharePercent: round1(share * 100),
      floor: Math.max(1, Math.floor(exact)),
      remainder: exact - Math.floor(exact),
    };
  });

  let allocated = rawBlocks.reduce((sum, item) => sum + item.floor, 0);
  const byRemainder = [...rawBlocks].sort((a, b) => b.remainder - a.remainder);
  let idx = 0;
  while (allocated < targetBlocks && byRemainder.length > 0) {
    byRemainder[idx % byRemainder.length].floor += 1;
    allocated += 1;
    idx += 1;
  }
  while (allocated > targetBlocks) {
    const candidate = [...rawBlocks]
      .filter(item => item.floor > 1)
      .sort((a, b) => a.remainder - b.remainder)[0];
    if (!candidate) break;
    candidate.floor -= 1;
    allocated -= 1;
  }

  const allocations: CycleSubjectAllocation[] = rawBlocks.map(item => ({
    name: item.name,
    weight: item.weight,
    difficulty: item.difficulty,
    sharePercent: item.sharePercent,
    blocks: item.floor,
    hoursPerWeek: round1((item.floor * blockMinutes) / 60),
  }));

  // Intercala blocos para que disciplinas não apareçam repetidas em sequência quando há 2+ matérias.
  const remaining = allocations.map(item => ({ name: item.name, left: item.blocks }));
  const sequence: string[] = [];
  let lastPicked = '';
  const totalSlots = remaining.reduce((sum, item) => sum + item.left, 0);

  for (let i = 0; i < totalSlots; i++) {
    const candidates = remaining
      .filter(item => item.left > 0 && item.name !== lastPicked)
      .sort((a, b) => b.left - a.left);
    const chosen =
      candidates[0] ?? remaining.filter(item => item.left > 0).sort((a, b) => b.left - a.left)[0];
    if (!chosen) break;
    sequence.push(chosen.name);
    chosen.left -= 1;
    lastPicked = chosen.name;
  }

  const cycleHours = round1((sequence.length * blockMinutes) / 60);
  return {
    weeklyHours,
    blockMinutes,
    totalBlocks: sequence.length,
    cycleHours,
    weeksPerCycle: round1(cycleHours / weeklyHours),
    allocations,
    sequence,
  };
}

export interface CebraspeScoreInput {
  totalItems: number;
  correct: number;
  wrong: number;
  penaltyRatio?: number;
  doubtItems: number;
  estimatedDoubtAccuracy: number;
}

export interface CebraspeScoreResult {
  totalItems: number;
  correct: number;
  wrong: number;
  blank: number;
  doubtItems: number;
  netScore: number;
  netPercent: number;
  breakEvenPercent: number;
  expectedDoubtDelta: number;
  projectedNetScore: number;
  verdict: 'responder' | 'equilibrio' | 'deixar_em_branco';
}

/**
 * Calcula nota líquida Cebraspe (Certo/Errado), ponto de equilíbrio e valor esperado do chute.
 */
export function calculateCebraspeNetScore(input: CebraspeScoreInput): CebraspeScoreResult {
  const totalItems = Math.max(1, Math.round(clampNumber(input.totalItems, 1, 500)));
  const correct = Math.min(totalItems, Math.max(0, Math.round(input.correct)));
  const maxWrong = Math.max(0, totalItems - correct);
  const wrong = Math.min(maxWrong, Math.max(0, Math.round(input.wrong)));
  const blank = Math.max(0, totalItems - correct - wrong);
  const penaltyRatio = clampNumber(input.penaltyRatio ?? 1, 0.25, 2);

  const netScore = round1(correct - wrong * penaltyRatio);
  const netPercent = round1((netScore / totalItems) * 100);
  const breakEvenPercent = round1((penaltyRatio / (1 + penaltyRatio)) * 100);

  // Dúvidas são itens ainda não respondidos: nunca passam do total em branco.
  const doubtItems = Math.min(blank, Math.max(0, Math.round(input.doubtItems)));
  const p = clampNumber(input.estimatedDoubtAccuracy, 0, 100) / 100;
  const expectedPerItem = p * 1 - (1 - p) * penaltyRatio;
  const expectedDoubtDelta = round1(doubtItems * expectedPerItem);
  const projectedNetScore = round1(netScore + expectedDoubtDelta);

  const verdict: CebraspeScoreResult['verdict'] =
    expectedPerItem > 0.04
      ? 'responder'
      : expectedPerItem < -0.04
        ? 'deixar_em_branco'
        : 'equilibrio';

  return {
    totalItems,
    correct,
    wrong,
    blank,
    doubtItems,
    netScore,
    netPercent,
    breakEvenPercent,
    expectedDoubtDelta,
    projectedNetScore,
    verdict,
  };
}

export interface WeightedDisciplineInput {
  name: string;
  questions: number;
  questionWeight: number;
  accuracyPercent: number;
}

export interface WeightedDisciplineBreakdown {
  name: string;
  questions: number;
  questionWeight: number;
  accuracyPercent: number;
  estimatedCorrect: number;
  pointsEarned: number;
  maxPoints: number;
  shareOfTotalPoints: number;
  marginalGain10pp: number;
}

export interface WeightedExamScoreResult {
  totalQuestions: number;
  estimatedCorrectTotal: number;
  rawAccuracyPercent: number;
  weightedPointsEarned: number;
  weightedMaxPoints: number;
  weightedAccuracyPercent: number;
  rows: WeightedDisciplineBreakdown[];
  topLeverageSubject: string | null;
}

/**
 * Calcula nota ponderada pelos pesos do edital e ranqueia onde +10 p.p. de acerto dá maior retorno.
 */
export function calculateWeightedExamScore(
  disciplines: readonly WeightedDisciplineInput[]
): WeightedExamScoreResult {
  const clean = disciplines
    .map(item => ({
      name: item.name.trim() || 'Disciplina',
      questions: Math.max(1, Math.round(clampNumber(item.questions, 1, 300))),
      questionWeight: clampNumber(item.questionWeight, 0.25, 20),
      accuracyPercent: clampNumber(item.accuracyPercent, 0, 100),
    }))
    .filter(item => item.name.length > 0);

  if (clean.length === 0) {
    return {
      totalQuestions: 0,
      estimatedCorrectTotal: 0,
      rawAccuracyPercent: 0,
      weightedPointsEarned: 0,
      weightedMaxPoints: 0,
      weightedAccuracyPercent: 0,
      rows: [],
      topLeverageSubject: null,
    };
  }

  const totalQuestions = clean.reduce((sum, item) => sum + item.questions, 0);
  const weightedMaxPoints = clean.reduce(
    (sum, item) => sum + item.questions * item.questionWeight,
    0
  );

  let estimatedCorrectTotal = 0;
  let weightedPointsEarned = 0;

  const rows: WeightedDisciplineBreakdown[] = clean.map(item => {
    const estimatedCorrect = (item.questions * item.accuracyPercent) / 100;
    const maxPoints = item.questions * item.questionWeight;
    const pointsEarned = estimatedCorrect * item.questionWeight;
    const headroom = Math.max(0, Math.min(10, 100 - item.accuracyPercent));
    const marginalGain10pp = (headroom / 100) * maxPoints;

    estimatedCorrectTotal += estimatedCorrect;
    weightedPointsEarned += pointsEarned;

    return {
      name: item.name,
      questions: item.questions,
      questionWeight: item.questionWeight,
      accuracyPercent: round1(item.accuracyPercent),
      estimatedCorrect: round1(estimatedCorrect),
      pointsEarned: round1(pointsEarned),
      maxPoints: round1(maxPoints),
      shareOfTotalPoints: round1((maxPoints / weightedMaxPoints) * 100),
      marginalGain10pp: round1(marginalGain10pp),
    };
  });

  const bestLeverage = [...rows].sort((a, b) => b.marginalGain10pp - a.marginalGain10pp)[0];

  return {
    totalQuestions,
    estimatedCorrectTotal: round1(estimatedCorrectTotal),
    rawAccuracyPercent: round1((estimatedCorrectTotal / totalQuestions) * 100),
    weightedPointsEarned: round1(weightedPointsEarned),
    weightedMaxPoints: round1(weightedMaxPoints),
    weightedAccuracyPercent: round1((weightedPointsEarned / weightedMaxPoints) * 100),
    rows,
    topLeverageSubject:
      bestLeverage && bestLeverage.marginalGain10pp > 0 ? bestLeverage.name : null,
  };
}

export interface QuestionGoalInput {
  daysRemaining: number;
  topicsCount: number;
  questionsPerTopic: number;
  minutesPerQuestion: number;
  studyDaysPerWeek: number;
}

export interface QuestionGoalResult {
  totalQuestions: number;
  effectiveStudyDays: number;
  questionsPerStudyDay: number;
  questionsPerWeek: number;
  weeklyQuestionHours: number;
  dailyQuestionMinutes: number;
  paceStatus: 'sustentavel' | 'intenso' | 'muito_alto';
}

/**
 * Converte tópicos e prazo em ritmo diário e semanal de questões com tempo de correção.
 */
export function calculateQuestionGoalPlan(input: QuestionGoalInput): QuestionGoalResult {
  const daysRemaining = Math.max(1, Math.round(clampNumber(input.daysRemaining, 1, 730)));
  const topicsCount = Math.max(1, Math.round(clampNumber(input.topicsCount, 1, 500)));
  const questionsPerTopic = Math.max(5, Math.round(clampNumber(input.questionsPerTopic, 5, 300)));
  const minutesPerQuestion = clampNumber(input.minutesPerQuestion, 1, 15);
  const studyDaysPerWeek = Math.max(1, Math.min(7, Math.round(input.studyDaysPerWeek)));

  const totalQuestions = topicsCount * questionsPerTopic;
  const effectiveStudyDays = Math.max(1, Math.round((daysRemaining / 7) * studyDaysPerWeek));
  const questionsPerStudyDay = Math.ceil(totalQuestions / effectiveStudyDays);
  const questionsPerWeek = questionsPerStudyDay * studyDaysPerWeek;
  const dailyQuestionMinutes = Math.round(questionsPerStudyDay * minutesPerQuestion);
  const weeklyQuestionHours = round1((questionsPerWeek * minutesPerQuestion) / 60);

  const paceStatus: QuestionGoalResult['paceStatus'] =
    questionsPerStudyDay <= 60
      ? 'sustentavel'
      : questionsPerStudyDay <= 100
        ? 'intenso'
        : 'muito_alto';

  return {
    totalQuestions,
    effectiveStudyDays,
    questionsPerStudyDay,
    questionsPerWeek,
    weeklyQuestionHours,
    dailyQuestionMinutes,
    paceStatus,
  };
}

export type DiagnosticScoreValue = 0 | 1 | 2;

export interface PlanDiagnosticAnswers {
  weeklyHoursRealism: DiagnosticScoreValue;
  weightAllocation: DiagnosticScoreValue;
  spacedReview: DiagnosticScoreValue;
  errorNotebook: DiagnosticScoreValue;
  syllabusTracking: DiagnosticScoreValue;
  restConsistency: DiagnosticScoreValue;
}

export interface DiagnosticBottleneck {
  id: keyof PlanDiagnosticAnswers;
  title: string;
  impact: string;
  action: string;
  appFeature: string;
}

export interface PlanDiagnosticResult {
  score: number;
  bandLabel: string;
  summary: string;
  bottlenecks: DiagnosticBottleneck[];
}

const BOTTLENECK_CATALOG: Record<keyof PlanDiagnosticAnswers, Omit<DiagnosticBottleneck, 'id'>> = {
  weeklyHoursRealism: {
    title: 'Meta semanal acima da rotina real',
    impact: 'Gera acúmulo crônico de atrasos já na segunda semana e derruba a constância.',
    action:
      'Recalibre para as horas líquidas que você entrega em semana normal, não no cenário ideal.',
    appFeature: 'Simulador "E se?" e acompanhamento de aderência semanal no Extrato.',
  },
  weightAllocation: {
    title: 'Distribuição sem considerar peso e dificuldade',
    impact:
      'Consome energia em disciplinas de poucos pontos enquanto gargalos decisivos ficam sub-representados.',
    action:
      'Divida os blocos semanais pelo percentual de pontos da prova ajustado pelo seu acerto.',
    appFeature: 'Ciclo ponderado automático e importação de editais com distribuição oficial.',
  },
  spacedReview: {
    title: 'Revisão sem critério espaçado (ou só no fim do mês)',
    impact:
      'Conteúdo estudado há 3–4 semanas evapora antes dos simulados e força reestudo do zero.',
    action: 'Substitua o "revisar quando der" por fila automática ajustada pelo seu desempenho.',
    appFeature: 'Agenda de revisão espaçada SM-2 integrada ao registro de sessões.',
  },
  errorNotebook: {
    title: 'Questões erradas sem registro e reteste',
    impact:
      'Você resolve centenas de questões repetindo as mesmas pegadinhas e lacunas conceituais.',
    action:
      'Extraia só a regra que faltou em formato curto de pergunta e resposta após cada bateria.',
    appFeature: 'Caderno de erros em flashcards direto no app (30 grátis / 5.000 Pro).',
  },
  syllabusTracking: {
    title: 'Edital verticalizado guiado só por teoria lida',
    impact:
      'Dá falsa sensação de progresso ao marcar tópicos sem validar taxa de acerto em questões.',
    action: 'Associe percentual de acerto e volume mínimo de questões a cada tópico concluído.',
    appFeature: 'Edital verticalizado conectado ao histórico real de questões por tópico.',
  },
  restConsistency: {
    title: 'Rotina sem folga planejada ou recuperação de imprevistos',
    impact:
      'Qualquer dia atípico quebra o planejamento fixo e provoca pausas longas por frustração.',
    action: 'Deixe margem semanal de respiro e use um ciclo sequencial em vez de dias rígidos.',
    appFeature: 'Modo recuperação em prévia segura e aba Hoje sem acúmulo punitivo.',
  },
};

/**
 * Avalia 6 pilares do plano de estudos e aponta pontuação (0-100) + top 3 gargalos acionáveis.
 */
export function evaluateStudyPlanDiagnostic(answers: PlanDiagnosticAnswers): PlanDiagnosticResult {
  const entries = (Object.keys(BOTTLENECK_CATALOG) as (keyof PlanDiagnosticAnswers)[]).map(key => ({
    key,
    score: clampNumber(answers[key], 0, 2) as DiagnosticScoreValue,
  }));

  const rawTotal = entries.reduce((sum, item) => sum + item.score, 0);
  const score = Math.round((rawTotal / 12) * 100);

  const bottlenecks = entries
    .filter(item => item.score < 2)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map(item => ({
      id: item.key,
      ...BOTTLENECK_CATALOG[item.key],
    }));

  if (score >= 80) {
    return {
      score,
      bandLabel: 'Rotina bem estruturada',
      summary:
        'Sua base operacional já evita os principais erros de planejamento. O próximo ganho vem de automatizar revisões e acompanhar desempenho por banca.',
      bottlenecks,
    };
  }
  if (score >= 50) {
    return {
      score,
      bandLabel: 'Base consistente com gargalos claros',
      summary:
        'Você já tem bons hábitos em marcha, mas 2 ou 3 pontos específicos estão drenando tempo ou retenção ao longo das semanas.',
      bottlenecks,
    };
  }
  return {
    score,
    bandLabel: 'Plano em ajuste inicial',
    summary:
      'Seu estudo provavelmente sofre com retrabalho e acúmulo de revisões. Corrigir os 3 gargalos abaixo estabiliza sua semana antes mesmo de estudar mais horas.',
    bottlenecks,
  };
}

export interface ErrorNotebookSheetInput {
  examTitle: string;
  subjects: readonly string[];
  rowsPerPage: number;
  includeLegend: boolean;
}

export interface ErrorNotebookSheetRow {
  number: number;
  subjectHint: string;
}

export interface ErrorNotebookSheetModel {
  examTitle: string;
  subjectsLabel: string;
  rows: ErrorNotebookSheetRow[];
  includeLegend: boolean;
  legendItems: readonly string[];
}

/**
 * Monta estrutura limpa da folha A4 de caderno de erros para visualização e impressão (@media print).
 */
export function buildErrorNotebookSheetModel(
  input: ErrorNotebookSheetInput
): ErrorNotebookSheetModel {
  const cleanSubjects = input.subjects.map(item => item.trim()).filter(Boolean);
  const rowsCount = Math.round(clampNumber(input.rowsPerPage, 6, 16));
  const examTitle = input.examTitle.trim() || 'Caderno de Erros — Concurso';
  const rows: ErrorNotebookSheetRow[] = [];

  for (let i = 0; i < rowsCount; i++) {
    rows.push({
      number: i + 1,
      subjectHint: cleanSubjects.length ? cleanSubjects[i % cleanSubjects.length] : '',
    });
  }

  return {
    examTitle,
    subjectsLabel: cleanSubjects.length ? cleanSubjects.join(' · ') : 'Todas as disciplinas',
    rows,
    includeLegend: Boolean(input.includeLegend),
    legendItems: [
      'T = Lacuna teórica',
      'L = Leitura apressada',
      'P = Pegadinha da banca',
      'D = Desatenção / comando',
    ],
  };
}

export type SpacedDifficulty = 'facil' | 'medio' | 'dificil';

export interface SpacedRepetitionSimulationInput {
  newTopicsPerWeek: number;
  minutesPerReview: number;
  weeks: number;
  difficulty: SpacedDifficulty;
}

export interface SpacedRepetitionWeekPoint {
  week: number;
  cumulativeTopics: number;
  fixedReviews: number;
  sm2Reviews: number;
  fixedMinutes: number;
  sm2Minutes: number;
}

export interface SpacedRepetitionSimulationResult {
  weeks: SpacedRepetitionWeekPoint[];
  totalFixedReviews: number;
  totalSm2Reviews: number;
  peakFixedReviews: number;
  peakSm2Reviews: number;
  peakFixedMinutes: number;
  peakSm2Minutes: number;
  savedReviewsPercent: number;
  savedMinutesTotal: number;
  verdict: string;
}

const FIXED_OFFSETS_DAYS = [1, 7, 30, 60, 90] as const;

/**
 * Simula a carga semanal acumulada de revisões por dias inteiros relativos (sem depender de fuso),
 * comparando intervalos fixos (24h/7d/30d/60d/90d) contra progressão adaptativa SM-2.
 */
export function simulateSpacedRepetitionLoad(
  input: SpacedRepetitionSimulationInput
): SpacedRepetitionSimulationResult {
  const topicsPerWeek = Math.round(clampNumber(input.newTopicsPerWeek, 1, 30));
  const minutesPerReview = Math.round(clampNumber(input.minutesPerReview, 5, 45));
  const totalWeeks = Math.round(clampNumber(input.weeks, 4, 24));
  const totalDays = totalWeeks * 7;

  const fixedDaily = new Array<number>(totalDays).fill(0);
  const sm2Daily = new Array<number>(totalDays).fill(0);

  const efByDifficulty: Record<SpacedDifficulty, number> = {
    facil: 2.75,
    medio: 2.35,
    dificil: 1.95,
  };
  const baseEf = efByDifficulty[input.difficulty] ?? 2.35;

  let cumulativeTopics = 0;
  for (let w = 0; w < totalWeeks; w++) {
    for (let i = 0; i < topicsPerWeek; i++) {
      cumulativeTopics++;
      const studyDay = w * 7 + (i % 6);

      // Modelo fixo 24h / 7d / 30d / 60d / 90d
      for (const offset of FIXED_OFFSETS_DAYS) {
        const d = studyDay + offset;
        if (d < totalDays) fixedDaily[d]++;
      }

      // Modelo SM-2 adaptativo: tópicos com base forte começam espaçados (+4d); médios/difíceis em +1d
      let interval = input.difficulty === 'facil' ? 4 : 1;
      let rep = input.difficulty === 'facil' ? 2 : 1;
      let currentDay = studyDay + interval;
      let relapsed = false;
      while (currentDay < totalDays) {
        sm2Daily[currentDay]++;
        if (
          input.difficulty === 'dificil' &&
          !relapsed &&
          rep === 2 &&
          cumulativeTopics % 3 === 0
        ) {
          relapsed = true;
          interval = 1;
          rep = 1;
        } else if (rep === 1) {
          interval = 6;
          rep = 2;
        } else {
          interval = Math.max(6, Math.round(interval * baseEf));
          rep++;
        }
        currentDay += interval;
      }
    }
  }

  const weeks: SpacedRepetitionWeekPoint[] = [];
  let totalFixedReviews = 0;
  let totalSm2Reviews = 0;
  let peakFixedReviews = 0;
  let peakSm2Reviews = 0;

  for (let w = 0; w < totalWeeks; w++) {
    let fixedReviews = 0;
    let sm2Reviews = 0;
    for (let d = 0; d < 7; d++) {
      fixedReviews += fixedDaily[w * 7 + d];
      sm2Reviews += sm2Daily[w * 7 + d];
    }
    totalFixedReviews += fixedReviews;
    totalSm2Reviews += sm2Reviews;
    if (fixedReviews > peakFixedReviews) peakFixedReviews = fixedReviews;
    if (sm2Reviews > peakSm2Reviews) peakSm2Reviews = sm2Reviews;

    weeks.push({
      week: w + 1,
      cumulativeTopics: (w + 1) * topicsPerWeek,
      fixedReviews,
      sm2Reviews,
      fixedMinutes: fixedReviews * minutesPerReview,
      sm2Minutes: sm2Reviews * minutesPerReview,
    });
  }

  const peakFixedMinutes = peakFixedReviews * minutesPerReview;
  const peakSm2Minutes = peakSm2Reviews * minutesPerReview;
  const savedMinutesTotal = (totalFixedReviews - totalSm2Reviews) * minutesPerReview;
  const savedReviewsPercent =
    totalFixedReviews > 0
      ? Math.round(((totalFixedReviews - totalSm2Reviews) / totalFixedReviews) * 100)
      : 0;

  const verdict =
    input.difficulty === 'dificil'
      ? 'Com alta dificuldade, o SM-2 antecipa revisões dos tópicos que falham enquanto espaça o que já firmou, evitando sobrecarga cega.'
      : `Ao adaptar o espaçamento pelo domínio real, o SM-2 reduz em ${Math.max(0, savedReviewsPercent)}% a carga total de revisões sem perder retenção.`;

  return {
    weeks,
    totalFixedReviews,
    totalSm2Reviews,
    peakFixedReviews,
    peakSm2Reviews,
    peakFixedMinutes,
    peakSm2Minutes,
    savedReviewsPercent,
    savedMinutesTotal,
    verdict,
  };
}

export { addLocalDays };
