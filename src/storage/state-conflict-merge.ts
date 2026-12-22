import type { AppState } from '../core/types.js';

const APPEND_ONLY_COLLECTIONS = [
  'studySessions',
  'questoes',
  'simulados',
  'errorFlashcards',
  'learningJournal',
  'sleepLog',
  'studyMaterials',
  'lawNotebook',
  'jurisprudenceNotebook',
  'planAdjustments',
] as const;

const GLOBAL_ID_COLLECTIONS = [
  'planningCapacityHistory',
  'subjects',
  'exams',
  'examQuestions',
  'calendar',
  'reviewAgenda',
  'questoes',
  'simulados',
  'studySessions',
  'dailyPlans',
  'studyPlans',
  'planAdjustments',
  'adaptivePlanningHistory',
  'recommendationFeedback',
  'recommendationHistory',
  'topicHistory',
  'metasPorDisciplina',
] as const;

const GLOBAL_ID_SET = new Set<string>(GLOBAL_ID_COLLECTIONS);

const DELTA_APPEND_KEYS = [
  'studySessions',
  'questoes',
  'simulados',
  'errorFlashcards',
  'learningJournal',
  'sleepLog',
] as const;

const DELTA_APPEND_SET = new Set<string>(DELTA_APPEND_KEYS);
const DELTA_IGNORED_KEYS = new Set<string>(['updatedAt', 'activeTimer']);

/**
 * Calcula um delta incremental apenas quando somente itens novos foram anexados às
 * coleções de log (`DELTA_APPEND_KEYS`) sem alterações em outras partes do estado.
 * Retorna `null` quando um envio completo é necessário.
 */
export function computeAppendOnlyDelta(
  prevState: AppState | null | undefined,
  nextState: AppState | null | undefined
): Record<string, unknown[]> | null {
  if (
    !prevState ||
    !nextState ||
    typeof prevState !== 'object' ||
    typeof nextState !== 'object' ||
    (prevState as { encrypted?: unknown }).encrypted ||
    (nextState as { encrypted?: unknown }).encrypted
  ) {
    return null;
  }

  const prev = prevState as unknown as Record<string, unknown>;
  const next = nextState as unknown as Record<string, unknown>;
  if (prev.schemaVersion !== next.schemaVersion) return null;

  const allKeys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  for (const key of allKeys) {
    if (DELTA_IGNORED_KEYS.has(key) || DELTA_APPEND_SET.has(key)) continue;
    if (prev[key] === next[key]) continue;
    if (JSON.stringify(prev[key]) !== JSON.stringify(next[key])) {
      return null;
    }
  }

  const append: Record<string, unknown[]> = {};
  let totalAdded = 0;

  for (const key of DELTA_APPEND_KEYS) {
    const prevList = Array.isArray(prev[key]) ? (prev[key] as unknown[]) : [];
    const nextList = Array.isArray(next[key]) ? (next[key] as unknown[]) : [];
    if (nextList.length < prevList.length) return null;
    if (prevList.length === nextList.length) {
      if (prev[key] === next[key]) continue;
      const same = prevList.every(
        (item, idx) =>
          item === nextList[idx] || JSON.stringify(item) === JSON.stringify(nextList[idx])
      );
      if (!same) return null;
      continue;
    }
    const prefixMatches = prevList.every(
      (item, idx) =>
        item === nextList[idx] || JSON.stringify(item) === JSON.stringify(nextList[idx])
    );
    if (!prefixMatches) return null;
    const added = nextList.slice(prevList.length);
    if (added.length > 0) {
      append[key] = added;
      totalAdded += added.length;
    }
  }

  return totalAdded > 0 ? append : null;
}

export interface ConflictMergeResult {
  mergedState: AppState;
  addedCount: number;
  deletedCount: number;
}

export interface ConflictMergeOptions {
  /** IDs presentes na última sincronização confirmada (habilita detecção de exclusões offline). */
  baseIds?: Record<string, ReadonlySet<string> | readonly string[]>;
}

