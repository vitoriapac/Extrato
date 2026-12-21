export const PERSISTENT_COLLECTIONS = Object.freeze([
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
  'examProfiles',
  'errorFlashcards',
  'dismissedFlashcardDraftIds',
  'learningJournal',
  'topicEquivalences',
  'studyMaterials',
  'lawNotebook',
  'jurisprudenceNotebook',
  'sleepLog',
  'archivedExamCycles',
] as const);

export const COLD_ARCHIVE_COLLECTIONS = Object.freeze([
  'archivedExamCycles',
  'weeklyCloseSnapshots',
] as const);

const COLD_ARCHIVE_SET = new Set<string>(COLD_ARCHIVE_COLLECTIONS);

export const PERSISTENT_OBJECTS = Object.freeze([
  'metas',
  'examBlueprint',
  'algorithmVersions',
  'activeTimer',
  'achievementsUnlocked',
  'achievementUnlocks',
  'studyCycle',
] as const);

export interface OnboardingUiState {
  open: boolean;
  currentStep: string | number | null;
  presetId: string | null;
  previousFocus: HTMLElement | null;
  manualReturn?: boolean;
  dismissedForSession: boolean;
}

export interface UiState {
  activeTab: string;
  openModal: string | null;
  onboarding: OnboardingUiState;
  filters: Record<string, unknown>;
  previews: Record<string, unknown>;
  [key: string]: unknown;
}

export function createUiState(overrides: Partial<UiState> = {}): UiState {
  return {
    activeTab: 'visao-geral',
    openModal: null,
    onboarding: {
      open: false,
      currentStep: null,
      presetId: null,
      previousFocus: null,
      dismissedForSession: false,
    },
    filters: {},
    previews: {},
    ...overrides,
  };
}

export function pickPersistentState(source: Record<string, any> = {}): Record<string, any> {
  const result: Record<string, any> = {};
  for (const key of [
    'schemaVersion',
    'executionMode',
    'examDate',
    'examFocusId',
    'examFocusOverride',
    'lastBackupAt',
    'lastExportAt',
    'achievementsBaselined',
    'updatedAt',
    ...PERSISTENT_COLLECTIONS,
    ...PERSISTENT_OBJECTS,
  ]) {
    if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
    const value = source[key];
    // Linha nova ainda não registrada (unsaved) vive só na tela: recarregar não a transforma em registro vazio.
    result[key] = Array.isArray(value) ? value.filter(item => item?.unsaved !== true) : value;
  }
  return result;
}

/** Remove coleções históricas frias (ciclos arquivados e fechamentos) para caber no fallback síncrono do localStorage. */
export function pickHotPersistentState(
  source: Record<string, unknown> = {}
): Record<string, unknown> {
  const full = pickPersistentState(source);
  for (const key of COLD_ARCHIVE_SET) {
    if (Array.isArray(full[key])) {
      full[key] = [];
    }
  }
  return full;
}
