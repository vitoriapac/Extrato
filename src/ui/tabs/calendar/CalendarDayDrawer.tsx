import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type {
  DailyCalendarLoad,
  UnifiedCalendarItem,
} from '../../../domain/calendar/calendar-projection.js';
import { formatPlanMinutes } from '../../../core/format-duration.js';
import { CALENDAR_ACTIVITY_LABELS } from '../../../state/schema.js';
import type { StudyDaySummary } from '../../../domain/calendar/study-day-summary.js';
import { Button } from '../../primitives/button.js';
import { DropdownMenu, type DropdownMenuItem } from '../../primitives/dropdown-menu.js';
import { Icon } from '../../primitives/icon.js';
import { InputField } from '../../primitives/input-field.js';

export interface CalendarDayDrawerProps {
  date: string | null;
  formattedDate: string;
  items: UnifiedCalendarItem[];
  load: DailyCalendarLoad;
  availableMinutes?: number;
  /** Resumo do dia; `undefined` com `showStudied` significa "nada registrado". */
  studied?: StudyDaySummary;
  /** Falso em dia futuro: a seção Estudado não aparece. */
  showStudied?: boolean;
  subjectNames?: Record<string, string>;
  onAddForDate: (date: string) => void;
  onEditItem: (id: string) => void;
  onCompleteItem: (item: UnifiedCalendarItem) => void;
  onRescheduleItem: (id: string, newDate: string) => void;
  onStartTimer?: (item: UnifiedCalendarItem) => void;
  onRegisterSimulationResult?: (item: UnifiedCalendarItem) => void;
  onClose: () => void;
}

function kindLabel(kind: UnifiedCalendarItem['kind']): string {
  if (kind === 'review') return 'Revisão espaçada';
  return CALENDAR_ACTIVITY_LABELS[kind] || 'Tarefa';
}

function studyParts(s: { minutes: number; questions: number; correct: number }): string {
  const q = s.questions
    ? `${s.questions} ${s.questions === 1 ? 'questão' : 'questões'}, ${Math.round((s.correct / s.questions) * 100)}%`
    : '';
  return [s.minutes ? formatPlanMinutes(s.minutes) : '', q].filter(Boolean).join(' · ');
}

function formatLoadMinutes(minutes: number): string {
  if (minutes <= 0) return '0 min estimados';
  return `${formatPlanMinutes(minutes)} estimados`;
}

