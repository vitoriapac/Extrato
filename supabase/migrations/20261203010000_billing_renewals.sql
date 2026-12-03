-- =============================================================================
-- Renovação de assinatura (cartão recorrente)
-- =============================================================================
-- Na API v2 da AbacatePay o id do checkout é o mesmo em todas as renovações, então o
-- pedido já está PAID quando chega a 2ª cobrança e settle_billing_order a ignorava:
-- o Pro expirava em 31 dias mesmo com o cartão cobrando. Cada ciclo chega em
-- subscription.renewed com um data.payment.id novo, que vira a chave de idempotência
-- (o webhook reenvia o mesmo evento em até 7 tentativas).

CREATE TABLE IF NOT EXISTS public.billing_renewals (
  provider_payment_id TEXT PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES public.billing_orders(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.billing_renewals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.billing_renewals FROM anon, authenticated;

-- Estende o período a partir do vencimento atual (ou de agora, se já venceu). TRUE só na 1ª vez de cada pagamento.
CREATE OR REPLACE FUNCTION public.renew_billing_order(p_order_id UUID, p_payment_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_order public.billing_orders%ROWTYPE;
BEGIN
  IF p_payment_id IS NULL OR p_payment_id = '' THEN
    RAISE EXCEPTION 'payment_id obrigatório';
  END IF;

  SELECT * INTO v_order FROM public.billing_orders WHERE id = p_order_id;
  -- Só renova assinatura cujo 1º pagamento foi liquidado (nem reembolsada, nem pendente).
  IF NOT FOUND OR v_order.status <> 'PAID' THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.billing_renewals (provider_payment_id, order_id)
  VALUES (p_payment_id, p_order_id)
  ON CONFLICT (provider_payment_id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  UPDATE public.profiles
     SET plan_tier = 'pro',
         subscription_status = 'active',
         subscription_period_end = GREATEST(now(), COALESCE(subscription_period_end, now()))
           + (CASE v_order.plan_id WHEN 'pro_monthly' THEN 31 ELSE 366 END) * INTERVAL '1 day',
         updated_at = now()
   WHERE id = v_order.user_id;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.renew_billing_order(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.renew_billing_order(UUID, TEXT) TO service_role;
