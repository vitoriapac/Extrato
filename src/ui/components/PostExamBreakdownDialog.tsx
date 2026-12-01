import { useEffect, useState } from 'preact/hooks';
import { Dialog } from '../primitives/dialog.js';
import { weightedSimulationScore } from '../../domain/exams/simulation-score.js';
import type { ExamBlueprintSubject, PostExamBreakdownItem } from '../../core/types.js';

export interface BreakdownRow {
  subjectId: string;
  name: string;
  expectedQuestions: number;
}

export interface PostExamBreakdownDialogProps {
  open: boolean;
  rows: BreakdownRow[];
  net: boolean;
  blueprintSubjects: ExamBlueprintSubject[];
  /** Detalhamento salvo, para reabrir já preenchido. */
  initial?: PostExamBreakdownItem[];
  onSave: (breakdown: PostExamBreakdownItem[] | []) => void;
  onClose: () => void;
}

interface Draft {
  total: string;
  correct: string;
  wrong: string;
}

const dec = (value: number) => String(value).replace('.', ',');
const num = (value: string) => Math.max(0, Math.floor(Number(value) || 0));

function initialDrafts(rows: BreakdownRow[], initial: PostExamBreakdownItem[] = []) {
  const drafts: Record<string, Draft> = {};
  for (const row of rows) {
    const saved = initial.find(item => item.subjectId === row.subjectId);
    drafts[row.subjectId] = saved
      ? {
          total: String(saved.total),
          correct: String(saved.correct),
          wrong: saved.wrong == null ? '' : String(saved.wrong),
        }
      : { total: String(row.expectedQuestions || ''), correct: '', wrong: '' };
  }
  return drafts;
}

/** Gabarito por disciplina: linha sem acertos fica de fora; a nota usa os pesos do edital. */
export function PostExamBreakdownDialog({
  open,
  rows,
  net,
  blueprintSubjects,
  initial,
  onSave,
  onClose,
}: PostExamBreakdownDialogProps) {
  const [drafts, setDrafts] = useState(() => initialDrafts(rows, initial));
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (open) {
      setDrafts(initialDrafts(rows, initial));
      setTried(false);
    }
  }, [open]);

  const draftOf = (id: string) => drafts[id] ?? { total: '', correct: '', wrong: '' };
  const edit = (id: string, field: keyof Draft) => (event: Event) => {
    const value = (event.target as HTMLInputElement).value;
    setDrafts(current => ({
      ...current,
      [id]: { ...(current[id] ?? { total: '', correct: '', wrong: '' }), [field]: value },
    }));
  };
  const filled = rows.filter(row => draftOf(row.subjectId).correct !== '');
  const missingWrong = (id: string) =>
    net && draftOf(id).correct !== '' && draftOf(id).wrong === '';
  const breakdown: PostExamBreakdownItem[] = filled
    .filter(row => num(draftOf(row.subjectId).total) > 0)
    .map(row => {
      const draft = draftOf(row.subjectId);
      return {
        subjectId: row.subjectId,
        total: num(draft.total),
        correct: Math.min(num(draft.correct), num(draft.total)),
        wrong: draft.wrong === '' ? null : num(draft.wrong),
      };
    });
  const preview = breakdown.length
    ? Math.round(
        weightedSimulationScore(
          { scoring: net ? 'certo-errado' : 'padrao', breakdown },
          blueprintSubjects
        ) * 10
      ) / 10
    : null;

  const save = () => {
    setTried(true);
    if (filled.some(row => missingWrong(row.subjectId))) return;
    onSave(breakdown);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Gabarito por disciplina"
      description="Deixe em branco a disciplina que ainda não conferiu."
      maxWidth="lg"
      footer={
        <>
          <button type="button" class="btn ghost small" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" class="btn small" onClick={save}>
            Salvar
          </button>
        </>
      }
    >
      <div class="space-y-2">
        {rows.map(row => {
          const draft = draftOf(row.subjectId);
          const invalid = tried && missingWrong(row.subjectId);
          return (
            <fieldset key={row.subjectId} class="post-exam__form m-0 border-0 p-0">
              <legend class="text-sm font-medium">{row.name}</legend>
              <label>
                Questões
                <input
                  type="number"
                  min="1"
                  inputMode="numeric"
                  value={draft.total}
                  onInput={edit(row.subjectId, 'total')}
                />
              </label>
              <label>
                Acertos
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={draft.correct}
                  onInput={edit(row.subjectId, 'correct')}
                />
              </label>
              {net && (
                <label>
                  Erros
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={draft.wrong}
                    aria-invalid={invalid ? 'true' : undefined}
                    onInput={edit(row.subjectId, 'wrong')}
                  />
                  {invalid && (
                    <span class="text-xs text-status-danger" role="alert">
                      Informe os erros
                    </span>
                  )}
                </label>
              )}
            </fieldset>
          );
        })}
        <p class="post-exam__result" aria-live="polite">
          {preview === null ? (
            'Preencha os acertos de ao menos uma disciplina.'
          ) : (
            <>
              {net ? 'Nota líquida estimada' : 'Nota estimada'}: <strong>{dec(preview)}%</strong>
            </>
          )}
        </p>
      </div>
    </Dialog>
  );
}
