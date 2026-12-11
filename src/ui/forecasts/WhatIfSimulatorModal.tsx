import { formatDecimal } from '../../core/format-number.js';
import { useState } from 'preact/hooks';
import { Dialog } from '../primitives/dialog.js';
import { Button } from '../primitives/button.js';
import { Badge } from '../primitives/badge.js';
import { Icon } from '../primitives/icon.js';
import { Tooltip } from '../primitives/tooltip.js';
import {
  simulateWhatIfScenario,
  type WhatIfSimulationInput,
} from '../../domain/forecasts/what-if-simulator.js';

export interface WhatIfSimulatorModalProps {
  open: boolean;
  onClose: () => void;
  rawState?: unknown;
  currentMetrics?: WhatIfSimulationInput['currentMetrics'];
  /** Plano Free: mostra só o cenário padrão completo; os demais ficam bloqueados ou borrados. */
  previewOnly?: boolean;
  /** Chamado ao tocar num cenário bloqueado (abre o paywall). */
  onUnlock?: () => void;
}

const MINUTES_PRESETS = [-30, 0, 15, 30, 45, 60, 90];
const HORIZON_PRESETS = [15, 30, 60, 90];
const TARGET_PRESETS = [70, 75, 80, 85, 90];
const DEFAULT_SCENARIO = { dailyMinutesDelta: 30, horizonDays: 30, targetScore: 80 } as const;
const TEASER_MINUTES = [60, 90];

function presetClass(isSelected: boolean, locked: boolean): string {
  const base =
    'min-h-control px-3 py-1 rounded text-xs font-semibold border transition-colors inline-flex items-center gap-1';
  if (isSelected) return `${base} bg-primary text-primary-contrast border-primary`;
  if (locked)
    return `${base} bg-surface-subtle text-muted border-border-default border-dashed hover:border-primary`;
  return `${base} bg-surface-card text-secondary border-border-default hover:border-primary`;
}

