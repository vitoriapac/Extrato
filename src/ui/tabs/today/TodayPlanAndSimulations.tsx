import type { JSX } from 'preact';
import { Button } from '../../primitives/button.js';

export interface UpcomingPlanActivity {
  /** "amanhã", "na segunda-feira", "no sábado"... */
  dayLabel: string;
  minutes: number;
  label: string;
}

export interface TodayPlanEmptyStateProps {
  kind: 'no-content' | 'no-today-items' | 'no-plan' | 'upcoming';
  hasSubjects?: boolean;
  /** Com kind 'upcoming': hoje tem 0 h na rotina (folga) ou só ficou fora da distribuição. */
  isRestDay?: boolean;
  upcoming?: UpcomingPlanActivity | null;
  onStartUpcoming?: () => void;
}

export function TodayPlanEmptyState({
  kind,
  hasSubjects = false,
  isRestDay = false,
  upcoming = null,
  onStartUpcoming,
}: TodayPlanEmptyStateProps): JSX.Element {
  if (kind === 'upcoming' && upcoming) {
    return (
      <>
        <div class="upcoming-empty">
          {isRestDay ? 'Hoje é folga na sua rotina.' : 'Hoje ficou sem atividades no seu plano.'}{' '}
          A próxima é {upcoming.dayLabel}: {upcoming.label} ({upcoming.minutes} min).
        </div>
        {onStartUpcoming ? (
          <button class="btn tonal small" type="button" onClick={onStartUpcoming}>
            {isRestDay ? 'Estudar hoje mesmo assim' : 'Estudar essa atividade agora'}
          </button>
        ) : null}
      </>
    );
  }

  if (kind === 'no-content') {
    return (
      <>
        <div class="upcoming-empty">
          Ainda não há o que distribuir hoje. Monte seu plano (4 perguntas) ou ajuste suas horas
          disponíveis.
        </div>
        {hasSubjects ? (
          <a class="btn ghost small" href="#planejamento">
            Ajustar horas em Planejamento
          </a>
        ) : (
          <button
            class="btn ghost small"
            type="button"
            data-delegated-click="openGuidedOnboarding()"
          >
            Montar meu plano
          </button>
        )}
      </>
    );
  }

  if (kind === 'no-today-items') {
    return (
      <div class="upcoming-empty">
        Nenhuma atividade do plano semanal foi distribuída para hoje. Confira a distribuição em
        Planejamento.
      </div>
    );
  }

  return (
    <>
      <div class="upcoming-empty">Confirme um plano para organizar as atividades de hoje.</div>
      <button class="btn ghost small" type="button" data-delegated-click="openGuidedOnboarding()">
        Montar meu plano
      </button>
    </>
  );
}

export interface PlannedSimulationRow {
  id: string;
  dateFormatted: string;
  startTime?: string | null;
  title: string;
  isToday: boolean;
}

export function TodayPlannedSimulationsList({
  items,
}: {
  items: PlannedSimulationRow[];
}): JSX.Element {
  if (items.length === 0) {
    return (
      <li class="upcoming-empty">
        Nenhum simulado planejado. Agende na Agenda ou registre um simulado futuro em Questões &amp;
        Simulados.
      </li>
    );
  }

  return (
    <>
      {items.map(s => (
        <li key={s.id} class="flex flex-wrap items-center gap-1.5">
          <span class="upcoming-date">{s.dateFormatted}</span>
          {s.startTime && <span class="dias-pill mr-1">{s.startTime}</span>}
          <span class="min-w-0 flex-1">{s.title || 'Simulado sem nome'}</span>
          <span class="subject-progress-pill">{s.isToday ? 'hoje' : 'planejado'}</span>
          <Button variant="tonal" size="small" data-today-sim-register={s.id}>
            Registrar resultado
          </Button>
        </li>
      ))}
    </>
  );
}
