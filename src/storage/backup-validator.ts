import type { AppState } from '../core/types.js';
/**
 * Validador e normalizador profundo para integridade de backups e restaurações.
 */

import { normalizeSleepEntry } from '../domain/sleep-log.js';
import { JURISPRUDENCE_KINDS } from '../domain/jurisprudence-notebook.js';
import {
  STATUS_OPTIONS,
  DIFFICULTY_OPTIONS,
  TIPO_AGENDA_OPTIONS,
  REVIEW_OPTIONS,
  CURRENT_SCHEMA_VERSION,
} from '../state/schema.js';
import { EXAM_PRIORITIES } from '../state/strategic.js';
import { EXAM_INTELLIGENCE_CONFIG } from '../domain/exam-intelligence/config.js';
import { validateExam } from '../domain/exam-intelligence/exam.js';
import { validateExamQuestion } from '../domain/exam-intelligence/exam-question.js';
import { sanitizeMaterialUrl, STUDY_MATERIAL_KINDS } from '../domain/study-material.js';
import { validAchievementProjectionSnapshot } from '../application/projection/achievement-projection-history.js';
import { validCapacityRecord } from '../domain/planning/capacity-history.js';
import { validateBackupEnvelope } from './migration-service.js';
import { validAdherenceTarget } from '../application/adherence/adherence-target.js';
import {
  isSafeId,
  isPlainObject,
  isISODate,
  isOptionalTimestamp,
  isFiniteNonNegative,
  structuredCloneSafe,
  pluralize,
} from '../core/utils.js';

/** Erradas opcionais: número não negativo que, somado aos acertos, não passa do total. */
const validWrong = (item: { correct?: unknown; total?: unknown; wrong?: unknown }) =>
  item.wrong == null ||
  (isFiniteNonNegative(item.wrong) &&
    Number(item.correct) + Number(item.wrong) <= Number(item.total));

export interface BackupValidationSuccess {
  valid: true;
  version: number;
  normalized: AppState;
}

export interface BackupValidationFailure {
  valid: false;
  message: string;
}

export type BackupValidationResult = BackupValidationSuccess | BackupValidationFailure;

/** Campos de metas que não são números, gravados pelo início guiado (banca, perfil, mix de atividades). */
const NON_NUMERIC_METAS: Record<string, (value: unknown) => boolean> = {
  horasPorDia: () => true, // validado à parte, abaixo
  examBanca: value => typeof value === 'string' && value.length <= 80,
  candidateProfile: value => typeof value === 'string' && value.length <= 40,
  horasInformadas: value => typeof value === 'boolean',
  activityMixOverride: value =>
    isPlainObject(value) && Object.values(value as object).every(item => isFiniteNonNegative(item)),
};

