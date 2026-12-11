import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { calculateEbbinghausRetention } from '../../domain/help/retention-simulator.js';
import { Icon } from '../primitives/icon.js';

export function EbbinghausSimulator(): JSX.Element {
  const [days, setDays] = useState(7);
  const [withReviews, setWithReviews] = useState(true);

  const simulation = calculateEbbinghausRetention(days, withReviews);

  const barColor =
    simulation.decayStage === 'consolidated'
      ? 'bg-green text-primary-contrast'
      : simulation.decayStage === 'declining'
        ? 'bg-amber text-brand'
        : 'bg-red text-primary-contrast';

  return (
    <div
      class="mt-4 rounded-default border border-border bg-surface-subtle p-4 shadow-xs"
      role="region"
      aria-label="Simulador interativo da Curva de Ebbinghaus"
      data-testid="ebbinghaus-simulator"
    >
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
            <Icon name="brain" size={14} class="text-primary" />
          </span>
          <h5 class="text-sm font-semibold text-text">
            Simulador de Retenção e Curva de Ebbinghaus
          </h5>
        </div>
        <div class="inline-flex rounded-default border border-border bg-surface p-1 text-xs">
          <button
            type="button"
            class={`rounded-default px-3 py-1 font-medium transition-colors ${
              withReviews
                ? 'bg-primary text-primary-contrast shadow-xs'
                : 'text-text-muted hover:text-text'
            }`}
            onClick={() => setWithReviews(true)}
            aria-pressed={withReviews}
          >
            Com revisões (24h, 7d, 21d)
          </button>
          <button
            type="button"
            class={`rounded-default px-3 py-1 font-medium transition-colors ${
              !withReviews
                ? 'bg-danger text-danger-contrast shadow-xs'
                : 'text-text-muted hover:text-text'
            }`}
            onClick={() => setWithReviews(false)}
            aria-pressed={!withReviews}
          >
            Sem revisões
          </button>
        </div>
      </div>

      <div class="space-y-3">
        <div>
          <div class="flex items-center justify-between text-xs text-text-muted">
            <label for="ebbinghaus-days-slider" class="font-medium text-text">
              Tempo decorrido desde o 1º estudo:
            </label>
            <span class="font-semibold text-text">
              {days === 0 ? 'Hoje (0 dias)' : days === 1 ? '1 dia' : `${days} dias`}
            </span>
          </div>
          <input
            id="ebbinghaus-days-slider"
            type="range"
            min="0"
            max="30"
            value={days}
            onInput={(e: any) => setDays(Number(e.target.value))}
            class="mt-1 h-2 w-full cursor-pointer appearance-none rounded-default bg-surface-muted accent-primary"
            aria-label="Dias decorridos"
          />
          <div class="mt-1 flex justify-between text-xs text-text-muted">
            <span>D+0</span>
            <span class={withReviews ? 'font-semibold text-primary' : ''}>D+1 (1ª rev)</span>
            <span class={withReviews ? 'font-semibold text-primary' : ''}>D+7 (2ª rev)</span>
            <span class={withReviews ? 'font-semibold text-primary' : ''}>D+21 (3ª rev)</span>
            <span>D+30</span>
          </div>
        </div>

        <div class="rounded-default border border-border bg-surface p-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-text-muted">Retenção estimada na memória:</span>
            <span class="text-base font-semibold text-text">{simulation.retentionPct}%</span>
          </div>

          <div class="mt-2 h-3 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              class={`h-full transition-all duration-300 ${barColor}`}
              style={{ width: `${simulation.retentionPct}%` }}
              role="progressbar"
              aria-valuenow={simulation.retentionPct}
              aria-valuemin={0}
              aria-valuemax={100}
            />
          </div>

          <div class="mt-3 flex items-start gap-2">
            <span class="inline-flex h-4 items-center shrink-0 text-xs">
              <Icon
                name={
                  simulation.decayStage === 'consolidated'
                    ? 'circle-check'
                    : simulation.decayStage === 'declining'
                      ? 'alert-triangle'
                      : 'alert-circle'
                }
                size={14}
                class={
                  simulation.decayStage === 'consolidated'
                    ? 'text-green'
                    : simulation.decayStage === 'declining'
                      ? 'text-amber'
                      : 'text-red'
                }
              />
            </span>
            <div class="text-xs">
              <strong class="font-semibold text-text">{simulation.stageLabel}: </strong>
              <span class="text-text-muted">{simulation.stageDescription}</span>
            </div>
          </div>
        </div>

        <p class="text-xs leading-relaxed text-text-muted flex items-start gap-2">
          <span class="inline-flex h-4 items-center shrink-0">
            <Icon name="bulb" size={14} class="shrink-0 text-amber" />
          </span>
          <span>
            <strong>Por que isso importa?</strong> Sem revisões programadas, você precisará
            reaprender a matéria do zero perto da prova. O Extrato de Estudos calcula
            automaticamente esses ciclos para você na aba <em>Agenda</em>.
          </span>
        </p>
      </div>
    </div>
  );
}
