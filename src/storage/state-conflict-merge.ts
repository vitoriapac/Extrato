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
  return result;
}

/**
 * Mescla alterações locais pendentes com um estado remoto mais novo sem perder registros
 * criados offline cujos IDs ainda não existam na nuvem, e respeitando exclusões offline
 * quando `baseIds` da última sincronização estiver disponível.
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

  for (const key of APPEND_ONLY_COLLECTIONS) {
    const localItems = Array.isArray(localRecord[key]) ? (localRecord[key] as unknown[]) : [];
    const remoteItems = Array.isArray(remoteRecord[key]) ? (remoteRecord[key] as unknown[]) : [];
    const rawBase = baseIdsMap?.[key];
    const baseSet = rawBase
      ? rawBase instanceof Set
        ? rawBase
        : new Set(rawBase)
      : null;

    if (localItems.length === 0 && (!baseSet || baseSet.size === 0)) continue;

    const localIdSet = new Set<string>();
    for (const item of localItems) {
      const id = (item as { id?: unknown } | null)?.id;
      if (typeof id === 'string' && id) localIdSet.add(id);
    }

    const baseList: unknown[] = [];
    const seenIds = new Set<string>();
    for (const item of remoteItems) {
      const id = (item as { id?: unknown } | null)?.id;
      if (typeof id === 'string' && id) {
        if (baseSet && baseSet.has(id) && !localIdSet.has(id)) {
          deletedCount += 1;
          continue;
        }
        seenIds.add(id);
      }
      baseList.push(item);
    }

    for (const item of localItems) {
      const id = (item as { id?: unknown } | null)?.id;
      if (typeof id === 'string' && id && !seenIds.has(id)) {
        if (baseSet && baseSet.has(id)) continue;
        baseList.push(item);
        seenIds.add(id);
        addedCount += 1;
      }
    }

    mergedRecord[key] = baseList;
  }

  return {
    mergedState: (addedCount > 0 || deletedCount > 0 ? mergedRecord : remoteState) as AppState,
    addedCount,
    deletedCount,
  };
}
