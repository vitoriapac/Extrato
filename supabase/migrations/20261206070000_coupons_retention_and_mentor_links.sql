-- =============================================================================
-- Cupons/Campanhas + Eventos de Cancelamento/Retenção 20% + Links Somente-Leitura Mentor
-- =============================================================================

-- 1. Tabela de cupons promocionais e retenção (acessada apenas via service_role).
CREATE TABLE IF NOT EXISTS public.promo_coupons (
  code TEXT PRIMARY KEY CHECK (code ~ '^[A-Z0-9_-]{3,32}$'),
  discount_kind TEXT NOT NULL DEFAULT 'PERCENTAGE' CHECK (discount_kind IN ('PERCENTAGE', 'FIXED')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  max_redeems INTEGER NOT NULL DEFAULT -1,
  redeems_count INTEGER NOT NULL DEFAULT 0 CHECK (redeems_count >= 0),
  applicable_plans TEXT[] NULL,
  restricted_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NULL,
  campaign_tag TEXT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.promo_coupons ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS promo_coupons_restricted_user_idx
  ON public.promo_coupons (restricted_user_id)
  WHERE restricted_user_id IS NOT NULL;

-- 2. Auditoria de cupons e campanhas nos pedidos de cobrança.
ALTER TABLE public.billing_orders
  ADD COLUMN IF NOT EXISTS coupon_code TEXT,
  ADD COLUMN IF NOT EXISTS discount_cents INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS campaign_tag TEXT;

CREATE INDEX IF NOT EXISTS billing_orders_coupon_code_idx
  ON public.billing_orders (coupon_code)
  WHERE coupon_code IS NOT NULL;

-- 3. settle_billing_order: preserva 31/183/366 dias + indicação e incrementa uso do cupom no PAID.
CREATE OR REPLACE FUNCTION public.settle_billing_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_order public.billing_orders%ROWTYPE;
  v_referrer_id UUID;
  v_referral_id UUID;
  v_duration_days INTEGER;
BEGIN
  UPDATE public.billing_orders
     SET status = 'PAID', paid_at = now()
   WHERE id = p_order_id AND status = 'PENDING'
  RETURNING * INTO v_order;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  IF v_order.coupon_code IS NOT NULL THEN
    UPDATE public.promo_coupons
       SET redeems_count = redeems_count + 1
     WHERE code = v_order.coupon_code;
  END IF;

  v_duration_days := CASE v_order.plan_id
    WHEN 'pro_monthly' THEN 31
    WHEN 'pro_semiannual' THEN 183
    ELSE 366
  END;

  UPDATE public.profiles
     SET plan_tier = 'pro',
         subscription_status = 'active',
         subscription_period_end = (CASE
             WHEN plan_tier IN ('pro', 'mentor') AND subscription_status = 'active'
               THEN GREATEST(now(), COALESCE(subscription_period_end, now()))
             ELSE now()
           END)
           + v_duration_days * INTERVAL '1 day',
         updated_at = now()
   WHERE id = v_order.user_id;

  IF v_order.referred_by_code IS NOT NULL AND v_order.referred_by_code ~ '^[A-Z0-9]{6,12}$' THEN
    SELECT id INTO v_referrer_id
      FROM public.profiles
     WHERE referral_code = v_order.referred_by_code
       AND id <> v_order.user_id
     LIMIT 1;

    IF v_referrer_id IS NOT NULL THEN
      INSERT INTO public.referrals (
        referrer_id,
        referred_id,
        referral_code,
        trigger_order_id,
        reward_days,
        status,
        rewarded_at
      )
      VALUES (
        v_referrer_id,
        v_order.user_id,
        v_order.referred_by_code,
        v_order.id,
        30,
        'rewarded',
        now()
      )
      ON CONFLICT (referred_id) DO NOTHING
      RETURNING id INTO v_referral_id;

      IF v_referral_id IS NOT NULL THEN
        UPDATE public.profiles
           SET subscription_period_end = GREATEST(now(), COALESCE(subscription_period_end, now())) + INTERVAL '30 days',
               updated_at = now()
         WHERE id = v_order.user_id;

        UPDATE public.profiles
           SET plan_tier = 'pro',
               subscription_status = 'active',
               subscription_period_end = (CASE
                   WHEN plan_tier IN ('pro', 'mentor') AND subscription_status IN ('active', 'trialing')
                     THEN GREATEST(now(), COALESCE(subscription_period_end, now()))
                   ELSE now()
                 END) + INTERVAL '30 days',
               updated_at = now()
         WHERE id = v_referrer_id;
      END IF;
    END IF;
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.settle_billing_order(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_billing_order(UUID) TO service_role;

-- 4. Registro de eventos de cancelamento / pausa / resgate do desconto de 20%.
CREATE TABLE IF NOT EXISTS public.cancellation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason_code TEXT NULL,
  action_taken TEXT NOT NULL CHECK (action_taken IN ('cancel_auto_renew', 'pause_auto_renew', 'claim_retention_discount')),
  offer_coupon_code TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.cancellation_events ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS cancellation_events_user_created_idx
  ON public.cancellation_events (user_id, created_at DESC);

-- 5. Links somente-leitura revogáveis para compartilhamento com Mentor (Ideia 8).
CREATE TABLE IF NOT EXISTS public.mentor_share_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT 'Acompanhamento semanal',
  snapshot JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  last_viewed_at TIMESTAMPTZ NULL,
  view_count INTEGER NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.mentor_share_links ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS mentor_share_links_user_idx
  ON public.mentor_share_links (user_id);

CREATE INDEX IF NOT EXISTS mentor_share_links_active_token_idx
  ON public.mentor_share_links (token_hash)
  WHERE revoked_at IS NULL;
