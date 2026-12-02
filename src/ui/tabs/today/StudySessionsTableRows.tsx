import { Icon, type IconName } from '../../primitives/icon.js';
import { InputField, TextareaField } from '../../primitives/input-field.js';
import { SelectField, type SelectOption } from '../../primitives/select-field.js';

const SESSION_TYPE_ICONS: Record<string, IconName> = {
  study: 'book',
  review: 'repeat',
  questions: 'pencil',
  simulation: 'clipboard-text',
};

function SessionTypeIcon({ type }: { type: string }) {
  const name = SESSION_TYPE_ICONS[type];
  return name ? <Icon name={name} size={14} class="icon-inline" /> : null;
}

export interface StudySessionReadRowData {
  id: string;
  type: string;
  planItemId?: string | null;
  view: {
    date: string;
    time: string;
    duration: string;
    subject: string;
    topic: string;
    type: string;
    questions: number;
    accuracy: number | null;
    notes?: string;
  };
  detailsId: string;
  expanded: boolean;
}

export interface StudySessionEditRowData {
  id: string;
  draft: Record<string, unknown>;
  subjectId: string | null;
  typeOptions: SelectOption[];
  subjectOptions: SelectOption[];
  topicOptions: SelectOption[];
}

export interface StudySessionDayGroup {
  date: string;
  dateLabel: string;
  sessionsCountLabel: string;
  durationLabel: string;
  questionsCountLabel: string;
  accuracyLabel: string;
  expanded: boolean;
  rows: Array<
    | { kind: 'read'; data: StudySessionReadRowData }
    | { kind: 'edit'; data: StudySessionEditRowData }
  >;
}

function StudySessionReadRow({
  data,
  mobile,
  pluralize,
}: {
  data: StudySessionReadRowData;
  mobile: boolean;
  pluralize: (n: number, one: string, many: string) => string;
}) {
  const { id, type, planItemId, view, detailsId, expanded } = data;

  if (mobile) {
    return (
      <tr class="mobile-history-row" data-id={id}>
        <td colSpan={5}>
          <article class="mobile-history-card">
            <div class="mobile-card-head">
              <div>
                <div class="mobile-card-date">
                  {view.date} · {view.time}
                </div>
                <div class="mobile-card-title">{view.subject}</div>
                <div class="mobile-card-subtitle">{view.topic}</div>
              </div>
              <button
                class="btn ghost small"
                data-delegated-click={`editStudySession('${id}')`}
              >
                Editar
              </button>
            </div>
            <div class="mobile-card-metrics">
              <span>
                <SessionTypeIcon type={type} />
                {view.type}
              </span>
              <span>{view.duration}</span>
              {view.questions > 0 && (
                <>
                  <span>{pluralize(view.questions, 'questão', 'questões')}</span>
                  <strong>{view.accuracy}%</strong>
                </>
              )}
              {view.notes && (
                <span title={view.notes}>
                  <Icon name="file-text" size={12} class="inline-block align-middle mr-1" />
                  {view.notes}
                </span>
              )}
            </div>
          </article>
        </td>
      </tr>
    );
  }

  return (
    <>
      <tr class="history-read-row history-desktop-row" data-id={id}>
        <td>
          <div class="row-primary">{view.date}</div>
          <div class="row-secondary">{view.time}</div>
        </td>
        <td class="number-cell">{view.duration}</td>
        <td>
          <div class="row-primary">{view.subject}</div>
          <div class="row-secondary">{view.topic}</div>
        </td>
        <td>
          <div class="row-primary">
            {view.questions ? pluralize(view.questions, 'questão', 'questões') : 'Sem questões'}
          </div>
          <div class="row-secondary">
            {view.accuracy === null ? '—' : `${view.accuracy}% de acerto`}
          </div>
        </td>
        <td class="session-actions">
          <button
            class="btn ghost small"
            aria-expanded={expanded}
            aria-controls={expanded ? detailsId : undefined}
            data-delegated-click={`toggleSessionDetails('${id}')`}
          >
            Detalhes
          </button>
          <button
            class="btn ghost small"
            data-delegated-click={`editStudySession('${id}')`}
          >
            Editar
          </button>
        </td>
      </tr>
      {expanded && (
        <tr class="session-details-row" id={detailsId}>
          <td colSpan={5}>
            <dl>
              <div>
                <dt>Tipo</dt>
                <dd>
                  <SessionTypeIcon type={type} />
                  {view.type}
                </dd>
              </div>
              <div>
                <dt>Observação</dt>
                <dd>{view.notes || 'Sem observação'}</dd>
              </div>
              <div>
                <dt>Atividade do plano</dt>
                <dd>{planItemId ? 'Vinculada ao plano diário' : 'Sem vínculo'}</dd>
              </div>
            </dl>
          </td>
        </tr>
      )}
    </>
  );
}

