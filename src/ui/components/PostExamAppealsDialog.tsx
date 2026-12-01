import { useEffect, useRef, useState } from 'preact/hooks';
import { Dialog } from '../primitives/dialog.js';
import { uid } from '../../core/utils.js';
import type { PostExamAppeal, PostExamAppealStatus } from '../../core/types.js';

export interface AppealSubjectOption {
  subjectId: string;
  name: string;
}

export interface PostExamAppealsDialogProps {
  open: boolean;
  appeals: PostExamAppeal[];
  subjectOptions: AppealSubjectOption[];
  appealDeadline: string | null;
  appealDaysLeft: number | null;
  appealScheduled: boolean;
  onSave: (appeals: PostExamAppeal[]) => void;
  onSaveAppeal: (deadline: string) => void;
  onScheduleAppeal: () => void;
  onClose: () => void;
}

const STATUSES: Array<[PostExamAppealStatus, string]> = [
  ['preparando', 'Preparando'],
  ['enviado', 'Enviado'],
  ['deferido', 'Deferido'],
  ['indeferido', 'Indeferido'],
];

/** Recursos contra o gabarito: questão, disciplina, motivo e situação; o prazo também mora aqui. */
export function PostExamAppealsDialog({
  open,
  appeals,
  subjectOptions,
  appealDeadline,
  appealDaysLeft,
  appealScheduled,
  onSave,
  onSaveAppeal,
  onScheduleAppeal,
  onClose,
}: PostExamAppealsDialogProps) {
  const [items, setItems] = useState(appeals);
  const [question, setQuestion] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [reason, setReason] = useState('');
  // Espelho síncrono: o blur do fechamento e o rascunho salvam no mesmo tick.
  const latest = useRef(items);
  useEffect(() => {
    if (open) {
      latest.current = appeals;
      setItems(appeals);
    }
  }, [open, appeals]);

  const commit = (next: PostExamAppeal[]) => {
    latest.current = next;
    setItems(next);
    onSave(next);
  };
  const patch = (id: string, change: Partial<PostExamAppeal>) =>
    commit(latest.current.map(item => (item.id === id ? { ...item, ...change } : item)));
  const value = (event: Event) => (event.target as HTMLInputElement).value;
  const add = () => {
    if (!question.trim()) return;
    commit([
      ...latest.current,
      {
        id: uid('appeal'),
        question: question.trim(),
        subjectId: subjectId || null,
        reason: reason.trim(),
        status: 'preparando',
      },
    ]);
    setQuestion('');
    setSubjectId('');
    setReason('');
  };
  // O blur dispara o change pendente (Esc não garante); o rascunho preenchido vira recurso.
  const close = () => {
    (document.activeElement as HTMLElement | null)?.blur();
    add();
    onClose();
  };
  const subjectSelect = (current: string, onPick: (id: string) => void) => (
    <select value={current} onChange={event => onPick(value(event))}>
      <option value="">—</option>
      {subjectOptions.map(option => (
        <option key={option.subjectId} value={option.subjectId}>
          {option.name}
        </option>
      ))}
      {current && !subjectOptions.some(option => option.subjectId === current) && (
        <option value={current}>{current}</option>
      )}
    </select>
  );

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Recursos"
      description="Questões que você vai contestar e em que pé está cada recurso."
      maxWidth="lg"
      footer={
        <button type="button" class="btn small" onClick={close}>
          Fechar
        </button>
      }
    >
      <div class="space-y-3">
        <div class="post-exam__form">
          <label>
            Prazo final
            <input
              type="date"
              value={appealDeadline || ''}
              onChange={event => onSaveAppeal(value(event))}
            />
          </label>
          {appealDeadline && appealDaysLeft !== null && (
            <>
              <span class="post-exam__deadline">
                {appealDaysLeft === 0
                  ? 'O prazo termina hoje.'
                  : `Faltam ${appealDaysLeft} ${appealDaysLeft === 1 ? 'dia' : 'dias'}.`}
              </span>
              <button
                type="button"
                class="btn ghost small"
                disabled={appealScheduled}
                onClick={onScheduleAppeal}
              >
                {appealScheduled ? 'Na Agenda' : 'Pôr na Agenda'}
              </button>
            </>
          )}
        </div>

        {items.map(item => (
          <fieldset
            key={item.id}
            class="post-exam__form m-0 border-0 p-0"
            aria-label={`Recurso da questão ${item.question}`}
          >
            <label>
              Questão
              <input
                type="text"
                maxLength={40}
                defaultValue={item.question}
                onChange={event => {
                  const next = value(event).trim();
                  if (next) patch(item.id, { question: next });
                  else (event.target as HTMLInputElement).value = item.question;
                }}
              />
            </label>
            <label>
              Disciplina
              {subjectSelect(item.subjectId || '', id => patch(item.id, { subjectId: id || null }))}
            </label>
            <label>
              Motivo
              <input
                type="text"
                maxLength={280}
                defaultValue={item.reason}
                onChange={event => patch(item.id, { reason: value(event).trim() })}
              />
            </label>
            <label>
              Situação
              <select
                value={item.status}
                onChange={event => patch(item.id, { status: value(event) as PostExamAppealStatus })}
              >
                {STATUSES.map(([status, label]) => (
                  <option key={status} value={status}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              class="btn ghost small"
              onClick={() => commit(latest.current.filter(other => other.id !== item.id))}
            >
              Remover
            </button>
          </fieldset>
        ))}

        <form
          class="post-exam__form m-0"
          aria-label="Novo recurso"
          onSubmit={event => {
            event.preventDefault();
            add();
          }}
        >
          <label>
            Questão
            <input
              type="text"
              maxLength={40}
              value={question}
              onInput={event => setQuestion(value(event))}
            />
          </label>
          <label>
            Disciplina
            {subjectSelect(subjectId, setSubjectId)}
          </label>
          <label>
            Motivo
            <input
              type="text"
              maxLength={280}
              value={reason}
              onInput={event => setReason(value(event))}
            />
          </label>
          <button type="submit" class="btn small" disabled={!question.trim()}>
            Adicionar
          </button>
        </form>
      </div>
    </Dialog>
  );
}
