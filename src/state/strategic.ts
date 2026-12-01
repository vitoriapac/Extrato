import { EXAM_INTELLIGENCE_VERSION } from '../domain/exam-intelligence/config.js';
import { PRIORITY_ALGORITHM_VERSION } from '../domain/analytics/priority-score.js';
import { ADAPTIVE_PLANNING_VERSION } from '../domain/planning/adaptive-planning.js';
import { normalizeTopicBookmark } from '../domain/topic-bookmark.ts';
import { normalizeBanca, normalizeQuestionMinutes } from '../domain/questions/bancas.ts';
import { normalizeExamCutoff } from '../domain/analytics/cutoff-reference.ts';
import { normalizePostExam } from '../domain/planning/post-exam.ts';
import { isSafeId } from '../core/utils.ts';
import { EXAM_INTEREST_FACTORS } from '../domain/exams/exam-balance-policy.ts';
import type {
  ExamBlockConfig,
  ExamBlueprint,
  ExamPriority,
  ExamProfile,
  Topic,
} from '../core/types.ts';

export const DEFAULT_ALGORITHM_VERSIONS = Object.freeze({
  readiness: 1,
  retention: 1,
  reviewHealth: 1,
  recommendations: PRIORITY_ALGORITHM_VERSION,
  examIntelligence: EXAM_INTELLIGENCE_VERSION,
  adaptivePlanning: ADAPTIVE_PLANNING_VERSION,
  recommendationOutcomes: 1,
  adaptiveReview: 1,
  forecasts: 1,
});
export const EXAM_PRIORITIES: readonly ExamPriority[] = Object.freeze(['low', 'normal', 'high']);

export function normalizeTopicStrategy<T extends Partial<Topic> & Record<string, any>>(
  topic: T
): T {
  const importance =
    topic.examImportance == null || (topic.examImportance as unknown) === ''
      ? NaN
      : Number(topic.examImportance);
  topic.examImportance = Number.isFinite(importance) ? Math.max(0, Math.min(1, importance)) : null;
  const minutes = Number(topic.estimatedStudyMinutes);
  topic.estimatedStudyMinutes =
    Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : null;
  topic.prerequisites = Array.isArray(topic.prerequisites)
    ? [
        ...new Set(
          topic.prerequisites.filter(value => typeof value === 'string' && value !== topic.id)
        ),
      ]
    : [];
  topic.bookmark = normalizeTopicBookmark(topic.bookmark);
  return topic;
}

export function normalizeExamBlocks(rawBlocks: unknown): ExamBlockConfig[] {
  if (!Array.isArray(rawBlocks)) return [];
  const seen = new Set<string>();
  const normalized: ExamBlockConfig[] = [];
  for (const raw of rawBlocks) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const item = raw as Record<string, unknown>;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : '';
    if (!id || !name || !isSafeId(id) || seen.has(id)) continue;
    seen.add(id);
    const min = item.minScore != null && item.minScore !== '' ? Number(item.minScore) : NaN;
    const minScore =
      Number.isFinite(min) && min > 0 && min <= 100 ? Math.round(min * 10) / 10 : null;
    normalized.push({
      id,
      name,
      ...(minScore != null ? { minScore } : {}),
    });
    if (normalized.length >= 20) break;
  }
  return normalized;
}