/** Extrai mapa de IDs por coleção para rastrear adições/exclusões entre sincronizações. */
export function extractSyncBaseIds(state: unknown): Record<string, string[]> {
  if (!state || typeof state !== 'object' || (state as { encrypted?: unknown }).encrypted) {
    return {};
  }
  const record = state as Record<string, unknown>;
  const result: Record<string, string[]> = {};
  for (const key of APPEND_ONLY_COLLECTIONS) {
    const items = record[key];
    if (!Array.isArray(items) || items.length === 0) continue;
    const ids: string[] = [];
    for (const item of items) {
      const id = (item as { id?: unknown } | null)?.id;
      if (typeof id === 'string' && id) ids.push(id);
    }
    if (ids.length > 0) result[key] = ids;
  }

  const subjects = record.subjects;
  if (Array.isArray(subjects) && subjects.length > 0) {
    const subjectIds: string[] = [];
    const topicIds: string[] = [];
    for (const subject of subjects) {
      const s = subject as { id?: unknown; topics?: unknown } | null;
      if (typeof s?.id === 'string' && s.id) subjectIds.push(s.id);
      if (Array.isArray(s?.topics)) {
        for (const topic of s.topics) {
          const tid = (topic as { id?: unknown } | null)?.id;
          if (typeof tid === 'string' && tid) topicIds.push(tid);
        }
      }
    }
    if (subjectIds.length > 0) result.subjects = subjectIds;
    if (topicIds.length > 0) result.__topics = topicIds;
  }

  return result;
}

function toStringSet(raw: ReadonlySet<string> | readonly string[] | undefined): Set<string> | null {
  if (!raw) return null;
  return raw instanceof Set ? new Set(raw) : new Set(raw);
}

function readItemId(item: unknown): string | null {
  const id = (item as { id?: unknown } | null)?.id;
  return typeof id === 'string' && id ? id : null;
}

function sanitizeTopicPrerequisites(topic: unknown, validTopicIds: ReadonlySet<string>): unknown {
  if (!topic || typeof topic !== 'object') return topic;
  const record = topic as Record<string, unknown>;
  if (!Array.isArray(record.prerequisites) || record.prerequisites.length === 0) return topic;
  const selfId = readItemId(topic);
  const filtered = record.prerequisites.filter(
    (id): id is string => typeof id === 'string' && id !== selfId && validTopicIds.has(id)
  );
  if (filtered.length === record.prerequisites.length) return topic;
  return { ...record, prerequisites: filtered };
}

function collectRemoteIntegritySets(remoteRecord: Record<string, unknown>) {
  const globalIds = new Set<string>();
  const subjectIds = new Set<string>();
  const topicIds = new Set<string>();
  const planItemIds = new Set<string>();

  for (const key of GLOBAL_ID_COLLECTIONS) {
    const list = remoteRecord[key];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const id = readItemId(item);
      if (id) globalIds.add(id);
      if (key === 'subjects') {
        if (id) subjectIds.add(id);
        const topics = (item as { topics?: unknown } | null)?.topics;
        if (Array.isArray(topics)) {
          for (const topic of topics) {
            const tid = readItemId(topic);
            if (tid) {
              topicIds.add(tid);
              globalIds.add(tid);
            }
          }
        }
      } else if (key === 'dailyPlans') {
        const items = (item as { items?: unknown } | null)?.items;
        if (Array.isArray(items)) {
          for (const planItem of items) {
            const pid = readItemId(planItem);
            if (pid) {
              planItemIds.add(pid);
              globalIds.add(pid);
            }
          }
        }
      } else if (key === 'simulados') {
        const breakdown = (item as { breakdown?: unknown } | null)?.breakdown;
        if (Array.isArray(breakdown)) {
          for (const row of breakdown) {
            const rid = readItemId(row);
            if (rid) globalIds.add(rid);
          }
        }
      }
    }
  }

  return { globalIds, subjectIds, topicIds, planItemIds };
}

