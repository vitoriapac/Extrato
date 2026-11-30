import {
  buildDemoPreparationScenario,
  DEMO_EXPERIENCE_PROFILES,
} from './demo-preparation-profiles.js';
import { createDefaultState } from '../state/defaults.js';
import { addLocalDays } from '../core/date-utils.js';
import scenario from './demo-scenario.json' with { type: 'json' };
import { assertDemoScenario } from './demo-scenario-validator.js';
import { buildDemoSubjects } from './demo-builders/subjects.js';
import { buildDemoStudyHistory } from './demo-builders/study-history.js';
import { buildDemoAchievementUnlocks } from './demo-builders/achievement-dates.js';
import { EXAM_TAGS } from '../domain/exams/exam-constants.js';
import { syncExamProfiles } from '../application/exams/exam-profiles-sync.js';
import {
  buildDemoSimulations,
  addDemoEssays,
  buildDemoReviews,
} from './demo-builders/assessments.js';
import { buildDemoExams } from './demo-builders/exams.js';
import { buildDemoPlanning } from './demo-builders/planning.js';
import { buildDemoSustainability } from './demo-builders/sustainability.js';
import {
  prepareDemoExperienceEvidence,
  prepareDemoExperienceExecution,
} from './demo-builders/experience-profiles.js';
import { reconcileDemoPlanExecution } from './demo-builders/plan-execution.js';
import { buildDemoStrategyCandidates } from './demo-builders/strategy-evidence.js';
import { buildDemoRecommendations, buildDemoWeeklyCloses } from './demo-builders/learning-cycle.js';
import { buildDemoFlashcards } from './demo-builders/error-notebook.js';
import {
  buildHistoricalReadinessMetrics,
  createReadinessSnapshot,
} from '../application/analytics/readiness-history.js';

export const DEMO_SCENARIO = Object.freeze({
  days: scenario.meta.historyDays,
  subjects: scenario.targets.subjects,
  topics: scenario.targets.topics,
  sessions: scenario.targets.studySessions,
  questions: scenario.targets.studyQuestions,
  simulations: scenario.targets.simulations,
  seed: scenario.meta.seed,
});

