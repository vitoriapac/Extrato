-- =============================================================================
-- Estorno de pedido: uma regra só, num gatilho em billing_orders.
-- Cobre os dois caminhos de estorno (webhook billing.refunded e admin_mark_order_refunded),
-- que só mudam billing_orders.status de PAID para REFUNDED.
--
-- 1. Tira do vencimento os dias que o pedido somou (31 no mensal, 366 no anual).
--    Antes, quem tinha qualquer pedido PAID mais antigo mantinha o Pro inteiro: renovar
--    no mensal e pedir reembolso dava 31 dias de graça (366 no anual).
-- 2. Se o pedido gerou uma indicação, revoga e tira os dias de bônus dos dois.
--    A linha em referrals fica 'revoked' e, por referred_id ser único, o indicado não
--    pode ser indicado de novo.
-- 3. Se o vencimento cair no passado, volta ao Free na hora.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.apply_order_refund()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_ref public.referrals%ROWTYPE;
BEGIN
  UPDATE public.profiles
     SET subscription_period_end = subscription_period_end
           - (CASE NEW.plan_id WHEN 'pro_monthly' THEN 31 ELSE 366 END) * INTERVAL '1 day',
         updated_at = now()
   WHERE id = NEW.user_id
     AND subscription_period_end IS NOT NULL;

  UPDATE public.referrals
     SET status = 'revoked'
   WHERE trigger_order_id = NEW.id AND status = 'rewarded'
  RETURNING * INTO v_ref;

  IF FOUND THEN
    UPDATE public.profiles
       SET subscription_period_end = subscription_period_end - v_ref.reward_days * INTERVAL '1 day',
           updated_at = now()
     WHERE id IN (v_ref.referrer_id, v_ref.referred_id)
       AND subscription_period_end IS NOT NULL;
  END IF;

  -- Mentor e Pro dado pelo admin sem vencimento (NULL) não são tocados.
  UPDATE public.profiles
     SET plan_tier = 'free',
         subscription_status = 'canceled',
         auto_renew = false,
         updated_at = now()
   WHERE id IN (NEW.user_id, v_ref.referrer_id, v_ref.referred_id)
     AND plan_tier = 'pro'
     AND subscription_period_end <= now();

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_order_refund() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS billing_orders_revoke_referral ON public.billing_orders;
DROP TRIGGER IF EXISTS billing_orders_apply_refund ON public.billing_orders;
CREATE TRIGGER billing_orders_apply_refund
  AFTER UPDATE OF status ON public.billing_orders
  FOR EACH ROW
  WHEN (OLD.status = 'PAID' AND NEW.status = 'REFUNDED')
  EXECUTE FUNCTION public.apply_order_refund();

-- O gatilho já faz a parte do perfil; a RPC só fecha o pedido e audita.
CREATE OR REPLACE FUNCTION public.admin_mark_order_refunded(
  p_admin_id UUID,
  p_order_id UUID,
  p_reason TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_order public.billing_orders%ROWTYPE;
BEGIN
  IF NOT public.is_admin(p_admin_id) THEN
    RAISE EXCEPTION 'Acesso negado: operador não possui privilégios de administrador.';
  END IF;
  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'Motivo do estorno é obrigatório para auditoria.';
  END IF;

  SELECT * INTO v_order FROM public.billing_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido não encontrado.';
  END IF;
  IF v_order.status <> 'PAID' THEN
    RAISE EXCEPTION 'Só um pedido pago pode ser marcado como estornado.';
  END IF;

  UPDATE public.billing_orders SET status = 'REFUNDED' WHERE id = p_order_id;
  UPDATE public.refund_requests SET status = 'refunded', resolved_at = now()
   WHERE order_id = p_order_id AND status = 'requested';

  INSERT INTO public.admin_audit_logs (admin_user_id, target_user_id, action, reason, metadata)
  VALUES (
    p_admin_id::text,
    v_order.user_id::text,
    'order_refunded',
    p_reason,
    jsonb_build_object('order_id', p_order_id, 'amount_cents', v_order.amount_cents, 'result', 'refunded')
  );

  RETURN 'refunded';
END;
$$;

REVOKE ALL ON FUNCTION public.admin_mark_order_refunded(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_mark_order_refunded(UUID, UUID, TEXT) TO service_role;

