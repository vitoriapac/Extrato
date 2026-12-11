type Row = Record<string, any>;
export interface ExamImportState {
  step: number;
  presetId: string | null;
  subjectIds: Set<string>;
  topicIds: Set<string>;
  query: string;
  presetQuery?: string;
  previousFocus: HTMLElement | null;
}

export function createExamImportState(preset: Row | null | undefined): ExamImportState {
  const state: ExamImportState = {
    step: 1,
    presetId: preset?.id || null,
    subjectIds: new Set<string>(),
    topicIds: new Set<string>(),
    query: '',
    previousFocus: null,
  };
  syncExamImportSelection(state, preset);
  return state;
}
export function syncExamImportSelection(state: ExamImportState, _preset: Row | null | undefined) {
  state.subjectIds = new Set();
  state.topicIds = new Set();
  return state;
}
export function resetExamImportState(
  state: ExamImportState,
  preset: Row | null | undefined,
  previousFocus: HTMLElement | null = null
) {
  Object.assign(state, {
    step: 1,
    presetId: preset?.id || null,
    query: '',
    presetQuery: '',
    previousFocus,
  });
  return syncExamImportSelection(state, preset);
}
