-- Telemetria: aceita onboarding_step (funil do primeiro acesso: etapas do assistente, plano criado,
-- tour iniciado/concluído/fechado e avanço da missão). O resto da função não muda.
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
    'referral_link_copied', 'pdf_preview_opened', 'trial_banner_cta_clicked',
    'onboarding_step'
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
