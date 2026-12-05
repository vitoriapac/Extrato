import type { JSX } from 'preact';
import { ANNUAL_SAVINGS_FORMATTED } from '../../domain/billing/entitlements.js';
import {
  formatPeriodEndShortBr,
  type SubscriptionBannerState,
} from '../../domain/billing/subscription-status-banner.js';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';

export interface SubscriptionStatusBannerProps {
  banner: SubscriptionBannerState | null;
  variant?: 'chip' | 'card';
  activeSubjectsCount?: number;
  onAction: () => void;
  onDismiss?: () => void;
}

/**
 * Aviso acionável para teste grátis ativo, vencimento iminente de PIX ou retorno pós-teste.
 */
export function SubscriptionStatusBanner({
  banner,
  variant = 'chip',
  activeSubjectsCount,
  onAction,
  onDismiss,
}: SubscriptionStatusBannerProps): JSX.Element | null {
  if (!banner) return null;

  const endShort = formatPeriodEndShortBr(banner.periodEndIso);

  if (variant === 'chip') {
    const label =
      banner.kind === 'trial_active'
        ? banner.daysLeft <= 1
          ? 'Teste Pro termina hoje'
          : `Teste Pro: ${banner.daysLeft}d`
        : banner.kind === 'pix_expiring'
          ? banner.daysLeft <= 1
            ? 'PIX vence amanhã'
            : `PIX vence em ${banner.daysLeft}d`
          : 'Teste Pro encerrado';

    const iconName = banner.kind === 'pix_expiring' ? 'bolt' : 'clock';
    const isUrgent =
      banner.kind === 'pix_expiring' ||
      (banner.kind === 'trial_active' && banner.urgent) ||
      banner.kind === 'trial_expired';

    return (
      <div
        class={`hidden sm:inline-flex items-center gap-1 rounded-full border pl-2.5 pr-1 py-0.5 text-xs ${
          isUrgent
            ? 'border-highlight-strong/50 bg-highlight-bg text-highlight-text'
            : 'border-border-default bg-surface-subtle text-content-primary'
        }`}
      >
        <button
          type="button"
          onClick={onAction}
          class="inline-flex items-center gap-1.5 font-medium cursor-pointer bg-transparent border-0 text-inherit py-0.5 pr-1 focus-visible:outline-2 focus-visible:outline-highlight-strong rounded-full"
        >
          <Icon name={iconName} size={13} />
          <span>{label}</span>
        </button>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dispensar aviso de assinatura"
            class="grid size-5 place-items-center rounded-full bg-transparent border-0 text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <Icon name="x" size={11} />
          </button>
        )}
      </div>
    );
  }

  let title = '';
  let detail = '';
  let ctaLabel = '';
  let iconName: 'clock' | 'bolt' | 'crown' = 'clock';

  if (banner.kind === 'trial_active') {
    iconName = 'clock';
    title =
      banner.daysLeft <= 1
        ? `Seu teste grátis do Pro termina hoje (${endShort})`
        : `Teste grátis do Pro ativo — restam ${banner.daysLeft} dia(s) (até ${endShort})`;
    const usageHint =
      typeof activeSubjectsCount === 'number' && activeSubjectsCount > 0
        ? `Você acompanha ${activeSubjectsCount} disciplina(s) e sincronização na nuvem liberada.`
        : 'Conecte o celular abaixo e experimente o simulador completo antes de decidir.';
    detail = `${usageHint} Ao fim do prazo, você volta ao Gratuito sem cobrança automática.`;
    ctaLabel = 'Assinar Pro';
  } else if (banner.kind === 'pix_expiring') {
    iconName = 'bolt';
    title =
      banner.daysLeft <= 1
        ? `Sua assinatura via PIX vence amanhã (${endShort})`
        : `Sua assinatura via PIX vence em ${banner.daysLeft} dia(s) (${endShort})`;
    detail =
      `Como o PIX não renova sozinho, renove agora em menos de 1 minuto (os dias restantes são somados). No plano anual você economiza ${ANNUAL_SAVINGS_FORMATTED} por ano e renova só uma vez.`;
    ctaLabel = 'Renovar no PIX';
  } else {
    iconName = 'crown';
    title = 'Seu teste grátis do Plano Pro terminou';
    detail =
      'Todos os seus estudos continuam salvos neste navegador. Reative o Pro quando quiser retomar a sincronização entre aparelhos.';
    ctaLabel = 'Continuar no Pro';
  }

  return (
    <div
      role="status"
      class="p-4 rounded-2xl border border-highlight-strong/45 bg-surface-highlight flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div class="flex items-start gap-3">
        <span class="grid size-8 place-items-center rounded-full bg-highlight-bg text-highlight-text shrink-0 mt-0.5">
          <Icon name={iconName} size={16} />
        </span>
        <div class="flex flex-col gap-0.5">
          <strong class="text-sm font-semibold text-content-primary">{title}</strong>
          <span class="text-xs text-content-secondary leading-relaxed">{detail}</span>
        </div>
      </div>
      <Button
        variant="cta"
        size="small"
        iconRight="arrow-right"
        onClick={onAction}
        className="rounded-full px-4 shrink-0 whitespace-nowrap"
      >
        {ctaLabel}
      </Button>
    </div>
  );
}
