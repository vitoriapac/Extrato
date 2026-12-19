import type { JSX } from 'preact';
import type { FreePlanUsageMeter } from '../../application/billing/paywall-triggers.js';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';

export interface PlanLimitMeterProps {
  meter: FreePlanUsageMeter | null;
  onOpenUpgrade: () => void;
  className?: string;
}

/**
 * Medidor da cota no plano Gratuito (disciplinas ou flashcards), só perto do limite, com atalho ao Pro.
 */
export function PlanLimitMeter({
  meter,
  onOpenUpgrade,
  className = '',
}: PlanLimitMeterProps): JSX.Element | null {
  // Longe do limite (menos de 75% da cota) o medidor só seria propaganda para quem está começando.
  if (!meter?.nearLimit) return null;

  const noun = meter.kind === 'subject' ? 'disciplinas ativas' : 'flashcards no caderno';
  const statusText = meter.atLimit
    ? `Limite do plano Gratuito atingido (${meter.current}/${meter.limit} ${noun})`
    : `${meter.current} de ${meter.limit} ${noun} no plano Gratuito`;

  const toneBar = meter.nearLimit ? 'bg-highlight' : 'bg-accent';
  const toneBorder = meter.nearLimit
    ? 'border-highlight-strong/45 bg-surface-highlight'
    : 'border-border-default bg-surface-subtle/60';

  return (
    <div
      class={`p-3 rounded-default border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${toneBorder} ${className}`.trim()}
    >
      <div class="flex flex-col gap-1.5 flex-1 min-w-0">
        <div class="flex items-center justify-between gap-2 text-xs">
          <span class="font-medium text-content-primary inline-flex items-center gap-1.5">
            <Icon
              name={meter.nearLimit ? 'crown' : 'books'}
              size={14}
              class={meter.nearLimit ? 'text-highlight-text shrink-0' : 'text-accent shrink-0'}
            />
            <span>{statusText}</span>
          </span>
          <span class="font-data text-content-secondary shrink-0">
            {meter.current}/{meter.limit}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={statusText}
          aria-valuenow={meter.current}
          aria-valuemin={0}
          aria-valuemax={meter.limit}
          class="h-1.5 w-full rounded-[2px] bg-surface-card overflow-hidden border border-border-subtle"
        >
          <div class={`h-full transition-all ${toneBar}`} style={`width: ${meter.percent}%`} />
        </div>
      </div>

      <Button
        variant={meter.nearLimit ? 'secondary' : 'ghost'}
        size="small"
        iconLeft="crown"
        onClick={onOpenUpgrade}
        className="rounded shrink-0 whitespace-nowrap plan-limit-upgrade"
      >
        Liberar até {meter.kind === 'subject' ? '100' : '5.000'} no Pro
      </Button>
    </div>
  );
}