export function validateNormalizedBackup(data: any): { valid: true } | BackupValidationFailure {
  const fail = (message: string): BackupValidationFailure => ({ valid: false, message });
  const collections = [
    'subjects',
    'calendar',
    'reviewAgenda',
    'questoes',
    'simulados',
    'exams',
    'examQuestions',
    'progressHistory',
    'readinessSnapshots',
    'projectionSnapshots',
    'studySessions',
    'dailyPlans',
    'studyPlans',
    'planAdjustments',
    'adaptivePlanningHistory',
    'recommendationFeedback',
    'recommendationHistory',
    'weeklyCloseSnapshots',
    'planningCapacityHistory',
    'alertStates',
    'topicHistory',
    'metasPorDisciplina',
  ];
  for (const field of collections) {
    if (!Array.isArray(data[field])) return fail(`O campo "${field}" deve ser uma lista.`);
    if (data[field].length > 50000)
      return fail(`O campo "${field}" excede o limite seguro de 50.000 registros.`);
  }
  const ids = new Set<string>(),
    subjectIds = new Set<string>(),
    topicIds = new Set<string>(),
    sessionIds = new Set<string>(),
    planItemIds = new Set<string>(),
    examIds = new Set<string>(),
    topicSubjectIds = new Map<string, string>();
  const registerId = (id: unknown, label: string) => {
    if (!isSafeId(id)) return `${label} possui um identificador inválido.`;
    if (ids.has(id)) return `O identificador "${id}" aparece mais de uma vez no backup.`;
    ids.add(id);
    return '';
  };
  const textOk = (value: unknown, max = 5000) => typeof value === 'string' && value.length <= max;
  for (const record of data.planningCapacityHistory) {
    if (!validCapacityRecord(record)) return fail('Registro de capacidade histórica inválido.');
    const error = registerId(record.id, 'Um registro de capacidade');
    if (error) return fail(error);
  }
  for (const subject of data.subjects) {
    if (!isPlainObject(subject)) return fail('Uma disciplina não é um objeto válido.');
    const idError = registerId(subject.id, 'Uma disciplina');
    if (idError) return fail(idError);
    subjectIds.add(subject.id);
    if (
      !textOk(subject.name, 300) ||
      !Array.isArray(subject.topics) ||
      subject.topics.length > 10000
    )
      return fail('Uma disciplina possui nome ou lista de tópicos inválida.');
    for (const topic of subject.topics) {
      if (!isPlainObject(topic)) return fail('Um tópico não é um objeto válido.');
      const topicIdError = registerId(topic.id, 'Um tópico');
      if (topicIdError) return fail(topicIdError);
      topicIds.add(topic.id);
      topicSubjectIds.set(topic.id, subject.id);
      if (
        !textOk(topic.name, 500) ||
        !textOk(topic.link || '', 2000) ||
        !textOk(topic.customPracticeUrl || '', 2000) ||
        !textOk(topic.notes || '', 20000)
      )
        return fail('Um tópico excede os limites de texto permitidos.');
      if (!STATUS_OPTIONS.includes(topic.status) || !DIFFICULTY_OPTIONS.includes(topic.difficulty))
        return fail('Um tópico possui status ou dificuldade inválida.');
      if (
        !Array.isArray(topic.tags) ||
        topic.tags.length > 100 ||
        topic.tags.some(tag => !textOk(tag, 100))
      )
        return fail('Um tópico possui tags inválidas.');
      if (
        topic.examImportance !== null &&
        (!Number.isFinite(Number(topic.examImportance)) ||
          Number(topic.examImportance) < 0 ||
          Number(topic.examImportance) > 1)
      )
        return fail('Um tópico possui importância de prova inválida.');
      if (
        topic.estimatedStudyMinutes !== null &&
        (!isFiniteNonNegative(topic.estimatedStudyMinutes) ||
          Number(topic.estimatedStudyMinutes) <= 0)
      )
        return fail('Um tópico possui esforço estimado inválido.');
      if (
        !Array.isArray(topic.prerequisites) ||
        topic.prerequisites.length > 100 ||
        topic.prerequisites.some(id => !isSafeId(id))
      )
        return fail('Um tópico possui pré-requisitos inválidos.');
    }
  }
  for (const exam of data.exams) {
    const issue = validateExam(exam);
    if (issue) return fail(issue);
    const idError = registerId(exam.id, 'Uma prova histórica');
    if (idError) return fail(idError);
    examIds.add(exam.id);
  }
  const questionKeys = new Set<string>();
  for (const question of data.examQuestions) {
    const issue = validateExamQuestion(question);
    if (issue) return fail(issue);
    const idError = registerId(question.id, 'Uma questão histórica');
    if (idError) return fail(idError);
    if (
      !examIds.has(question.examId) ||
      !subjectIds.has(question.subjectId) ||
      topicSubjectIds.get(question.topicId) !== question.subjectId
    )
      return fail('Uma questão histórica aponta para prova, disciplina ou tópico inexistente.');
    const key = `${question.examId}:${question.questionNumber}`;
    if (questionKeys.has(key)) return fail('Uma prova contém números de questão duplicados.');
    questionKeys.add(key);
  }
  if (
    data.exams.some((exam: any) =>
      (exam.unresolvedQuestions || []).some((row: any) =>
        questionKeys.has(`${exam.id}:${row.number}`)
      )
    )
  )
    return fail('Uma questão histórica não pode estar classificada e pendente ao mesmo tempo.');
  const validateEntity = (item: any, label: string) => {
    if (!isPlainObject(item)) return `${label} não é um objeto válido.`;
    return registerId(item.id, label);
  };
  for (const item of data.calendar) {
    const error = validateEntity(item, 'Um item do calendário');
    if (error) return fail(error);
    if (
      !isISODate(item.date) ||
      !STATUS_OPTIONS.includes(item.status) ||
      !REVIEW_OPTIONS.includes(item.reviewType)
    )
      return fail('Um item do calendário possui data, status ou tipo inválido.');
  }
  for (const item of data.reviewAgenda) {
    const error = validateEntity(item, 'Uma revisão');
    if (error) return fail(error);
    if (
      !isISODate(item.date) ||
      !STATUS_OPTIONS.includes(item.status) ||
      !TIPO_AGENDA_OPTIONS.includes(item.tipo) ||
      !isOptionalTimestamp(item.completedAt)
    )
      return fail('Uma revisão possui data, status ou tipo inválido.');
  }
  for (const item of data.questoes) {
    const error = validateEntity(item, 'Um registro de questões');
    if (error) return fail(error);
    if (
      !isISODate(item.date) ||
      !isFiniteNonNegative(item.resolved) ||
      !isFiniteNonNegative(item.correct) ||
      Number(item.correct) > Number(item.resolved)
    )
      return fail('Um registro de questões possui data ou totais inválidos.');
  }
  for (const item of data.simulados) {
    const error = validateEntity(item, 'Um simulado');
    if (error) return fail(error);
    if (
      !isISODate(item.date) ||
      !textOk(item.nome || '', 500) ||
      !isFiniteNonNegative(item.total) ||
      !isFiniteNonNegative(item.correct) ||
      Number(item.correct) > Number(item.total) ||
      !validWrong(item) ||
      !(item.scoring == null || item.scoring === 'padrao' || item.scoring === 'certo-errado') ||
      !(item.durationMinutes == null || isFiniteNonNegative(item.durationMinutes)) ||
      !(item.guessed == null || isFiniteNonNegative(item.guessed)) ||
      !(
        item.guessedCorrect == null ||
        (isFiniteNonNegative(item.guessedCorrect) &&
          Number(item.guessedCorrect) <= Number(item.guessed ?? 0))
      ) ||
      !(item.blankByTimeCount == null || isFiniteNonNegative(item.blankByTimeCount)) ||
      !(item.timeShortageId == null || textOk(item.timeShortageId, 200)) ||
      !(
        item.blockOrder == null ||
        (Array.isArray(item.blockOrder) &&
          item.blockOrder.length <= 50 &&
          item.blockOrder.every((id: unknown) => textOk(id, 200)))
      ) ||
      !Array.isArray(item.breakdown)
    )
      return fail('Um simulado possui dados inválidos.');
    for (const row of item.breakdown) {
      const rowError = validateEntity(row, 'Uma linha de simulado');
      if (rowError) return fail(rowError);
      if (
        !isFiniteNonNegative(row.total) ||
        !isFiniteNonNegative(row.correct) ||
        Number(row.correct) > Number(row.total) ||
        !validWrong(row)
      )
        return fail('Uma linha de simulado possui totais inválidos.');
    }
  }
  for (const item of data.studySessions) {
    const error = validateEntity(item, 'Uma sessão');
    if (error) return fail(error);
    sessionIds.add(item.id);
    if (
      !isISODate(item.date) ||
      !isFiniteNonNegative(item.durationSeconds) ||
      !isFiniteNonNegative(item.questionsResolved) ||
      !isFiniteNonNegative(item.correctAnswers) ||
      Number(item.correctAnswers) > Number(item.questionsResolved) ||
      !['study', 'review', 'questions', 'simulation'].includes(item.type) ||
      (item.pagesRead != null && !isFiniteNonNegative(item.pagesRead)) ||
      (item.videoBlocksCompleted != null && !isFiniteNonNegative(item.videoBlocksCompleted)) ||
      !textOk(item.notes || '', 20000)
    )
      return fail('Uma sessão de estudo possui dados inválidos.');
  }
  for (const plan of data.dailyPlans) {
    const error = validateEntity(plan, 'Um plano diário');
    if (error) return fail(error);
    if (
      !isISODate(plan.date) ||
      !isFiniteNonNegative(plan.availableMinutes) ||
      !Array.isArray(plan.items)
    )
      return fail('Um plano diário possui dados inválidos.');
    for (const item of plan.items) {
      const itemError = validateEntity(item, 'Um item de plano');
      if (itemError) return fail(itemError);
      planItemIds.add(item.id);
      if (
        !isFiniteNonNegative(item.plannedMinutes) ||
        !isFiniteNonNegative(item.executedSeconds) ||
        !['study', 'review', 'questions', 'simulation'].includes(item.type) ||
        ![
          'planned',
          'in_progress',
          'partial',
          'completed',
          'deferred',
          'replaced',
          'skipped',
        ].includes(item.status)
      )
        return fail('Um item de plano possui dados inválidos.');
    }
  }
  for (const plan of data.studyPlans) {
    const error = validateEntity(plan, 'Um plano até a prova');
    if (error) return fail(error);
    if (
      !isOptionalTimestamp(plan.confirmedAt) ||
      !isFiniteNonNegative(plan.weeklyAvailableMinutes) ||
      !isFiniteNonNegative(plan.weeklyPlannedMinutes) ||
      !Array.isArray(plan.subjects) ||
      !Array.isArray(plan.items)
    )
      return fail('Um plano até a prova possui dados inválidos.');
  }
  for (const item of data.planAdjustments) {
    const error = validateEntity(item, 'Um ajuste de plano');
    if (error) return fail(error);
    if (
      !isISODate(item.periodStart) ||
      !isISODate(item.periodEnd) ||
      !isOptionalTimestamp(item.confirmedAt) ||
      !isFiniteNonNegative(item.deficitMinutes) ||
      !isFiniteNonNegative(item.redistributedMinutes) ||
      !Array.isArray(item.allocations)
    )
      return fail('Um ajuste de plano possui dados inválidos.');
  }
  for (const item of data.adaptivePlanningHistory) {
    const error = validateEntity(item, 'Uma decisão de planejamento');
    if (error) return fail(error);
    if (
      typeof item.createdAt !== 'string' ||
      !isOptionalTimestamp(item.createdAt) ||
      !isOptionalTimestamp(item.decidedAt) ||
      !['suggested', 'applied', 'rejected', 'reverted'].includes(item.status) ||
      !isSafeId(item.sourceSubjectId) ||
      !isSafeId(item.targetSubjectId) ||
      !isFiniteNonNegative(item.minutes) ||
      Number(item.minutes) < EXAM_INTELLIGENCE_CONFIG.transferMinimumMinutes ||
      Number(item.minutes) > EXAM_INTELLIGENCE_CONFIG.transferMaximumMinutes ||
      !Array.isArray(item.reasons) ||
      item.reasons.some((reason: any) => !textOk(reason, 500)) ||
      [item.sourceBefore, item.sourceAfter, item.targetBefore, item.targetAfter].some(
        value => !isFiniteNonNegative(value)
      ) ||
      !Number.isInteger(Number(item.algorithmVersion)) ||
      Number(item.algorithmVersion) < 1
    )
      return fail('Uma decisão de planejamento possui dados inválidos.');
    if (
      [item.planId, item.sourceTopicId, item.targetTopicId].some(id => id != null && !isSafeId(id))
    )
      return fail('Uma decisão de planejamento possui referência inválida.');
    if (
      ['applied', 'reverted'].includes(item.status) &&
      (!isSafeId(item.planId) ||
        !isSafeId(item.sourceTopicId) ||
        !isSafeId(item.targetTopicId) ||
        !isFiniteNonNegative(item.sourceItemBefore) ||
        !isFiniteNonNegative(item.targetItemBefore) ||
        !isPlainObject(item.sourceMixBefore) ||
        !isPlainObject(item.targetMixBefore))
    )
      return fail('Uma decisão de planejamento aplicada não pode ser revertida com estes dados.');
  }
  for (const item of data.recommendationFeedback) {
    const error = validateEntity(item, 'Um feedback de recomendação');
    if (error) return fail(error);
    if (
      !isISODate(item.date) ||
      typeof item.accepted !== 'boolean' ||
      typeof item.completed !== 'boolean' ||
      !isOptionalTimestamp(item.createdAt) ||
      !isOptionalTimestamp(item.completedAt)
    )
      return fail('Um feedback de recomendação possui dados inválidos.');
  }
  for (const item of data.recommendationHistory) {
    const error = validateEntity(item, 'Uma recomendação histórica');
    if (error) return fail(error);
    if (
      typeof item.createdAt !== 'string' ||
      !isOptionalTimestamp(item.createdAt) ||
      !['pending', 'executed', 'dismissed', 'expired'].includes(item.status) ||
      !isOptionalTimestamp(item.executedAt) ||
      !isOptionalTimestamp(item.dismissedAt) ||
      !isOptionalTimestamp(item.expiredAt) ||
      !['study', 'review', 'questions', 'prerequisite'].includes(item.activityType) ||
      !Array.isArray(item.reasons) ||
      item.reasons.some((reason: any) => typeof reason !== 'string' || reason.length > 500) ||
      (item.suggestedMinutes != null && !isFiniteNonNegative(item.suggestedMinutes)) ||
      (item.priority != null && !isFiniteNonNegative(item.priority)) ||
      [item.subjectId, item.topicId, item.sessionId, item.feedbackId, item.candidateId].some(
        id => id != null && !isSafeId(id)
      )
    )
      return fail('Uma recomendação histórica possui dados inválidos.');
  }
  for (const item of data.alertStates) {
    if (
      !isPlainObject(item) ||
      !isSafeId(item.alertId) ||
      !(item.dismissedUntil === null || isISODate(item.dismissedUntil)) ||
      !(item.resolvedAt === null || isISODate(item.resolvedAt))
    )
      return fail('Um estado de alerta possui dados inválidos.');
  }
  for (const item of data.topicHistory) {
    const error = validateEntity(item, 'Um evento histórico');
    if (error) return fail(error);
  }
  for (const item of data.metasPorDisciplina) {
    const error = validateEntity(item, 'Uma meta por disciplina');
    if (error) return fail(error);
    if (!isFiniteNonNegative(item.meta))
      return fail('Uma meta por disciplina possui valor inválido.');
  }
  const validRef = (value: unknown, set: Set<string>) =>
    value == null || (typeof value === 'string' && isSafeId(value) && set.has(value));
  if (
    data.subjects.some((subject: any) =>
      subject.topics.some((topic: any) =>
        topic.prerequisites.some((id: any) => !topicIds.has(id) || id === topic.id)
      )
    )
  )
    return fail('O backup contém pré-requisito de tópico inexistente ou circular direto.');
  const referenceCollections = [
    ...data.calendar,
    ...data.reviewAgenda,
    ...data.questoes,
    ...data.studySessions,
    ...data.metasPorDisciplina,
  ];
  if (
    referenceCollections.some(
      (item: any) => !validRef(item.subjectId, subjectIds) || !validRef(item.topicId, topicIds)
    )
  )
    return fail('O backup contém referência para disciplina ou tópico inexistente.');
  if (
    data.simulados.some((sim: any) =>
      sim.breakdown.some((item: any) => !validRef(item.subjectId, subjectIds))
    )
  )
    return fail('O backup contém detalhamento de simulado para uma disciplina inexistente.');
  if (
    data.dailyPlans.some((plan: any) =>
      plan.items.some(
        (item: any) => !validRef(item.subjectId, subjectIds) || !validRef(item.topicId, topicIds)
      )
    )
  )
    return fail('O backup contém item de plano com referência inexistente.');
  if (
    data.topicHistory.some(
      (item: any) =>
        (item.subjectId != null && !isSafeId(item.subjectId)) ||
        (item.topicId != null && !isSafeId(item.topicId))
    )
  )
    return fail('O backup contém histórico com identificador inseguro.');
  if (
    data.questoes.some(
      (item: any) => item.studySessionId != null && !validRef(item.studySessionId, sessionIds)
    )
  )
    return fail('O backup contém questões vinculadas a uma sessão inexistente.');
  if (
    data.studySessions.some(
      (item: any) => item.planItemId != null && !validRef(item.planItemId, planItemIds)
    )
  )
    return fail('O backup contém sessão vinculada a um item de plano inexistente.');
  if (
    !isPlainObject(data.metas) ||
    Object.entries(data.metas).some(
      ([key, value]) => !(key in NON_NUMERIC_METAS) && !isFiniteNonNegative(value)
    ) ||
    Object.entries(NON_NUMERIC_METAS).some(
      ([key, isValid]) => data.metas[key] != null && !isValid(data.metas[key])
    ) ||
    (data.metas.orcamentoRevisaoPct != null &&
      (!Number.isFinite(Number(data.metas.orcamentoRevisaoPct)) ||
        Number(data.metas.orcamentoRevisaoPct) < 10 ||
        Number(data.metas.orcamentoRevisaoPct) > 60)) ||
    (data.metas.retencaoAlvo != null && ![85, 90, 95].includes(Number(data.metas.retencaoAlvo))) ||
    !isPlainObject(data.metas.horasPorDia) ||
    Object.values(data.metas.horasPorDia).some(value => !isFiniteNonNegative(value))
  )
    return fail('O backup contém metas globais inválidas.');
  if (
    !isPlainObject(data.activeTimer) ||
    !isFiniteNonNegative(data.activeTimer.accumulatedSeconds) ||
    !validRef(data.activeTimer.subjectId, subjectIds) ||
    !validRef(data.activeTimer.topicId, topicIds) ||
    !validRef(data.activeTimer.planItemId, planItemIds)
  )
    return fail('O backup contém um cronômetro ativo inválido.');
  if (
    !isPlainObject(data.examBlueprint) ||
    !(data.examBlueprint.examDate === null || isISODate(data.examBlueprint.examDate)) ||
    !Number.isFinite(Number(data.examBlueprint.targetScore)) ||
    Number(data.examBlueprint.targetScore) < 0 ||
    Number(data.examBlueprint.targetScore) > 100 ||
    !isOptionalTimestamp(data.examBlueprint.configuredAt) ||
    !(data.examBlueprint.preEdital == null || typeof data.examBlueprint.preEdital === 'boolean') ||
    !(
      data.examBlueprint.essayMinPercent == null ||
      (isFiniteNonNegative(data.examBlueprint.essayMinPercent) &&
        Number(data.examBlueprint.essayMinPercent) <= 100)
    ) ||
    !(
      data.examBlueprint.overheadMinutes == null ||
      isFiniteNonNegative(data.examBlueprint.overheadMinutes)
    ) ||
    !(
      data.examBlueprint.blocks == null ||
      (Array.isArray(data.examBlueprint.blocks) &&
        data.examBlueprint.blocks.length <= 20 &&
        data.examBlueprint.blocks.every(
          (block: unknown) =>
            isPlainObject(block) &&
            isSafeId(block.id) &&
            typeof block.name === 'string' &&
            textOk(block.name, 80) &&
            block.name.trim().length > 0 &&
            (block.minScore == null ||
              (isFiniteNonNegative(block.minScore) &&
                Number(block.minScore) > 0 &&
                Number(block.minScore) <= 100))
        ))
    ) ||
    !Array.isArray(data.examBlueprint.subjects) ||
    data.examBlueprint.subjects.length > 1000
  )
    return fail('O backup contém configuração de prova inválida.');
  if (
    data.examBlueprint.subjects.some(
      (item: any) =>
        item?.accuracyTarget != null &&
        (typeof item.accuracyTarget !== 'number' ||
          !Number.isFinite(item.accuracyTarget) ||
          item.accuracyTarget < 0 ||
          item.accuracyTarget > 100)
    )
  )
    return fail('O backup contém meta de acerto por disciplina inválida.');
  if (
    data.examBlueprint.subjects.some(
      (item: any) =>
        !isPlainObject(item) ||
        !validRef(item.subjectId, subjectIds) ||
        !isFiniteNonNegative(item.expectedQuestions) ||
        !isFiniteNonNegative(item.questionWeight) ||
        !EXAM_PRIORITIES.includes(item.priority)
    )
  )
    return fail('O backup contém peso de disciplina inválido.');
  if (
    !isPlainObject(data.algorithmVersions) ||
    Object.values(data.algorithmVersions).some(
      value => !Number.isInteger(Number(value)) || Number(value) < 1
    )
  )
    return fail('O backup contém versões de algoritmos inválidas.');
  if (
    data.progressHistory.some(
      (item: any) =>
        !isPlainObject(item) ||
        !isISODate(item.date) ||
        !isFiniteNonNegative(item.pct) ||
        Number(item.pct) > 100
    )
  )
    return fail('O backup contém histórico de progresso inválido.');
  if (
    data.projectionSnapshots.some(
      (item: any) =>
        !isPlainObject(item) ||
        !isSafeId(item.id) ||
        !isISODate(item.date) ||
        !Number.isFinite(Date.parse(item.issuedAt)) ||
        !Array.isArray(item.activeExamTags) ||
        item.activeExamTags.some(tag => typeof tag !== 'string') ||
        !textOk(item.signature, 100000) ||
        (item.kind === 'achievement'
          ? !validAchievementProjectionSnapshot(item) ||
            item.source.simulations.some(
              (input: any) =>
                !isPlainObject(input) ||
                !isSafeId(input.id) ||
                !isISODate(input.date) ||
                !isFiniteNonNegative(input.correct) ||
                !isFiniteNonNegative(input.total) ||
                Number(input.total) <= 0 ||
                Number(input.correct) > Number(input.total)
            )
          : item.kind !== undefined ||
            !Array.isArray(item.inputs) ||
            (item.knownSimulationIds !== undefined &&
              (!Array.isArray(item.knownSimulationIds) ||
                item.knownSimulationIds.some(id => !isSafeId(id)))) ||
            !textOk(item.composition, 10000) ||
            ![item.low, item.central, item.high].every(
              value =>
                typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
            ) ||
            item.low > item.central ||
            item.central > item.high ||
            item.algorithmVersion !== 1 ||
            item.inputs.some(
              (input: any) =>
                !isPlainObject(input) ||
                !isSafeId(input.id) ||
                !isISODate(input.date) ||
                !isFiniteNonNegative(input.correct) ||
                !isFiniteNonNegative(input.total) ||
                Number(input.total) <= 0 ||
                Number(input.correct) > Number(input.total)
            ))
    )
  )
    return fail('O backup contém faixas de projeção inválidas.');
  if (
    data.readinessSnapshots.some(
      (item: any) =>
        !isPlainObject(item) ||
        !isSafeId(item.id) ||
        !isISODate(item.date) ||
        !isFiniteNonNegative(item.score) ||
        Number(item.score) > 100 ||
        !Array.isArray(item.activeExamTags) ||
        !isPlainObject(item.factors) ||
        !Number.isInteger(Number(item.algorithmVersion))
    )
  )
    return fail('O backup contém histórico de prontidão inválido.');
  if (
    data.readinessSnapshots.some(
      (item: any) =>
        (item.weights !== undefined &&
          (!isPlainObject(item.weights) ||
            !Object.keys(item.weights).length ||
            Object.values(item.weights).some(
              value => !isFiniteNonNegative(value) || Number(value) <= 0
            ))) ||
        (item.captureKind !== undefined &&
          !['weekly-close', 'before-strategy-change'].includes(item.captureKind)) ||
        (item.eventKey != null && !isSafeId(item.eventKey)) ||
        (item.reason != null && !textOk(item.reason, 500))
    )
  )
    return fail('O backup contém metadados de prontidão inválidos.');
  const flashcardError = validateErrorFlashcards(data.errorFlashcards);
  if (flashcardError) return fail(flashcardError);
  const dismissedError = validateDismissedFlashcardDraftIds(data.dismissedFlashcardDraftIds);
  if (dismissedError) return fail(dismissedError);
  const journalError = validateLearningJournal(data.learningJournal);
  if (journalError) return fail(journalError);
  const equivalenceError = validateTopicEquivalences(data.topicEquivalences);
  if (equivalenceError) return fail(equivalenceError);
  const materialsError = validateStudyMaterials(data.studyMaterials);
  if (materialsError) return fail(materialsError);
  const lawError = validateLawNotebook(data.lawNotebook);
  if (lawError) return fail(lawError);
  const jurisprudenceError = validateJurisprudenceNotebook(data.jurisprudenceNotebook);
  if (jurisprudenceError) return fail(jurisprudenceError);
  if (
    data.sleepLog !== undefined &&
    (!Array.isArray(data.sleepLog) ||
      data.sleepLog.length > 5000 ||
      data.sleepLog.some((entry: unknown) => !normalizeSleepEntry(entry)))
  )
    return fail('O backup contém registros de sono inválidos.');
  const cycleError = validateStudyCycle(data.studyCycle);
  if (cycleError) return fail(cycleError);
  if (data.archivedExamCycles !== undefined) {
    if (!Array.isArray(data.archivedExamCycles) || data.archivedExamCycles.length > 500) {
      return fail('O campo "archivedExamCycles" é inválido.');
    }
    for (const item of data.archivedExamCycles) {
      if (
        !isPlainObject(item) ||
        !isSafeId(item.id) ||
        !isISODate(item.examDate) ||
        !isISODate(item.archivedAt) ||
        [item.breakdown, item.appeals].some(
          list => list !== undefined && (!Array.isArray(list) || list.length > 200)
        )
      ) {
        return fail('Um ciclo de prova arquivado possui dados inválidos.');
      }
    }
  }
  return { valid: true };
}

