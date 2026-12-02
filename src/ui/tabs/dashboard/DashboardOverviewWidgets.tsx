import type { JSX } from 'preact';
import { Button } from '../../primitives/button.js';

export interface OverviewKpiGridProps {
  resolvedLabel: string;
  accuracyLabel: string;
  accuracyToneClass: string;
  simulationsLabel: string;
  lateCount: number;
  targetPercent: number;
}

export function OverviewKpiGrid({
  resolvedLabel,
  accuracyLabel,
  accuracyToneClass,
  simulationsLabel,
  lateCount,
  targetPercent,
}: OverviewKpiGridProps): JSX.Element {
  return (
    <>
      <button
        type="button"
        class="kpi-cell kpi-link"
        data-delegated-click="navigateKpi('questoes')"
      >
        <div class="n">{resolvedLabel}</div>
        <div class="l">Questões resolvidas · histórico</div>
      </button>
      <button
        type="button"
        class={`kpi-cell kpi-link ${accuracyToneClass}`.trim()}
        data-delegated-click="navigateKpi('desempenho')"
      >
        <div class="n">{accuracyLabel}</div>
        <div class="l">Precisão · 30 dias</div>
      </button>
      <button
        type="button"
        class="kpi-cell kpi-link"
        data-delegated-click="navigateKpi('questoes','simulations')"
      >
        <div class="n">{simulationsLabel}</div>
        <div class="l">Simulados comparáveis · estimativa · abrir</div>
      </button>
      <button
        type="button"
        class={`kpi-cell kpi-link ${lateCount > 0 ? 'warn' : ''}`.trim()}
        data-delegated-click="navigateKpi('agenda','overdue')"
      >
        <div class="n">{lateCount}</div>
        <div class="l">Pendências atrasadas · hoje</div>
      </button>
      <button
        type="button"
        class="kpi-cell kpi-link"
        data-delegated-click="navigateKpi('metas')"
      >
        <div class="n">{targetPercent}%</div>
        <div class="l">Meta de acerto · atual</div>
      </button>
    </>
  );
}

export interface ExamProgressBarProps {
  percent: number;
  elapsedDays: number;
  totalDays: number;
}

export function ExamProgressBar({
  percent,
  elapsedDays,
  totalDays,
}: ExamProgressBarProps): JSX.Element {
  return (
    <>
      <span class="exam-progress-label">Hoje</span>
      <div
        class="exam-progress-track"
        role="progressbar"
        aria-label="Progresso até a prova"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div class="exam-progress-fill" style={{ width: `${percent}%` }} />
      </div>
      <strong>Tempo até a prova: {percent}%</strong>
      <span class="exam-progress-days">
        {elapsedDays} de {totalDays} dias do plano
      </span>
    </>
  );
}

export function UpcomingFooterLink({ visible }: { visible: boolean }): JSX.Element | null {
  if (!visible) return null;
  return (
    <Button
      variant="ghost"
      size="small"
      className="upcoming-calendar-link"
      data-delegated-click="navigateKpi('calendario')"
    >
      Ver todas no calendário
    </Button>
  );
}
