-- =============================================================================
-- Programa de Indicação (+30 dias para ambos) e ciclo de vida SaaS estendido
-- =============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS referral_code TEXT;

UPDATE public.profiles
   SET referral_code = upper(substr(md5(id::text || ':extrato-ref-v1'), 1, 8))
 WHERE referral_code IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_referral_code_uidx
  ON public.profiles (referral_code)
  WHERE referral_code IS NOT NULL;

ALTER TABLE public.billing_orders
  ADD COLUMN IF NOT EXISTS referred_by_code TEXT;

CREATE TABLE IF NOT EXISTS public.referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  referred_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  referral_code TEXT NOT NULL,
  trigger_order_id UUID REFERENCES public.billing_orders(id) ON DELETE SET NULL,
  reward_days INTEGER NOT NULL DEFAULT 30 CHECK (reward_days BETWEEN 1 AND 90),
  status TEXT NOT NULL DEFAULT 'rewarded' CHECK (status IN ('pending', 'rewarded', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  rewarded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT referrals_no_self CHECK (referrer_id <> referred_id),
  CONSTRAINT referrals_unique_referred UNIQUE (referred_id)
);

CREATE INDEX IF NOT EXISTS referrals_referrer_id_idx
  ON public.referrals (referrer_id);

CREATE INDEX IF NOT EXISTS referrals_trigger_order_id_idx
  ON public.referrals (trigger_order_id)
  WHERE trigger_order_id IS NOT NULL;

ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS referrals_select_own ON public.referrals;
CREATE POLICY referrals_select_own
  ON public.referrals
  FOR SELECT
  TO authenticated
  USING ((SELECT public.current_profile_id()) IN (referrer_id, referred_id));

REVOKE ALL ON public.referrals FROM PUBLIC, anon;
GRANT SELECT ON public.referrals TO authenticated;
GRANT ALL ON public.referrals TO service_role;

-- ensure_profile: garante referral_code no perfil e devolve métricas de indicação.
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
    'trialUsed', v_profile.trial_used_at IS NOT NULL,
    'referralCode', v_profile.referral_code,
    'referralConvertedCount', v_ref_count,
    'referralBonusDays', v_ref_days
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_profile(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_profile(TEXT, TEXT) TO authenticated, service_role;

-- settle_billing_order: preserva acúmulo de dias ao renovar e aplica bônus de 30 dias em indicações.
CREATE OR REPLACE FUNCTION public.settle_billing_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_order public.billing_orders%ROWTYPE;
  v_referrer_id UUID;
  v_referral_id UUID;
BEGIN
  UPDATE public.billing_orders
     SET status = 'PAID', paid_at = now()
   WHERE id = p_order_id AND status = 'PENDING'
  RETURNING * INTO v_order;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  UPDATE public.profiles
     SET plan_tier = 'pro',
         subscription_status = 'active',
         subscription_period_end = (CASE
             WHEN plan_tier IN ('pro', 'mentor') AND subscription_status = 'active'
               THEN GREATEST(now(), COALESCE(subscription_period_end, now()))
             ELSE now()
           END)
           + (CASE v_order.plan_id WHEN 'pro_monthly' THEN 31 ELSE 366 END) * INTERVAL '1 day',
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

-- Telemetria: inclui eventos de indicação, prévia de PDF e CTA do banner de trial/PIX.
CREATE OR REPLACE FUNCTION public.sanitize_app_usage_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_props JSONB := '{}'::jsonb;
  v_key TEXT;
  v_limit INTEGER;
  v_raw TEXT;
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.event_name NOT IN (
    'landing_cta_click', 'app_opened', 'tab_viewed',
    'study_session_completed', 'paywall_opened', 'pro_checkout_started',
    'pro_waitlist_joined', 'cloud_sync_manual', 'weekly_digest_opt_in_changed',
    'weekly_share_card_opened', 'pro_trial_started', 'pro_cancel_reason',
    'referral_link_copied', 'pdf_preview_opened', 'trial_banner_cta_clicked'
  ) THEN
    RAISE EXCEPTION 'evento de telemetria desconhecido' USING ERRCODE = '22023';
  END IF;

  NEW.user_id := public.current_profile_id();
  NEW.occurred_on := CURRENT_DATE;
  NEW.created_at := now();
  NEW.feature_key := CASE
    WHEN NEW.feature_key ~ '^[a-z0-9_:\-]{1,64}$' THEN NEW.feature_key
    ELSE NULL
  END;

  IF NEW.event_name = 'study_session_completed' AND jsonb_typeof(NEW.properties) = 'object' THEN
    FOREACH v_key IN ARRAY ARRAY['minutes', 'questions', 'correct', 'reviews', 'secondsSinceFirstOpen'] LOOP
      v_limit := CASE v_key WHEN 'minutes' THEN 720 WHEN 'secondsSinceFirstOpen' THEN 86400 ELSE 500 END;
      v_raw := NEW.properties ->> v_key;
      IF v_raw ~ '^\d{1,6}$' AND v_raw::INTEGER <= v_limit THEN
        v_props := v_props || jsonb_build_object(v_key, v_raw::INTEGER);
      END IF;
    END LOOP;
    IF (v_props ->> 'correct')::INTEGER > COALESCE((v_props ->> 'questions')::INTEGER, 0) THEN
      v_props := v_props - 'correct';
    END IF;
  ELSIF NEW.event_name = 'pro_cancel_reason' THEN
    IF NEW.properties ->> 'reason' IN ('price', 'not_using', 'missing_feature', 'passed_exam', 'other') THEN
      v_props := jsonb_build_object('reason', NEW.properties ->> 'reason');
    END IF;
  ELSIF jsonb_typeof(NEW.properties) = 'object' AND octet_length(NEW.properties::text) <= 2048 THEN
    v_props := NEW.properties;
  END IF;
  NEW.properties := v_props;

  IF (
    SELECT count(*) FROM public.app_usage_events
     WHERE user_id = NEW.user_id AND occurred_on = NEW.occurred_on
  ) >= 500 THEN
    RAISE EXCEPTION 'limite diário de eventos atingido' USING ERRCODE = '54000';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sanitize_app_usage_event() FROM PUBLIC, anon, authenticated;
