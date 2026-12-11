import { addLocalDays, parseLocalDate } from '../../core/date-utils.js';
import { buildWeeklyAdherence } from '../../application/adherence/build-weekly-adherence.js';
import { buildSustainabilityModel } from '../../application/planning-sustainability/build-sustainability-model.js';
import {
  measureRecommendationOutcome,
  captureRecommendationBaseline,
  captureRecommendationSnapshot,
} from '../../application/recommendations/outcome-service.js';
import { buildWeeklyClose } from '../../domain/analytics/weekly-close.js';
import { buildWeeklyStrategicFocus } from '../../application/analytics/build-weekly-strategic-focus.js';
import { buildGapMap } from '../../domain/analytics/gap-map.js';
import { buildDecisionHistory } from '../../domain/recommendations/decision-history.js';
import { createWeeklyCloseSnapshot } from '../../application/analytics/weekly-close-snapshot.js';
import { captureTopicPriorityProfile } from '../../domain/recommendations/topic-priority-profile.js';
import { EXAM_TAGS } from '../../domain/exams/exam-constants.js';
import { resolveExamPhase } from '../../domain/planning/adaptive-planning.js';
import { buildWeeklyCloseAdherence } from '../../application/adherence/build-weekly-close-adherence.js';

const stamp = (date: string) => `${date}T12:00:00.000Z`;
const inRange = (item: Record<string, any>, start: string, end: string) =>
  item.date >= start && item.date <= end;
const sum = (rows: any[], key: string) =>
  rows.reduce((total: any, row: any) => total + (Number(row[key]) || 0), 0);

