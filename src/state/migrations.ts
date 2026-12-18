import type { AppState } from '../core/types.js';
import { uid } from '../core/utils.ts';
import { assignSubjectColors } from '../domain/subjects/subject-color.js';
import {
  REVIEW_RATINGS,
  createAdaptiveReviewState,
  reviewBaseDaysFromType,
} from '../domain/reviews.ts';
import { normalizeStudySession } from '../domain/sessions/study-session.ts';
import { snapshotEvidenceScopes } from '../application/exams/evidence-scope-migration.ts';
import { migrateRecommendationHistory } from '../application/recommendations/recommendation-history.ts';
import { buildMigratedUnlocks } from '../application/achievements/achievement-unlocks.ts';
import { runStateMigrations } from '../storage/migration-service.ts';
import { CURRENT_SCHEMA_VERSION } from './schema.ts';
import {
  normalizeTopicStrategy,
  normalizeExamBlueprint,
  normalizeExamProfiles,
  normalizeAlgorithmVersions,
} from './strategic.ts';
import { EXAM_TAG_LABELS } from '../domain/exams/exam-constants.ts';

export interface StateMigratorOptions {
  nowISO: () => string;
  todayISO: () => string;
  toLocalDate: (value: any) => string | null;
  errorCategoryKeys: readonly string[];
}

