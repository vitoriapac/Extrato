import { h } from 'preact';
import { buildExamCountImport } from '../../application/exam-intelligence/import-exam-json.js';
import { mountPreact, unmountPreact } from '../../ui/preact-mount.js';
import {
  ExamCountForm,
  type ExamCountSubject,
  type ExamCountSubmitPayload,
  type ExamCountSuccess,
} from './ExamCountForm.js';

/** Prova anterior sem JSON: o aluno conta as questões por tópico e registra aqui. */
type CountState = {
  subjects?: ExamCountSubject[];
  exams?: Record<string, unknown>[];
  examQuestions?: Record<string, unknown>[];
  examBlueprint?: { banca?: string | null; activeExamTags?: string[] };
};

interface ExamCountDeps {
  document: Document;
  getState: () => CountState;
  onImported: (result: ReturnType<typeof buildExamCountImport>) => void;
  notify: (message: string) => void;
}

export function createExamCountController({
  document,
  getState,
  onImported,
  notify,
}: ExamCountDeps) {
  const start = document.getElementById('examCountStart');
  const container = document.getElementById('examCountForm');
  if (!start || !container) return { mount() {} };

  const handleCancel = () => {
    unmountPreact(container);
    start.focus();
  };

  const handleSubmit = (payload: ExamCountSubmitPayload): ExamCountSuccess | null => {
    const state = getState();
    try {
      const result = buildExamCountImport(
        {
          institution: payload.institution,
          role: payload.role,
          board: payload.board,
          year: payload.year,
          totalQuestions: payload.totalQuestions,
        },
        payload.counts,
        state,
        state.examBlueprint?.activeExamTags || []
      );
      onImported(result);
      const message =
        `${result.replaced ? 'Contagem substituída' : 'Prova registrada'}: ${result.counted} questões. ` +
        (result.coverage === 'complete'
          ? 'Ela já entra na incidência.'
          : `Faltam ${result.missing} questões para fechar a prova; só provas completas entram na incidência.`);
      notify(message);
      return { replaced: result.replaced, message };
    } catch (error) {
      notify(
        (error as Error).message || 'Não foi possível registrar a prova. Nenhum dado foi alterado.'
      );
      return null;
    }
  };

  const render = () => {
    const state = getState();
    const subjects = (state.subjects || []).filter(
      subject => !subject.archived && subject.topics?.some(topic => !topic.archived)
    );
    mountPreact(
      h(ExamCountForm, {
        subjects,
        initialBoard: state.examBlueprint?.banca || '',
        onSubmit: handleSubmit,
        onCancel: handleCancel,
      }),
      container
    );
  };

  return {
    mount() {
      start.addEventListener('click', render);
    },
  };
}
