import type { JSX } from 'preact';
import { ESSAY_CRITERIA } from '../../../domain/calendar/calendar-projection.js';
import { useEffect, useState } from 'preact/hooks';
import type {
  CalendarActivityKind,
  CalendarRecurrenceRule,
  EssayKind,
  EssayScoringMode,
} from '../../../core/types.js';
import {
  CALENDAR_ACTIVITY_KINDS,
  CALENDAR_ACTIVITY_LABELS,
  CALENDAR_RECURRENCE_OPTIONS,
  ESSAY_KIND_OPTIONS,
  ESSAY_SCORING_MODE_OPTIONS,
  ESSAY_STATUS_OPTIONS,
  STATUS_OPTIONS,
} from '../../../state/schema.js';
import { calculateCebraspeEssayScore } from '../../../domain/exams/essay-scoring.js';
import { Dialog } from '../../primitives/dialog.js';
import { Button } from '../../primitives/button.js';
import { Collapsible } from '../../primitives/collapsible.js';
import { Icon } from '../../primitives/icon.js';
import { InputField, TextareaField } from '../../primitives/input-field.js';
import { SelectField } from '../../primitives/select-field.js';
import { formatPlanMinutes } from '../../../core/format-duration.js';
import type { DraftOverloadPreview } from '../../../domain/calendar/calendar-projection.js';

export interface CalendarActivityDraft {
  id?: string | null;
  title: string;
  kind: CalendarActivityKind;
  date: string;
  status: string;
  startTime: string;
  endTime: string;
  estimatedMinutes: string;
  recurrence: CalendarRecurrenceRule;
  subjectId: string;
  topicId?: string;
  location: string;
  externalUrl: string;
  description: string;
  essayTheme: string;
  essayKind?: EssayKind;
  essayScoringMode?: EssayScoringMode;
  essayLinesWritten?: string;
  essayGrammarErrors?: string;
  essayErrorWeight?: string;
  essayScore: string;
  essayMaxScore: string;
  essayStatus: 'draft' | 'written' | 'graded';
  essayContent: string;
  essayStructure: string;
  essayLanguage: string;
}

export interface CalendarActivityModalProps {
  open: boolean;
  isNew: boolean;
  initialDraft: CalendarActivityDraft | null;
  subjects: Array<{ id: string; name: string; topics?: Array<{ id: string; name: string }> }>;
  getDayLoadPreview?: (draft: CalendarActivityDraft) => DraftOverloadPreview;
  onSave: (draft: CalendarActivityDraft) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}

const EMPTY_DRAFT: CalendarActivityDraft = {
  id: null,
  title: '',
  kind: 'task',
  date: '',
  status: 'Não iniciado',
  startTime: '',
  endTime: '',
  estimatedMinutes: '',
  recurrence: 'none',
  subjectId: '',
  topicId: '',
  location: '',
  externalUrl: '',
  description: '',
  essayTheme: '',
  essayKind: 'redacao',
  essayScoringMode: 'padrao',
  essayLinesWritten: '',
  essayGrammarErrors: '',
  essayErrorWeight: '2',
  essayScore: '',
  essayMaxScore: '',
  essayStatus: 'draft',
  essayContent: '',
  essayStructure: '',
  essayLanguage: '',
};

const LABEL_CLASS = 'block text-xs font-medium text-content-secondary mb-1';

