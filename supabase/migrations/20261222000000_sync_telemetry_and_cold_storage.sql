-- =============================================================================
-- Telemetria de saúde dos dados + separação de coleções frias na nuvem
-- =============================================================================

-- 1. Inclui eventos de proteção de sync e recuperação local na allowlist de
--    app_usage_events para que admin_data_health() receba os registros.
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
    'onboarding_step',
    'sync_base_required', 'sync_replace_blocked', 'data_state_unreadable'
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

-- 2. Armazenamento separado de coleções históricas frias (ciclos arquivados e
--    fechamentos semanais), evitando inflar user_study_states e os 7 snapshots diários.
CREATE TABLE IF NOT EXISTS public.user_cold_archives (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  schema_version INTEGER NOT NULL CHECK (schema_version BETWEEN 1 AND 1000),
  cold_json JSONB NOT NULL CHECK (octet_length(cold_json::text) <= 5242880),
  checksum_sha256 TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_cold_archives ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cold_archives_select_own" ON public.user_cold_archives;
CREATE POLICY "cold_archives_select_own"
  ON public.user_cold_archives FOR SELECT
  TO authenticated
  USING (public.current_profile_id() = user_id);

REVOKE ALL ON TABLE public.user_cold_archives FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.user_cold_archives FROM authenticated;
GRANT SELECT ON TABLE public.user_cold_archives TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_cold_archives TO service_role;

-- 3. Atualiza push_user_state para aceitar opcionalmente o bloco frio separado.
DROP FUNCTION IF EXISTS public.push_user_state(INTEGER, JSONB, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN);

CREATE OR REPLACE FUNCTION public.push_user_state(
  p_schema_version INTEGER,
  p_state JSONB,
  p_checksum TEXT,
  p_device_id TEXT,
  p_client_updated_at TIMESTAMPTZ,
  p_base_version TIMESTAMPTZ DEFAULT NULL,
  p_confirm_replace BOOLEAN DEFAULT FALSE,
  p_cold_state JSONB DEFAULT NULL,
  p_cold_checksum TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid UUID := public.current_profile_id();
  v_cur public.user_study_states%ROWTYPE;
  v_now TIMESTAMPTZ := clock_timestamp();
  v_remote_summary JSONB;
  v_local_summary JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;
  IF NOT public.has_active_pro(v_uid) THEN
    RAISE EXCEPTION 'subscription_required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_cur FROM public.user_study_states WHERE user_id = v_uid FOR UPDATE;

  IF FOUND THEN
    v_remote_summary := COALESCE(v_cur.summary, public.state_summary(v_cur.state_json));

    IF p_base_version IS NULL AND COALESCE((v_remote_summary ->> 'subjects')::INTEGER, 0) > 0 THEN
      RETURN jsonb_build_object('status', 'base_required');
    END IF;

    IF NOT COALESCE(p_confirm_replace, FALSE) THEN
      v_local_summary := public.state_summary(p_state);
      IF v_remote_summary IS NOT NULL
         AND v_local_summary IS NOT NULL
         AND COALESCE((v_remote_summary ->> 'subjects')::INTEGER, 0) > 0
         AND (
           COALESCE((v_local_summary ->> 'subjects')::INTEGER, 0) = 0
           OR COALESCE((v_local_summary ->> 'topics')::INTEGER, 0) * 2 < COALESCE((v_remote_summary ->> 'topics')::INTEGER, 0)
         ) THEN
        RETURN jsonb_build_object(
          'status', 'replace_requires_confirmation',
          'remote', v_remote_summary,
          'local', v_local_summary
        );
      END IF;
    END IF;

    -- 1 ms de folga: o cliente guarda o horário como string/Date, que trunca microssegundos.
    IF p_base_version IS NOT NULL AND v_cur.server_updated_at > p_base_version + INTERVAL '1 millisecond' THEN
      RETURN jsonb_build_object(
        'status', 'conflict',
        'serverUpdatedAt', v_cur.server_updated_at,
        'checksum', v_cur.checksum_sha256
      );
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.user_state_snapshots
       WHERE user_id = v_uid
         AND reason IN ('auto_weekly', 'auto_daily')
         AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (v_now AT TIME ZONE 'America/Sao_Paulo')::date
    ) THEN
      INSERT INTO public.user_state_snapshots (user_id, schema_version, state_json, checksum_sha256, reason)
      VALUES (v_uid, v_cur.schema_version, v_cur.state_json, v_cur.checksum_sha256, 'auto_daily');

      DELETE FROM public.user_state_snapshots
       WHERE user_id = v_uid
         AND reason IN ('auto_weekly', 'auto_daily')
         AND id NOT IN (
           SELECT id FROM public.user_state_snapshots
            WHERE user_id = v_uid AND reason IN ('auto_weekly', 'auto_daily')
            ORDER BY created_at DESC LIMIT 7
         );
    END IF;
  END IF;

  INSERT INTO public.user_study_states
    (user_id, schema_version, state_json, checksum_sha256, device_id, client_updated_at, server_updated_at)
  VALUES
    (v_uid, p_schema_version, p_state, p_checksum, p_device_id, p_client_updated_at, v_now)
  ON CONFLICT (user_id) DO UPDATE SET
    schema_version = EXCLUDED.schema_version,
    state_json = EXCLUDED.state_json,
    checksum_sha256 = EXCLUDED.checksum_sha256,
    device_id = EXCLUDED.device_id,
    client_updated_at = EXCLUDED.client_updated_at,
    server_updated_at = EXCLUDED.server_updated_at;

  IF p_cold_state IS NOT NULL AND p_cold_checksum IS NOT NULL THEN
    INSERT INTO public.user_cold_archives
      (user_id, schema_version, cold_json, checksum_sha256, updated_at)
    VALUES
      (v_uid, p_schema_version, p_cold_state, p_cold_checksum, v_now)
    ON CONFLICT (user_id) DO UPDATE SET
      schema_version = EXCLUDED.schema_version,
      cold_json = EXCLUDED.cold_json,
      checksum_sha256 = EXCLUDED.checksum_sha256,
      updated_at = EXCLUDED.updated_at
    WHERE public.user_cold_archives.checksum_sha256 IS DISTINCT FROM EXCLUDED.checksum_sha256;
  END IF;

  RETURN jsonb_build_object('status', 'ok', 'serverUpdatedAt', v_now, 'checksum', p_checksum);
END;
$$;

REVOKE ALL ON FUNCTION public.push_user_state(INTEGER, JSONB, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.push_user_state(INTEGER, JSONB, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, JSONB, TEXT) TO authenticated;
