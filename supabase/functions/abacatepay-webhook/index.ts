/**
 * Supabase Edge Function: abacatepay-webhook
 *
 * Recebe eventos de ciclo de vida da AbacatePay (PIX e Cartão de Crédito).
 * - billing.paid: Liquida o pedido atomicamente via RPC settle_billing_order
 * - billing.overdue / invoice.payment_failed: Marca 'past_due' só se o período já pago terminou
 *   (cobrança de renovação falha não corta um Pro que ainda tem dias pagos)
 * - subscription.canceled: Marca 'canceled'
 * - billing.refunded: Marca REFUNDED e revoga o Pro se o pedido estava pago, salvo se houver outro pedido pago
 * - charge.dispute.created: só registra aviso (não revoga)
 * E-mails (uma vez por chave, falha não afeta a resposta): ativação no 1º pagamento, extrato do período nas renovações (cartão ou novo PIX), aviso a quem indicou, reembolso concluído, renovação cancelada.
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { createClient } from '../_shared/supabase.ts';
import {
  checkOrder,
  MAX_BODY_BYTES,
  parseBillingWebhookEvent,
  safeEqual,
} from '../_shared/webhook-logic.ts';
import { sendRenewalCanceledEmail, sendUserEmailOnce } from '../_shared/user-email.ts';
import { PRO_PRODUCTS, type ProPlanKey } from '../_shared/abacatepay-v2.ts';
import { sendPaymentEmail } from '../_shared/payment-email.ts';
import {
  buildReferralRewardEmail,
  buildRefundCompletedEmail,
} from '../_shared/weekly-digest.ts';

const internalError = () => Response.json({ error: 'Falha interna.' }, { status: 500 });

serveWithAlerts('abacatepay-webhook', async (req: Request) => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405 });
  }

  // A AbacatePay envia o segredo no header X-Webhook-Secret e em ?webhookSecret= (docs v2, Segurança).
  const expectedSecret = Deno.env.get('ABACATEPAY_WEBHOOK_SECRET');
  const providedSecret =
    req.headers.get('x-webhook-secret') ?? new URL(req.url).searchParams.get('webhookSecret');
  if (!expectedSecret || !(await safeEqual(providedSecret, expectedSecret))) {
    return Response.json({ error: 'Assinatura de webhook inválida.' }, { status: 401 });
  }

  const tooBig = () => Response.json({ error: 'Corpo grande demais.' }, { status: 413 });
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return tooBig();
  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return tooBig();

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return Response.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const event = parseBillingWebhookEvent(payload);
  if (!event) return Response.json({ received: true, ignored: true });

  const supabaseAdmin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  const { data: order, error: orderError } = await supabaseAdmin
    .from('billing_orders')
    .select('id, user_id, status, amount_cents, plan_id, provider_subscription_id')
    .eq('provider_billing_id', event.billingId)
    .maybeSingle();

  if (orderError) {
    console.error('webhook: falha ao buscar pedido', orderError.message);
    return Response.json({ error: 'Falha interna.' }, { status: 500 });
  }

  if (event.type === 'paid') {
    const check = checkOrder(order, event.paidCents);
    if (check !== 'ok' && check !== 'already_paid') {
      console.warn('webhook ignorado:', check, event.billingId);
      return Response.json({ received: true, ignored: true });
    }
    // Reenvio de pedido já pago: não liquida de novo, mas refaz os e-mails (cada um sai uma vez só
    // pela chave), caso a execução anterior tenha caído entre a liquidação e o envio.
    if (check === 'ok') {
      // Atualiza metadados do pagamento em billing_orders
      const resolvedSubId = event.subscriptionId || order?.provider_subscription_id || null;
      const { error: metaError } = await supabaseAdmin
        .from('billing_orders')
        .update({
          fee_cents: event.feeCents || 0,
          payment_method: event.paymentMethod,
          ...(resolvedSubId ? { provider_subscription_id: resolvedSubId } : {}),
        })
        .eq('id', order!.id);
      if (metaError) {
        console.error('webhook: falha ao gravar metadados do pagamento', metaError.message);
        return internalError();
      }

      const { error: settleError } = await supabaseAdmin.rpc('settle_billing_order', {
        p_order_id: order!.id,
      });
      if (settleError) {
        console.error('webhook: falha ao liquidar pedido', settleError.message);
        return Response.json({ error: 'Falha interna.' }, { status: 500 });
      }

      // PIX: grava a forma de pagamento no perfil (o painel da conta mostra "PIX").
      if (event.paymentMethod === 'pix' && order?.user_id) {
        const { error: pixError } = await supabaseAdmin
          .from('profiles')
          .update({ payment_method: 'pix', updated_at: new Date().toISOString() })
          .eq('id', order.user_id);
        if (pixError) console.error('webhook: falha ao gravar PIX no perfil', pixError.message);
      }

      // Se pago com cartão, grava marca, últimos 4 dígitos e se há recorrência mensal automática
      if (event.paymentMethod === 'card' && order?.user_id) {
        const isRecurringCard = order.plan_id === 'pro_monthly';
        const { error: cardError } = await supabaseAdmin
          .from('profiles')
          .update({
            payment_method: 'card',
            auto_renew: isRecurringCard,
            cancel_at_period_end: false,
            subscription_paused_until: null,
            card_brand: event.cardBrand || null,
            card_last4: event.cardLast4 || null,
            ...(resolvedSubId ? { provider_subscription_id: resolvedSubId } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq('id', order.user_id);
        if (cardError) {
          // O pedido já foi liquidado (idempotente): só os dados do cartão ficaram de fora.
          console.error('webhook: falha ao gravar cartão no perfil', cardError.message);
        }
      }
    }

    // E-mail depois de liquidar (o perfil já traz o novo fim do período). Quem já tinha outro pedido
    // pago está renovando (ex.: novo PIX): recebe o extrato do período em vez da ativação.
    if (order?.user_id) {
      const { count: previousPaid } = await supabaseAdmin
        .from('billing_orders')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', order.user_id)
        .eq('status', 'PAID')
        .neq('id', order.id);
      await sendPaymentEmail(supabaseAdmin, {
        userId: order.user_id,
        key: `pro-receipt-${order.id}`,
        planId: order.plan_id,
        amountCents: order.amount_cents,
        paymentMethod: event.paymentMethod,
        renewal: (previousPaid ?? 0) > 0,
      });

      // settle_billing_order cria a indicação e soma os dias a quem indicou: avisa essa pessoa.
      const { data: referral } = await supabaseAdmin
        .from('referrals')
        .select('id, referrer_id, reward_days')
        .eq('trigger_order_id', order.id)
        .eq('status', 'rewarded')
        .maybeSingle();
      if (referral?.referrer_id) {
        await sendUserEmailOnce(supabaseAdmin, referral.referrer_id, 'referral_rewarded', profile => ({
          key: `referral-reward-${referral.id}`,
          content: buildReferralRewardEmail(profile.display_name, referral.reward_days, profile.subscription_period_end),
        }));
      }
    }

    return Response.json(check === 'ok' ? { received: true } : { received: true, ignored: true });
  }

  if (event.type === 'renewed') {
    if (!order) {
      console.warn('webhook ignorado: renovação sem pedido', event.billingId);
      return Response.json({ received: true, ignored: true });
    }
    const { data: renewed, error: renewError } = await supabaseAdmin.rpc('renew_billing_order', {
      p_order_id: order.id,
      p_payment_id: event.paymentId,
    });
    if (renewError) {
      console.error('webhook: falha ao renovar', renewError.message);
      return internalError();
    }
    // Extrato do período a cada renovação automática (a chave leva o pagamento: um por cobrança).
    if (renewed && order.user_id) {
      const planId = order.plan_id as ProPlanKey;
      await sendPaymentEmail(supabaseAdmin, {
        userId: order.user_id,
        key: `pro-receipt-${order.id}-${event.paymentId}`,
        planId: order.plan_id,
        amountCents: PRO_PRODUCTS[planId]?.priceCents ?? order.amount_cents,
        paymentMethod: 'card',
        renewal: true,
      });
    }
    return Response.json({ received: true, status: renewed ? 'renewed' : 'renewal_ignored' });
  }

  if (event.type === 'past_due' && order?.user_id) {
    const now = new Date().toISOString();
    // Só vira past_due quando não há mais período pago: antes disso o Pro segue valendo até o vencimento.
    const { error: statusError } = await supabaseAdmin
      .from('profiles')
      .update({ subscription_status: 'past_due', updated_at: now })
      .eq('id', order.user_id)
      .or(`subscription_period_end.is.null,subscription_period_end.lt.${now}`);
    if (statusError) {
      console.error('webhook: falha ao marcar past_due', statusError.message);
      return internalError();
    }

    const { error: reasonError } = await supabaseAdmin
      .from('billing_orders')
      .update({
        failure_reason: event.failureReason || 'Cobrança não autorizada',
      })
      .eq('id', order.id);
    if (reasonError) {
      console.error('webhook: falha ao gravar motivo da falha', reasonError.message);
      return internalError();
    }

    return Response.json({ received: true, status: 'past_due' });
  }

  if (event.type === 'disputed') {
    console.warn('webhook: disputa aberta, nenhuma ação automática', event.billingId);
    return Response.json({ received: true, status: 'disputed' });
  }

  // Conta excluída deixa o pedido sem dono (user_id nulo); o estorno ainda fecha o pedido.
  if (event.type === 'refunded' && order) {
    // O gatilho billing_orders_apply_refund (só em PAID -> REFUNDED) tira os dias do pedido e da
    // indicação e volta ao Free se vencer. Pedido nunca pago não revoga nada.
    const { error: refundError } = await supabaseAdmin
      .from('billing_orders')
      .update({ status: 'REFUNDED' })
      .eq('id', order.id);
    if (refundError) {
      console.error('webhook: falha ao marcar reembolso', refundError.message);
      return internalError();
    }
    // Fecha o pedido de reembolso feito pelo app, se houver.
    const { error: requestError } = await supabaseAdmin
      .from('refund_requests')
      .update({ status: 'refunded', resolved_at: new Date().toISOString() })
      .eq('order_id', order.id)
      .eq('status', 'requested');
    if (requestError) console.error('webhook: falha ao fechar pedido de reembolso', requestError.message);

    if (order.status === 'PAID' && order.user_id) {
      await sendUserEmailOnce(supabaseAdmin, order.user_id, 'subscription_refunded', profile => ({
        key: `refund-completed-${order.id}`,
        content: buildRefundCompletedEmail(profile.display_name, order.amount_cents),
      }));
    }

    return Response.json({ received: true, status: order.status === 'PAID' ? 'refunded' : 'refunded_unpaid' });
  }

  if (event.type === 'canceled' && order?.user_id) {
    const { error: cancelError } = await supabaseAdmin
      .from('profiles')
      .update({
        auto_renew: false,
        cancel_at_period_end: true,
        updated_at: new Date().toISOString(),
      })
      .eq('id', order.user_id);
    if (cancelError) {
      console.error('webhook: falha ao registrar cancelamento', cancelError.message);
      return internalError();
    }
    await sendRenewalCanceledEmail(supabaseAdmin, order.user_id);

    return Response.json({ received: true, status: 'canceled' });
  }

  return Response.json({ received: true });
});
