-- =============================================================================
-- Reembolso em 7 dias (Art. 49 do CDC): pedido pelo app, estorno marcado pelo admin
-- =============================================================================
--   * refund_requests: um pedido por cobrança paga, gravado pela função refund-request.
--     A API da AbacatePay não estorna; o estorno é feito no painel dela, e o webhook
--     billing.refunded (ou o admin, por admin_mark_order_refunded) fecha o pedido.
--   * admin_mark_order_refunded(): mesma regra do webhook billing.refunded, com auditoria.
--   * profiles.payment_method: o webhook só gravava no cartão; preenche os PIX já pagos.

CREATE TABLE IF NOT EXISTS public.refund_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.billing_orders(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason TEXT CHECK (reason IS NULL OR char_length(reason) <= 500),
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'refunded', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

-- Só o service_role (Edge Functions) lê e grava: RLS ligado e sem policies.
ALTER TABLE public.refund_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.refund_requests FROM anon, authenticated;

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
  v_result TEXT := 'refunded';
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

  -- Igual ao webhook: outro pedido pago ainda cobre o período, então o Pro fica.
  IF EXISTS (
    SELECT 1 FROM public.billing_orders
     WHERE user_id = v_order.user_id AND status = 'PAID' AND id <> p_order_id
  ) THEN
    v_result := 'refunded_kept_pro';
  ELSE
    UPDATE public.profiles
       SET plan_tier = 'free', subscription_status = 'canceled', auto_renew = false, updated_at = now()
     WHERE id = v_order.user_id;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_user_id, target_user_id, action, reason, metadata)
  VALUES (
    p_admin_id::text,
    v_order.user_id::text,
    'order_refunded',
    p_reason,
    jsonb_build_object('order_id', p_order_id, 'amount_cents', v_order.amount_cents, 'result', v_result)
  );

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_mark_order_refunded(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_mark_order_refunded(UUID, UUID, TEXT) TO service_role;

-- PIX pagos antes da correção do webhook ficaram sem forma de pagamento no perfil.
UPDATE public.profiles p
   SET payment_method = o.payment_method, updated_at = now()
  FROM (
    SELECT DISTINCT ON (user_id) user_id, payment_method
      FROM public.billing_orders
     WHERE status = 'PAID' AND payment_method IS NOT NULL
     ORDER BY user_id, paid_at DESC NULLS LAST
  ) o
 WHERE p.id = o.user_id AND p.payment_method IS NULL;