export function CalendarActivityModal({
  open,
  isNew,
  initialDraft,
  subjects,
  getDayLoadPreview,
  onSave,
  onDelete,
  onClose,
}: CalendarActivityModalProps): JSX.Element {
  const [draft, setDraft] = useState<CalendarActivityDraft>(initialDraft || EMPTY_DRAFT);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'title' | 'date' | 'endTime' | null>(null);

  useEffect(() => {
    const next = initialDraft || EMPTY_DRAFT;
    setDraft(next);
    setError(null);
    setErrorField(null);
    const hasAdvancedData = Boolean(
      next.startTime ||
      next.endTime ||
      next.estimatedMinutes ||
      (next.recurrence && next.recurrence !== 'none') ||
      next.subjectId ||
      next.location ||
      next.externalUrl ||
      next.description ||
      (!isNew && next.status && next.status !== 'Não iniciado')
    );
    setShowAdvanced(hasAdvancedData);
  }, [initialDraft, open, isNew]);

  const updateField = <K extends keyof CalendarActivityDraft>(
    key: K,
    value: CalendarActivityDraft[K]
  ) => {
    setDraft(prev => ({ ...prev, [key]: value }));
    if (error) {
      setError(null);
      setErrorField(null);
    }
  };

  const focusField = (id: string) => {
    if (typeof document !== 'undefined') {
      document.getElementById(id)?.focus();
    }
  };

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    if (!draft.title.trim()) {
      setError('Informe um título para a atividade.');
      setErrorField('title');
      focusField('calActivityTitle');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
      setError('Informe uma data válida.');
      setErrorField('date');
      focusField('calActivityDate');
      return;
    }
    if (draft.startTime && draft.endTime && draft.endTime <= draft.startTime) {
      setError('O horário de término deve ser posterior ao horário de início.');
      setErrorField('endTime');
      setShowAdvanced(true);
      setTimeout(() => focusField('calActivityEnd'), 0);
      return;
    }
    onSave({
      ...draft,
      title: draft.title.trim(),
    });
  };

  const titlePlaceholder: Record<CalendarActivityKind, string> = {
    task: 'Ex: Resolver 30 questões de Direito Administrativo',
    mock_exam: 'Ex: Simulado Completo #3',
    essay: 'Ex: Redação sobre tecnologia e trabalho',
    event: 'Ex: Dia da prova / Prazo de inscrição',
    manual_review: 'Ex: Revisar Controle de Constitucionalidade',
  };

  const overloadPreview = getDayLoadPreview ? getDayLoadPreview(draft) : null;

  return (
    <Dialog
      id="calendarActivityModal"
      open={open}
      onClose={onClose}
      title={isNew ? 'Nova atividade na Agenda' : 'Editar atividade'}
      description="Cadastre tarefas de estudo, simulados, redações, revisões ou eventos com data."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} class="space-y-4">
        {error && (
          <div
            role="alert"
            class="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            {error}
          </div>
        )}
        {overloadPreview?.isOverloaded && (
          <div
            role="status"
            class="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-content-primary flex items-start gap-2"
          >
            <Icon name="alert-triangle" size={14} class="text-warning shrink-0 mt-0.5" />
            <span>
              Você reservou <strong>{formatPlanMinutes(overloadPreview.projectedMinutes)}</strong>{' '}
              para atividades neste dia, mas sua disponibilidade configurada é de{' '}
              <strong>{formatPlanMinutes(overloadPreview.availableMinutes)}</strong>. Você pode
              ajustar a duração, escolher outra data ou salvar mesmo assim.
            </span>
          </div>
        )}

        <div class="space-y-3">
          <InputField
            id="calActivityTitle"
            label="Título"
            fullWidth
            type="text"
            required
            aria-invalid={errorField === 'title'}
            placeholder={titlePlaceholder[draft.kind] || titlePlaceholder.task}
            value={draft.title}
            onInput={e => updateField('title', (e.currentTarget as HTMLInputElement).value)}
          />

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              id="calActivityKind"
              label="Tipo"
              value={draft.kind}
              onChange={e =>
                updateField(
                  'kind',
                  (e.currentTarget as HTMLSelectElement).value as CalendarActivityKind
                )
              }
              options={CALENDAR_ACTIVITY_KINDS.map(kind => ({
                value: kind,
                label: CALENDAR_ACTIVITY_LABELS[kind],
              }))}
            />

            <InputField
              id="calActivityDate"
              label="Data"
              fullWidth
              inputClassName="font-mono tabular-nums"
              type="date"
              required
              aria-invalid={errorField === 'date'}
              value={draft.date}
              onChange={e => updateField('date', (e.currentTarget as HTMLInputElement).value)}
            />
          </div>
        </div>

        {draft.kind === 'essay' && (
          <div class="rounded-lg border border-border bg-surface-elevated p-3 space-y-3">
            <div class="text-xs font-semibold uppercase tracking-[0.08em] text-content-secondary">
              Dados da redação / discursiva
            </div>
            <SelectField
              id="calEssayKind"
              label="Modalidade"
              value={draft.essayKind || 'redacao'}
              onChange={e =>
                updateField('essayKind', (e.currentTarget as HTMLSelectElement).value as EssayKind)
              }
              options={ESSAY_KIND_OPTIONS}
            />
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SelectField
                id="calEssaySubject"
                label="Disciplina (opcional)"
                value={draft.subjectId}
                onChange={e => {
                  const nextSub = (e.currentTarget as HTMLSelectElement).value;
                  setDraft(prev => ({ ...prev, subjectId: nextSub, topicId: '' }));
                }}
                options={[
                  { value: '', label: 'Sem disciplina específica' },
                  ...subjects.map(sub => ({ value: sub.id, label: sub.name })),
                ]}
              />
              <SelectField
                id="calEssayTopic"
                label="Tópico (opcional)"
                value={draft.topicId || ''}
                onChange={e => updateField('topicId', (e.currentTarget as HTMLSelectElement).value)}
                options={[
                  { value: '', label: 'Sem tópico específico' },
                  ...(subjects.find(s => s.id === draft.subjectId)?.topics || []).map(top => ({
                    value: top.id,
                    label: top.name,
                  })),
                ]}
              />
            </div>
            <InputField
              id="calEssayTheme"
              label="Tema / Questão"
              fullWidth
              type="text"
              placeholder="Ex: Desafios da segurança pública digital no Brasil"
              value={draft.essayTheme || ''}
              onInput={e => updateField('essayTheme', (e.currentTarget as HTMLInputElement).value)}
            />
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <SelectField
                id="calEssayStatus"
                label="Etapa"
                value={draft.essayStatus || 'draft'}
                onChange={e =>
                  updateField(
                    'essayStatus',
                    (e.currentTarget as HTMLSelectElement).value as 'draft' | 'written' | 'graded'
                  )
                }
                options={ESSAY_STATUS_OPTIONS}
              />
              <InputField
                id="calEssayScore"
                label={
                  draft.essayScoringMode === 'cebraspe_linhas'
                    ? 'Nota de conteúdo (NC)'
                    : 'Nota obtida'
                }
                fullWidth
                inputClassName="font-mono tabular-nums"
                type="number"
                min={0}
                step="0.1"
                placeholder="Ex: 18"
                value={draft.essayScore || ''}
                onInput={e =>
                  updateField('essayScore', (e.currentTarget as HTMLInputElement).value)
                }
              />
              <InputField
                id="calEssayMaxScore"
                label="Nota máxima"
                fullWidth
                inputClassName="font-mono tabular-nums"
                type="number"
                min={1}
                step="1"
                placeholder="Ex: 20"
                value={draft.essayMaxScore || ''}
                onInput={e =>
                  updateField('essayMaxScore', (e.currentTarget as HTMLInputElement).value)
                }
              />
            </div>
            <Collapsible
              className="rounded border border-border bg-surface p-2.5"
              density="compact"
              keepMounted
              defaultOpen={
                draft.essayScoringMode === 'cebraspe_linhas' ||
                Boolean(draft.essayContent || draft.essayStructure || draft.essayLanguage)
              }
              title="Correção detalhada e critérios (opcional)"
            >
              <div class="pt-1 space-y-3">
                <SelectField
                  id="calEssayScoringMode"
                  label="Critério gramatical"
                  value={draft.essayScoringMode || 'padrao'}
                  onChange={e =>
                    updateField(
                      'essayScoringMode',
                      (e.currentTarget as HTMLSelectElement).value as EssayScoringMode
                    )
                  }
                  options={ESSAY_SCORING_MODE_OPTIONS}
                />
                {draft.essayScoringMode === 'cebraspe_linhas' && (
                  <div class="rounded border border-border-subtle bg-surface-subtle p-2.5 space-y-2">
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <InputField
                        id="calEssayLinesWritten"
                        label="Linhas escritas (TL)"
                        fullWidth
                        inputClassName="font-mono tabular-nums"
                        type="number"
                        min={1}
                        max={120}
                        step="1"
                        placeholder="Ex: 30"
                        value={draft.essayLinesWritten || ''}
                        onInput={e =>
                          updateField(
                            'essayLinesWritten',
                            (e.currentTarget as HTMLInputElement).value
                          )
                        }
                      />
                      <InputField
                        id="calEssayGrammarErrors"
                        label="Erros gramaticais (NE)"
                        fullWidth
                        inputClassName="font-mono tabular-nums"
                        type="number"
                        min={0}
                        step="1"
                        placeholder="Ex: 6"
                        value={draft.essayGrammarErrors || ''}
                        onInput={e =>
                          updateField(
                            'essayGrammarErrors',
                            (e.currentTarget as HTMLInputElement).value
                          )
                        }
                      />
                      <InputField
                        id="calEssayErrorWeight"
                        label="Peso do erro (w)"
                        fullWidth
                        inputClassName="font-mono tabular-nums"
                        type="number"
                        min={0.5}
                        step="0.5"
                        placeholder="2"
                        value={draft.essayErrorWeight || ''}
                        onInput={e =>
                          updateField(
                            'essayErrorWeight',
                            (e.currentTarget as HTMLInputElement).value
                          )
                        }
                      />
                    </div>
                    {Number(draft.essayLinesWritten) > 0 && draft.essayScore !== '' && (
                      <p
                        class="text-xs text-content-primary m-0"
                        role="status"
                        data-testid="cebraspe-essay-preview"
                      >
                        {(() => {
                          const calc = calculateCebraspeEssayScore({
                            contentScore: Number(draft.essayScore) || 0,
                            maxScore: Number(draft.essayMaxScore) || 20,
                            linesWritten: Number(draft.essayLinesWritten),
                            grammarErrors: Number(draft.essayGrammarErrors) || 0,
                            errorWeight: Number(draft.essayErrorWeight) || 2,
                          });
                          return `Desconto gramatical: −${calc.deduction} (${calc.errorsPerLine} erros/linha) · Nota líquida final: ${calc.netScore}/${calc.maxScore} (${calc.netPercent}%)`;
                        })()}
                      </p>
                    )}
                  </div>
                )}
                <fieldset class="grid grid-cols-1 sm:grid-cols-3 gap-3 border-0 p-0 m-0 min-w-0">
                  <legend class={`${LABEL_CLASS} col-span-full`}>
                    Nota por critério (%), opcional: mostra onde a discursiva perde ponto
                  </legend>
                  {ESSAY_CRITERIA.map(({ key, label }) => {
                    const field = (
                      {
                        content: 'essayContent',
                        structure: 'essayStructure',
                        language: 'essayLanguage',
                      } as const
                    )[key];
                    return (
                      <InputField
                        key={key}
                        id={`calEssay-${key}`}
                        label={label}
                        fullWidth
                        inputClassName="font-mono tabular-nums"
                        type="number"
                        min={0}
                        max={100}
                        step="1"
                        value={draft[field] || ''}
                        onInput={e =>
                          updateField(field, (e.currentTarget as HTMLInputElement).value)
                        }
                      />
                    );
                  })}
                </fieldset>
              </div>
            </Collapsible>
          </div>
        )}

        <div class="border-t border-border pt-3">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 bg-transparent border-0 px-1 py-1.5 rounded cursor-pointer text-xs font-medium text-content-secondary hover:text-content-primary hover:underline focus-visible:outline-2 focus-visible:outline-accent"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced(prev => !prev)}
          >
            <Icon name={showAdvanced ? 'chevron-up' : 'chevron-down'} size={14} />
            <span>
              {showAdvanced
                ? 'Ocultar detalhes opcionais'
                : 'Mais detalhes (horário, duração, disciplina, local)'}
            </span>
          </button>

          {showAdvanced && (
            <div class="mt-3 space-y-3">
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <InputField
                  id="calActivityStart"
                  label="Início"
                  fullWidth
                  inputClassName="font-mono tabular-nums"
                  type="time"
                  value={draft.startTime}
                  onChange={e =>
                    updateField('startTime', (e.currentTarget as HTMLInputElement).value)
                  }
                />
                <InputField
                  id="calActivityEnd"
                  label="Término"
                  fullWidth
                  inputClassName="font-mono tabular-nums"
                  type="time"
                  aria-invalid={errorField === 'endTime'}
                  value={draft.endTime}
                  onChange={e =>
                    updateField('endTime', (e.currentTarget as HTMLInputElement).value)
                  }
                />
                <InputField
                  id="calActivityMinutes"
                  label="Duração (min)"
                  fullWidth
                  inputClassName="font-mono tabular-nums"
                  type="number"
                  min="0"
                  step="5"
                  placeholder="Ex: 60"
                  value={draft.estimatedMinutes}
                  onInput={e =>
                    updateField('estimatedMinutes', (e.currentTarget as HTMLInputElement).value)
                  }
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {draft.kind !== 'essay' && (
                  <SelectField
                    id="calActivitySubject"
                    label="Disciplina"
                    value={draft.subjectId}
                    onChange={e =>
                      updateField('subjectId', (e.currentTarget as HTMLSelectElement).value)
                    }
                    options={[
                      { value: '', label: 'Sem disciplina específica' },
                      ...subjects.map(sub => ({ value: sub.id, label: sub.name })),
                    ]}
                  />
                )}

                <SelectField
                  id="calActivityStatus"
                  label="Status"
                  value={draft.status}
                  onChange={e =>
                    updateField('status', (e.currentTarget as HTMLSelectElement).value)
                  }
                  options={[
                    ...STATUS_OPTIONS.map(st => ({ value: st, label: st })),
                    { value: 'Cancelado', label: 'Cancelado' },
                  ]}
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <InputField
                  id="calActivityLocation"
                  label="Local"
                  fullWidth
                  type="text"
                  placeholder="Ex: Escola Municipal, Sala 12"
                  value={draft.location}
                  onInput={e =>
                    updateField('location', (e.currentTarget as HTMLInputElement).value)
                  }
                />
                <InputField
                  id="calActivityUrl"
                  label={
                    draft.kind === 'essay' ? 'Link da proposta / material' : 'Link de referência'
                  }
                  fullWidth
                  type="url"
                  placeholder="https://..."
                  value={draft.externalUrl}
                  onInput={e =>
                    updateField('externalUrl', (e.currentTarget as HTMLInputElement).value)
                  }
                />
              </div>

              <SelectField
                id="calActivityRecurrence"
                label="Recorrência"
                value={draft.recurrence || 'none'}
                onChange={e =>
                  updateField(
                    'recurrence',
                    (e.currentTarget as HTMLSelectElement).value as CalendarRecurrenceRule
                  )
                }
                options={CALENDAR_RECURRENCE_OPTIONS}
              />

              <TextareaField
                id="calActivityDesc"
                label="Observações"
                fullWidth
                rows={2}
                placeholder="Tema, banca, documentos necessários ou detalhes..."
                value={draft.description}
                onInput={e =>
                  updateField('description', (e.currentTarget as HTMLTextAreaElement).value)
                }
              />
            </div>
          )}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-border-default pt-3">
          <div>
            {!isNew && draft.id && onDelete && (
              <Button
                type="button"
                variant="danger"
                size="small"
                className="inline-flex items-center gap-1"
                onClick={() => onDelete(draft.id!)}
              >
                <Icon name="trash" size={14} />
                <span>Excluir</span>
              </Button>
            )}
          </div>
          <div class="flex items-center gap-2">
            <Button type="button" variant="ghost" size="small" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="small"
              className="inline-flex items-center gap-1.5"
            >
              <Icon name="check" size={14} />
              <span>{isNew ? 'Adicionar atividade' : 'Salvar alterações'}</span>
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