export function CalendarDayDrawer({
  date,
  formattedDate,
  items,
  load,
  availableMinutes = 0,
  studied,
  showStudied = false,
  subjectNames = {},
  onAddForDate,
  onEditItem,
  onCompleteItem,
  onRescheduleItem,
  onStartTimer,
  onRegisterSimulationResult,
  onClose,
}: CalendarDayDrawerProps): JSX.Element | null {
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');

  if (!date) return null;
  const isOverloaded = availableMinutes > 0 && load.totalMinutes > availableMinutes;
  const allActionableDone =
    items.length > 0 && items.every(item => item.status === 'Concluído' || item.isEvent);

  return (
    <section
      class="mt-4 rounded-lg border border-border-default bg-surface-card p-4 space-y-3"
      aria-label={`Compromissos de ${formattedDate}`}
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4
            id="calendarDayDrawerHeading"
            tabIndex={-1}
            class="font-serif text-base font-semibold text-content-primary m-0 focus:outline-none"
          >
            {formattedDate}
          </h4>
          <p class="text-xs font-mono tabular-nums text-content-secondary m-0">
            {items.length} {items.length === 1 ? 'atividade' : 'atividades'} ·{' '}
            {formatLoadMinutes(load.totalMinutes)}
            {availableMinutes > 0 ? ` · Disponível: ${formatPlanMinutes(availableMinutes)}` : ''}
          </p>
        </div>
        <div class="flex items-center gap-2">
          <Button
            type="button"
            size="small"
            className="inline-flex items-center gap-1"
            onClick={() => onAddForDate(date)}
          >
            <Icon name="plus" size={14} />
            <span>Adicionar neste dia</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="small"
            aria-label="Fechar detalhes do dia"
            onClick={onClose}
          >
            <Icon name="x" size={14} />
          </Button>
        </div>
      </div>

      {allActionableDone && (
        <div role="status" class="status-badge status-badge--success block px-3 py-2 text-xs">
          Dia em dia — todas as atividades acionáveis desta data foram concluídas.
        </div>
      )}

      {isOverloaded && (
        <div role="status" class="status-badge status-badge--warning block px-3 py-2 text-xs">
          Carga estimada acima da sua disponibilidade declarada para este dia da semana. Considere
          reagendar alguma atividade.
        </div>
      )}

      {load.conflicts.length > 0 && (
        <div role="status" class="status-badge status-badge--warning block px-3 py-2 text-xs">
          Conflito de horário detectado entre <strong>{load.conflicts[0].first.title}</strong> e{' '}
          <strong>{load.conflicts[0].second.title}</strong>.
        </div>
      )}

      {showStudied && (
        <div class="cal-studied-section space-y-1 border-t border-border-subtle pt-2">
          <h5 class="m-0 text-xs font-semibold uppercase tracking-wide text-content-secondary">
            Estudado
          </h5>
          {studied && (studied.minutes || studied.questions || studied.simulations.length) ? (
            <ul class="m-0 p-0 list-none text-sm text-content-primary space-y-0.5">
              {(studied.minutes > 0 || studied.questions > 0) && (
                <li class="font-medium">{studyParts(studied)}</li>
              )}
              {studied.subjects
                .filter(sub => sub.minutes > 0 || sub.questions > 0)
                .map(sub => (
                  <li key={sub.subjectId} class="text-content-secondary">
                    {subjectNames[sub.subjectId] || 'Sem matéria'} · {studyParts(sub)}
                  </li>
                ))}
              {studied.simulations.map(sim => (
                <li key={sim.id} class="text-content-secondary">
                  Simulado{sim.scorePct != null ? ` · ${sim.scorePct}%` : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p class="m-0 text-xs text-content-secondary">Nada registrado neste dia</p>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <p class="text-xs text-content-secondary py-2 m-0">
          Nenhum compromisso programado para esta data.
        </p>
      ) : (
        <ul class="divide-y divide-border-subtle border-t border-border-subtle m-0 p-0 list-none">
          {items.map(item => {
            const isCompleted = item.status === 'Concluído';
            const canEdit = item.origem === 'Calendário';
            return (
              <li key={item.key} class="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="inline-flex items-center rounded border border-border-default bg-surface-subtle px-2 py-0.5 text-xs font-medium text-content-secondary">
                      {kindLabel(item.kind)}
                    </span>
                    {item.startTime && (
                      <span class="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-content-secondary">
                        <Icon name="clock" size={12} />
                        {item.startTime}
                        {item.endTime ? `–${item.endTime}` : ''}
                      </span>
                    )}
                    <strong
                      class={`text-sm font-medium ${isCompleted ? 'line-through text-content-secondary' : 'text-content-primary'}`}
                    >
                      {item.title}
                    </strong>
                  </div>
                  {(item.subject ||
                    item.location ||
                    (item.kind === 'essay' && (item.essayTheme || item.essayScore != null))) && (
                    <div class="text-xs text-content-secondary">
                      {[
                        item.subject,
                        item.location,
                        item.kind === 'essay' && item.essayTheme ? `Tema: ${item.essayTheme}` : '',
                        item.kind === 'essay' && item.essayScore != null
                          ? `Nota: ${item.essayScore}${item.essayMaxScore ? `/${item.essayMaxScore}` : ''}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                  {!isCompleted && !item.isEvent && !item.isRecurringInstance && (
                    <Button
                      type="button"
                      size="small"
                      variant="tonal"
                      className="inline-flex items-center gap-1"
                      onClick={() => onCompleteItem(item)}
                    >
                      <Icon name="check" size={13} />
                      <span>Concluir</span>
                    </Button>
                  )}
                  {canEdit && !item.isRecurringInstance && reschedulingId !== item.id && (
                    <Button
                      type="button"
                      size="small"
                      variant="ghost"
                      onClick={() => onEditItem(item.id)}
                    >
                      Editar
                    </Button>
                  )}
                  {reschedulingId !== item.id &&
                    (() => {
                      const moreItems: DropdownMenuItem[] = [];
                      if (
                        !isCompleted &&
                        !item.isEvent &&
                        item.kind !== 'mock_exam' &&
                        onStartTimer
                      ) {
                        moreItems.push({
                          id: 'timer',
                          label: 'Iniciar cronômetro',
                          icon: 'clock',
                          onSelect: () => onStartTimer(item),
                        });
                      }
                      if (
                        item.kind === 'mock_exam' &&
                        item.origem === 'Calendário' &&
                        !item.linkedSimulationId &&
                        onRegisterSimulationResult
                      ) {
                        moreItems.push({
                          id: 'register-simulation',
                          label: 'Registrar resultado',
                          onSelect: () => onRegisterSimulationResult(item),
                        });
                      }
                      if (canEdit && !item.isRecurringInstance) {
                        moreItems.push({
                          id: 'reschedule',
                          label: 'Reagendar data',
                          onSelect: () => {
                            setReschedulingId(item.id);
                            setRescheduleDate(item.date);
                          },
                        });
                      }
                      if (moreItems.length === 0) return null;
                      return (
                        <DropdownMenu
                          items={moreItems}
                          triggerLabel="Mais"
                          triggerIcon="more-horizontal"
                          triggerAriaLabel={`Mais ações para ${item.title}`}
                          menuAriaLabel={`Ações adicionais para ${item.title}`}
                        />
                      );
                    })()}
                  {canEdit && !item.isRecurringInstance && reschedulingId === item.id && (
                    <div class="inline-flex flex-wrap items-center gap-1.5">
                      <InputField
                        id={`reschedule-${item.id}`}
                        label={`Nova data de ${item.title}`}
                        hideLabel
                        size="compact"
                        inputClassName="font-mono tabular-nums"
                        type="date"
                        value={rescheduleDate}
                        onChange={e =>
                          setRescheduleDate((e.currentTarget as HTMLInputElement).value)
                        }
                      />
                      <Button
                        type="button"
                        size="small"
                        disabled={!rescheduleDate || rescheduleDate === item.date}
                        onClick={() => {
                          if (rescheduleDate && rescheduleDate !== item.date) {
                            onRescheduleItem(item.id, rescheduleDate);
                          }
                          setReschedulingId(null);
                        }}
                      >
                        Mover
                      </Button>
                      <Button
                        type="button"
                        size="small"
                        variant="ghost"
                        onClick={() => setReschedulingId(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
