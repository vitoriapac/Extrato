-- =============================================================================
-- Teste grátis do Pro por 7 dias, sem cartão (PLANO-EVOLUCAO-SAAS 2.2)
-- =============================================================================
--   * profiles.trial_used_at: marca o uso do teste; um teste por perfil, para sempre.
--   * start_pro_trial(): liga o teste para quem nunca usou e não tem Pro ativo.
--     O vencimento é automático: has_active_pro e o app conferem
--     subscription_period_end; o cron só devolve o perfil a 'free' depois.
--   * ensure_profile passa a devolver trialUsed, para o paywall esconder o botão.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS trial_used_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.start_pro_trial()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id UUID := public.current_profile_id();
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;

  -- FOR UPDATE: dois cliques simultâneos não abrem dois testes.
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_profile.trial_used_at IS NOT NULL THEN
    RAISE EXCEPTION 'trial_already_used' USING ERRCODE = 'P0001';
  END IF;
  IF public.has_active_pro(v_id) THEN
    RAISE EXCEPTION 'already_pro' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.profiles
     SET plan_tier = 'pro',
         subscription_status = 'trialing',
         subscription_period_end = now() + INTERVAL '7 days',
         auto_renew = false,
         trial_used_at = now(),
         updated_at = now()
   WHERE id = v_id
  RETURNING * INTO v_profile;

  RETURN jsonb_build_object(
    'planTier', v_profile.plan_tier,
    'subscriptionStatus', v_profile.subscription_status,
    'subscriptionPeriodEnd', v_profile.subscription_period_end,
    'trialUsed', true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.start_pro_trial() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_pro_trial() TO authenticated, service_role;

-- ensure_profile: igual à 20261204000000, mais trialUsed no retorno.
CREATE OR REPLACE FUNCTION public.ensure_profile(p_email TEXT DEFAULT NULL, p_display_name TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id UUID := public.current_profile_id();
  v_jwt_email TEXT := left(NULLIF(trim(auth.jwt() ->> 'email'), ''), 254);
  v_hint_email TEXT := left(COALESCE(NULLIF(trim(p_email), ''), ''), 254);
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;

  INSERT INTO public.profiles (id, email, email_verified, display_name)
  VALUES (
    v_id,
    COALESCE(v_jwt_email, v_hint_email),
    v_jwt_email IS NOT NULL,
    left(NULLIF(trim(p_display_name), ''), 120)
  )
  ON CONFLICT (id) DO NOTHING;

  -- Só escreve quando muda: as Edge Functions chamam isto a cada request.
  IF v_jwt_email IS NOT NULL THEN
    UPDATE public.profiles SET email = v_jwt_email, email_verified = true, updated_at = now()
     WHERE id = v_id AND (email IS DISTINCT FROM v_jwt_email OR NOT email_verified);
  ELSIF v_hint_email <> '' THEN
    UPDATE public.profiles SET email = v_hint_email, updated_at = now()
     WHERE id = v_id AND email = '' AND NOT email_verified;
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_id;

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
    'trialUsed', v_profile.trial_used_at IS NOT NULL
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_profile(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_profile(TEXT, TEXT) TO authenticated, service_role;

-- Telemetria: aceita pro_trial_started (função igual à 20261203060000, mais o evento novo).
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
  -- service_role (jobs internos) grava como quiser; o cliente passa pela validação.
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.event_name NOT IN (
    'landing_cta_click', 'app_opened', 'tab_viewed',
    'study_session_completed', 'paywall_opened', 'pro_checkout_started',
    'pro_waitlist_joined', 'cloud_sync_manual', 'weekly_digest_opt_in_changed',
    'weekly_share_card_opened', 'pro_trial_started'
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

  -- Só números conhecidos, inteiros e dentro de faixas plausíveis por evento.
  IF NEW.event_name = 'study_session_completed' AND jsonb_typeof(NEW.properties) = 'object' THEN
    FOREACH v_key IN ARRAY ARRAY['minutes', 'questions', 'correct', 'reviews'] LOOP
      v_limit := CASE v_key WHEN 'minutes' THEN 720 ELSE 500 END;
      v_raw := NEW.properties ->> v_key;
      IF v_raw ~ '^\d{1,6}$' AND v_raw::INTEGER <= v_limit THEN
        v_props := v_props || jsonb_build_object(v_key, v_raw::INTEGER);
      END IF;
    END LOOP;
    IF (v_props ->> 'correct')::INTEGER > COALESCE((v_props ->> 'questions')::INTEGER, 0) THEN
      v_props := v_props - 'correct';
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

-- CREATE OR REPLACE mantém os privilégios, mas reforça o que a 20261203050000 revogou.
REVOKE EXECUTE ON FUNCTION public.sanitize_app_usage_event() FROM PUBLIC, anon, authenticated;