const VALID_JOURNAL_TAGS = new Set(['entendi', 'duvida', 'pegadinha', 'revisar', 'estrategia']);
const VALID_JOURNAL_DIFFICULTY = new Set(['easy', 'medium', 'hard']);
const VALID_JOURNAL_ENERGY = new Set(['high', 'normal', 'low']);

/**
 * Valida o Diário de Aprendizagem. O campo é opcional para compatibilidade com backups
 * legados e preserva entradas mesmo que a sessão, disciplina ou tópico tenham sido excluídos.
 */
function validateLearningJournal(entries: unknown): string {
  if (entries === undefined) return '';
  if (!Array.isArray(entries)) return 'O campo "learningJournal" deve ser uma lista.';
  if (entries.length > 50000)
    return 'O campo "learningJournal" excede o limite seguro de 50.000 registros.';
  const seen = new Set<string>();
  const text = (value: unknown, max: number) => typeof value === 'string' && value.length <= max;
  for (const entry of entries) {
    if (!isPlainObject(entry)) return 'Uma entrada do diário não é um objeto válido.';
    if (!isSafeId(entry.id)) return 'Uma entrada do diário possui identificador inválido.';
    if (seen.has(entry.id))
      return `O identificador "${entry.id}" aparece mais de uma vez no diário.`;
    seen.add(entry.id);
    if (!isISODate(entry.localDate))
      return `A entrada "${entry.id}" do diário possui data local inválida.`;
    if (!text(entry.note ?? '', 1000) || !text(entry.nextStep ?? '', 500))
      return `A entrada "${entry.id}" do diário excede o limite de texto permitido.`;
    if (
      entry.tags !== undefined &&
      (!Array.isArray(entry.tags) ||
        entry.tags.length > 10 ||
        entry.tags.some(tag => typeof tag !== 'string' || !VALID_JOURNAL_TAGS.has(tag)))
    )
      return `A entrada "${entry.id}" do diário possui etiquetas inválidas.`;
    if (
      entry.difficultyRating != null &&
      !VALID_JOURNAL_DIFFICULTY.has(String(entry.difficultyRating))
    )
      return `A entrada "${entry.id}" do diário possui dificuldade inválida.`;
    if (entry.energyRating != null && !VALID_JOURNAL_ENERGY.has(String(entry.energyRating)))
      return `A entrada "${entry.id}" do diário possui nível de energia inválido.`;
  }
  return '';
}

