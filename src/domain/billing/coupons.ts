/**
 * Regras puras para cupons promocionais, campanhas e descontos de retenção.
 */

export type CouponDiscountKind = 'PERCENTAGE' | 'FIXED';
export type CouponPlanId = 'pro_monthly' | 'pro_semiannual' | 'pro_annual';

export const COUPON_CODE_REGEX = /^[A-Z0-9_-]{3,32}$/;
export const MIN_FINAL_PRICE_CENTS = 100;

export interface CouponRecordLike {
  code: string;
  discount_kind: string;
  discount_value: number;
  max_redeems?: number | null;
  redeems_count?: number | null;
  applicable_plans?: readonly string[] | null;
  restricted_user_id?: string | null;
  campaign_tag?: string | null;
  active?: boolean;
  expires_at?: string | null;
}

export interface CouponPriceBreakdown {
  originalPriceCents: number;
  discountCents: number;
  finalAmountCents: number;
}

export type CouponValidationResult =
  | {
      ok: true;
      code: string;
      discountKind: CouponDiscountKind;
      discountValue: number;
      campaignTag: string | null;
      pricing: CouponPriceBreakdown;
    }
  | {
      ok: false;
      error: string;
    };

export function normalizeCouponCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  return COUPON_CODE_REGEX.test(normalized) ? normalized : null;
}

export function formatCentsBRL(cents: number): string {
  return `R$ ${(Math.max(0, Math.round(cents)) / 100).toFixed(2).replace('.', ',')}`;
}

export function calculateDiscountedPriceCents(
  basePriceCents: number,
  discountKind: CouponDiscountKind,
  discountValue: number
): CouponPriceBreakdown {
  const base = Math.max(0, Math.round(basePriceCents));
  if (base <= MIN_FINAL_PRICE_CENTS) {
    return { originalPriceCents: base, discountCents: 0, finalAmountCents: base };
  }

  let rawDiscount = 0;
  if (discountKind === 'PERCENTAGE') {
    const pct = Math.min(90, Math.max(1, Number(discountValue) || 0));
    rawDiscount = Math.round((base * pct) / 100);
  } else {
    rawDiscount = Math.max(0, Math.round(Number(discountValue) || 0));
  }

  const maxDiscount = Math.max(0, base - MIN_FINAL_PRICE_CENTS);
  const discountCents = Math.min(maxDiscount, rawDiscount);
  return {
    originalPriceCents: base,
    discountCents,
    finalAmountCents: base - discountCents,
  };
}

export function validateCouponRecord(options: {
  record: CouponRecordLike | null | undefined;
  planId: CouponPlanId;
  basePriceCents: number;
  userId?: string | null;
  nowMs?: number;
}): CouponValidationResult {
  const { record, planId, basePriceCents, userId, nowMs = Date.now() } = options;
  if (!record || record.active === false) {
    return { ok: false, error: 'Cupom inválido ou desativado.' };
  }

  const code = normalizeCouponCode(record.code);
  if (!code) {
    return { ok: false, error: 'Código de cupom inválido.' };
  }

  if (record.expires_at) {
    const expMs = Date.parse(record.expires_at);
    if (!Number.isNaN(expMs) && expMs <= nowMs) {
      return { ok: false, error: 'Este cupom já expirou.' };
    }
  }

  if (typeof record.max_redeems === 'number' && record.max_redeems > 0) {
    const used = Number(record.redeems_count ?? 0);
    if (used >= record.max_redeems) {
      return { ok: false, error: 'Limite de usos deste cupom já foi atingido.' };
    }
  }

  if (record.restricted_user_id && userId && record.restricted_user_id !== userId) {
    return { ok: false, error: 'Este cupom é exclusivo de outra conta.' };
  }
  if (record.restricted_user_id && !userId) {
    return { ok: false, error: 'Cupom pessoal: faça login na conta correspondente.' };
  }

  if (Array.isArray(record.applicable_plans) && record.applicable_plans.length > 0) {
    if (!record.applicable_plans.includes(planId)) {
      return { ok: false, error: 'Este cupom não se aplica ao ciclo selecionado.' };
    }
  }

  const discountKind: CouponDiscountKind =
    record.discount_kind === 'FIXED' ? 'FIXED' : 'PERCENTAGE';
  const discountValue = Number(record.discount_value) || 0;
  if (discountValue <= 0) {
    return { ok: false, error: 'Valor de desconto do cupom inválido.' };
  }

  const pricing = calculateDiscountedPriceCents(basePriceCents, discountKind, discountValue);
  if (pricing.discountCents <= 0) {
    return { ok: false, error: 'Cupom sem efeito sobre o valor selecionado.' };
  }

  return {
    ok: true,
    code,
    discountKind,
    discountValue,
    campaignTag: record.campaign_tag ? String(record.campaign_tag) : null,
    pricing,
  };
}