export function buildDemoRecommendations(
  scenario: Record<string, any>,
  { subjects, sessions, questions, today }: any
) {
  const topics = subjects
    .flatMap((subject: any) => subject.topics.map((topic: any) => ({ subject, topic })))
    .filter((item: any) => questions.some((row: any) => row.topicId === item.topic.id));
  const examples = scenario.recommendations.examples;
  // Recomendação só para tópico abaixo da meta no primeiro registro; senão a demo recomendaria reforço de quem já acerta (T10/T22).
  type QuestionRow = { topicId: string; date: string; correct: number; resolved: number };
  const firstAccuracy = (topicId: string) => {
    const first = (questions as QuestionRow[])
      .filter(row => row.topicId === topicId)
      .sort((x, y) => x.date.localeCompare(y.date))[0];
    return first ? (first.correct / first.resolved) * 100 : null;
  };
  const usedTopics = new Set<string>();
  const pickBelowTarget = (index: number) => {
    for (let step = 0; step < topics.length; step++) {
      const candidate = topics[(index * 23 + 12 + step) % topics.length];
      const accuracy = firstAccuracy(candidate.topic.id);
      if (accuracy != null && accuracy < 75 && !usedTopics.has(candidate.topic.id)) {
        usedTopics.add(candidate.topic.id);
        return candidate;
      }
    }
    return topics[(index * 23 + 12) % topics.length];
  };
  const feedback = [],
    history = [];
  for (let index = 0; index < scenario.targets.recommendations; index++) {
    const example = examples[index] || null,
      item = example
        ? topics.find(
            (row: any) =>
              row.topic.name.toLocaleLowerCase('pt-BR') === example.topic.toLocaleLowerCase('pt-BR')
          )
        : pickBelowTarget(index);
    if (!item) continue;
    usedTopics.add(item.topic.id);
    const records = questions
      .filter((row: any) => row.topicId === item.topic.id)
      .sort((a: any, b: any) => a.date.localeCompare(b.date));
    const before = records[0],
      after = records.length > 1 ? records.at(-1) : null;
    // As duas últimas recomendações são recentes: o fechamento da semana atual sempre tem um foco a mostrar.
    const recentFrom = scenario.targets.recommendations - 2;
    const recent =
      today && index >= recentFrom ? addLocalDays(today, -2 - 2 * (index - recentFrom)) : null;
    const baseDate = addLocalDays(before.date, 1);
    const date = recent && recent > baseDate! ? recent : baseDate,
      createdAt = stamp(date!),
      id = `demo-recommendation-${index + 1}`;
    const accepted = index % 7 !== 6,
      session = after
        ? sessions.find((row: any) => row.id === after.studySessionId)
        : sessions
            .filter((row: any) => row.topicId === item.topic.id && row.date > date!)
            .sort((a: any, b: any) => a.date.localeCompare(b.date))[0],
      completed = accepted && Boolean(session && session.date > date!);
    const beforeScore = Math.round((before.correct / before.resolved) * 100),
      afterScore = after ? Math.round((after.correct / after.resolved) * 100) : null;
    // O domínio é um índice composto e se move mais devagar que o acerto bruto; na demo, metade da variação.
    const masteryOf = (accuracy: number) =>
      Math.round(beforeScore * 0.9 + (accuracy - beforeScore) * 0.5);
    const score = Math.round(100 * (item.topic.examImportance || 0) * (1 - beforeScore / 100));
    const reasons = [
      `Prova: impacto configurado de ${Math.round((item.topic.examImportance || 0) * 100)}/100.`,
      `Você: ${before.correct} acertos em ${before.resolved} questões (${beforeScore}%) antes da recomendação.`,
    ];
    const baseline = captureRecommendationBaseline({
      mastery: masteryOf(beforeScore),
      accuracy: beforeScore,
      questionVolume: before.resolved,
      measuredAt: stamp(before.date),
    });
    const examImpactScore = Math.round((item.topic.examImportance || 0) * 100);
    const dominantFactor =
      beforeScore < 65
        ? 'Acerto abaixo da meta'
        : examImpactScore >= 60
          ? 'Alto impacto na prova'
          : 'Consolidação e retenção';
    const strategy =
      index % 3 === 0
        ? { id: 'practice_batch', label: 'Bateria direcionada de questões' }
        : index % 3 === 1
          ? { id: 'error_review', label: 'Revisão ativa + caderno de erros' }
          : { id: 'theory_practice', label: 'Reforço teórico + prática' };
    const recommendation = {
      recommendationId: id,
      subjectId: item.subject.id,
      topicId: item.topic.id,
      type: 'questions',
      estimatedMinutes: 35,
      score,
      reasons,
      dominantFactor,
      contributions: {
        masteryGap: Math.max(0, 80 - beforeScore),
        examImpact: examImpactScore,
      },
      strategy,
      algorithmVersion: 1,
      examImpact: examImpactScore,
      evidence: {
        questionIds: [before.id],
        resolved: before.resolved,
        correct: before.correct,
        activeExamTags: [EXAM_TAGS.BB],
      },
    };
    const snapshot = captureRecommendationSnapshot(recommendation, { baseline, createdAt });
    const measured = completed && example?.after !== null && after && after.date > date!;
    const row = {
      id: `demo-feedback-${index + 1}`,
      recommendationId: id,
      date,
      subjectId: item.subject.id,
      topicId: item.topic.id,
      accepted,
      completed,
      useful: measured ? afterScore! > beforeScore : null,
      reasonSkipped: accepted ? null : 'Preferiu outra disciplina',
      resultingSessionId: completed ? session.id : null,
      score,
      algorithmVersion: 1,
      baseline,
      snapshot,
      outcome: null as any,
      shownAt: createdAt,
      createdAt,
      completedAt: completed ? stamp(session.date) : null,
      ratedAt: null as any,
    };
    if (measured)
      measureRecommendationOutcome(row, {
        masteryAfter: masteryOf(afterScore!),
        accuracyAfter: afterScore,
        questionVolumeAfter: after.resolved,
        measuredAt: stamp(after.date),
        daysElapsed: Math.max(
          1,
          Math.round((Date.parse(stamp(after.date)) - Date.parse(createdAt)) / 86400000)
        ),
        otherActivities: 0,
      });
    feedback.push(row);
    history.push({
      id,
      createdAt,
      localDate: date,
      candidateId: item.topic.id,
      signature: null as any,
      source: 'generated',
      subjectId: item.subject.id,
      topicId: item.topic.id,
      activityType: 'questions',
      suggestedMinutes: 35,
      priority: score,
      reasons,
      evidenceSnapshot: recommendation.evidence,
      algorithmVersions: { priority: 1, examIntelligence: null as any },
      status: accepted ? 'executed' : 'dismissed',
      executedAt: accepted ? createdAt : null,
      dismissedAt: accepted ? null : createdAt,
      expiredAt: null as any,
      sessionId: row.resultingSessionId,
      feedbackId: row.id,
    });
  }
  return { recommendationFeedback: feedback, recommendationHistory: history };
}

function candidatesAt(end: string, { subjects, questions }: any) {
  const byTopic = new Map();
  for (const question of questions) {
    if (question.date > end) continue;
    const row = byTopic.get(question.topicId) || { resolved: 0, correct: 0 };
    row.resolved += question.resolved;
    row.correct += question.correct;
    byTopic.set(question.topicId, row);
  }
  return subjects.flatMap((subject: any) =>
    subject.topics.map((topic: any) => {
      const performance = byTopic.get(topic.id);
      return {
        topicId: topic.id,
        subjectId: subject.id,
        topicName: topic.name,
        subjectName: subject.name,
        examImpact: Math.round((topic.examImportance || 0) * 100),
        mastery:
          performance?.resolved >= 20
            ? Math.round((performance.correct / performance.resolved) * 100)
            : null,
        evidenceStrength: Math.min(1, (performance?.resolved || 0) / 40),
        retention: null as any,
        coverage: topic.firstCompletedAt?.slice(0, 10) <= end ? 100 : 0,
        trendRisk: null as any,
      };
    })
  );
}