function validateTopicEquivalences(entries: unknown): string {
  if (entries === undefined) return '';
  if (!Array.isArray(entries)) return 'O campo "topicEquivalences" deve ser uma lista.';
  if (entries.length > 20000) return 'O campo "topicEquivalences" excede o limite seguro.';
  const seen = new Set<string>();
  const text = (value: unknown, max: number) => typeof value === 'string' && value.length <= max;
  for (const entry of entries) {
    if (!isPlainObject(entry)) return 'Uma equivalência de tópico não é um objeto válido.';
    if (!isSafeId(entry.id) || seen.has(entry.id)) {
      return 'O backup contém equivalências com identificador inválido ou duplicado.';
    }
    seen.add(entry.id);
    if (!isSafeId(entry.topicId) || !isSafeId(entry.canonicalTopicId)) {
      return 'Uma equivalência de tópico possui referência de tópico inválida.';
    }
    if (!text(entry.preservedOriginalName, 300) || !text(entry.canonicalName, 300)) {
      return 'Uma equivalência de tópico possui nome inválido.';
    }
    if (entry.source !== 'manual' && entry.source !== 'catalog') {
      return 'Uma equivalência de tópico possui origem inválida.';
    }
    if (typeof entry.confirmedAt !== 'string' || !entry.confirmedAt) {
      return 'Uma equivalência de tópico não possui data de confirmação.';
    }
  }
  return '';
}