export function normalizeExamBlueprint(
  value: unknown = {},
  legacyExamDate = '',
  allowedTags: string[] = []
): ExamBlueprint {
  const source: Record<string, any> =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, any>)
      : {};
  const target = Number(source.targetScore);
  const blocks = normalizeExamBlocks(source.blocks);
  const blockIds = new Set(blocks.map(block => block.id));
  const overhead = normalizeQuestionMinutes(source.overheadMinutes);
  return {
    examDate:
      typeof source.examDate === 'string' && source.examDate
        ? source.examDate
        : legacyExamDate || null,
    targetScore: Number.isFinite(target) ? Math.max(0, Math.min(100, target)) : 80,
    masteryTarget: Number.isFinite(Number(source.masteryTarget))
      ? Math.max(0, Math.min(100, Number(source.masteryTarget)))
      : 80,
    activeExamTags: Array.isArray(source.activeExamTags)
      ? [
          ...new Set(
            source.activeExamTags.filter(
              (tag: unknown): tag is string =>
                typeof tag === 'string' &&
                ['bb-escriturario', 'caixa-tbn', 'caixa-tbn-ti', ...allowedTags].includes(tag)
            )
          ),
        ]
      : [],
    configuredAt: typeof source.configuredAt === 'string' ? source.configuredAt : null,
    subjects: Array.isArray(source.subjects)
      ? source.subjects.map((item: any) => ({
          subjectId: item?.subjectId || null,
          expectedQuestions: Math.max(0, Math.round(Number(item?.expectedQuestions) || 0)),
          questionWeight: Math.max(0, Number(item?.questionWeight) || 1),
          priority: EXAM_PRIORITIES.includes(item?.priority) ? item.priority : 'normal',
          masteryTarget:
            item?.masteryTarget == null || item.masteryTarget === ''
              ? null
              : Number.isFinite(Number(item.masteryTarget))
                ? Math.max(0, Math.min(100, Number(item.masteryTarget)))
                : null,
          ...(item?.accuracyTarget != null && item.accuracyTarget !== ''
            ? { accuracyTarget: Number(item.accuracyTarget) }
            : {}),
          ...(typeof item?.sourceRef === 'string' ? { sourceRef: item.sourceRef } : {}),
          ...('official' in (item || {}) ? { official: Boolean(item.official) } : {}),
          ...(typeof item?.mappingType === 'string' ? { mappingType: item.mappingType } : {}),
          ...(item?.minScore != null &&
          item.minScore !== '' &&
          Number(item.minScore) > 0 &&
          Number(item.minScore) <= 100
            ? { minScore: Number(item.minScore) }
            : {}),
          ...(typeof item?.blockId === 'string' &&
          item.blockId &&
          isSafeId(item.blockId) &&
          (!blocks.length || blockIds.has(item.blockId))
            ? { blockId: item.blockId }
            : {}),
        }))
      : [],
    ...(blocks.length ? { blocks } : {}),
    ...(source.scoringMode === 'certo-errado' ? { scoringMode: 'certo-errado' as const } : {}),
    ...(source.preEdital === true ? { preEdital: true } : {}),
    ...(Number(source.essayMinPercent) > 0 && Number(source.essayMinPercent) <= 100
      ? { essayMinPercent: Number(source.essayMinPercent) }
      : {}),
    ...(normalizeBanca(source.banca) ? { banca: normalizeBanca(source.banca) } : {}),
    ...(normalizeQuestionMinutes(source.durationMinutes)
      ? { durationMinutes: normalizeQuestionMinutes(source.durationMinutes) }
      : {}),
    ...(overhead ? { overheadMinutes: overhead } : {}),
    ...(normalizeExamCutoff(source.cutoff) ? { cutoff: normalizeExamCutoff(source.cutoff) } : {}),
    ...(normalizePostExam(source.postExam) ? { postExam: normalizePostExam(source.postExam) } : {}),
    ...(source.protocolChecks &&
    typeof source.protocolChecks.examDate === 'string' &&
    Array.isArray(source.protocolChecks.keys)
      ? {
          protocolChecks: {
            examDate: source.protocolChecks.examDate,
            keys: source.protocolChecks.keys
              .filter((key: unknown) => typeof key === 'string')
              .slice(0, 50),
          },
        }
      : {}),
    ...(Array.isArray(source.extraPhases)
      ? {
          extraPhases: source.extraPhases
            .filter(
              (item: unknown): item is Record<string, unknown> =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof (item as Record<string, unknown>).title === 'string' &&
                String((item as Record<string, unknown>).title).trim().length > 0
            )
            .slice(0, 30)
            .map((item, idx) => ({
              id: typeof item.id === 'string' && item.id ? item.id : `phase-${idx + 1}`,
              kind: (['taf', 'titulos', 'oral', 'psicotecnico', 'outro'].includes(
                String(item.kind)
              )
                ? String(item.kind)
                : 'outro') as 'taf' | 'titulos' | 'oral' | 'psicotecnico' | 'outro',
              title: String(item.title).trim().slice(0, 80),
              date:
                typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
                  ? item.date
                  : null,
              ...(typeof item.targetMark === 'string' && item.targetMark.trim()
                ? { targetMark: item.targetMark.trim().slice(0, 80) }
                : {}),
              completed: Boolean(item.completed),
            })),
        }
      : {}),
  };
}

export function normalizeExamProfiles(value: unknown, legacyExamDate = ''): ExamProfile[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const profiles: ExamProfile[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id) continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const { activeExamTags: _tags, ...blueprint } = normalizeExamBlueprint(item, legacyExamDate);
    profiles.push({
      ...blueprint,
      id: item.id,
      name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'Minha prova',
      interest: Object.hasOwn(EXAM_INTEREST_FACTORS, item.interest) ? item.interest : 'normal',
      status: ['ativa', 'realizada', 'arquivada'].includes(item.status) ? item.status : 'ativa',
      ...(item.allContent === true ? { allContent: true } : {}),
    });
  }
  return profiles;
}

export function normalizeAlgorithmVersions(value: unknown = {}): Record<string, number> {
  const source: Record<string, any> =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, any>)
      : {};
  return Object.fromEntries(
    Object.entries(DEFAULT_ALGORITHM_VERSIONS).map(([key, fallback]) => [
      key,
      Math.max(1, Math.floor(Number(source[key]) || fallback)),
    ])
  );
}