function hashSeed(value: unknown) {
  let hash = 2166136261;
  for (const char of String(value)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
function randomFactory(seed: unknown) {
  let value = hashSeed(seed) || 1;
  return () => {
    value += 0x6d2b79f5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}
function shiftDate(iso: string, days: number) {
  return addLocalDays(iso, days);
}
function timestamp(date: string, hour = 12) {
  return `${date}T${String(hour).padStart(2, '0')}:00:00.000Z`;
}
// Alguns tópicos foram concluídos nos últimos dias; sem isso a meta semanal de tópicos fica em "0 de N"
// ao lado de uma semana com 12 h de estudo.
function placeRecentDemoCompletions(subjects: any[], today: string) {
  const done = subjects.flatMap((subject: any) =>
    subject.topics.filter((topic: any) => topic.status === 'Concluído' && topic.firstCompletedAt)
  );
  [1, 2, 3].forEach((daysAgo, index) => {
    const topic = done[index * 11];
    if (!topic) return;
    const at = `${shiftDate(today, -daysAgo)}T12:00:00.000Z`;
    topic.firstCompletedAt = at;
    topic.lastCompletedAt = at;
  });
}
export function generateDemoData({
  seed = DEMO_SCENARIO.seed,
  today,
  preparationProfile = 'standard',
  demoScenario = preparationProfile === 'standard'
    ? scenario
    : buildDemoPreparationScenario(preparationProfile),
}: any = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today || ''))
    throw new TypeError('A demonstração requer a data local atual.');
  assertDemoScenario(demoScenario);
  const oldestAge = demoScenario.meta.historyDays - 1;
  const random = randomFactory(`${seed}:${today}`),
    state: any = createDefaultState(),
    createdAt = timestamp(shiftDate(today, -oldestAge)!);
  state.subjects = buildDemoSubjects(demoScenario, { createdAt, random });
  placeRecentDemoCompletions(state.subjects, today);
  const activeTopics = state.subjects.flatMap((subject: any) =>
    subject.topics.filter((topic: any) => !topic.archived).map((topic: any) => ({ subject, topic }))
  );
  const history = buildDemoStudyHistory(demoScenario, { today, subjects: state.subjects, random });
  state.studySessions = history.studySessions;
  state.questoes = history.questoes;
  addDemoEssays(demoScenario, { today, subjects: state.subjects, sessions: state.studySessions });
  state.simulados = buildDemoSimulations(demoScenario, { today, subjects: state.subjects });
  state.reviewAgenda = buildDemoReviews(demoScenario, {
    today,
    subjects: state.subjects,
    sessions: state.studySessions,
  });
  prepareDemoExperienceEvidence(state, { profile: preparationProfile, today });
  state.calendar = Array.from({ length: 24 }, (_, index) => {
    const entry = activeTopics[(index * 3) % activeTopics.length],
      date = shiftDate(today, index - 6);
    return {
      id: `demo-calendar-${index + 1}`,
      date,
      week: '',
      subjectId: entry.subject.id,
      topicId: entry.topic.id,
      subject: entry.subject.name,
      topic: entry.topic.name,
      status: index < 4 ? 'Concluído' : 'Não iniciado',
      reviewType: index % 2 ? 'Questões' : 'Revisão rápida',
      createdAt: timestamp(shiftDate(date!, -5)!),
    };
  });
  const completedDates = state.subjects.flatMap((subject: any) =>
    subject.topics.map((topic: any) => topic.firstCompletedAt?.slice(0, 10)).filter(Boolean)
  );
  state.progressHistory = Array.from({ length: demoScenario.meta.historyDays }, (_, index) => {
    const date = shiftDate(today, index - oldestAge);
    return {
      date,
      pct: Math.round(
        (completedDates.filter((value: any) => value <= date!).length / activeTopics.length) * 100
      ),
    };
  });
  // O cenário demonstrativo precisa oferecer uma recomendação em qualquer dia
  // em que os testes ou a pessoa abram a aplicação, inclusive aos domingos.
  const examHistory = buildDemoExams(demoScenario, { subjects: state.subjects });
  state.exams = examHistory.exams;
  state.examQuestions = examHistory.examQuestions;
  state.examDate = shiftDate(today, demoScenario.profile.examInDays);
  state.examBlueprint = {
    examDate: state.examDate,
    targetScore: demoScenario.goals.targetScorePct,
    activeExamTags: [EXAM_TAGS.BB, EXAM_TAGS.CAIXA],
    // Sem duração: o total de questões da demo é sintético e daria um ritmo enganoso.
    banca: 'Cesgranrio',
    configuredAt: timestamp(today),
    subjects: state.subjects.map((subject: any, index: any) => {
      const expectedQuestions = index < 4 ? 18 : 14;
      const questionWeight = index === 2 ? 1.5 : 1;
      const weight = expectedQuestions * questionWeight;
      return {
        subjectId: subject.id,
        expectedQuestions,
        questionWeight,
        weight,
        examWeightPercent: Math.round((weight / 250) * 100),
        priority: index < 2 ? 'high' : index === 5 ? 'low' : 'normal',
      };
    }),
  };
  // Duas provas-alvo: BB (Principal) e Caixa (Normal, 75 dias depois). O foco vem da regra real.
  const { activeExamTags: _tags, ...profileFields } = state.examBlueprint;
  state.examProfiles = [
    {
      ...profileFields,
      id: EXAM_TAGS.BB,
      name: 'BB Escriturário',
      interest: 'principal',
      status: 'ativa',
    },
    {
      ...profileFields,
      id: EXAM_TAGS.CAIXA,
      name: 'Caixa TBN',
      interest: 'normal',
      status: 'ativa',
      examDate: shiftDate(state.examDate, 75),
    },
  ];
  // Repartição da meta global de questões da semana (demoScenario.goals.weeklyQuestions = 220) entre as 17 disciplinas: a soma fecha.
  const demoQuestionShares = [40, 20, 14, 25, 12, 14, 10, 10, 10, 8, 8, 8, 8, 8, 8, 8, 9];
  state.metasPorDisciplina = state.subjects.map((subject: any, index: any) => ({
    id: `demo-subject-goal-${index + 1}`,
    subjectId: subject.id,
    meta: demoQuestionShares[index] ?? 8,
    createdAt,
  }));
  const candidates = buildDemoStrategyCandidates(demoScenario, {
    today,
    subjects: state.subjects,
    sessions: state.studySessions,
    questions: state.questoes,
    exams: state.exams,
    examQuestions: state.examQuestions,
    blueprint: state.examBlueprint,
  });
  const planning = buildDemoPlanning(demoScenario, {
    today,
    subjects: state.subjects,
    examDate: state.examDate,
    sessions: state.studySessions,
    candidates,
  });
  state.metas = planning.metas;
  state.dailyPlans = reconcileDemoPlanExecution(planning.dailyPlans, state.studySessions, {
    today,
  });
  state.studyPlans = planning.studyPlans;
  state.adaptivePlanningHistory = planning.adaptivePlanningHistory;
  if (['standard', 'recovery', 'limited_evidence', 'final_stretch'].includes(preparationProfile))
    buildDemoSustainability(state, { today });
  prepareDemoExperienceExecution(state, { profile: preparationProfile, today });
  state.planAdjustments = [
    {
      id: 'demo-adjustment-1',
      periodStart: shiftDate(today, -7),
      periodEnd: shiftDate(today, 7),
      plannedMinutes: 480,
      executedMinutes: 350,
      deficitMinutes: 130,
      redistributedMinutes: 100,
      discardedMinutes: 30,
      allocations: [
        { date: shiftDate(today, 1), minutes: 50 },
        { date: shiftDate(today, 2), minutes: 50 },
      ],
      confirmedAt: timestamp(shiftDate(today, -1)!),
      status: 'confirmed',
    },
  ];
  const learning = buildDemoRecommendations(demoScenario, {
    today,
    subjects: state.subjects,
    sessions: state.studySessions,
    questions: state.questoes,
  });
  state.recommendationFeedback = learning.recommendationFeedback;
  state.recommendationHistory = learning.recommendationHistory;
  state.weeklyCloseSnapshots = buildDemoWeeklyCloses(demoScenario, {
    today,
    examDate: state.examDate,
    subjects: state.subjects,
    sessions: state.studySessions,
    questions: state.questoes,
    dailyPlans: state.dailyPlans,
    recommendations: state.recommendationFeedback,
    capacityHistory: state.planningCapacityHistory,
  });
  const experienceProfile = (DEMO_EXPERIENCE_PROFILES as Record<string, any>)[preparationProfile];
  if (experienceProfile && preparationProfile !== 'final_stretch') {
    const start = shiftDate(today, 1 - experienceProfile.historyDays);
    state.progressHistory = state.progressHistory.filter((row: any) => row.date >= start!);
    state.weeklyCloseSnapshots = state.weeklyCloseSnapshots.filter(
      (row: any) => row.period.start >= start!
    );
  }
  state.readinessSnapshots = state.weeklyCloseSnapshots
    .map((close: any, index: any) =>
      createReadinessSnapshot({
        id: `demo-readiness-${index + 1}`,
        date: close.period.end,
        savedAt: close.savedAt,
        activeExamTags: close.activeExamTags,
        examPhase: close.examPhase,
        metrics: buildHistoricalReadinessMetrics({
          subjects: state.subjects,
          sessions: state.studySessions,
          questions: state.questoes,
          reviews: state.reviewAgenda,
          simulations: state.simulados,
          dailyHours: state.metas.horasPorDia,
          date: close.period.end,
          activeExamTags: close.activeExamTags,
        }),
      })
    )
    .filter(Boolean);
  state.topicHistory = activeTopics.flatMap((entry: any, index: any) => [
    {
      id: `demo-history-start-${index + 1}`,
      type: 'topic_created',
      date: entry.topic.createdAt.slice(0, 10),
      subjectId: entry.subject.id,
      topicId: entry.topic.id,
      createdAt: entry.topic.createdAt,
    },
    ...(entry.topic.firstCompletedAt
      ? [
          {
            id: `demo-history-done-${index + 1}`,
            type: 'topic_completed',
            date: entry.topic.firstCompletedAt.slice(0, 10),
            subjectId: entry.subject.id,
            topicId: entry.topic.id,
            createdAt: entry.topic.firstCompletedAt,
          },
        ]
      : []),
  ]);
  state.alertStates = [];
  state.errorFlashcards = buildDemoFlashcards(demoScenario, { today, subjects: state.subjects });
  state.achievementUnlocks = buildDemoAchievementUnlocks(state);
  state.achievementsUnlocked = {
    primeira_sessao: timestamp(shiftDate(today, -oldestAge + 1)!),
    cem_questoes: timestamp(shiftDate(today, -oldestAge + 20)!),
  };
  state.lastBackupAt = timestamp(today);
  state.lastExportAt = timestamp(shiftDate(today, -3)!);
  state.updatedAt = timestamp(today);
  // Por último: o foco vem da regra real. A demo continua analisando o conjunto das duas provas,
  // então o recorte de tópicos do blueprint não é reduzido ao da prova em foco.
  syncExamProfiles(state, today);
  state.examBlueprint.activeExamTags = [EXAM_TAGS.BB, EXAM_TAGS.CAIXA];
  return state;
}
