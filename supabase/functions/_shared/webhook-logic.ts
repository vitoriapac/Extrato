/** Lógica pura do webhook AbacatePay e Cartão (sem Deno/Supabase), testável sob Node. */

export const MAX_BODY_BYTES = 64 * 1024;

export type OrderRow = { id: string; status: string; amount_cents: number };
export type OrderCheck = 'ok' | 'no_order' | 'already_paid' | 'not_pending' | 'amount_mismatch';

export type WebhookLifecycleEvent =
  | {
      type: 'paid';
      billingId: string;
      paidCents: number | null;
      feeCents: number;
      paymentMethod: 'pix' | 'card';
      cardBrand?: string;
      cardLast4?: string;
      subscriptionId?: string;
    }
  | {
      type: 'renewed';
      billingId: string;
      paymentId: string;
      subscriptionId?: string;
    }
  | {
      type: 'past_due';
      billingId: string;
      failureReason?: string;
      subscriptionId?: string;
    }
  | {
      type: 'canceled';
      billingId: string;
      subscriptionId?: string;
    }
  | {
      type: 'refunded';
      billingId: string;
    }
  | {
      type: 'disputed';
      billingId: string;
    };

/** Comparação em tempo constante: compara digests SHA-256 (tamanho fixo, sem vazar o comprimento). */
export async function safeEqual(a: string | null, b: string | null): Promise<boolean> {
  if (!a || !b) return false;
  const enc = new TextEncoder();
  const [da, db] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const x = new Uint8Array(da);
  const y = new Uint8Array(db);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

/** Extrai id da cobrança e valor pago (centavos) de um evento `billing.paid`; null se não for. */
export function parseBillingPaid(payload: unknown): { billingId: string; paidCents: number | null } | null {
  const p = payload as { event?: unknown; data?: Record<string, unknown> } | null;
  if (p?.event !== 'billing.paid') return null;
  const b = (p.data?.billing ?? p.data) as Record<string, unknown> | undefined;
  if (typeof b?.id !== 'string' || !b.id) return null;
  const paid = b.paidAmount ?? b.amount;
  return { billingId: b.id, paidCents: Number.isInteger(paid) ? (paid as number) : null };
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | undefined => (v && typeof v === 'object' ? (v as Obj) : undefined);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/**
 * Eventos da API v2 (https://docs.abacatepay.com/pages/webhooks): o pedido é `data.checkout.id`, igual
 * em todas as renovações. 1º pagamento: checkout.completed. Renovações: subscription.renewed, com
 * `data.payment.id` novo a cada ciclo (chave de idempotência). undefined = não é evento v2.
 */
function parseV2Event(event: string, data: Obj | undefined): WebhookLifecycleEvent | null | undefined {
  const checkout = obj(data?.checkout) ?? obj(data?.transparent) ?? obj(data?.subscription);
  if (!checkout) return undefined;
  const billingId = str(checkout.id);
  if (!billingId) return null;
  const subscriptionId =
    str(obj(data?.subscription)?.id) || str(checkout.subscriptionId) || undefined;

  switch (event) {
    case 'checkout.completed':
    case 'transparent.completed': {
      const payer = obj(data?.payerInformation);
      const method = str(payer?.method).toUpperCase();
      const card = obj(payer?.CARD);
      const paid = checkout.paidAmount ?? checkout.amount;
      return {
        type: 'paid',
        billingId,
        paidCents: Number.isInteger(paid) ? (paid as number) : null,
        feeCents: Number.isInteger(checkout.platformFee) ? (checkout.platformFee as number) : 0,
        paymentMethod: method === 'CARD' ? 'card' : 'pix',
        cardBrand: str(card?.brand).toLowerCase() || undefined,
        cardLast4: /^\d{4}$/.test(str(card?.number)) ? str(card?.number) : undefined,
        ...(subscriptionId ? { subscriptionId } : {}),
      };
    }
    case 'subscription.renewed': {
      const paymentId = str(obj(data?.payment)?.id);
      return paymentId
        ? { type: 'renewed', billingId, paymentId, ...(subscriptionId ? { subscriptionId } : {}) }
        : null;
    }
    case 'subscription.payment_failed':
      return {
        type: 'past_due',
        billingId,
        failureReason: 'Falha na cobrança da renovação',
        ...(subscriptionId ? { subscriptionId } : {}),
      };
    case 'subscription.cancelled':
      return { type: 'canceled', billingId, ...(subscriptionId ? { subscriptionId } : {}) };
    case 'checkout.refunded':
    case 'transparent.refunded':
      return { type: 'refunded', billingId };
    case 'checkout.disputed':
    case 'transparent.disputed':
      return { type: 'disputed', billingId };
    default:
      // subscription.completed duplica o checkout.completed do 1º pagamento: ignorado de propósito.
      return null;
  }
}

/**
 * Interpreta todos os eventos do ciclo de vida da assinatura (PIX & Cartão de Crédito), v1 e v2.
 */
export function parseBillingWebhookEvent(payload: unknown): WebhookLifecycleEvent | null {
  const p = payload as { event?: unknown; data?: Record<string, unknown> } | null;
  if (!p || typeof p !== 'object' || typeof p.event !== 'string') return null;

  const v2 = parseV2Event(p.event, p.data);
  if (v2 !== undefined) return v2;

  const b = (p.data?.billing ?? p.data) as Record<string, unknown> | undefined;
  const billingId = typeof b?.id === 'string' ? b.id : '';
  if (!billingId) return null;

  if (p.event === 'billing.paid' || p.event === 'invoice.paid') {
    const rawPaid = b?.paidAmount ?? b?.amount;
    const paidCents = Number.isInteger(rawPaid) ? (rawPaid as number) : null;
    const feeCents = Number.isInteger(b?.fee) ? (b?.fee as number) : 0;
    const methodStr = String(b?.method || b?.paymentMethod || 'pix').toLowerCase();
    const paymentMethod: 'pix' | 'card' = methodStr.includes('card') ? 'card' : 'pix';

    const cardInfo = (b?.card || b?.creditCard) as Record<string, unknown> | undefined;
    const cardBrand = typeof cardInfo?.brand === 'string' ? cardInfo.brand.toLowerCase() : undefined;
    const cardLast4 = typeof cardInfo?.last4 === 'string' ? cardInfo.last4 : undefined;

    return {
      type: 'paid',
      billingId,
      paidCents,
      feeCents,
      paymentMethod,
      cardBrand,
      cardLast4,
    };
  }

  if (p.event === 'billing.overdue' || p.event === 'invoice.payment_failed') {
    const reason = typeof b?.failureReason === 'string' ? b.failureReason : 'Falha na cobrança do cartão';
    return {
      type: 'past_due',
      billingId,
      failureReason: reason,
    };
  }

  if (p.event === 'subscription.canceled' || p.event === 'customer.subscription.deleted') {
    return {
      type: 'canceled',
      billingId,
    };
  }

  if (p.event === 'billing.refunded') {
    return {
      type: 'refunded',
      billingId,
    };
  }

  // Disputa aberta ainda não é perda: só avisa. O estorno chega como billing.refunded.
  if (p.event === 'charge.dispute.created') {
    return {
      type: 'disputed',
      billingId,
    };
  }

  return null;
}

/** Decide se o pedido pode ser liquidado. O valor do pedido é a fonte da verdade. */
export function checkOrder(order: OrderRow | null, paidCents: number | null): OrderCheck {
  if (!order) return 'no_order';
  if (order.status === 'PAID') return 'already_paid';
  if (order.status !== 'PENDING') return 'not_pending';
  return paidCents === order.amount_cents ? 'ok' : 'amount_mismatch';
}