export function buildDemoWeeklyCloses(
  scenario: Record<string, any>,
  {
    today,
    examDate,
    subjects,
    sessions,
    questions,
    dailyPlans,
    recommendations,
    capacityHistory = [],
  }: any
) {
  const weeks = scenario.targets.weeklyCloses,
    bySubject = new Map(subjects.map((item: any) => [item.id, item.name])),
    byTopic = new Map(
      subjects.flatMap((subject: any) => subject.topics.map((topic: any) => [topic.id, topic.name]))
    );
  const snapshots = [];
  for (let index = 0; index < weeks; index++) {
    const monday = addLocalDays(today, -((parseLocalDate(today)!.getDay() + 6) % 7)),
      start = addLocalDays(monday, -(weeks - index) * 7),
      end = addLocalDays(start, 6),
      previousStart = addLocalDays(start, -7),
      previousEnd = addLocalDays(start, -1);
    const currentSessions = sessions.filter((row: any) => inRange(row, start!, end!)),
      currentQuestions = questions.filter((row: any) => inRange(row, start!, end!));
    const previousSessions = sessions.filter((row: any) =>
        inRange(row, previousStart!, previousEnd!)
      ),
      previousQuestions = questions.filter((row: any) =>
        inRange(row, previousStart!, previousEnd!)
      );
    const plans = dailyPlans
      .filter((plan: any) => plan.date >= start! && plan.date <= end!)
      .flatMap((plan: any) => plan.items || []);
    const feedback = recommendations
        .filter((item: any) => item.date <= end!)
        .map((item: any) =>
          item.outcome?.measuredAt?.slice(0, 10) > end! ? { ...item, outcome: null } : item
        ),
      candidates = candidatesAt(end!, { subjects, questions });
    const previousResolved = sum(previousQuestions, 'resolved');
    const weeklyClose: any = buildWeeklyClose({
      period: { start, end },
      current: {
        plannedMinutes: sum(plans, 'plannedMinutes'),
        executedMinutes: Math.round(sum(currentSessions, 'durationSeconds') / 60),
      },
      previous: {
        executedMinutes: Math.round(sum(previousSessions, 'durationSeconds') / 60),
        resolved: previousResolved,
        ...(previousResolved
          ? { accuracy: Math.round((sum(previousQuestions, 'correct') / previousResolved) * 100) }
          : {}),
      },
      plans,
      sessions: currentSessions,
      questions: currentQuestions,
      recommendations: feedback,
      targetAccuracy: scenario.goals.targetScorePct,
    });
    weeklyClose.strategicFocus = buildWeeklyStrategicFocus({
      sessions: currentSessions,
      candidates,
      recommendations: feedback,
      start,
      end,
    });
    weeklyClose.adherence = buildWeeklyCloseAdherence({
      start,
      end,
      today: addLocalDays(end, 1),
      dailyPlans,
      sessions: currentSessions,
      subjects,
      capacityHistory,
      activeExamTags: [EXAM_TAGS.BB],
      snapshots,
    });
    const cutoff = addLocalDays(end, 1),
      activeExamTags = [EXAM_TAGS.BB];
    weeklyClose.adherence.sustainability = buildSustainabilityModel({
      today: cutoff,
      activeExamTags,
      snapshots,
      weeklyAdherence: buildWeeklyAdherence({
        today: cutoff,
        dailyPlans,
        sessions,
        subjects,
        capacityHistory,
        activeExamTags,
        historyWeeks: 4,
      }),
    });
    const topicPriorities = candidates
      .filter(
        (c: { mastery?: number | null; coverage?: number }) =>
          c.mastery != null || (c.coverage || 0) > 0
      )
      .slice(0, 60)
      .map(
        (c: {
          topicId?: string;
          subjectId?: string;
          topicName?: string;
          subjectName?: string;
          examImpact?: number;
          mastery?: number | null;
          evidenceStrength?: number;
          retention?: number | null;
          coverage?: number;
        }) =>
          captureTopicPriorityProfile(
            {
              ...c,
              algorithmVersion: 1,
              score: Math.round((c.examImpact || 50) * (1 - (c.mastery ?? 40) / 100)),
              reasons:
                c.mastery != null
                  ? [`Domínio histórico de ${c.mastery}/100`]
                  : ['Cobertura inicial do tópico'],
            },
            { capturedAt: end, activeExamTags: [EXAM_TAGS.BB] }
          )
      );
    const model = {
      period: { start, end },
      activeExamTags: [EXAM_TAGS.BB],
      weeklyClose,
      gapMap: buildGapMap(candidates),
      topicPriorities,
      decisionHistory: buildDecisionHistory(feedback, {
        limit: 5,
        resolveSubjectName: (id: string) => bySubject.get(id),
        resolveTopicName: (id: string) => byTopic.get(id),
      }),
    };
    const daysToExam = examDate
      ? Math.round(
          (Date.parse(`${examDate}T12:00:00Z`) - Date.parse(`${end}T12:00:00Z`)) / 86400000
        )
      : null;
    const snapshot = createWeeklyCloseSnapshot(model, {
      id: `demo-weekly-close-${index + 1}`,
      savedAt: stamp(end!),
      examPhase: resolveExamPhase(daysToExam),
    });
    if (snapshot) snapshots.push(snapshot);
  }
  return snapshots;
}
