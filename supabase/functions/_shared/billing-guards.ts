/** Regras puras de elegibilidade de checkout e janela de carência da sincronização paga. */

export const GRACE_PERIOD_DAYS = 3;
export const GRACE_PERIOD_MS = GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000;

export const RENEWAL_WINDOW_DAYS = 7;
export const RENEWAL_WINDOW_MS = RENEWAL_WINDOW_DAYS * 24 * 60 * 60 * 1000;

export interface SubscriptionGuardProfile {
  planTier: string;
  subscriptionStatus: string;
  subscriptionPeriodEnd?: string | null;
  paymentMethod?: string | null;
}

export function parseCardPaymentsEnabled(envValue: string | undefined): boolean {
  return typeof envValue === 'string' && envValue.trim().toLowerCase() === 'true';
}

/**
 * Mantém paridade com `public.has_active_pro(uid)` (migration `20261203040000_past_due_grace.sql`)
 * e com `resolveEntitlements` (`src/domain/billing/entitlements.ts`):
 * - `active` e `trialing` seguem liberados enquanto não vencidos (ou sem data de fim).
 * - `past_due` mantém acesso durante a janela de carência de 3 dias após `subscriptionPeriodEnd`.
 */
export function isPaidSyncAllowed(
  profile: SubscriptionGuardProfile,
  nowMs = Date.now()
): boolean {
  if (profile.planTier !== 'pro' && profile.planTier !== 'mentor') {
    return false;
  }

  if (profile.subscriptionStatus === 'active' || profile.subscriptionStatus === 'trialing') {
    if (!profile.subscriptionPeriodEnd) return true;
    const endMs = Date.parse(profile.subscriptionPeriodEnd);
    return !Number.isNaN(endMs) && endMs > nowMs;
  }

  if (profile.subscriptionStatus === 'past_due') {
    if (!profile.subscriptionPeriodEnd) return false;
    const endMs = Date.parse(profile.subscriptionPeriodEnd);
    return !Number.isNaN(endMs) && endMs + GRACE_PERIOD_MS > nowMs;
  }

  return false;
}

export type CheckoutEligibilityResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

/**
 * Impede cobrança de cartão quando o método está desabilitado no servidor
 * e evita checkout duplicado para assinantes `active` fora da janela de renovação.
 */
export function validateCheckoutEligibility(input: {
  paymentMethod: 'pix' | 'card';
  cardPaymentsEnabled: boolean;
  profile: SubscriptionGuardProfile;
  intent?: 'subscribe' | 'update_payment_method';
  nowMs?: number;
}): CheckoutEligibilityResult {
  const nowMs = input.nowMs ?? Date.now();

  if (input.paymentMethod === 'card' && !input.cardPaymentsEnabled) {
    return {
      ok: false,
      status: 400,
      error: 'Pagamentos com cartão ainda não estão disponíveis. Utilize PIX para concluir sua assinatura.',
    };
  }

  const { profile } = input;
  const allowMethodUpdate =
    input.intent === 'update_payment_method' &&
    (profile.subscriptionStatus === 'past_due' || profile.paymentMethod === 'card');

  if (
    !allowMethodUpdate &&
    (profile.planTier === 'pro' || profile.planTier === 'mentor') &&
    profile.subscriptionStatus === 'active'
  ) {
    if (!profile.subscriptionPeriodEnd) {
      return {
        ok: false,
        status: 409,
        error: 'Você já possui uma assinatura Extrato de Estudos Pro ativa.',
      };
    }
    const endMs = Date.parse(profile.subscriptionPeriodEnd);
    if (!Number.isNaN(endMs) && endMs - nowMs > RENEWAL_WINDOW_MS) {
      return {
        ok: false,
        status: 409,
        error:
          'Você já possui uma assinatura Pro ativa. A renovação antecipada libera nos últimos 7 dias antes do vencimento.',
      };
    }
  }

  return { ok: true };
}