function validateLawNotebook(entries: unknown): string {
  if (entries === undefined) return '';
  if (!Array.isArray(entries)) return 'O campo "lawNotebook" deve ser uma lista.';
  if (entries.length > 5000) return 'O campo "lawNotebook" excede o limite seguro.';
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!isPlainObject(entry)) return 'Uma lei do caderno não é um objeto válido.';
    if (!isSafeId(entry.id) || seen.has(entry.id)) {
      return 'O backup contém leis com identificador inválido ou duplicado.';
    }
    seen.add(entry.id);
    if (typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 120) {
      return 'Uma lei do caderno possui nome inválido.';
    }
    if (entry.subjectId != null && !isSafeId(entry.subjectId)) {
      return 'Uma lei do caderno possui disciplina inválida.';
    }
    if (
      (entry.startArticle != null &&
        (!Number.isInteger(entry.startArticle) || entry.startArticle < 1)) ||
      (entry.endArticle != null && (!Number.isInteger(entry.endArticle) || entry.endArticle < 1))
    ) {
      return 'Uma lei do caderno possui recorte de artigos inválido.';
    }
    if (
      entry.hotArticles != null &&
      (typeof entry.hotArticles !== 'string' || entry.hotArticles.length > 200)
    ) {
      return 'Uma lei do caderno possui marcação de artigos inválida.';
    }
    if (
      entry.topicIds !== undefined &&
      (!Array.isArray(entry.topicIds) ||
        entry.topicIds.length > 50 ||
        entry.topicIds.some((id: unknown) => !isSafeId(id)))
    ) {
      return 'Uma lei do caderno possui tópicos vinculados inválidos.';
    }
  }
  return '';
}