// O relógio vem do app para que datas de migração sigam o relógio injetado (testes, fuso).
export function createStateMigrator({
  nowISO,
  todayISO,
  toLocalDate,
  errorCategoryKeys,
}: StateMigratorOptions) {
  function historicalLocalDate(value: any) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    return toLocalDate(value) || todayISO();
  }
  function normalizeHistoryEvent(event: Record<string, any>) {
    if (!event.id) event.id = uid('history');
    if (!event.occurredAt) event.occurredAt = event.date || nowISO();
    if (!event.date) event.date = event.occurredAt;
    if (!event.localDate) event.localDate = historicalLocalDate(event.occurredAt || event.date);
    if (!event.metadata || typeof event.metadata !== 'object') event.metadata = {};
    event.subjectId = event.subjectId || null;
    event.topicId = event.topicId || null;
    return event;
  }

  function migrateV1toV2(data: Record<string, any>) {
    const subjectIdByName = new Map();
    (data.subjects || []).forEach((subject: any) => {
      if (!subject.id) subject.id = uid('subject');
      subject.archived = Boolean(subject.archived);
      subject.createdAt = subject.createdAt || nowISO();
      if (!Array.isArray(subject.topics)) subject.topics = [];
      subjectIdByName.set(subject.name, subject.id);
      subject.topics.forEach((topic: any) => {
        if (!topic.id) topic.id = uid('topic');
        topic.createdAt = topic.createdAt || nowISO();
      });
    });

    (data.questoes || []).forEach((q: any) => {
      q.id = q.id || uid('question');
      q.subjectId = q.subjectId || subjectIdByName.get(q.subject) || null;
      q.topicId = q.topicId || null;
      q.createdAt = q.createdAt || nowISO();
    });
    (data.calendar || []).forEach((item: any) => {
      item.id = item.id || uid('calendar');
      item.subjectId = item.subjectId || subjectIdByName.get(item.subject) || null;
      item.topicId = item.topicId || null;
      item.createdAt = item.createdAt || nowISO();
    });
    (data.reviewAgenda || []).forEach((item: any) => {
      item.id = item.id || uid('review');
      item.subjectId = item.subjectId || subjectIdByName.get(item.subject) || null;
      item.topicId = item.topicId || item.topicRef || null;
      item.createdAt = item.createdAt || nowISO();
      item.completedAt = item.completedAt || null;
    });
    (data.simulados || []).forEach((sim: any) => {
      sim.id = sim.id || uid('simulado');
      sim.createdAt = sim.createdAt || nowISO();
      (sim.breakdown || []).forEach((b: any) => {
        b.id = b.id || uid('breakdown');
        b.subjectId = b.subjectId || subjectIdByName.get(b.subject) || null;
      });
    });
    (data.metasPorDisciplina || []).forEach((meta: any) => {
      meta.id = meta.id || uid('goal');
      meta.subjectId = meta.subjectId || subjectIdByName.get(meta.subject) || null;
    });
    (data.studySessions || []).forEach((session: any) => {
      session.id = session.id || uid('session');
      session.subjectId = session.subjectId || subjectIdByName.get(session.subject) || null;
      session.topicId = session.topicId || null;
    });
    data.schemaVersion = 2;
    return data;
  }

  function migrateV2toV3(data: Record<string, any>) {
    (data.subjects || []).forEach((subject: any) =>
      (subject.topics || []).forEach((topic: any) => {
        topic.firstCompletedAt =
          topic.firstCompletedAt ||
          (topic.completedAt ? `${topic.completedAt}T12:00:00.000Z` : null);
        topic.lastCompletedAt = topic.lastCompletedAt || topic.firstCompletedAt || null;
        topic.completionCount = Number(topic.completionCount) || (topic.completedAt ? 1 : 0);
        topic.lastReviewedAt = topic.lastReviewedAt || null;
        topic.reviewCount = Number(topic.reviewCount) || 0;
      })
    );
    if (!Array.isArray(data.topicHistory)) data.topicHistory = [];
    data.topicHistory.forEach((event: any) => {
      if (!event.id) event.id = uid('history');
      if (!event.occurredAt) event.occurredAt = event.date || nowISO();
      if (!event.date) event.date = event.occurredAt;
    });
    (data.subjects || []).forEach((subject: any) =>
      (subject.topics || []).forEach((topic: any) => {
        if (
          topic.completedAt &&
          !data.topicHistory.some(
            (event: any) => event.type === 'topic_completed' && event.topicId === topic.id
          )
        ) {
          const occurredAt = topic.lastCompletedAt || `${topic.completedAt}T12:00:00.000Z`;
          data.topicHistory.push({
            id: uid('history'),
            date: occurredAt,
            occurredAt,
            type: 'topic_completed',
            subjectId: subject.id,
            topicId: topic.id,
            metadata: { migrated: true },
          });
        }
      })
    );
    (data.reviewAgenda || []).forEach((review: any) => {
      const topicId = review.topicId || review.topicRef || null;
      if (
        review.completedAt &&
        !data.topicHistory.some(
          (event: any) =>
            event.type === 'review_completed' && event.metadata?.reviewId === review.id
        )
      ) {
        data.topicHistory.push({
          id: uid('history'),
          date: review.completedAt,
          occurredAt: review.completedAt,
          type: 'review_completed',
          subjectId: review.subjectId || null,
          topicId,
          metadata: { reviewId: review.id, reviewType: review.tipo, migrated: true },
        });
      }
    });
    data.schemaVersion = 3;
    return data;
  }

  function migrateV3toV4(data: Record<string, any>) {
    (data.subjects || []).forEach((subject: any) => {
      if (!('archived' in subject)) subject.archived = false;
      if (!('archivedAt' in subject)) subject.archivedAt = null;
      (subject.topics || []).forEach((topic: any) => {
        if (!('archived' in topic)) topic.archived = false;
        if (!('archivedAt' in topic)) topic.archivedAt = null;
      });
    });
    data.schemaVersion = 4;
    return data;
  }

  function migrateV4toV5(data: Record<string, any>) {
    (data.questoes || []).forEach((question: any) => {
      question.topicId = question.topicId || null;
      const source = question.errorBreakdown || {};
      question.errorBreakdown = {};
      errorCategoryKeys.forEach(key => {
        question.errorBreakdown[key] = Math.max(0, Math.floor(Number(source[key]) || 0));
      });
    });
    data.schemaVersion = 5;
    return data;
  }

  function migrateV5toV6(data: Record<string, any>) {
    if (!Array.isArray(data.topicHistory)) data.topicHistory = [];
    data.topicHistory.forEach(normalizeHistoryEvent);
    data.schemaVersion = 6;
    return data;
  }

  function migrateV6toV7(data: Record<string, any>) {
    if (!data.metas || typeof data.metas !== 'object') data.metas = {};
    const legacyHours = Number(data.metas.horasDiarias);
    const base = Number.isFinite(legacyHours) ? Math.max(0, legacyHours) : 2.5;
    const source =
      data.metas.horasPorDia && typeof data.metas.horasPorDia === 'object'
        ? data.metas.horasPorDia
        : {};
    data.metas.horasPorDia = {};
    for (let day = 0; day < 7; day++)
      data.metas.horasPorDia[String(day)] = Math.max(0, Number(source[String(day)] ?? base) || 0);
    (data.reviewAgenda || []).forEach((review: any) => {
      review.manualDate = Boolean(review.manualDate);
      review.adaptive = review.adaptive !== false;
      review.adaptiveReason = review.adaptiveReason || null;
      review.suggestedDate = review.suggestedDate || null;
      review.baseIntervalDays = Math.max(
        1,
        Number(review.baseIntervalDays) || reviewBaseDaysFromType(review.tipo)
      );
    });
    data.schemaVersion = 7;
    return data;
  }

  function migrateV7toV8(data: Record<string, any>) {
    if (!Array.isArray(data.dailyPlans)) data.dailyPlans = [];
    if (!data.activeTimer || typeof data.activeTimer !== 'object') data.activeTimer = {};
    data.activeTimer.planItemId = data.activeTimer.planItemId || null;
    data.activeTimer.targetMinutes = Number(data.activeTimer.targetMinutes) || null;
    data.schemaVersion = 8;
    return data;
  }

  function migrateV8toV9(data: Record<string, any>) {
    data.examBlueprint = normalizeExamBlueprint(data.examBlueprint, data.examDate);
    data.algorithmVersions = normalizeAlgorithmVersions(data.algorithmVersions);
    (data.subjects || []).forEach((subject: any) =>
      (subject.topics || []).forEach(normalizeTopicStrategy)
    );
    data.schemaVersion = 9;
    return data;
  }

  function migrateV9toV10(data: Record<string, any>) {
    if (!Array.isArray(data.studyPlans)) data.studyPlans = [];
    data.schemaVersion = 10;
    return data;
  }
  function migrateV10toV11(data: Record<string, any>) {
    if (!Array.isArray(data.planAdjustments)) data.planAdjustments = [];
    if (!Array.isArray(data.recommendationFeedback)) data.recommendationFeedback = [];
    (data.dailyPlans || []).forEach((plan: any) =>
      (plan.items || []).forEach((item: any) => {
        item.originalDate = item.originalDate || plan.date;
        item.currentDate = item.currentDate || plan.date;
        item.rescheduleCount = Math.max(0, Number(item.rescheduleCount) || 0);
        item.skippedReason = item.skippedReason || null;
        item.recommendationId = item.recommendationId || null;
      })
    );
    data.schemaVersion = 11;
    return data;
  }
  function migrateV11toV12(data: Record<string, any>) {
    if (!Array.isArray(data.alertStates)) data.alertStates = [];
    data.schemaVersion = 12;
    return data;
  }
  function migrateV12toV13(data: Record<string, any>) {
    (data.dailyPlans || []).forEach((plan: any) => {
      plan.studyPlanId = plan.studyPlanId || null;
      plan.generationOperationId = plan.generationOperationId || null;
      (plan.items || []).forEach((item: any) => {
        item.studyPlanId = item.studyPlanId || null;
        item.studyPlanItemId = item.studyPlanItemId || null;
        item.generationOperationId = item.generationOperationId || null;
        item.rescheduledFromId = item.rescheduledFromId || null;
        item.rescheduleOperationId = item.rescheduleOperationId || null;
      });
    });
    (data.studyPlans || []).forEach((plan: any) => {
      if (!Array.isArray(plan.dailyPlanOperations)) plan.dailyPlanOperations = [];
    });
    (data.planAdjustments || []).forEach((item: any) => {
      item.operationId = item.operationId || null;
      item.changes = Array.isArray(item.changes) ? item.changes : [];
      item.undoneAt = item.undoneAt || null;
    });
    data.schemaVersion = 13;
    return data;
  }
  function migrateV13toV14(data: Record<string, any>) {
    (data.recommendationFeedback || []).forEach((item: any) => {
      item.shownAt = item.shownAt || item.createdAt || null;
      item.ratedAt = item.ratedAt || null;
      item.algorithmVersion = Math.max(1, Number(item.algorithmVersion) || 1);
      item.score = Number.isFinite(Number(item.score)) ? Number(item.score) : null;
      item.confidence = item.confidence || null;
    });
    data.schemaVersion = 14;
    return data;
  }
  function migrateV14toV15(data: Record<string, any>) {
    data.algorithmVersions = normalizeAlgorithmVersions(data.algorithmVersions);
    data.algorithmVersions.adaptiveReview = Math.max(
      2,
      Number(data.algorithmVersions.adaptiveReview) || 2
    );
    (data.subjects || []).forEach((subject: any) =>
      (subject.topics || []).forEach((topic: any) => {
        topic.adaptiveReview = topic.adaptiveReview
          ? createAdaptiveReviewState(topic.adaptiveReview)
          : null;
      })
    );
    (data.reviewAgenda || []).forEach((review: any) => {
      review.lastRating = (REVIEW_RATINGS as Record<string, any>)[review.lastRating!]
        ? review.lastRating
        : null;
      review.adaptiveState = review.adaptiveState
        ? createAdaptiveReviewState(review.adaptiveState)
        : null;
    });
    data.schemaVersion = 15;
    return data;
  }
  function migrateV15toV16(data: Record<string, any>) {
    (data.studySessions || []).forEach((session: any) => {
      session.source = session.source || 'manual';
      session.recommendationId = session.recommendationId || null;
      session.prioritySnapshot =
        session.prioritySnapshot == null || session.prioritySnapshot === ''
          ? null
          : Number.isFinite(Number(session.prioritySnapshot))
            ? Number(session.prioritySnapshot)
            : null;
    });
    (data.recommendationFeedback || []).forEach((item: any) => {
      item.snapshot = item.snapshot || null;
      if (item.outcome && !item.outcome.state)
        item.outcome.state = item.outcome.attributionEligible ? 'neutral' : 'insufficient';
    });
    data.schemaVersion = 16;
    return data;
  }

  function migrateV16toV17(data: Record<string, any>) {
    data.studySessions = (data.studySessions || []).map((session: any) =>
      normalizeStudySession(session)
    );
    data.schemaVersion = 17;
    return data;
  }

  function migrateV17toV18(data: Record<string, any>) {
    data.examBlueprint = normalizeExamBlueprint(data.examBlueprint, data.examDate);
    data.activeTimer = data.activeTimer || {};
    data.activeTimer.strategy = data.activeTimer.strategy || null;
    data.activeTimer.strategyStep = Math.max(0, Number(data.activeTimer.strategyStep) || 0);
    data.schemaVersion = 18;
    return data;
  }

  function migrateV18toV19(data: Record<string, any>) {
    snapshotEvidenceScopes(data);
    data.schemaVersion = 19;
    return data;
  }
  function migrateV19toV20(data: Record<string, any>) {
    data.studySessions = (data.studySessions || []).map((session: any) =>
      normalizeStudySession(session)
    );
    data.schemaVersion = 20;
    return data;
  }
  function migrateV20toV21(data: Record<string, any>) {
    if (!Array.isArray(data.adaptivePlanningHistory)) data.adaptivePlanningHistory = [];
    data.schemaVersion = 21;
    return data;
  }
  function migrateV21toV22(data: Record<string, any>) {
    data.recommendationHistory = Array.isArray(data.recommendationHistory)
      ? data.recommendationHistory
      : migrateRecommendationHistory(data.recommendationFeedback || []);
    data.schemaVersion = 22;
    return data;
  }
  function migrateV22toV23(data: Record<string, any>) {
    data.exams = Array.isArray(data.exams) ? data.exams : [];
    data.examQuestions = Array.isArray(data.examQuestions) ? data.examQuestions : [];
    data.schemaVersion = 23;
    return data;
  }
  function migrateV23toV24(data: Record<string, any>) {
    for (const exam of data.exams || []) {
      exam.importedQuestionCount = null;
      exam.expectedQuestionCount = null;
      exam.unresolvedQuestions = [];
      exam.declaredCoverage = exam.coverage;
    }
    data.schemaVersion = 24;
    return data;
  }
  function migrateV24toV25(data: Record<string, any>) {
    data.readinessSnapshots = Array.isArray(data.readinessSnapshots) ? data.readinessSnapshots : [];
    data.schemaVersion = 25;
    return data;
  }

  function migrateV25toV26(data: Record<string, any>) {
    data.projectionSnapshots = Array.isArray(data.projectionSnapshots)
      ? data.projectionSnapshots
      : [];
    data.schemaVersion = 26;
    return data;
  }
  function migrateV26toV27(data: Record<string, any>) {
    if (!data.metas || typeof data.metas !== 'object') data.metas = {};
    const days = Number(data.metas.consistenciaSemanal);
    data.metas.consistenciaSemanal = Number.isFinite(days)
      ? Math.max(1, Math.min(7, Math.round(days)))
      : 5;
    data.schemaVersion = 27;
    return data;
  }
  function migrateV27toV28(data: Record<string, any>) {
    data.projectionSnapshots = Array.isArray(data.projectionSnapshots)
      ? data.projectionSnapshots
      : [];
    data.schemaVersion = 28;
    return data;
  }
  // v29: subject color slots; older data and backups get one automatically.
  function migrateV28toV29(data: Record<string, any>) {
    assignSubjectColors(Array.isArray(data.subjects) ? data.subjects : []);
    data.schemaVersion = 29;
    return data;
  }
  // v30: date of the last exported backup file; older data has never recorded one.
  function migrateV29toV30(data: Record<string, any>) {
    data.lastExportAt = typeof data.lastExportAt === 'string' ? data.lastExportAt : null;
    data.schemaVersion = 30;
    return data;
  }
  // v31: registro de quando cada conquista foi desbloqueada; as cumulativas recebem a data inferida do histórico.
  function migrateV30toV31(data: Record<string, any>) {
    data.achievementUnlocks = buildMigratedUnlocks(data);
    data.achievementsBaselined = false;
    data.schemaVersion = 31;
    return data;
  }
  // v32: agenda unificada de preparação — normaliza kind nos itens legados de state.calendar sem perder dados.
  function migrateV31toV32(data: Record<string, any>) {
    if (Array.isArray(data.calendar)) {
      data.calendar = data.calendar.map((item: any) => {
        if (!item || typeof item !== 'object') return item;
        if (item.kind) return item;
        const hasReviewType = Boolean(item.reviewType && item.reviewType !== '—');
        return {
          ...item,
          kind: hasReviewType ? 'manual_review' : 'task',
        };
      });
    }
    data.schemaVersion = 32;
    return data;
  }

  function migrateV32toV33(data: Record<string, any>) {
    if (!Array.isArray(data.topicEquivalences)) {
      data.topicEquivalences = [];
    }
    data.schemaVersion = 33;
    return data;
  }

  function migrateV33toV34(data: Record<string, any>) {
    if (!Array.isArray(data.studyMaterials)) {
      data.studyMaterials = [];
    }
    data.schemaVersion = 34;
    return data;
  }

  // v35: redação como atividade especializada (tema, status de entrega/correção e nota opcional).
  function migrateV34toV35(data: Record<string, any>) {
    if (Array.isArray(data.calendar)) {
      data.calendar = data.calendar.map((item: any) => {
        if (!item || typeof item !== 'object' || item.kind !== 'essay') return item;
        return {
          ...item,
          essayTheme: typeof item.essayTheme === 'string' ? item.essayTheme : null,
          essayScore:
            Number.isFinite(Number(item.essayScore)) && item.essayScore !== null
              ? Number(item.essayScore)
              : null,
          essayMaxScore:
            Number.isFinite(Number(item.essayMaxScore)) && item.essayMaxScore !== null
              ? Number(item.essayMaxScore)
              : null,
          essayStatus:
            item.essayStatus === 'draft' ||
            item.essayStatus === 'written' ||
            item.essayStatus === 'graded'
              ? item.essayStatus
              : item.status === 'Concluído'
                ? 'written'
                : 'draft',
        };
      });
    }
    data.schemaVersion = 35;
    return data;
  }

  // v36: blocos eliminatórios, reserva de prova, orçamento de revisão, recortes de lei, jurisprudência e discursiva técnica/Cebraspe.
  function migrateV35toV36(data: Record<string, unknown>) {
    if (!Array.isArray(data.jurisprudenceNotebook)) {
      data.jurisprudenceNotebook = [];
    }
    if (data.metas && typeof data.metas === 'object') {
      const metas = data.metas as Record<string, unknown>;
      const budget = metas.orcamentoRevisaoPct;
      metas.orcamentoRevisaoPct =
        budget == null || budget === ''
          ? null
          : Number.isFinite(Number(budget)) && Number(budget) >= 10 && Number(budget) <= 60
            ? Math.round(Number(budget))
            : null;
    }
    if (data.examBlueprint && typeof data.examBlueprint === 'object') {
      data.examBlueprint = normalizeExamBlueprint(
        data.examBlueprint as Record<string, unknown>,
        typeof data.examDate === 'string' ? data.examDate : undefined
      );
    }
    data.schemaVersion = 36;
    return data;
  }

  // v39: cada tag legada vira um perfil de prova; sem tags, um perfil único "Minha prova".
  function migrateV38toV39(data: Record<string, unknown>) {
    const blueprint = normalizeExamBlueprint(data.examBlueprint, data.examDate as string);
    const { activeExamTags: tags, ...fields } = blueprint;
    const base = tags.length
      ? tags.map((tag, index) => ({
          ...structuredClone(fields),
          id: tag,
          name: EXAM_TAG_LABELS[tag] || tag,
          interest: index === 0 ? 'principal' : 'normal',
          status: 'ativa',
        }))
      : [
          {
            ...structuredClone(fields),
            // Id derivado de configuredAt para a migração ser repetível.
            id: `exam-${(blueprint.configuredAt || 'default').replace(/[^a-z0-9]/gi, '')}`,
            name: 'Minha prova',
            interest: 'principal',
            status: 'ativa',
            allContent: true,
          },
        ];
    data.examProfiles = normalizeExamProfiles(base);
    data.examFocusId = (data.examProfiles as Array<{ id: string }>)[0]?.id ?? null;
    data.schemaVersion = 39;
    return data;
  }

  function migrateV36toV37(data: Record<string, unknown>) {
    if (Array.isArray(data.subjects)) {
      data.subjects.forEach(subject => {
        if (
          !subject ||
          typeof subject !== 'object' ||
          !Array.isArray((subject as Record<string, unknown>).topics)
        )
          return;
        ((subject as Record<string, unknown>).topics as Array<Record<string, unknown>>).forEach(
          topic => {
            if (!topic || typeof topic !== 'object') return;
            if (topic.lastLawReadAt === undefined) topic.lastLawReadAt = null;
            if (typeof topic.legislativeUpdatePending !== 'boolean') {
              topic.legislativeUpdatePending = false;
            }
            if (topic.legislativeUpdateNote === undefined) topic.legislativeUpdateNote = null;
          }
        );
      });
    }
    if (Array.isArray(data.errorFlashcards)) {
      (data.errorFlashcards as Array<Record<string, unknown>>).forEach(card => {
        if (!card || typeof card !== 'object') return;
        if (card.reference === undefined) card.reference = null;
        if (card.banca === undefined) card.banca = null;
      });
    }
    if (Array.isArray(data.simulacoes)) {
      (data.simulacoes as Array<Record<string, unknown>>).forEach(sim => {
        if (!sim || typeof sim !== 'object' || !Array.isArray(sim.breakdown)) return;
        (sim.breakdown as Array<Record<string, unknown>>).forEach(item => {
          if (!item || typeof item !== 'object') return;
          if (item.durationMinutes === undefined) item.durationMinutes = null;
        });
      });
    }
    if (data.examBlueprint && typeof data.examBlueprint === 'object') {
      const bp = data.examBlueprint as Record<string, unknown>;
      if (bp.essayMaxScore === undefined) bp.essayMaxScore = null;
      if (bp.essayWeightPercent === undefined) {
        bp.essayWeightPercent = null;
      }
    }
    data.schemaVersion = 37;
    return data;
  }

  // v38: ciclos pós-prova arquivados e estratégia de ordem/tempo nos simulados.
  function migrateV37toV38(data: Record<string, unknown>) {
    if (!Array.isArray(data.archivedExamCycles)) {
      data.archivedExamCycles = [];
    }
    if (Array.isArray(data.simulados)) {
      (data.simulados as Array<Record<string, unknown>>).forEach(sim => {
        if (!sim || typeof sim !== 'object') return;
        if (sim.blockOrder === undefined) sim.blockOrder = null;
        if (sim.timeShortageId === undefined) sim.timeShortageId = null;
        if (sim.blankByTimeCount === undefined) sim.blankByTimeCount = null;
      });
    }
    data.schemaVersion = 38;
    return data;
  }

  // v40: campos ativos opcionais nos flashcards do Caderno de Erros.
  function migrateV39toV40(data: Record<string, unknown>) {
    if (Array.isArray(data.errorFlashcards)) {
      (data.errorFlashcards as Array<Record<string, unknown>>).forEach(card => {
        if (!card || typeof card !== 'object') return;
        if (card.tags !== undefined && !Array.isArray(card.tags)) card.tags = [];
        if (card.alternatives !== undefined && !Array.isArray(card.alternatives)) {
          card.alternatives = [];
        }
        if (card.reviewHistory !== undefined && !Array.isArray(card.reviewHistory)) {
          card.reviewHistory = [];
        }
      });
    }
    data.schemaVersion = 40;
    return data;
  }

  // v41: vínculo opcional de simulado, mídia na nuvem e rascunhos dispensados do Caderno de Erros.
  function migrateV40toV41(data: Record<string, unknown>) {
    if (!Array.isArray(data.dismissedFlashcardDraftIds)) {
      data.dismissedFlashcardDraftIds = [];
    } else {
      data.dismissedFlashcardDraftIds = (data.dismissedFlashcardDraftIds as unknown[]).filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0 && id.length <= 120
      );
    }
    if (Array.isArray(data.errorFlashcards)) {
      (data.errorFlashcards as Array<Record<string, unknown>>).forEach(card => {
        if (!card || typeof card !== 'object') return;
        if (
          card.simulationId !== undefined &&
          card.simulationId !== null &&
          typeof card.simulationId !== 'string'
        ) {
          card.simulationId = null;
        }
        if (
          card.imageCloudPath !== undefined &&
          card.imageCloudPath !== null &&
          (typeof card.imageCloudPath !== 'string' || card.imageCloudPath.includes('..'))
        ) {
          card.imageCloudPath = null;
        }
        if (
          card.imageSha256 !== undefined &&
          card.imageSha256 !== null &&
          (typeof card.imageSha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(card.imageSha256))
        ) {
          card.imageSha256 = null;
        }
      });
    }
    data.schemaVersion = 41;
    return data;
  }

  function sanitizeImageMaskEntry(raw: unknown): Record<string, unknown> | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const m = raw as Record<string, unknown>;
    if (typeof m.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(m.id)) return null;
    const xPct = Number(m.xPct);
    const yPct = Number(m.yPct);
    const rawW = Number(m.wPct);
    const rawH = Number(m.hPct);
    if (
      !Number.isFinite(xPct) ||
      !Number.isFinite(yPct) ||
      !Number.isFinite(rawW) ||
      !Number.isFinite(rawH) ||
      xPct < 0 ||
      yPct < 0 ||
      xPct >= 100 ||
      yPct >= 100 ||
      rawW <= 0 ||
      rawH <= 0 ||
      xPct + rawW > 100.5 ||
      yPct + rawH > 100.5
    ) {
      return null;
    }
    const wPct = Number(Math.min(rawW, 100 - xPct).toFixed(2));
    const hPct = Number(Math.min(rawH, 100 - yPct).toFixed(2));
    if (wPct <= 0 || hPct <= 0) return null;
    const label =
      typeof m.label === 'string' && m.label.trim() ? m.label.trim().slice(0, 80) : undefined;
    return {
      id: m.id,
      xPct: Number(xPct.toFixed(2)),
      yPct: Number(yPct.toFixed(2)),
      wPct,
      hPct,
      ...(label ? { label } : {}),
    };
  }

  function migrateV41toV42(data: Record<string, unknown>) {
    if (Array.isArray(data.errorFlashcards)) {
      (data.errorFlashcards as Array<Record<string, unknown>>).forEach(card => {
        if (!card || typeof card !== 'object') return;
        if (card.clozeText !== undefined && card.clozeText !== null) {
          if (typeof card.clozeText !== 'string') {
            card.clozeText = null;
          } else if (card.clozeText.length > 5000) {
            card.clozeText = card.clozeText.slice(0, 5000);
          }
        }
        if (card.imageMasks !== undefined) {
          if (Array.isArray(card.imageMasks)) {
            card.imageMasks = card.imageMasks
              .map(sanitizeImageMaskEntry)
              .filter((entry): entry is Record<string, unknown> => entry !== null)
              .slice(0, 12);
          } else {
            delete card.imageMasks;
          }
        }
        const hasValidLapseCount =
          Number.isInteger(card.lapseCount) && Number(card.lapseCount) >= 0;
        const history = Array.isArray(card.reviewHistory) ? card.reviewHistory : [];
        // A primeira tentativa não conta como recaída ('lapse'); quedas posteriores sim.
        const derivedLapses = history
          .slice(1)
          .filter(
            entry =>
              entry &&
              typeof entry === 'object' &&
              ((entry as Record<string, unknown>).rating === 'again' ||
                (entry as Record<string, unknown>).wasGuess === true)
          ).length;
        if (!hasValidLapseCount) {
          if (derivedLapses > 0) {
            card.lapseCount = derivedLapses;
          } else if (card.lapseCount !== undefined) {
            delete card.lapseCount;
          }
        }
        const effectiveLapses = Number(card.lapseCount) || 0;
        if (card.isLeech === true || effectiveLapses >= 4) {
          card.isLeech = true;
        } else if (card.isLeech !== undefined && typeof card.isLeech !== 'boolean') {
          delete card.isLeech;
        }
        if (
          card.suspendedAt !== undefined &&
          card.suspendedAt !== null &&
          (typeof card.suspendedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(card.suspendedAt))
        ) {
          card.suspendedAt = null;
        }
      });
    }
    data.schemaVersion = 42;
    return data;
  }

  // O formato é conferido pela validação do backup logo depois; aqui só sobe a versão.
  function migrateState(data: unknown): AppState {
    return runStateMigrations(data, {
      currentVersion: CURRENT_SCHEMA_VERSION,
      migrations: {
        1: migrateV1toV2,
        2: migrateV2toV3,
        3: migrateV3toV4,
        4: migrateV4toV5,
        5: migrateV5toV6,
        6: migrateV6toV7,
        7: migrateV7toV8,
        8: migrateV8toV9,
        9: migrateV9toV10,
        10: migrateV10toV11,
        11: migrateV11toV12,
        12: migrateV12toV13,
        13: migrateV13toV14,
        14: migrateV14toV15,
        15: migrateV15toV16,
        16: migrateV16toV17,
        17: migrateV17toV18,
        18: migrateV18toV19,
        19: migrateV19toV20,
        20: migrateV20toV21,
        21: migrateV21toV22,
        22: migrateV22toV23,
        23: migrateV23toV24,
        24: migrateV24toV25,
        25: migrateV25toV26,
        26: migrateV26toV27,
        27: migrateV27toV28,
        28: migrateV28toV29,
        29: migrateV29toV30,
        30: migrateV30toV31,
        31: migrateV31toV32,
        32: migrateV32toV33,
        33: migrateV33toV34,
        34: migrateV34toV35,
        35: migrateV35toV36,
        36: migrateV36toV37,
        37: migrateV37toV38,
        38: migrateV38toV39,
        39: migrateV39toV40,
        40: migrateV40toV41,
        41: migrateV41toV42,
      },
    }) as unknown as AppState;
  }
  return { migrateState, normalizeHistoryEvent };
}
