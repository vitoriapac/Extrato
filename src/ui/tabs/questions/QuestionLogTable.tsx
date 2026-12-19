import { formatDecimal, formatPercent } from '../../../core/format-number.js';
import type { JSX } from 'preact';
import { Icon } from '../../primitives/icon.js';
import { InputField } from '../../primitives/input-field.js';
import { SelectField } from '../../primitives/select-field.js';
import { KNOWN_BANCAS } from '../../../domain/questions/bancas.js';

export interface QuestionItem {
  id: string;
  date?: string;
  subjectId?: string | null;
  topicId?: string | null;
  resolved: number;
  correct: number;
  errorBreakdown?: Record<string, number>;
  recommendationId?: string | null;
  createdAt?: string;
  banca?: string | null;
  minutes?: number | null;
  retry?: boolean;
  blank?: number | null;
}

/** "Cebraspe · 30 min · 4 em branco · refeitas": o que o bloco informa além de disciplina e tópico. */
function questionDetails(q: QuestionItem): string {
  return [
    q.banca,
    q.minutes ? `${q.minutes} min` : null,
    Number(q.blank) > 0 ? `${q.blank} em branco` : null,
    q.retry ? 'refeitas' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export interface QuestionViewModel {
  date: string;
  subject: string;
  topic: string;
  resolved: number;
  correct: number;
  accuracy: number;
  errors: number;
}

export interface QuestionLogTableProps {
  questions: QuestionItem[];
  editingId?: string | null;
  /** Linha recém-criada: Cancelar já a descarta, então não há Excluir. */
  isNew?: boolean;
  draft?: any;
  openErrorIds: Set<string>;
  isMobile?: boolean;
  errorCategories: Record<string, { icon: string; label: string }>;
  getViewModel: (q: QuestionItem) => QuestionViewModel;
  getCategorizedErrors: (q: QuestionItem) => number;
  getSubjectColorSlot?: (subjectId?: string | null) => number;
  subjects?: Array<{ id: string; name: string }>;
  topics?: Array<{ id: string; name: string }>;
  subjectOptionsHtml?: string;
  topicOptionsHtml?: string;
  footerHtml?: string;
  /** Prova certo/errado: mostra o campo Em branco na edição. */
  showBlank?: boolean;
}

export function QuestionLogTable({
  questions,
  editingId,
  isNew = false,
  draft,
  openErrorIds,
  isMobile = false,
  errorCategories,
  getViewModel,
  getCategorizedErrors,
  getSubjectColorSlot,
  subjects,
  topics,
  subjectOptionsHtml = '',
  topicOptionsHtml = '',
  footerHtml = '',
  showBlank = false,
}: QuestionLogTableProps): JSX.Element {
  if (questions.length === 0) {
    return (
      <tr>
        <td colSpan={8}>
          <div class="empty-state border-0">
            <p class="font-medium text-content-primary m-0">
              Nenhuma sessão de questões registrada ainda.
            </p>
            <p class="text-xs text-content-secondary max-w-md mx-auto leading-relaxed mt-1 mb-1">
              Resolveu questões no QConcursos, Tec, Gran ou num livro? Use "Registrar" ou "Outras
              formas de registrar", acima, e anote quantas fez e quantas acertou. Com isso o app
              mostra onde você vai bem e o que precisa treinar.
            </p>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <>
      {questions.map(q => {
        const isEditing = editingId === q.id;

        if (isEditing && draft) {
          return (
            <tr key={q.id} class="row-editing" data-id={q.id}>
              <td colSpan={8}>
                <div class="inline-edit-form">
                  <InputField
                    label="Data"
                    size="compact"
                    type="date"
                    value={draft.date || ''}
                    data-delegated-change="updateQuestionDraft('date',this.value)"
                  />
                  {subjects ? (
                    <SelectField
                      label="Disciplina"
                      size="compact"
                      value={draft.subjectId || ''}
                      data-delegated-change="updateQuestionDraft('subjectId',this.value||null)"
                      options={[
                        { value: '', label: 'Sem disciplina' },
                        ...subjects.map(s => ({ value: s.id, label: s.name })),
                      ]}
                    />
                  ) : (
                    <SelectField
                      label="Disciplina"
                      size="compact"
                      data-delegated-change="updateQuestionDraft('subjectId',this.value||null)"
                      dangerouslySetInnerHTML={{
                        __html: `<option value="">Sem disciplina</option>${subjectOptionsHtml}`,
                      }}
                    />
                  )}
                  {topics ? (
                    <SelectField
                      label="Tópico"
                      size="compact"
                      value={draft.topicId || ''}
                      data-delegated-change="updateQuestionDraft('topicId',this.value||null)"
                      options={[
                        { value: '', label: 'Sem tópico' },
                        ...topics.map(t => ({ value: t.id, label: t.name })),
                      ]}
                    />
                  ) : (
                    <SelectField
                      label="Tópico"
                      size="compact"
                      data-delegated-change="updateQuestionDraft('topicId',this.value||null)"
                      dangerouslySetInnerHTML={{
                        __html: `<option value="">Sem tópico</option>${topicOptionsHtml}`,
                      }}
                    />
                  )}
                  <div class="stepper-field">
                    <label htmlFor="questionDraft-resolved">Resolvidas</label>
                    <div class="number-stepper">
                      <button
                        type="button"
                        class="btn ghost small"
                        aria-label="Resolvidas: menos uma"
                        data-delegated-click="stepQuestionDraft('resolved',-1)"
                      >
                        <Icon name="minus" size={16} />
                      </button>
                      <input
                        id="questionDraft-resolved"
                        type="number"
                        inputMode="numeric"
                        min="0"
                        value={Number(draft.resolved) || 0}
                        data-delegated-input="updateQuestionDraft('resolved',this.value)"
                      />
                      <button
                        type="button"
                        class="btn ghost small"
                        aria-label="Resolvidas: mais uma"
                        data-delegated-click="stepQuestionDraft('resolved',1)"
                      >
                        <Icon name="plus" size={16} />
                      </button>
                    </div>
                  </div>
                  <div class="stepper-field">
                    <label htmlFor="questionDraft-correct">Acertos</label>
                    <div class="number-stepper">
                      <button
                        type="button"
                        class="btn ghost small"
                        aria-label="Acertos: menos uma"
                        data-delegated-click="stepQuestionDraft('correct',-1)"
                      >
                        <Icon name="minus" size={16} />
                      </button>
                      <input
                        id="questionDraft-correct"
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max={Number(draft.resolved) || 0}
                        value={Number(draft.correct) || 0}
                        data-delegated-input="updateQuestionDraft('correct',this.value)"
                      />
                      <button
                        type="button"
                        class="btn ghost small"
                        aria-label="Acertos: mais uma"
                        data-delegated-click="stepQuestionDraft('correct',1)"
                      >
                        <Icon name="plus" size={16} />
                      </button>
                    </div>
                  </div>
                  {(showBlank || Number(draft.blank) > 0) && (
                    <InputField
                      id="questionDraft-blank"
                      label="Em branco"
                      size="compact"
                      title="Na prova certo/errado, deixar em branco não desconta. Em branco não conta como erro."
                      type="number"
                      inputMode="numeric"
                      min="0"
                      max={Math.max(
                        0,
                        (Number(draft.resolved) || 0) - (Number(draft.correct) || 0)
                      )}
                      value={Number(draft.blank) || 0}
                      data-delegated-input="updateQuestionDraft('blank',this.value)"
                    />
                  )}
                  <div>
                    <InputField
                      label="Banca"
                      size="compact"
                      type="text"
                      list="questionBancaOptions"
                      value={draft.banca || ''}
                      placeholder="Opcional"
                      autoComplete="off"
                      data-delegated-change="updateQuestionDraft('banca',this.value)"
                    />
                    <datalist id="questionBancaOptions">
                      {KNOWN_BANCAS.map(name => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </div>
                  <InputField
                    label="Tempo (min)"
                    size="compact"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={draft.minutes ?? ''}
                    placeholder="Opcional"
                    data-delegated-input="updateQuestionDraft('minutes',this.value)"
                  />
                  <label title="Questões que você já tinha resolvido antes: o acerto delas não mede domínio novo.">
                    <input
                      type="checkbox"
                      checked={draft.retry === true}
                      data-delegated-change="updateQuestionDraft('retry',this.checked)"
                    />{' '}
                    Já tinha feito estas questões antes
                  </label>
                  <div class="inline-edit-actions">
                    <button
                      type="button"
                      class="btn ghost small"
                      data-delegated-click="cancelQuestionEdit()"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      class="btn small"
                      data-delegated-click="saveQuestionEdit()"
                    >
                      {isNew ? 'Registrar' : 'Salvar alterações'}
                    </button>
                    {!isNew && (
                      <button
                        type="button"
                        class="btn ghost small"
                        data-delegated-click={`deleteQuestaoRow('${q.id}')`}
                      >
                        Excluir
                      </button>
                    )}
                  </div>
                </div>
              </td>
            </tr>
          );
        }

        const vm = getViewModel(q);
        const categorized = getCategorizedErrors(q);
        const expanded = openErrorIds.has(q.id);

        const errorToggle = (
          <button
            type="button"
            class="error-toggle-btn"
            aria-expanded={expanded}
            aria-label={`${categorized} de ${vm.errors} erros categorizados: ${vm.subject}, ${vm.topic}, ${vm.date}`}
            data-delegated-click={`toggleQuestionErrors('${q.id}')`}
          >
            {categorized}/{vm.errors} erros com motivo
          </button>
        );

        const colorSlot = getSubjectColorSlot ? getSubjectColorSlot(q.subjectId) : null;
        const details = questionDetails(q);

        return (
          <>
            {isMobile ? (
              <tr key={q.id} class="mobile-history-row" data-id={q.id}>
                <td colSpan={8}>
                  <article class="mobile-history-card">
                    <div class="mobile-card-head">
                      <div>
                        <div class="mobile-card-date">{vm.date}</div>
                        <div class="mobile-card-title flex items-center gap-2">
                          {colorSlot && (
                            <span
                              class={`w-2 h-2 rounded-full inline-block flex-shrink-0 subject-bg-${colorSlot}`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{vm.subject}</span>
                        </div>
                        <div class="mobile-card-subtitle">{vm.topic}</div>
                        {details && <div class="mobile-card-subtitle">{details}</div>}
                      </div>
                      <div class="flex items-center gap-1">
                        {vm.errors > 0 && q.subjectId && (
                          <button
                            type="button"
                            class="btn ghost small"
                            data-delegated-click={`createFlashcardFromQuestion('${q.id}')`}
                            aria-label={`Criar card de erro: ${vm.subject}, ${vm.topic}, ${vm.date}`}
                          >
                            + Card
                          </button>
                        )}
                        <button
                          type="button"
                          class="btn ghost small"
                          data-delegated-click={`editQuestion('${q.id}')`}
                          aria-label={`Editar registro: ${vm.subject}, ${vm.topic}, ${vm.date}`}
                        >
                          Editar
                        </button>
                      </div>
                    </div>
                    <div class="mobile-card-metrics font-mono tabular-nums">
                      <span>{formatDecimal(vm.resolved)} questões</span>
                      <span>{vm.correct} acertos</span>
                      <strong>{formatPercent(vm.accuracy)}</strong>
                      {errorToggle}
                    </div>
                  </article>
                </td>
              </tr>
            ) : (
              <tr key={q.id} class="history-read-row history-desktop-row" data-id={q.id}>
                <td>{vm.date}</td>
                <td>
                  <div class="row-primary flex items-center gap-2">
                    {colorSlot && (
                      <span
                        class={`w-2 h-2 rounded-full inline-block flex-shrink-0 subject-bg-${colorSlot}`}
                        aria-hidden="true"
                      />
                    )}
                    <span>{vm.subject}</span>
                  </div>
                </td>
                <td>
                  <div class="row-secondary">{vm.topic}</div>
                  {details && <div class="row-secondary">{details}</div>}
                </td>
                <td class="number-cell">{vm.resolved}</td>
                <td class="number-cell">{vm.correct}</td>
                <td class="number-cell">{formatPercent(vm.accuracy)}</td>
                <td>{errorToggle}</td>
                <td>
                  <div class="row-actions">
                    {vm.errors > 0 && q.subjectId && (
                      <button
                        type="button"
                        class="btn ghost small"
                        data-delegated-click={`createFlashcardFromQuestion('${q.id}')`}
                        aria-label={`Criar card de erro: ${vm.subject}, ${vm.topic}, ${vm.date}`}
                      >
                        + Card
                      </button>
                    )}
                    <button
                      type="button"
                      class="btn ghost small"
                      data-delegated-click={`editQuestion('${q.id}')`}
                      aria-label={`Editar registro: ${vm.subject}, ${vm.topic}, ${vm.date}`}
                    >
                      Editar
                    </button>
                  </div>
                </td>
              </tr>
            )}

            {expanded && (
              <tr key={`${q.id}-errors`} class="error-breakdown-row">
                <td colSpan={8}>
                  <div class="error-breakdown-box">
                    <div class="error-breakdown-head">
                      <strong>Categorização opcional dos erros</strong>
                      <span>
                        {categorized} de {vm.errors} erros categorizados
                      </span>
                    </div>
                    <div class="error-breakdown-grid">
                      {Object.entries(errorCategories).map(([key, meta]) => (
                        <label key={key} class="error-breakdown-field" data-error-key={key}>
                          <span>
                            <Icon name={meta.icon as any} size={14} /> {meta.label}
                          </span>
                          <InputField
                            label={meta.label}
                            hideLabel
                            size="compact"
                            type="number"
                            min="0"
                            max={vm.errors}
                            value={q.errorBreakdown?.[key] || 0}
                            data-delegated-blur={`updateQuestionError('${q.id}','${key}',this.value)`}
                          />
                        </label>
                      ))}
                    </div>
                    <small>
                      As categorias não alteram o acerto; servem para diagnosticar a origem dos
                      erros.
                    </small>
                  </div>
                </td>
              </tr>
            )}
          </>
        );
      })}

      {footerHtml && <tr dangerouslySetInnerHTML={{ __html: footerHtml }} />}
    </>
  );
}
