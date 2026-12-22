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
}

/**
 * Mescla alterações locais pendentes com um estado remoto mais novo sem perder registros
 * criados offline (sessões, questões, simulados, flashcards, diário e sono) cujos IDs
 * ainda não existam na nuvem.
 */
export function mergeConflictingStates(
  localState: AppState | null | undefined,
  remoteState: AppState
): ConflictMergeResult {
  if (
    !localState ||
    typeof localState !== 'object' ||
    !remoteState ||
    typeof remoteState !== 'object' ||
    (localState as { encrypted?: unknown }).encrypted ||
    (remoteState as { encrypted?: unknown }).encrypted
  ) {
    return { mergedState: remoteState, addedCount: 0 };
  }

  let addedCount = 0;
  const mergedRecord: Record<string, unknown> = { ...remoteState };
  const localRecord = localState as unknown as Record<string, unknown>;
  const remoteRecord = remoteState as unknown as Record<string, unknown>;

  for (const key of APPEND_ONLY_COLLECTIONS) {
    const localItems = localRecord[key];
    const remoteItems = remoteRecord[key];
    if (!Array.isArray(localItems) || localItems.length === 0) continue;

    const baseList = Array.isArray(remoteItems) ? [...remoteItems] : [];
    const seenIds = new Set<string>();
    for (const item of baseList) {
      const id = (item as { id?: unknown } | null)?.id;
      if (typeof id === 'string' && id) seenIds.add(id);
    }

    for (const item of localItems) {
      const id = (item as { id?: unknown } | null)?.id;
      if (typeof id === 'string' && id && !seenIds.has(id)) {
        baseList.push(item);
        seenIds.add(id);
        addedCount += 1;
      }
    }

    mergedRecord[key] = baseList;
  }

  return {
    mergedState: (addedCount > 0 ? mergedRecord : remoteState) as AppState,
    addedCount,
  };
}