export function WhatIfSimulatorModal({
  open,
  onClose,
  rawState,
  currentMetrics,
  previewOnly = false,
  onUnlock,
}: WhatIfSimulatorModalProps) {
  const [dailyMinutesDelta, setDailyMinutesDelta] = useState<number>(
    DEFAULT_SCENARIO.dailyMinutesDelta
  );
  const [horizonDays, setHorizonDays] = useState<number>(DEFAULT_SCENARIO.horizonDays);
  const [targetScore, setTargetScore] = useState<number>(DEFAULT_SCENARIO.targetScore);
  // Na prévia, só o valor padrão de cada controle é livre; os outros levam ao paywall.
  const pick =
    <T,>(value: T, defaultValue: T, set: (v: T) => void) =>
    () => {
      if (previewOnly && value !== defaultValue) {
        onUnlock?.();
        return;
      }
      set(value);
    };
  const teasers = previewOnly
    ? TEASER_MINUTES.map(mins => ({
        mins,
        result: simulateWhatIfScenario(
          { dailyMinutesDelta: mins, horizonDays, targetScore, currentMetrics },
          rawState
        ).simulated,
      }))
    : [];

  const result = simulateWhatIfScenario(
    {
      dailyMinutesDelta,
      horizonDays,
      targetScore,
      currentMetrics,
    },
    rawState
  );

  const { baseline, simulated, delta, insights } = result;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Simulador de Cenários — E se?"
      description="Explore o impacto de ajustes na sua rotina diária no Índice de Prontidão e na data estimada para alcançar sua meta."
      maxWidth="3xl"
      className="what-if-modal"
      innerClassName="exam-import-box"
      bodyClassName="exam-import-body"
      footer={
        <div class="flex flex-wrap items-center justify-between gap-3 w-full">
          <div class="flex items-center gap-2 text-xs text-muted min-w-0">
            <Icon name="lock" size={14} class="shrink-0" />
            <span>
              Simulação 100% isolada em memória. Seu histórico real e planos persistidos permanecem
              inalterados.
            </span>
          </div>
          <Button variant="secondary" onClick={onClose}>
            Fechar
          </Button>
        </div>
      }
    >
      <div class="space-y-6 text-sm">
        {/* Controles de Simulação */}
        <div class="space-y-4 rounded-default bg-surface-subtle p-4 border border-border-subtle">
          {/* Ajuste de Minutos Diários */}
          <div>
            <label class="block font-medium text-primary mb-2">
              Ajuste de Tempo Diário de Estudo:
            </label>
            <div class="flex flex-wrap gap-2">
              {MINUTES_PRESETS.map(mins => {
                const isSelected = dailyMinutesDelta === mins;
                const label =
                  mins > 0 ? `+${mins} min` : mins === 0 ? 'Sem alteração' : `${mins} min`;
                const locked = previewOnly && mins !== DEFAULT_SCENARIO.dailyMinutesDelta;
                return (
                  <button
                    key={mins}
                    type="button"
                    class={presetClass(isSelected, locked)}
                    onClick={pick(mins, DEFAULT_SCENARIO.dailyMinutesDelta, setDailyMinutesDelta)}
                    aria-pressed={isSelected}
                    aria-label={locked ? `${label} (disponível no Pro)` : undefined}
                  >
                    {locked && <Icon name="lock" size={12} class="shrink-0" />}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Horizonte de Projeção */}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label class="block font-medium text-primary mb-2">Horizonte da Simulação:</label>
              <div class="flex flex-wrap gap-2">
                {HORIZON_PRESETS.map(days => {
                  const locked = previewOnly && days !== DEFAULT_SCENARIO.horizonDays;
                  return (
                    <button
                      key={days}
                      type="button"
                      class={presetClass(horizonDays === days, locked)}
                      onClick={pick(days, DEFAULT_SCENARIO.horizonDays, setHorizonDays)}
                      aria-pressed={horizonDays === days}
                      aria-label={locked ? `${days} dias (disponível no Pro)` : undefined}
                    >
                      {locked && <Icon name="lock" size={12} class="shrink-0" />}
                      {days} dias
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Meta de Acerto Alvo */}
            <div>
              <label class="block font-medium text-primary mb-2">Meta Alvo de Acerto:</label>
              <div class="flex flex-wrap gap-2">
                {TARGET_PRESETS.map(score => {
                  const locked = previewOnly && score !== DEFAULT_SCENARIO.targetScore;
                  return (
                    <button
                      key={score}
                      type="button"
                      class={presetClass(targetScore === score, locked)}
                      onClick={pick(score, DEFAULT_SCENARIO.targetScore, setTargetScore)}
                      aria-pressed={targetScore === score}
                      aria-label={locked ? `${score}% (disponível no Pro)` : undefined}
                    >
                      {locked && <Icon name="lock" size={12} class="shrink-0" />}
                      {score}%
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Quadro Comparativo: Atual vs. Simulado */}
        <div class="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border-subtle border-y border-border-default bg-surface-subtle/40 text-center">
          {/* KPI Prontidão */}
          <div class="p-3">
            <div class="flex items-center justify-center gap-0.5 mb-1">
              <span class="text-xs text-muted whitespace-nowrap">Prontidão geral</span>
              <Tooltip
                placement="top"
                align="start"
                content="Estimativa em memória combinando consistência, cobertura do edital, revisões e acerto simulado."
              >
                <button
                  type="button"
                  class="inline-flex items-center justify-center min-w-[24px] min-h-[24px] max-md:min-w-[44px] max-md:min-h-[44px] rounded text-content-secondary hover:text-content-primary focus-visible:outline-2 focus-visible:outline-accent border-0 bg-transparent cursor-help"
                  aria-label="Como a Prontidão Geral é calculada"
                >
                  <Icon name="info-circle" size={14} />
                </button>
              </Tooltip>
            </div>
            <div class="text-xl font-semibold text-primary font-data tabular-nums">
              {formatDecimal(simulated.readinessScore)}/100
            </div>
            <div class="text-xs text-secondary mt-1">
              Atual: {formatDecimal(baseline.readinessScore)}/100
            </div>
            {delta.readinessScoreDelta !== 0 && (
              <Badge
                variant={delta.readinessScoreDelta > 0 ? 'success' : 'default'}
                className="mt-1"
              >
                {delta.readinessScoreDelta > 0
                  ? `+${delta.readinessScoreDelta} pts`
                  : `${delta.readinessScoreDelta} pts`}
              </Badge>
            )}
          </div>

          {/* KPI Carga Semanal */}
          <div class="p-3">
            <div class="flex items-center justify-center gap-0.5 mb-1">
              <span class="text-xs text-muted whitespace-nowrap">Carga semanal</span>
              <Tooltip
                placement="top"
                align="end"
                content="Projeção semanal somando o ajuste diário em minutos à sua média atual de estudo."
              >
                <button
                  type="button"
                  class="inline-flex items-center justify-center min-w-[24px] min-h-[24px] max-md:min-w-[44px] max-md:min-h-[44px] rounded text-content-secondary hover:text-content-primary focus-visible:outline-2 focus-visible:outline-accent border-0 bg-transparent cursor-help"
                  aria-label="Como a Carga Semanal é calculada"
                >
                  <Icon name="info-circle" size={14} />
                </button>
              </Tooltip>
            </div>
            <div class="text-xl font-semibold text-primary font-data tabular-nums">
              {formatDecimal(simulated.weeklyStudyHours)} h
            </div>
            <div class="text-xs text-secondary mt-1">
              Atual: {formatDecimal(baseline.weeklyStudyHours)} h
            </div>
            {delta.weeklyStudyHoursDelta !== 0 && (
              <Badge
                variant={delta.weeklyStudyHoursDelta > 0 ? 'success' : 'default'}
                className="mt-1"
              >
                {delta.weeklyStudyHoursDelta > 0
                  ? `+${formatDecimal(delta.weeklyStudyHoursDelta)} h`
                  : `${formatDecimal(delta.weeklyStudyHoursDelta)} h`}
              </Badge>
            )}
          </div>

          {/* KPI Cobertura do Edital */}
          <div class="p-3">
            <div class="flex items-center justify-center gap-0.5 mb-1">
              <span class="text-xs text-muted whitespace-nowrap">Cobertura do edital</span>
              <Tooltip
                placement="top"
                align="start"
                content="Avanço estimado nos tópicos ativos ao manter a nova carga pelo horizonte selecionado."
              >
                <button
                  type="button"
                  class="inline-flex items-center justify-center min-w-[24px] min-h-[24px] max-md:min-w-[44px] max-md:min-h-[44px] rounded text-content-secondary hover:text-content-primary focus-visible:outline-2 focus-visible:outline-accent border-0 bg-transparent cursor-help"
                  aria-label="Como a Cobertura do Edital é calculada"
                >
                  <Icon name="info-circle" size={14} />
                </button>
              </Tooltip>
            </div>
            <div class="text-xl font-semibold text-primary font-data tabular-nums">
              {simulated.coveragePercent}%
            </div>
            <div class="text-xs text-secondary mt-1">Atual: {baseline.coveragePercent}%</div>
            {delta.coveragePercentDelta !== 0 && (
              <Badge
                variant={delta.coveragePercentDelta > 0 ? 'success' : 'default'}
                className="mt-1"
              >
                {delta.coveragePercentDelta > 0
                  ? `+${delta.coveragePercentDelta}%`
                  : `${delta.coveragePercentDelta}%`}
              </Badge>
            )}
          </div>

          {/* KPI Dias até a Meta */}
          <div class="p-3">
            <div class="flex items-center justify-center gap-0.5 mb-1">
              <span class="text-xs text-muted whitespace-nowrap">Prazo para a meta</span>
              <Tooltip
                placement="top"
                align="end"
                content="Estimativa de dias para atingir a meta alvo de acerto mantendo a dedicação simulada."
              >
                <button
                  type="button"
                  class="inline-flex items-center justify-center min-w-[24px] min-h-[24px] max-md:min-w-[44px] max-md:min-h-[44px] rounded text-content-secondary hover:text-content-primary focus-visible:outline-2 focus-visible:outline-accent border-0 bg-transparent cursor-help"
                  aria-label="Como o Prazo para a Meta é estimado"
                >
                  <Icon name="info-circle" size={14} />
                </button>
              </Tooltip>
            </div>
            <div class="text-xl font-semibold text-primary font-data tabular-nums">
              {simulated.estimatedDaysToTarget != null
                ? `${simulated.estimatedDaysToTarget} d`
                : '—'}
            </div>
            <div class="text-xs text-secondary mt-1">
              {baseline.estimatedDaysToTarget != null
                ? `Atual: ${baseline.estimatedDaysToTarget} d`
                : '—'}
            </div>
            {delta.daysSavedEstimate != null && delta.daysSavedEstimate > 0 ? (
              <Badge variant="success" className="mt-1">
                -{delta.daysSavedEstimate} dias!
              </Badge>
            ) : null}
          </div>
        </div>

        {/* Lista de Insights da Simulação */}
        {insights.length > 0 && (
          <div class="rounded-default bg-surface-subtle p-4 border border-accent/35">
            <h3 class="font-semibold text-primary mb-2 flex items-center gap-2">
              <Icon name="bulb" size={16} class="shrink-0" />
              <span>Conclusões da Simulação:</span>
            </h3>
            <ul class="space-y-2 text-secondary pl-6 list-disc">
              {insights.map((insight, idx) => (
                <li key={idx} class="leading-relaxed">
                  {insight}
                </li>
              ))}
            </ul>
          </div>
        )}

        {previewOnly && (
          <div class="relative rounded-default border border-border-default overflow-hidden">
            <div
              class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 blur-sm select-none"
              aria-hidden="true"
            >
              {teasers.map(({ mins, result: teaser }) => (
                <div
                  key={mins}
                  class="rounded-default border border-border-default bg-surface-card p-3 text-center"
                >
                  <div class="text-xs text-muted mb-1">+{mins} min por dia</div>
                  <div class="text-xl font-semibold text-primary">
                    {formatDecimal(teaser.readinessScore)}/100
                  </div>
                  <div class="text-xs text-secondary mt-1">
                    {teaser.estimatedDaysToTarget != null
                      ? `Meta em ${teaser.estimatedDaysToTarget} d`
                      : '—'}
                  </div>
                </div>
              ))}
            </div>
            <div class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-page/70 p-3 text-center">
              <span class="text-xs font-semibold text-primary">
                Compare +60 e +90 min por dia, outros prazos e outras metas
              </span>
              <Button variant="primary" size="small" iconLeft="lock" onClick={() => onUnlock?.()}>
                Ver todos os cenários com o Pro
              </Button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