const VALID_JURISPRUDENCE_KINDS = new Set<string>(JURISPRUDENCE_KINDS);

function validateJurisprudenceNotebook(entries: unknown): string {
  if (entries === undefined) return '';
  if (!Array.isArray(entries)) return 'O campo "jurisprudenceNotebook" deve ser uma lista.';
  if (entries.length > 10000) return 'O campo "jurisprudenceNotebook" excede o limite seguro.';
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!isPlainObject(entry)) return 'Um registro de jurisprudência não é um objeto válido.';
    if (!isSafeId(entry.id) || seen.has(entry.id)) {
      return 'O backup contém jurisprudência com identificador inválido ou duplicado.';
    }
    seen.add(entry.id);
    if (!VALID_JURISPRUDENCE_KINDS.has(String(entry.kind))) {
      return 'Um registro de jurisprudência possui categoria inválida.';
    }
    if (typeof entry.code !== 'string' || !entry.code.trim() || entry.code.length > 80) {
      return 'Um registro de jurisprudência possui identificação inválida.';
    }
    if (typeof entry.title !== 'string' || !entry.title.trim() || entry.title.length > 200) {
      return 'Um registro de jurisprudência possui título inválido.';
    }
    if (typeof entry.thesisSummary !== 'string' || entry.thesisSummary.length > 1000) {
      return 'Um registro de jurisprudência excede o limite do resumo da tese.';
    }
    if (entry.subjectId != null && !isSafeId(entry.subjectId)) {
      return 'Um registro de jurisprudência possui disciplina inválida.';
    }
    if (entry.topicId != null && !isSafeId(entry.topicId)) {
      return 'Um registro de jurisprudência possui tópico inválido.';
    }
    if (!Number.isInteger(entry.laps) || entry.laps < 0) {
      return 'Um registro de jurisprudência possui contagem de revisões inválida.';
    }
    if (
      !(entry.lastReadAt == null || isISODate(entry.lastReadAt)) ||
      !(entry.nextReviewDate == null || isISODate(entry.nextReviewDate))
    ) {
      return 'Um registro de jurisprudência possui data inválida.';
    }
  }
  return '';
}

const VALID_MATERIAL_KINDS = new Set<string>(STUDY_MATERIAL_KINDS);

function validateStudyMaterials(entries: unknown): string {
  if (entries === undefined) return '';
  if (!Array.isArray(entries)) return 'O campo "studyMaterials" deve ser uma lista.';
  if (entries.length > 50000) return 'O campo "studyMaterials" excede o limite seguro.';
  const seen = new Set<string>();
  const text = (value: unknown, max: number) => typeof value === 'string' && value.length <= max;
  for (const entry of entries) {
    if (!isPlainObject(entry)) return 'Um material de estudo não é um objeto válido.';
    if (!isSafeId(entry.id) || seen.has(entry.id)) {
      return 'O backup contém materiais com identificador inválido ou duplicado.';
    }
    seen.add(entry.id);
    if (!isSafeId(entry.subjectId)) return 'Um material de estudo possui disciplina inválida.';
    if (entry.topicId != null && !isSafeId(entry.topicId)) {
      return 'Um material de estudo possui tópico inválido.';
    }
    if (!text(entry.title, 200) || !entry.title.trim()) {
      return 'Um material de estudo possui título inválido.';
    }
    if (!VALID_MATERIAL_KINDS.has(String(entry.kind))) {
      return 'Um material de estudo possui tipo inválido.';
    }
    if (entry.url != null && entry.url !== '' && !sanitizeMaterialUrl(entry.url)) {
      return 'Um material de estudo possui URL insegura ou inválida.';
    }
    if (typeof entry.isPrimary !== 'boolean') {
      return 'Um material de estudo possui indicador principal inválido.';
    }
    if (typeof entry.createdAt !== 'string' || typeof entry.updatedAt !== 'string') {
      return 'Um material de estudo não possui timestamps válidos.';
    }
  }
  return '';
}