function sanitizeLocalAppendItem(
  key: (typeof APPEND_ONLY_COLLECTIONS)[number],
  item: unknown,
  ctx: {
    globalIds: Set<string>;
    subjectIds: Set<string>;
    topicIds: Set<string>;
    planItemIds: Set<string>;
    mergedSessionIds: Set<string>;
  }
): unknown {
  if (!item || typeof item !== 'object') return item;
  const record = item as Record<string, unknown>;

  if (key === 'studySessions') {
    let next: Record<string, unknown> | null = null;
    const ensureClone = () => (next ??= { ...record });
    if (
      record.planItemId != null &&
      (typeof record.planItemId !== 'string' || !ctx.planItemIds.has(record.planItemId))
    ) {
      ensureClone().planItemId = null;
    }
    if (
      record.subjectId != null &&
      (typeof record.subjectId !== 'string' || !ctx.subjectIds.has(record.subjectId))
    ) {
      const cloned = ensureClone();
      cloned.subjectId = null;
      cloned.topicId = null;
    } else if (
      record.topicId != null &&
      (typeof record.topicId !== 'string' || !ctx.topicIds.has(record.topicId))
    ) {
      ensureClone().topicId = null;
    }
    return next ?? item;
  }

  if (key === 'questoes') {
    let next: Record<string, unknown> | null = null;
    const ensureClone = () => (next ??= { ...record });
    if (
      record.studySessionId != null &&
      (typeof record.studySessionId !== 'string' ||
        !ctx.mergedSessionIds.has(record.studySessionId))
    ) {
      ensureClone().studySessionId = null;
    }
    if (
      record.subjectId != null &&
      (typeof record.subjectId !== 'string' || !ctx.subjectIds.has(record.subjectId))
    ) {
      const cloned = ensureClone();
      cloned.subjectId = null;
      cloned.topicId = null;
    } else if (
      record.topicId != null &&
      (typeof record.topicId !== 'string' || !ctx.topicIds.has(record.topicId))
    ) {
      ensureClone().topicId = null;
    }
    return next ?? item;
  }

  if (key === 'simulados' && Array.isArray(record.breakdown)) {
    let changed = false;
    const nextBreakdown: unknown[] = [];
    for (const row of record.breakdown) {
      const rid = readItemId(row);
      if (rid && ctx.globalIds.has(rid)) {
        changed = true;
        continue;
      }
      if (row && typeof row === 'object') {
        const rowRecord = row as Record<string, unknown>;
        if (
          rowRecord.subjectId != null &&
          (typeof rowRecord.subjectId !== 'string' || !ctx.subjectIds.has(rowRecord.subjectId))
        ) {
          nextBreakdown.push({ ...rowRecord, subjectId: null });
          changed = true;
        } else {
          nextBreakdown.push(row);
        }
        if (rid) ctx.globalIds.add(rid);
      } else {
        nextBreakdown.push(row);
      }
    }
    return changed ? { ...record, breakdown: nextBreakdown } : item;
  }

  return item;
}

/**
 * Mescla alterações locais pendentes com um estado remoto mais novo sem perder registros
 * criados offline cujos IDs ainda não existam na nuvem, respeitando exclusões offline
 * quando `baseIds` da última sincronização estiver disponível e preservando a integridade
 * referencial exigida por `validateNormalizedBackup`.
 */