function StudySessionEditRow({ data }: { data: StudySessionEditRowData }) {
  const { id, draft, subjectId, typeOptions, subjectOptions, topicOptions } = data;
  return (
    <tr class="row-editing" data-id={id}>
      <td colSpan={10}>
        <div class="inline-edit-form">
          <InputField
            label="Data"
            size="compact"
            type="date"
            value={String(draft.date || '')}
            data-delegated-change="updateStudySessionDraft('date',this.value)"
          />
          <InputField
            label="Duração (min)"
            size="compact"
            type="number"
            min={0}
            value={String(Math.floor((Number(draft.durationSeconds) || 0) / 60))}
            data-delegated-input="updateStudySessionDraft('durationMinutes',this.value)"
          />
          <SelectField
            label="Tipo"
            size="compact"
            value={String(draft.type || 'study')}
            options={typeOptions}
            data-delegated-change="updateStudySessionDraft('type',this.value)"
          />
          <SelectField
            label="Disciplina"
            size="compact"
            value={subjectId || ''}
            options={[{ value: '', label: 'Sem disciplina' }, ...subjectOptions]}
            data-delegated-change="updateStudySessionDraft('subjectId',this.value||null)"
          />
          <SelectField
            label="Tópico"
            size="compact"
            value={String(draft.topicId || '')}
            options={[{ value: '', label: 'Sem tópico' }, ...topicOptions]}
            data-delegated-change="updateStudySessionDraft('topicId',this.value||null)"
          />
          <InputField
            label="Questões"
            size="compact"
            type="number"
            min={0}
            value={String(Number(draft.questionsResolved) || 0)}
            data-delegated-input="updateStudySessionDraft('questionsResolved',this.value)"
          />
          <InputField
            label="Acertos"
            size="compact"
            type="number"
            min={0}
            value={String(Number(draft.correctAnswers) || 0)}
            data-delegated-input="updateStudySessionDraft('correctAnswers',this.value)"
          />
          <TextareaField
            label="Observação"
            size="compact"
            class="edit-notes-field"
            value={String(draft.notes || '')}
            data-delegated-input="updateStudySessionDraft('notes',this.value)"
          />
          <div class="inline-edit-actions">
            <button
              class="btn ghost small"
              data-delegated-click="cancelStudySessionEdit()"
            >
              Cancelar
            </button>
            <button
              class="btn small"
              data-delegated-click="saveStudySessionEdit()"
            >
              Salvar alterações
            </button>
            <button
              class="btn ghost small"
              data-delegated-click={`deleteStudySession('${id}')`}
            >
              Excluir
            </button>
          </div>
        </div>
      </td>
    </tr>
  );
}

export function StudySessionsTableRows({
  groups,
  mobile,
  pluralize,
  footerHtml,
}: {
  groups: StudySessionDayGroup[];
  mobile: boolean;
  pluralize: (n: number, one: string, many: string) => string;
  footerHtml: string;
}) {
  return (
    <>
      {groups.map(group => (
        <>
          <tr key={`day-${group.date}`} class="session-day-row">
            <td colSpan={5}>
              <button
                type="button"
                class="session-day-toggle"
                aria-expanded={group.expanded}
                data-delegated-click={`toggleSessionDay('${group.date}')`}
              >
                <span>
                  {group.dateLabel} · {group.sessionsCountLabel} · {group.durationLabel} ·{' '}
                  {group.questionsCountLabel}
                  {group.accuracyLabel}
                </span>
                <span class="session-day-chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            </td>
          </tr>
          {group.expanded &&
            group.rows.map(row =>
              row.kind === 'edit' ? (
                <StudySessionEditRow key={`edit-${row.data.id}`} data={row.data} />
              ) : (
                <StudySessionReadRow
                  key={`read-${row.data.id}`}
                  data={row.data}
                  mobile={mobile}
                  pluralize={pluralize}
                />
              )
            )}
        </>
      ))}
      {footerHtml && <tr dangerouslySetInnerHTML={{ __html: footerHtml }} />}
    </>
  );
}
