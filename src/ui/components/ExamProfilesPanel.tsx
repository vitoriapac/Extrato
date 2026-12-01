import { useEffect, useRef, useState } from 'preact/hooks';
import type { ExamProfile } from '../../core/types.js';
import type { ExamInterest } from '../../domain/exams/exam-balance-policy.js';
import { daysBetweenCalendarDates } from '../../core/date-utils.js';
import { Button } from '../primitives/button.js';
import { Popover } from '../primitives/popover.js';

export interface ExamProfileDraft {
  name: string;
  examDate: string | null;
  preEdital: boolean;
  banca: string;
  interest: ExamInterest;
  allContent: boolean;
  /** Só na criação: disciplinas cujos tópicos entram na prova. */
  subjectIds?: string[];
}

export interface ExamProfilesPanelProps {
  profiles: ExamProfile[];
  focusId: string | null;
  today: string;
  subjects: Array<{ id: string; name: string }>;
  /** Provas com ao menos um tópico marcado: só elas podem deixar de valer para todo o conteúdo. */
  scopedProfileIds?: string[];
  onAdd: (draft: ExamProfileDraft) => void;
  onEdit: (id: string, draft: ExamProfileDraft) => void;
  onArchive: (id: string) => void;
  onDelete: (id: string) => void;
  /** Foco escolhido pela usuária (não o automático). */
  manualFocus: boolean;
  onFocus: (id: string | null) => void;
}

const INTEREST_LABELS: Record<ExamInterest, string> = {
  principal: 'Principal',
  normal: 'Normal',
  treino: 'Treino',
};
const STATUS_LABELS: Record<ExamProfile['status'], string> = {
  ativa: 'Ativa',
  realizada: 'Realizada',
  arquivada: 'Arquivada',
};

