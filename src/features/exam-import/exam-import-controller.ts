import { selectExamTopics, toggleExamSubject, toggleExamTopic } from './exam-import-actions.js';
import { syncExamImportSelection } from './exam-import-state.js';
export function createExamImportController({
  document,
  state,
  getPreset,
  facade,
  render,
  close,
  confirm,
  includeTopic,
  onBeforeStepForward,
}: any = {}) {
  const content = document.getElementById('examImportContent'),
    cancel = document.getElementById('examImportCancelBtn'),
    back = document.getElementById('examImportBackBtn'),
    next = document.getElementById('examImportNextBtn'),
    overlay = document.getElementById('examImportOverlay');
  const change = (event: any) => {
    if (event.target.name === 'examPreset') {
      state.presetId = event.target.value;
      facade.begin(state.presetId);
      syncExamImportSelection(state, getPreset());
      render();
      return;
    }
    if (event.target.dataset.examSubject) {
      toggleExamSubject(state, getPreset(), event.target.dataset.examSubject, event.target.checked);
      render();
    }
    if (event.target.dataset.examTopic) {
      toggleExamTopic(state, event.target.dataset.examTopic, event.target.checked, getPreset());
      render();
    }
  };
  const input = (event: any) => {
    if (event.target.id === 'examPresetSearch') {
      state.presetQuery = event.target.value;
      render();
      const field = document.getElementById('examPresetSearch');
      field?.focus();
      field?.setSelectionRange?.(field.value.length, field.value.length);
      return;
    }
    if (event.target.id === 'examImportSearch') {
      state.query = event.target.value;
      render();
      document.getElementById('examImportSearch')?.focus();
    }
  };
  const click = (event: any) => {
    const action = event.target.closest('[data-exam-select]')?.dataset.examSelect;
    if (!action) return;
    selectExamTopics(state, getPreset(), (topic: Record<string, any>) =>
      includeTopic(action, topic)
    );
    render();
  };
  const keydown = (event: any) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  };
  return {
    mount() {
      content.addEventListener('change', change);
      content.addEventListener('input', input);
      content.addEventListener('click', click);
      cancel.addEventListener('click', close);
      back.addEventListener('click', () => {
        state.step--;
        render();
      });
      next.addEventListener('click', async () => {
        if (state.step < 3) {
          if (typeof onBeforeStepForward === 'function') {
            next.disabled = true;
            try {
              const allowed = await onBeforeStepForward(state.step);
              if (allowed === false) {
                render();
                return;
              }
            } finally {
              next.disabled = false;
            }
          }
          state.step++;
          render();
          return;
        }
        confirm();
      });
      overlay.addEventListener('keydown', keydown);
    },
  };
}