export function mergeConflictingStates(
  localState: AppState | null | undefined,
  remoteState: AppState,
  options: ConflictMergeOptions = {}
): ConflictMergeResult {
  if (
    !localState ||
    typeof localState !== 'object' ||
    !remoteState ||
    typeof remoteState !== 'object' ||
    (localState as { encrypted?: unknown }).encrypted ||
    (remoteState as { encrypted?: unknown }).encrypted
  ) {
    return { mergedState: remoteState, addedCount: 0, deletedCount: 0 };
  }

  let addedCount = 0;
  let deletedCount = 0;
  const mergedRecord: Record<string, unknown> = { ...remoteState };
  const localRecord = localState as unknown as Record<string, unknown>;
  const remoteRecord = remoteState as unknown as Record<string, unknown>;
  const baseIdsMap = options.baseIds;

  const { globalIds, subjectIds, topicIds, planItemIds } = collectRemoteIntegritySets(remoteRecord);

  // Mescla disciplinas e tópicos novos criados offline (sem ressuscitar removidos remotamente).
  const localSubjects = Array.isArray(localRecord.subjects)
    ? (localRecord.subjects as unknown[])
    : [];
  const remoteSubjects = Array.isArray(remoteRecord.subjects)
    ? (remoteRecord.subjects as unknown[])
    : [];
  if (localSubjects.length > 0) {
    const baseSubjectSet = toStringSet(baseIdsMap?.subjects);
    const baseTopicSet = toStringSet(baseIdsMap?.__topics);
    const nextSubjects = remoteSubjects.slice();
    const remoteSubjectIndex = new Map<string, number>();
    nextSubjects.forEach((subject, idx) => {
      const sid = readItemId(subject);
      if (sid) remoteSubjectIndex.set(sid, idx);
    });
    const newlyAddedTopicEntries: Array<{ subjectIdx: number; topicIdx: number }> = [];
    let subjectsChanged = false;

    for (const localSub of localSubjects) {
      if (!localSub || typeof localSub !== 'object') continue;
      const subRecord = localSub as Record<string, unknown>;
      const sid = readItemId(subRecord);
      if (!sid) continue;
      const localTopics = Array.isArray(subRecord.topics) ? (subRecord.topics as unknown[]) : [];

      if (remoteSubjectIndex.has(sid)) {
        const idx = remoteSubjectIndex.get(sid)!;
        const remoteSub = nextSubjects[idx] as Record<string, unknown>;
        const existingTopics = Array.isArray(remoteSub.topics)
          ? (remoteSub.topics as unknown[])
          : [];
        const addedTopics: unknown[] = [];

        for (const topic of localTopics) {
          const tid = readItemId(topic);
          if (!tid || topicIds.has(tid) || globalIds.has(tid)) continue;
          if (baseTopicSet && baseTopicSet.has(tid)) continue;
          addedTopics.push(topic);
          topicIds.add(tid);
          globalIds.add(tid);
          addedCount += 1;
        }

        if (addedTopics.length > 0) {
          const mergedTopics = existingTopics.concat(addedTopics);
          const startIdx = existingTopics.length;
          for (let i = startIdx; i < mergedTopics.length; i++) {
            newlyAddedTopicEntries.push({ subjectIdx: idx, topicIdx: i });
          }
          nextSubjects[idx] = { ...remoteSub, topics: mergedTopics };
          subjectsChanged = true;
        }
      } else {
        if (baseSubjectSet && baseSubjectSet.has(sid)) continue;
        if (globalIds.has(sid)) continue;
        const safeTopics: unknown[] = [];
        for (const topic of localTopics) {
          const tid = readItemId(topic);
          if (tid && (topicIds.has(tid) || globalIds.has(tid))) continue;
          if (tid && baseTopicSet && baseTopicSet.has(tid)) continue;
          safeTopics.push(topic);
          if (tid) {
            topicIds.add(tid);
            globalIds.add(tid);
          }
        }
        const subjectIdx = nextSubjects.length;
        for (let i = 0; i < safeTopics.length; i++) {
          newlyAddedTopicEntries.push({ subjectIdx, topicIdx: i });
        }
        nextSubjects.push({ ...subRecord, topics: safeTopics });
        subjectIds.add(sid);
        globalIds.add(sid);
        addedCount += 1;
        subjectsChanged = true;
      }
    }

    if (subjectsChanged) {
      for (const { subjectIdx, topicIdx } of newlyAddedTopicEntries) {
        const sub = nextSubjects[subjectIdx] as Record<string, unknown>;
        const topics = (sub.topics as unknown[]).slice();
        const sanitized = sanitizeTopicPrerequisites(topics[topicIdx], topicIds);
        if (sanitized !== topics[topicIdx]) {
          topics[topicIdx] = sanitized;
          nextSubjects[subjectIdx] = { ...sub, topics };
        }
      }
      mergedRecord.subjects = nextSubjects;
    }
  }

  // `studySessions` já é o primeiro item de APPEND_ONLY_COLLECTIONS, então mergedSessionIds
  // estará completo quando `questoes` for processada.
  const mergedSessionIds = new Set<string>();
  const ctx = { globalIds, subjectIds, topicIds, planItemIds, mergedSessionIds };

  for (const key of APPEND_ONLY_COLLECTIONS) {
    const localItems = Array.isArray(localRecord[key]) ? (localRecord[key] as unknown[]) : [];
    const remoteItems = Array.isArray(remoteRecord[key]) ? (remoteRecord[key] as unknown[]) : [];
    const baseSet = toStringSet(baseIdsMap?.[key]);

    if (localItems.length === 0 && (!baseSet || baseSet.size === 0)) {
      if (key === 'studySessions') {
        for (const item of remoteItems) {
          const id = readItemId(item);
          if (id) mergedSessionIds.add(id);
        }
      }
      continue;
    }

    const localIdSet = new Set<string>();
    for (const item of localItems) {
      const id = readItemId(item);
      if (id) localIdSet.add(id);
    }

    const baseList: unknown[] = [];
    const seenIds = new Set<string>();
    for (const item of remoteItems) {
      const id = readItemId(item);
      if (id) {
        if (baseSet && baseSet.has(id) && !localIdSet.has(id)) {
          deletedCount += 1;
          continue;
        }
        seenIds.add(id);
        if (key === 'studySessions') mergedSessionIds.add(id);
      }
      baseList.push(item);
    }

    const isGlobalKey = GLOBAL_ID_SET.has(key);
    for (const item of localItems) {
      const id = readItemId(item);
      if (!id || seenIds.has(id)) continue;
      if (baseSet && baseSet.has(id)) continue;
      if (isGlobalKey && globalIds.has(id)) continue;

      const sanitized = sanitizeLocalAppendItem(key, item, ctx);
      baseList.push(sanitized);
      seenIds.add(id);
      if (isGlobalKey) globalIds.add(id);
      if (key === 'studySessions') mergedSessionIds.add(id);
      addedCount += 1;
    }

    mergedRecord[key] = baseList;
  }

  return {
    mergedState: (addedCount > 0 || deletedCount > 0 ? mergedRecord : remoteState) as AppState,
    addedCount,
    deletedCount,
  };
}
