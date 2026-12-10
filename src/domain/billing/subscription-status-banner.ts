/**
 * Regras puras para o banner in-app de status de assinatura (trial ativo,
 * vencimento próximo no PIX e retorno pós-trial).
 *
 * Sem dependências de DOM, storage ou Preact.
 */

import {
  resolveEntitlements,
  type UserSubscriptionProfile,
} from './entitlements.js';

export type SubscriptionBannerProfile = UserSubscriptionProfile & {
  trialUsed?: boolean;
};

export type SubscriptionBannerState =
  | {
      kind: 'trial_active';
      daysLeft: number;
      periodEndIso: string;
      urgent: boolean;
    }
  | {
      kind: 'pix_expiring';
      daysLeft: number;
      periodEndIso: string;
    }
  | {
      kind: 'trial_expired';
      daysSinceExpired: number;
      periodEndIso: string;
    };

const DAY_MS = 86_400_000;
// Mesma janela em que o checkout libera a renovação antecipada (RENEWAL_WINDOW_DAYS da edge function).
const PIX_REMINDER_WINDOW_DAYS = 7;
const POST_TRIAL_WINDOW_DAYS = 7;

/**
 * Formata uma data ISO para DD/MM usando os campos UTC do instante recebido.
 */
export function formatPeriodEndShortBr(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const ms = Date.parse(isoDate);
  if (Number.isNaN(ms)) return '';
  const d = new Date(ms);
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

/**
 * Determina se há um aviso acionável de assinatura/trial para exibir ao estudante.
 */
export function resolveSubscriptionBannerState(
  profile?: SubscriptionBannerProfile | null,
  nowMs = Date.now()
): SubscriptionBannerState | null {
  if (!profile) return null;
  const endIso = profile.subscriptionPeriodEnd || null;
  const endMs = endIso ? Date.parse(endIso) : Number.NaN;

  if (
    (profile.planTier === 'pro' || profile.planTier === 'mentor') &&
    profile.subscriptionStatus === 'trialing' &&
    endIso &&
    !Number.isNaN(endMs) &&
    endMs > nowMs
  ) {
    const daysLeft = Math.max(1, Math.ceil((endMs - nowMs) / DAY_MS));
    return {
      kind: 'trial_active',
      daysLeft,
      periodEndIso: endIso,
      urgent: daysLeft <= 2,
    };
  }

  const entitlements = resolveEntitlements(profile, nowMs);

  if (
    entitlements.tier === 'pro' &&
    profile.subscriptionStatus === 'active' &&
    (profile.paymentMethod ?? 'pix') === 'pix' &&
    endIso &&
    !Number.isNaN(endMs) &&
    endMs > nowMs
  ) {
    const daysLeft = Math.max(1, Math.ceil((endMs - nowMs) / DAY_MS));
    if (daysLeft <= PIX_REMINDER_WINDOW_DAYS) {
      return {
        kind: 'pix_expiring',
        daysLeft,
        periodEndIso: endIso,
      };
    }
    return null;
  }

  if (
    entitlements.tier === 'free' &&
    profile.trialUsed === true &&
    endIso &&
    !Number.isNaN(endMs) &&
    endMs <= nowMs
  ) {
    const daysSinceExpired = Math.floor((nowMs - endMs) / DAY_MS);
    if (daysSinceExpired >= 0 && daysSinceExpired <= POST_TRIAL_WINDOW_DAYS) {
      return {
        kind: 'trial_expired',
        daysSinceExpired,
        periodEndIso: endIso,
      };
    }
  }

  return null;
}
