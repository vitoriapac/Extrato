import type { JSX } from 'preact';
import type { HoursHandoff } from '../../../domain/tools/hours-handoff.js';
import type {
  ExamWeightHandoff,
  QuestionGoalHandoff,
} from '../../../domain/tools/tool-handoffs.js';
import { Button } from '../../primitives/button.js';
import { InputField } from '../../primitives/input-field.js';

export interface WeeklyAvailabilitySummary {
  totalMinutes: number;
  activeDays: number;
  averageHours: number;
  state?: string;
}

export interface DayGoalItem {
  dayIndex: number;
  label: string;
  isToday: boolean;
  hours: number | string;
}

export interface WeeklyAvailabilityGridProps {
  summary: WeeklyAvailabilitySummary;
  formattedTotal: string;
  formattedAverage: string;
  formattedToday: string;
  days: DayGoalItem[];
  /** Falso enquanto as horas são só o padrão do app: o resumo não apresenta o padrão como escolha. */
  informed?: boolean;
  hoursToolDraft?: HoursHandoff | null;
  onApplyHoursDraft?: () => void;
  onDiscardHoursDraft?: () => void;
  questionGoalToolDraft?: QuestionGoalHandoff | null;
  onApplyQuestionGoalDraft?: () => void;
  onDiscardQuestionGoalDraft?: () => void;
  examWeightsToolDraft?: ExamWeightHandoff | null;
  onApplyExamWeightsDraft?: () => void;
  onDiscardExamWeightsDraft?: () => void;
}