function validateStudyCycle(cycle: unknown): string {
  if (cycle == null) return '';
  if (!isPlainObject(cycle)) return 'O campo "studyCycle" deve ser um objeto válido.';
  if (!isSafeId(cycle.id) || !Array.isArray(cycle.blocks))
    return 'O ciclo de estudos possui estrutura inválida.';
  if (cycle.blocks.length > 500) return 'O ciclo de estudos excede o limite seguro de 500 blocos.';
  const blockIds = new Set<string>();
  for (const block of cycle.blocks) {
    if (!isPlainObject(block) || !isSafeId(block.id))
      return 'Um bloco do ciclo possui identificador inválido.';
    if (blockIds.has(block.id))
      return `O bloco "${block.id}" aparece duplicado no ciclo de estudos.`;
    blockIds.add(block.id);
    if (
      typeof block.durationMinutes !== 'number' ||
      !Number.isFinite(block.durationMinutes) ||
      block.durationMinutes < 15 ||
      block.durationMinutes > 120
    )
      return `O bloco "${block.id}" possui duração fora da faixa permitida (15 a 120 min).`;
  }
  return '';
}

const FLASHCARD_STATUSES = ['pending', 'reviewing', 'mastered', 'suspended'];

/**
 * Valida o Caderno de Erros. O campo é opcional (backups anteriores não o possuem) e referências
 * a disciplina/tópico removidos são preservadas: o cartão é histórico do estudante e a exclusão
 * de um tópico não deve tornar o próprio backup irrestaurável.
 */
function validateErrorFlashcards(cards: unknown): string {
  if (cards === undefined) return '';
  if (!Array.isArray(cards)) return 'O campo "errorFlashcards" deve ser uma lista.';
  if (cards.length > 50000)
    return 'O campo "errorFlashcards" excede o limite seguro de 50.000 registros.';
  const seen = new Set<string>();
  const text = (value: unknown, max: number, required = false) =>
    typeof value === 'string' && value.length <= max && (!required || value.trim().length > 0);
  const count = (value: unknown) => Number.isInteger(value) && (value as number) >= 0;
  for (const card of cards) {
    if (!isPlainObject(card)) return 'Um flashcard de erro não é um objeto válido.';
    if (!isSafeId(card.id)) return 'Um flashcard de erro possui um identificador inválido.';
    if (seen.has(card.id))
      return `O identificador "${card.id}" aparece mais de uma vez nos flashcards de erro.`;
    seen.add(card.id);
    if (!isSafeId(card.topicId) || !isSafeId(card.subjectId))
      return `O flashcard "${card.id}" possui um identificador de tópico ou disciplina inválido.`;
    if (card.questionId != null && !isSafeId(card.questionId))
      return `O flashcard "${card.id}" possui um identificador de questão inválido.`;
    if (card.simulationId != null && !isSafeId(card.simulationId))
      return `O flashcard "${card.id}" possui um identificador de simulado inválido.`;
    if (!FLASHCARD_STATUSES.includes(card.status))
      return `O flashcard "${card.id}" possui status inválido.`;
    if (!text(card.statementSummary, 5000) || !text(card.correctConcept, 5000, true))
      return `O flashcard "${card.id}" possui texto ou conceito correto inválido.`;
    if (
      (card.bancaTrap != null && !text(card.bancaTrap, 5000)) ||
      (card.errorCategory != null && !text(card.errorCategory, 200))
    )
      return `O flashcard "${card.id}" possui texto de pegadinha ou categoria inválido.`;
    if (!count(card.reviewCount) || !count(card.consecutiveSuccesses))
      return `O flashcard "${card.id}" possui contagem de revisões inválida.`;
    if (!isFiniteNonNegative(card.intervalDays))
      return `O flashcard "${card.id}" possui intervalo de revisão inválido.`;
    if (
      typeof card.easeFactor !== 'number' ||
      !Number.isFinite(card.easeFactor) ||
      card.easeFactor < 1.3 ||
      card.easeFactor > 3.5
    )
      return `O flashcard "${card.id}" possui fator de facilidade inválido.`;
    if (!(card.nextReviewDate == null || isISODate(card.nextReviewDate)))
      return `O flashcard "${card.id}" possui data da próxima revisão inválida.`;
    if (!Number.isFinite(Date.parse(card.createdAt)))
      return `O flashcard "${card.id}" possui data de criação inválida.`;
    if (!isOptionalTimestamp(card.lastReviewedAt))
      return `O flashcard "${card.id}" possui data da última revisão inválida.`;
    if (card.clozeText != null && !text(card.clozeText, 5000))
      return `O flashcard "${card.id}" possui texto de lacunas (cloze) inválido.`;
    if (
      card.questionType !== undefined &&
      !['open', 'multiple_choice', 'true_false', 'cloze'].includes(card.questionType)
    )
      return `O flashcard "${card.id}" possui tipo de questão inválido.`;
    if (card.alternatives !== undefined) {
      if (
        !Array.isArray(card.alternatives) ||
        card.alternatives.length > 5 ||
        card.alternatives.some((alt: unknown) => !text(alt, 2000))
      )
        return `O flashcard "${card.id}" possui lista de alternativas inválida.`;
    }
    if (
      (card.correctOption != null && !text(card.correctOption, 10)) ||
      (card.markedOption != null && !text(card.markedOption, 10))
    )
      return `O flashcard "${card.id}" possui alternativa de gabarito ou marcação inválida.`;
    if (card.difficulty !== undefined && !['easy', 'medium', 'hard'].includes(card.difficulty))
      return `O flashcard "${card.id}" possui dificuldade inválida.`;
    if (card.tags !== undefined) {
      if (
        !Array.isArray(card.tags) ||
        card.tags.length > 20 ||
        card.tags.some((tag: unknown) => !text(tag, 60))
      )
        return `O flashcard "${card.id}" possui lista de tags inválida.`;
    }
    if (card.errorDate != null && !isISODate(card.errorDate))
      return `O flashcard "${card.id}" possui data do erro inválida.`;
    if (card.reviewHistory !== undefined) {
      if (
        !Array.isArray(card.reviewHistory) ||
        card.reviewHistory.length > 5000 ||
        card.reviewHistory.some(
          (entry: any) =>
            !isPlainObject(entry) ||
            !isISODate(entry.date) ||
            !['again', 'hard', 'good', 'easy'].includes(entry.rating) ||
            typeof entry.correct !== 'boolean' ||
            (entry.pickedOption != null && !text(entry.pickedOption, 10)) ||
            (entry.wasGuess !== undefined && typeof entry.wasGuess !== 'boolean')
        )
      )
        return `O flashcard "${card.id}" possui histórico de revisões inválido.`;
    }
    if (card.imageId != null && !isSafeId(card.imageId))
      return `O flashcard "${card.id}" possui identificador de imagem inválido.`;
    if (card.imageMasks !== undefined) {
      if (!Array.isArray(card.imageMasks) || card.imageMasks.length > 12) {
        return `O flashcard "${card.id}" possui máscaras de oclusão inválidas.`;
      }
      for (const mask of card.imageMasks) {
        if (
          !isPlainObject(mask) ||
          !isSafeId(mask.id) ||
          typeof mask.xPct !== 'number' ||
          typeof mask.yPct !== 'number' ||
          typeof mask.wPct !== 'number' ||
          typeof mask.hPct !== 'number' ||
          !Number.isFinite(mask.xPct) ||
          !Number.isFinite(mask.yPct) ||
          !Number.isFinite(mask.wPct) ||
          !Number.isFinite(mask.hPct) ||
          mask.xPct < 0 ||
          mask.yPct < 0 ||
          mask.xPct > 100 ||
          mask.yPct > 100 ||
          mask.wPct <= 0 ||
          mask.hPct <= 0 ||
          mask.wPct > 100 ||
          mask.hPct > 100 ||
          (mask.label != null && !text(mask.label, 80))
        ) {
          return `O flashcard "${card.id}" possui máscara de oclusão com coordenadas inválidas.`;
        }
      }
    }
    if (card.lapseCount !== undefined && !count(card.lapseCount))
      return `O flashcard "${card.id}" possui contagem de recaídas inválida.`;
    if (card.isLeech !== undefined && typeof card.isLeech !== 'boolean')
      return `O flashcard "${card.id}" possui marcador de gargalo (leech) inválido.`;
    if (card.suspendedAt != null && !isISODate(card.suspendedAt))
      return `O flashcard "${card.id}" possui data de suspensão inválida.`;
    if (
      (card.imageWidth != null &&
        (!isFiniteNonNegative(card.imageWidth) || Number(card.imageWidth) > 10000)) ||
      (card.imageHeight != null &&
        (!isFiniteNonNegative(card.imageHeight) || Number(card.imageHeight) > 10000))
    )
      return `O flashcard "${card.id}" possui dimensões de imagem inválidas.`;
    if (
      card.imageCloudPath != null &&
      (typeof card.imageCloudPath !== 'string' ||
        card.imageCloudPath.length > 240 ||
        card.imageCloudPath.includes('..'))
    )
      return `O flashcard "${card.id}" possui caminho de imagem na nuvem inválido.`;
    if (
      card.imageSha256 != null &&
      (typeof card.imageSha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(card.imageSha256))
    )
      return `O flashcard "${card.id}" possui hash de imagem inválido.`;
  }
  return '';
}

