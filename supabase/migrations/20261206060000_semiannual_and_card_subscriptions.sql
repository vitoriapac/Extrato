-- =============================================================================
-- Ideia 4 (Plano Semestral 183 dias) + Ideia 1 (Cartão recorrente e autoatendimento)
-- =============================================================================

-- 1. Atualiza CHECK de plan_id em billing_orders para incluir 'pro_semiannual'.
DO $$
DECLARE
  v_constraint TEXT;
BEGIN
  FOR v_constraint IN
    SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = 'public'
       AND t.relname = 'billing_orders'
       AND c.contype = 'c'
       AND pg_get_constraintdef(c.oid) LIKE '%plan_id%'
  LOOP
    EXECUTE format('ALTER TABLE public.billing_orders DROP CONSTRAINT IF EXISTS %I', v_constraint);
  END LOOP;
END $$;

ALTER TABLE public.billing_orders
  ADD CONSTRAINT billing_orders_plan_id_check
  CHECK (plan_id IN ('pro_monthly', 'pro_semiannual', 'pro_annual'));

-- 2. Metadados de assinatura recorrente e pausa sem perda de histórico.
ALTER TABLE public.billing_orders
  ADD COLUMN IF NOT EXISTS provider_subscription_id TEXT;

CREATE INDEX IF NOT EXISTS billing_orders_provider_subscription_id_idx
  ON public.billing_orders (provider_subscription_id)
  WHERE provider_subscription_id IS NOT NULL;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS provider_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS subscription_paused_until TIMESTAMPTZ;

-- 3. ensure_profile: inclui flags de cartão/renovação automática para Minha Conta.
CREATE OR REPLACE FUNCTION public.ensure_profile(p_email TEXT DEFAULT NULL, p_display_name TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id UUID := public.current_profile_id();
  v_jwt_email TEXT := left(NULLIF(trim(auth.jwt() ->> 'email'), ''), 254);
  v_hint_email TEXT := left(COALESCE(NULLIF(trim(p_email), ''), ''), 254);
  v_default_ref TEXT;
  v_profile public.profiles%ROWTYPE;
  v_ref_count INTEGER := 0;
  v_ref_days INTEGER := 0;
BEGIN
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;

  v_default_ref := upper(substr(md5(v_id::text || ':extrato-ref-v1'), 1, 8));

  INSERT INTO public.profiles (id, email, email_verified, display_name, referral_code)
  VALUES (
    v_id,
    COALESCE(v_jwt_email, v_hint_email),
    v_jwt_email IS NOT NULL,
    left(NULLIF(trim(p_display_name), ''), 120),
    v_default_ref
  )
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.profiles
     SET referral_code = COALESCE(referral_code, v_default_ref),
         updated_at = CASE WHEN referral_code IS NULL THEN now() ELSE updated_at END
   WHERE id = v_id AND referral_code IS NULL;

  IF v_jwt_email IS NOT NULL THEN
    UPDATE public.profiles SET email = v_jwt_email, email_verified = true, updated_at = now()
     WHERE id = v_id AND (email IS DISTINCT FROM v_jwt_email OR NOT email_verified);
  ELSIF v_hint_email <> '' THEN
    UPDATE public.profiles SET email = v_hint_email, updated_at = now()
     WHERE id = v_id AND email = '' AND NOT email_verified;
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_id;

  SELECT count(*)::INTEGER, COALESCE(sum(reward_days), 0)::INTEGER
    INTO v_ref_count, v_ref_days
    FROM public.referrals
   WHERE referrer_id = v_id AND status = 'rewarded';

  RETURN jsonb_build_object(
    'id', v_profile.id,
    'email', v_profile.email,
    'emailVerified', v_profile.email_verified,
    'displayName', v_profile.display_name,
    'role', v_profile.role,
    'planTier', v_profile.plan_tier,
    'subscriptionStatus', v_profile.subscription_status,
    'subscriptionPeriodEnd', v_profile.subscription_period_end,
    'paymentMethod', v_profile.payment_method,
    'autoRenew', v_profile.auto_renew,
    'cancelAtPeriodEnd', v_profile.cancel_at_period_end,
    'cardBrand', v_profile.card_brand,
    'cardLast4', v_profile.card_last4,
    'subscriptionPausedUntil', v_profile.subscription_paused_until,
    'trialUsed', v_profile.trial_used_at IS NOT NULL,
    'referralCode', v_profile.referral_code,
    'referralConvertedCount', v_ref_count,
    'referralBonusDays', v_ref_days
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_profile(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_profile(TEXT, TEXT) TO authenticated, service_role;

-- 4. settle_billing_order: suporta 31d (mensal), 183d (semestral) e 366d (anual) + bônus de indicação.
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

-- 5. renew_billing_order: suporta 31d / 183d / 366d.
CREATE OR REPLACE FUNCTION public.renew_billing_order(p_order_id UUID, p_payment_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_order public.billing_orders%ROWTYPE;
  v_duration_days INTEGER;
BEGIN
  IF p_payment_id IS NULL OR p_payment_id = '' THEN
    RAISE EXCEPTION 'payment_id obrigatório';
  END IF;

  SELECT * INTO v_order FROM public.billing_orders WHERE id = p_order_id;
  IF NOT FOUND OR v_order.status <> 'PAID' THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.billing_renewals (provider_payment_id, order_id)
  VALUES (p_payment_id, p_order_id)
  ON CONFLICT (provider_payment_id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  v_duration_days := CASE v_order.plan_id
    WHEN 'pro_monthly' THEN 31
    WHEN 'pro_semiannual' THEN 183
    ELSE 366
  END;

  UPDATE public.profiles
     SET plan_tier = 'pro',
         subscription_status = 'active',
         subscription_period_end = GREATEST(now(), COALESCE(subscription_period_end, now()))
           + v_duration_days * INTERVAL '1 day',
         updated_at = now()
   WHERE id = v_order.user_id;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.renew_billing_order(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.renew_billing_order(UUID, TEXT) TO service_role;

-- 6. apply_order_refund: estorna os dias exatos do plano (31 / 183 / 366) + indicação.
CREATE OR REPLACE FUNCTION public.apply_order_refund()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_ref public.referrals%ROWTYPE;
  v_duration_days INTEGER;
BEGIN
  v_duration_days := CASE NEW.plan_id
    WHEN 'pro_monthly' THEN 31
    WHEN 'pro_semiannual' THEN 183
    ELSE 366
  END;

  UPDATE public.profiles
     SET subscription_period_end = subscription_period_end - v_duration_days * INTERVAL '1 day',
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