function formatDateIsoBr(iso: string): string {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

export function WeeklyAvailabilityGrid({
  summary,
  formattedTotal,
  formattedAverage,
  formattedToday,
  days,
  informed = true,
  hoursToolDraft = null,
  onApplyHoursDraft,
  onDiscardHoursDraft,
  questionGoalToolDraft = null,
  onApplyQuestionGoalDraft,
  onDiscardQuestionGoalDraft,
  examWeightsToolDraft = null,
  onApplyExamWeightsDraft,
  onDiscardExamWeightsDraft,
}: WeeklyAvailabilityGridProps): JSX.Element {
  const shown = (value: string | number) => (informed ? value : '—');
  return (
    <>
      {hoursToolDraft && (
        <div
          data-hours-tool-draft="true"
          tabIndex={-1}
          role="region"
          aria-label="Prévia importada da calculadora de horas até a prova"
          class="mb-4 p-4 rounded-default border border-highlight-strong bg-surface-highlight flex flex-col gap-3"
        >
          <div class="flex flex-col gap-1">
            <strong class="text-sm font-semibold text-content-primary">
              Prévia da Calculadora de Horas até a Prova
            </strong>
            <p class="m-0 text-xs text-content-secondary leading-relaxed">
              Prova em <strong>{formatDateIsoBr(hoursToolDraft.examDate)}</strong> ·{' '}
              {hoursToolDraft.weeklyHours.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h/sem
              realistas ({hoursToolDraft.netHours.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h
              líquidas com margem de {hoursToolDraft.bufferPercent}%). Nada foi salvo ainda.
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            {onApplyHoursDraft && (
              <Button
                variant="cta"
                size="small"
                onClick={onApplyHoursDraft}
                className="rounded-full"
              >
                Aplicar ao meu plano
              </Button>
            )}
            {onDiscardHoursDraft && (
              <Button
                variant="ghost"
                size="small"
                onClick={onDiscardHoursDraft}
                className="rounded-full"
              >
                Descartar
              </Button>
            )}
          </div>
        </div>
      )}
      {questionGoalToolDraft && (
        <div
          data-qgoal-tool-draft="true"
          tabIndex={-1}
          role="region"
          aria-label="Prévia importada da calculadora de meta de questões"
          class="mb-4 p-4 rounded-default border border-highlight-strong bg-surface-highlight flex flex-col gap-3"
        >
          <div class="flex flex-col gap-1">
            <strong class="text-sm font-semibold text-content-primary">
              Prévia da Meta de Questões até a Prova
            </strong>
            <p class="m-0 text-xs text-content-secondary leading-relaxed">
              Sugestão de <strong>{questionGoalToolDraft.questionsPerWeek} questões/semana</strong> (~
              {questionGoalToolDraft.questionsPerStudyDay}/dia em{' '}
              {questionGoalToolDraft.studyDaysPerWeek} dias, total de{' '}
              {questionGoalToolDraft.totalQuestions.toLocaleString('pt-BR')} questões). Nada foi salvo ainda.
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            {onApplyQuestionGoalDraft && (
              <Button
                variant="cta"
                size="small"
                onClick={onApplyQuestionGoalDraft}
                className="rounded-full"
              >
                Aplicar meta semanal
              </Button>
            )}
            {onDiscardQuestionGoalDraft && (
              <Button
                variant="ghost"
                size="small"
                onClick={onDiscardQuestionGoalDraft}
                className="rounded-full"
              >
                Descartar
              </Button>
            )}
          </div>
        </div>
      )}
      {examWeightsToolDraft && (
        <div
          data-weights-tool-draft="true"
          tabIndex={-1}
          role="region"
          aria-label="Prévia importada de pesos por matéria"
          class="mb-4 p-4 rounded-default border border-highlight-strong bg-surface-highlight flex flex-col gap-3"
        >
          <div class="flex flex-col gap-1">
            <strong class="text-sm font-semibold text-content-primary">
              Prévia de Pesos — {examWeightsToolDraft.examTitle}
            </strong>
            <p class="m-0 text-xs text-content-secondary leading-relaxed">
              {examWeightsToolDraft.rows.length} bloco(s) simulado(s):{' '}
              {examWeightsToolDraft.rows
                .slice(0, 4)
                .map(r => `${r.name} (${r.questions}q × ${r.questionWeight})`)
                .join(' · ')}
              {examWeightsToolDraft.rows.length > 4 ? '…' : ''}. Nada foi alterado até confirmar.
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            {onApplyExamWeightsDraft && (
              <Button
                variant="cta"
                size="small"
                onClick={onApplyExamWeightsDraft}
                className="rounded-full"
              >
                Aplicar pesos ao meu plano
              </Button>
            )}
            {onDiscardExamWeightsDraft && (
              <Button
                variant="ghost"
                size="small"
                onClick={onDiscardExamWeightsDraft}
                className="rounded-full"
              >
                Descartar
              </Button>
            )}
          </div>
        </div>
      )}
      <div class="weekly-availability-summary">
        <div>
          <strong>{shown(formattedTotal)}</strong>
          <span>disponíveis por semana</span>
        </div>
        <div>
          <strong>{shown(summary.activeDays)}</strong>
          <span>dias com estudo</span>
        </div>
        <div>
          <strong>{shown(formattedAverage)}</strong>
          <span>média por dia ativo</span>
        </div>
        <div>
          <strong>{shown(formattedToday)}</strong>
          <span>disponíveis hoje</span>
        </div>
      </div>

      {summary.state === 'empty' && (
        <p class="availability-warning">
          Defina ao menos um dia para habilitar recomendações e planejamento.
        </p>
      )}

      <div class="weekday-goal-actions">
        <button
          type="button"
          class="btn ghost small"
          data-delegated-click="applyTodayGoalToAllDays()"
        >
          Aplicar hoje a todos
        </button>
        <button type="button" class="btn ghost small" data-delegated-click="clearWeekendGoals()">
          Limpar fim de semana
        </button>
      </div>

      <div class="weekday-goals">
        {days.map(d => (
          <label key={d.dayIndex} class={`weekday-goal ${d.isToday ? 'today' : ''}`}>
            <span>
              {d.label}
              {d.isToday ? ' · hoje' : ''}
            </span>
            <div>
              <InputField
                label={`Disponibilidade em horas de ${d.label}`}
                hideLabel
                size="compact"
                type="number"
                min="0"
                max="24"
                step="0.25"
                value={d.hours}
                data-delegated-blur={`updateMetaHoursDay(${d.dayIndex},this.value)`}
              />
              <small>h</small>
            </div>
          </label>
        ))}
      </div>
    </>
  );
}