function validateDismissedFlashcardDraftIds(ids: unknown): string {
  if (ids === undefined) return '';
  if (!Array.isArray(ids)) return 'O campo "dismissedFlashcardDraftIds" deve ser uma lista.';
  if (ids.length > 50000)
    return 'O campo "dismissedFlashcardDraftIds" excede o limite seguro de 50.000 registros.';
  for (const id of ids) {
    if (typeof id !== 'string' || !id.trim() || id.length > 120) {
      return 'O campo "dismissedFlashcardDraftIds" possui um identificador inválido.';
    }
  }
  return '';
}

export interface ValidateBackupDataOptions {
  ensureDefaults?: (candidate: AppState) => void;
  migrateState?: (candidate: unknown) => AppState;
  currentSchemaVersion?: number;
}

export function validateBackupData(
  data: any,
  options: ValidateBackupDataOptions = {}
): BackupValidationResult {
  if (
    data?.metas?.aderenciaSemanal !== undefined &&
    !validAdherenceTarget(data.metas.aderenciaSemanal)
  )
    return {
      valid: false,
      message: 'A meta de aderência deve estar entre 50 e 100%, ou desativada (null).',
    };
  const arrayFields = [
    'planningCapacityHistory',
    'calendar',
    'reviewAgenda',
    'questoes',
    'simulados',
    'exams',
    'examQuestions',
    'progressHistory',
    'readinessSnapshots',
    'projectionSnapshots',
    'studySessions',
    'dailyPlans',
    'studyPlans',
    'planAdjustments',
    'adaptivePlanningHistory',
    'recommendationFeedback',
    'recommendationHistory',
    'alertStates',
    'topicHistory',
    'metasPorDisciplina',
    'errorFlashcards',
    'dismissedFlashcardDraftIds',
    'learningJournal',
    'topicEquivalences',
    'studyMaterials',
    'lawNotebook',
    'jurisprudenceNotebook',
    'sleepLog',
    'examProfiles',
    'archivedExamCycles',
  ];
  const envelope = validateBackupEnvelope(data, {
    currentVersion: options.currentSchemaVersion ?? CURRENT_SCHEMA_VERSION,
    arrayFields,
  });
  if (envelope.valid === false) {
    return { valid: false, message: envelope.message };
  }
  const { version } = envelope;
  try {
    const rawClone = structuredCloneSafe(data);
    const normalized = options.migrateState ? options.migrateState(rawClone) : rawClone;
    if (options.ensureDefaults) {
      options.ensureDefaults(normalized);
    }
    const deepValidation = validateNormalizedBackup(normalized);
    if (deepValidation.valid === false) {
      return deepValidation;
    }
    return { valid: true, version, normalized };
  } catch (error) {
    console.error('Falha ao normalizar backup para validação', error);
    return {
      valid: false,
      message: 'O backup contém dados que não puderam ser normalizados com segurança.',
    };
  }
}

export function backupSummary(data: AppState | undefined, version: number): string {
  if (!data || !Array.isArray(data.subjects)) return '';
  const subjectCount = data.subjects.length;
  const topicCount = data.subjects.reduce(
    (sum, subject) => sum + (Array.isArray(subject.topics) ? subject.topics.length : 0),
    0
  );
  const sessionCount = Array.isArray(data.studySessions) ? data.studySessions.length : 0;
  const questionCount = Array.isArray(data.questoes) ? data.questoes.length : 0;
  const updated = Date.parse(data.updatedAt || '');
  const updatedLabel = Number.isFinite(updated)
    ? new Date(updated).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    : 'data não informada';
  return `Backup v${version}: ${pluralize(subjectCount, 'disciplina')}, ${pluralize(
    topicCount,
    'tópico'
  )}, ${pluralize(sessionCount, 'sessão', 'sessões')} e ${pluralize(
    questionCount,
    'registro'
  )} de questões. Última atualização: ${updatedLabel}.`;
}