function whenText(profile: ExamProfile, today: string): string {
  if (!profile.examDate) return 'Pré-edital';
  const days = daysBetweenCalendarDates(today, profile.examDate);
  const date = profile.examDate.split('-').reverse().join('/');
  if (days == null) return date;
  if (days === 0) return `${date} · hoje`;
  const count = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'dia' : 'dias'}`;
  return `${date} · ${days > 0 ? `faltam ${count}` : `há ${count}`}`;
}

export function ExamProfileForm({
  initial,
  subjects,
  isNew,
  canNarrow = true,
  onSave,
  onCancel,
}: {
  initial: ExamProfileDraft;
  subjects: Array<{ id: string; name: string }>;
  isNew: boolean;
  canNarrow?: boolean;
  onSave: (draft: ExamProfileDraft) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const nameRef = useRef<HTMLInputElement>(null);
  // O formulário abre no lugar da linha: o foco vai junto para o teclado não se perder.
  useEffect(() => nameRef.current?.focus({ preventScroll: true }), []);
  const set = (patch: Partial<ExamProfileDraft>) => setDraft({ ...draft, ...patch });
  const field = 'flex flex-col gap-1 text-sm';
  const control = 'min-h-touch';
  return (
    <form
      class="exam-profile-form flex flex-col gap-3 rounded border border-border-default p-3"
      aria-label={isNew ? 'Nova prova' : `Editar ${initial.name}`}
      onSubmit={event => {
        event.preventDefault();
        if (!draft.name.trim()) return;
        onSave({ ...draft, name: draft.name.trim(), allContent: draft.allContent || !canNarrow });
      }}
    >
      <div class="grid gap-3 sm:grid-cols-2">
        <label class={field}>
          Nome da prova
          <input
            type="text"
            required
            class={control}
            value={draft.name}
            ref={nameRef}
            onInput={e => set({ name: (e.target as HTMLInputElement).value })}
          />
        </label>
        <label class={field}>
          Data da prova
          <input
            type="date"
            class={control}
            value={draft.examDate ?? ''}
            onInput={e => set({ examDate: (e.target as HTMLInputElement).value || null })}
          />
        </label>
        <label class={field}>
          Banca
          <input
            type="text"
            class={control}
            list="examBancaOptions"
            autocomplete="off"
            value={draft.banca}
            onInput={e => set({ banca: (e.target as HTMLInputElement).value })}
          />
        </label>
        <label class={field}>
          Interesse
          <select
            class={control}
            value={draft.interest}
            onChange={e => set({ interest: (e.target as HTMLSelectElement).value as ExamInterest })}
          >
            {(Object.keys(INTEREST_LABELS) as ExamInterest[]).map(key => (
              <option value={key}>{INTEREST_LABELS[key]}</option>
            ))}
          </select>
        </label>
      </div>
      <label class="flex min-h-touch items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.preEdital}
          onChange={e => set({ preEdital: (e.target as HTMLInputElement).checked })}
        />
        O edital ainda não saiu (pré-edital)
      </label>
      {isNew ? (
        subjects.length > 0 && (
          <fieldset class="flex flex-col gap-1">
            <legend class="text-sm">Disciplinas desta prova</legend>
            {subjects.map(subject => (
              <label class="flex min-h-touch items-center gap-2 text-sm" key={subject.id}>
                <input
                  type="checkbox"
                  checked={draft.subjectIds?.includes(subject.id)}
                  onChange={e => {
                    const ids = new Set(draft.subjectIds);
                    if ((e.target as HTMLInputElement).checked) ids.add(subject.id);
                    else ids.delete(subject.id);
                    set({ subjectIds: [...ids] });
                  }}
                />
                {subject.name}
              </label>
            ))}
            <small class="text-secondary">
              Sem nenhuma marcada, a prova vale para todo o conteúdo.
            </small>
          </fieldset>
        )
      ) : (
        <div class="flex flex-col gap-1">
          <label class="flex min-h-touch items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.allContent || !canNarrow}
              disabled={!canNarrow}
              onChange={e => set({ allContent: (e.target as HTMLInputElement).checked })}
            />
            Vale para todo o conteúdo
          </label>
          {!canNarrow && (
            <small class="text-secondary">
              Marque disciplinas desta prova para recortar o conteúdo.
            </small>
          )}
        </div>
      )}
      <div class="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" size="small" className="min-h-touch">
          Salvar
        </Button>
        <Button variant="ghost" size="small" className="min-h-touch" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

const toDraft = (p: ExamProfile): ExamProfileDraft => ({
  name: p.name,
  examDate: p.examDate,
  preEdital: Boolean(p.preEdital),
  banca: p.banca ?? '',
  interest: p.interest,
  allContent: Boolean(p.allContent),
});

/** Minhas provas: todas as provas-alvo; pesos e corte seguem no editor da prova em foco. */
export function ExamProfilesPanel({
  profiles,
  focusId,
  today,
  subjects,
  scopedProfileIds = [],
  onAdd,
  onEdit,
  onArchive,
  onDelete,
  manualFocus,
  onFocus,
}: ExamProfilesPanelProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const several = profiles.length > 1;
  const close = () => setEditing(null);
  return (
    <section class="exam-profiles mb-4 flex flex-col gap-3" aria-labelledby="examProfilesTitle">
      <h4 id="examProfilesTitle" class="config-section-title">
        Minhas provas
      </h4>
      <ul class="flex flex-col gap-2 m-0 p-0 list-none">
        {profiles.map(profile => (
          <li
            key={profile.id}
            data-exam-profile-row={profile.id}
            class="flex flex-col gap-2 border-b border-border-default pb-2"
          >
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <strong class="min-w-0 flex-1">{profile.name}</strong>
              <span class="text-sm text-secondary">{whenText(profile, today)}</span>
              <span class="text-sm">Interesse: {INTEREST_LABELS[profile.interest]}</span>
              {several && (
                <span class="text-sm">
                  {profile.id === focusId
                    ? `Em foco · ${manualFocus ? 'escolhida' : 'automática'}${profile.status === 'ativa' ? '' : ` · ${STATUS_LABELS[profile.status]}`}`
                    : STATUS_LABELS[profile.status]}
                </span>
              )}
            </div>
            <div class="flex flex-wrap gap-2">
              <Button
                variant="ghost"
                size="small"
                className="min-h-touch"
                aria-expanded={editing === profile.id ? 'true' : 'false'}
                onClick={() => setEditing(editing === profile.id ? null : profile.id)}
              >
                Editar<span class="sr-only"> {profile.name}</span>
              </Button>
              {several && profile.id !== focusId && profile.status !== 'arquivada' && (
                <Button
                  variant="ghost"
                  size="small"
                  className="min-h-touch"
                  onClick={() => onFocus(profile.id)}
                >
                  Pôr em foco<span class="sr-only"> {profile.name}</span>
                </Button>
              )}
              {several && profile.id === focusId && manualFocus && (
                <Button
                  variant="ghost"
                  size="small"
                  className="min-h-touch"
                  onClick={() => onFocus(null)}
                >
                  Voltar para automática<span class="sr-only"> {profile.name}</span>
                </Button>
              )}
              {several && (
                <Button
                  variant="ghost"
                  size="small"
                  className="min-h-touch"
                  onClick={() => onArchive(profile.id)}
                >
                  {profile.status === 'arquivada' ? 'Desarquivar' : 'Arquivar'}
                  <span class="sr-only"> {profile.name}</span>
                </Button>
              )}
              {/* Sem outra prova para assumir o foco, excluir a única deixaria o app órfão. */}
              {several && (
                <Button
                  variant="danger"
                  size="small"
                  className="min-h-touch"
                  onClick={() => onDelete(profile.id)}
                >
                  Excluir<span class="sr-only"> {profile.name}</span>
                </Button>
              )}
            </div>
            {editing === profile.id && (
              <ExamProfileForm
                initial={toDraft(profile)}
                subjects={subjects}
                isNew={false}
                canNarrow={scopedProfileIds.includes(profile.id)}
                onCancel={close}
                onSave={draft => {
                  close();
                  onEdit(profile.id, draft);
                }}
              />
            )}
          </li>
        ))}
      </ul>
      {editing === 'new' ? (
        <ExamProfileForm
          initial={{
            name: '',
            examDate: null,
            preEdital: false,
            banca: '',
            interest: profiles.length ? 'normal' : 'principal',
            allContent: false,
            subjectIds: [],
          }}
          subjects={subjects}
          isNew
          onCancel={close}
          onSave={draft => {
            close();
            onAdd(draft);
          }}
        />
      ) : (
        <div>
          <Button
            variant="secondary"
            size="small"
            className="min-h-touch"
            iconLeft="plus"
            onClick={() => setEditing('new')}
          >
            Adicionar prova
          </Button>
        </div>
      )}
    </section>
  );
}

export interface ExamOthersBadgeProps {
  profiles: ExamProfile[];
  focusId: string | null;
  manualFocus: boolean;
  formatDate: (date: string) => string;
  onFocus?: (id: string | null) => void;
}

/** Selo "+N provas" no cabeçalho: as outras provas não arquivadas, com nome e data. */
export function ExamOthersBadge({
  profiles,
  focusId,
  manualFocus,
  formatDate,
  onFocus,
}: ExamOthersBadgeProps) {
  const others = profiles.filter(p => p.status !== 'arquivada' && p.id !== focusId);
  if (profiles.filter(p => p.status !== 'arquivada').length <= 1 || !others.length) return null;
  const count = `+${others.length} ${others.length === 1 ? 'prova' : 'provas'}`;
  const label = manualFocus ? `${count} · escolhida` : count;
  return (
    <Popover
      triggerLabel={label}
      panelRole="dialog"
      className="exam-others-badge"
      trigger={props => (
        <button type="button" class="exam-phase-chip" {...props}>
          {label}
        </button>
      )}
    >
      <ul class="m-0 flex list-none flex-col gap-1 p-2 text-sm">
        {others.map(p => (
          <li key={p.id}>
            <strong>{p.name}</strong> · {p.examDate ? formatDate(p.examDate) : 'Pré-edital'}
            {onFocus && (
              <Button variant="ghost" size="small" onClick={() => onFocus(p.id)}>
                Pôr em foco<span class="sr-only"> {p.name}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
      {onFocus && manualFocus && (
        <div class="p-2 pt-0">
          <Button variant="ghost" size="small" onClick={() => onFocus(null)}>
            Voltar para automática
          </Button>
        </div>
      )}
    </Popover>
  );
}
