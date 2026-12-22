-- =============================================================================
-- Endurecimento de sincronização, RLS (InitPlan), remoção de auth.role() e
-- agregações enxutas para o backoffice admin-api.
-- =============================================================================

-- 1. Converte summary em coluna regular mantida pelas RPCs (evita reprocessar
--    todo o JSONB TOAST em cada UPDATE de delta e elimina cálculo duplo no push).
ALTER TABLE public.user_study_states
  ALTER COLUMN summary DROP EXPRESSION IF EXISTS;

UPDATE public.user_study_states
   SET summary = public.state_summary(state_json)
 WHERE summary IS NULL
   AND NOT COALESCE((state_json ->> 'encrypted')::BOOLEAN, FALSE);

-- 2. push_user_state (mesma assinatura de 10 parâmetros de 20261222010000):
--    calcula state_summary(p_state) uma única vez e grava summary junto.
CREATE OR REPLACE FUNCTION public.push_user_state(
  p_schema_version INTEGER,
  p_state JSONB,
  p_checksum TEXT,
  p_device_id TEXT,
  p_client_updated_at TIMESTAMPTZ,
  p_base_version TIMESTAMPTZ DEFAULT NULL,
  p_confirm_replace BOOLEAN DEFAULT FALSE,
  p_cold_state JSONB DEFAULT NULL,
  p_cold_checksum TEXT DEFAULT NULL,
  p_clear_cold BOOLEAN DEFAULT FALSE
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

  v_local_summary := public.state_summary(p_state);

  SELECT * INTO v_cur FROM public.user_study_states WHERE user_id = v_uid FOR UPDATE;

  IF FOUND THEN
    v_remote_summary := COALESCE(v_cur.summary, public.state_summary(v_cur.state_json));

    -- Protege tanto estados legíveis com matérias quanto estados E2EE cifrados contra sobrescrita sem base.
    IF p_base_version IS NULL AND (
      COALESCE((v_remote_summary ->> 'subjects')::INTEGER, 0) > 0
      OR COALESCE((v_cur.state_json ->> 'encrypted')::BOOLEAN, FALSE)
    ) THEN
      RETURN jsonb_build_object('status', 'base_required');
    END IF;

    IF NOT COALESCE(p_confirm_replace, FALSE) THEN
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
    (user_id, schema_version, state_json, summary, checksum_sha256, device_id, client_updated_at, server_updated_at)
  VALUES
    (v_uid, p_schema_version, p_state, v_local_summary, p_checksum, p_device_id, p_client_updated_at, v_now)
  ON CONFLICT (user_id) DO UPDATE SET
    schema_version = EXCLUDED.schema_version,
    state_json = EXCLUDED.state_json,
    summary = EXCLUDED.summary,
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
  ELSIF COALESCE(p_clear_cold, FALSE) THEN
    DELETE FROM public.user_cold_archives WHERE user_id = v_uid;
  END IF;

  RETURN jsonb_build_object('status', 'ok', 'serverUpdatedAt', v_now, 'checksum', p_checksum);
END;
$$;

REVOKE ALL ON FUNCTION public.push_user_state(INTEGER, JSONB, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, JSONB, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.push_user_state(INTEGER, JSONB, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, JSONB, TEXT, BOOLEAN) TO authenticated;

-- 3. push_user_state_delta: deduplica por item->>'id' (contra existentes e no próprio lote)
--    e atualiza summary incrementalmente em O(|delta|).
CREATE OR REPLACE FUNCTION public.push_user_state_delta(
  p_schema_version INTEGER,
  p_append JSONB,
  p_device_id TEXT,
  p_client_updated_at TIMESTAMPTZ,
  p_base_version TIMESTAMPTZ
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid UUID := public.current_profile_id();
  v_cur public.user_study_states%ROWTYPE;
  v_now TIMESTAMPTZ := clock_timestamp();
  v_next_state JSONB;
  v_next_summary JSONB;
  v_key TEXT;
  v_items JSONB;
  v_existing JSONB;
  v_filtered JSONB;
  v_added_count INTEGER;
  v_added_sessions INTEGER := 0;
  v_added_questions NUMERIC := 0;
  v_checksum TEXT;
  v_allowed_keys TEXT[] := ARRAY[
    'studySessions',
    'questoes',
    'simulados',
    'errorFlashcards',
    'learningJournal',
    'sleepLog'
  ];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;
  IF NOT public.has_active_pro(v_uid) THEN
    RAISE EXCEPTION 'subscription_required' USING ERRCODE = '42501';
  END IF;
  IF p_base_version IS NULL OR p_append IS NULL OR jsonb_typeof(p_append) <> 'object' THEN
    RETURN jsonb_build_object('status', 'fallback_full');
  END IF;

  SELECT * INTO v_cur FROM public.user_study_states WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'fallback_full');
  END IF;

  IF COALESCE((v_cur.state_json ->> 'encrypted')::BOOLEAN, FALSE) THEN
    RETURN jsonb_build_object('status', 'fallback_full');
  END IF;

  IF v_cur.server_updated_at > p_base_version + INTERVAL '1 millisecond' THEN
    RETURN jsonb_build_object(
      'status', 'conflict',
      'serverUpdatedAt', v_cur.server_updated_at,
      'checksum', v_cur.checksum_sha256
    );
  END IF;

  v_next_state := v_cur.state_json;
  FOREACH v_key IN ARRAY v_allowed_keys LOOP
    v_items := p_append -> v_key;
    IF v_items IS NOT NULL AND jsonb_typeof(v_items) = 'array' AND jsonb_array_length(v_items) > 0 THEN
      v_existing := CASE
        WHEN jsonb_typeof(v_next_state -> v_key) = 'array' THEN v_next_state -> v_key
        ELSE '[]'::jsonb
      END;

      -- Deduplica por id contra os itens já gravados e dentro do próprio delta, preservando a ordem.
      WITH existing_ids AS (
        SELECT DISTINCT e ->> 'id' AS id
        FROM jsonb_array_elements(v_existing) AS e
        WHERE NULLIF(e ->> 'id', '') IS NOT NULL
      ),
      dedup_incoming AS (
        SELECT elem, ord
        FROM (
          SELECT elem, ord,
                 ROW_NUMBER() OVER (
                   PARTITION BY CASE WHEN NULLIF(elem ->> 'id', '') IS NOT NULL THEN elem ->> 'id' ELSE '__ord_' || ord::text END
                   ORDER BY ord
                 ) AS rn
          FROM jsonb_array_elements(v_items) WITH ORDINALITY AS t(elem, ord)
        ) ranked
        WHERE rn = 1
          AND (
            NULLIF(elem ->> 'id', '') IS NULL
            OR NOT EXISTS (
              SELECT 1 FROM existing_ids ex WHERE ex.id = (ranked.elem ->> 'id')
            )
          )
      )
      SELECT COALESCE(jsonb_agg(elem ORDER BY ord), '[]'::jsonb), count(*)::INTEGER
        INTO v_filtered, v_added_count
        FROM dedup_incoming;

      IF v_added_count > 0 THEN
        v_next_state := jsonb_set(v_next_state, ARRAY[v_key], v_existing || v_filtered, TRUE);
        IF v_key = 'studySessions' THEN
          v_added_sessions := v_added_sessions + v_added_count;
        ELSIF v_key = 'questoes' THEN
          SELECT COALESCE(sum(
            CASE WHEN q ->> 'resolved' ~ '^\d{1,9}(\.\d{1,6})?$'
              THEN (q ->> 'resolved')::NUMERIC ELSE 0 END
          ), 0)
            INTO v_added_questions
            FROM jsonb_array_elements(v_filtered) AS q;
        END IF;
      END IF;
    END IF;
  END LOOP;

  IF p_client_updated_at IS NOT NULL THEN
    v_next_state := jsonb_set(
      v_next_state,
      ARRAY['updatedAt'],
      to_jsonb(to_char(p_client_updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
      TRUE
    );
  END IF;

  IF octet_length(v_next_state::text) > 5242880 THEN
    RETURN jsonb_build_object('status', 'fallback_full');
  END IF;

  IF v_cur.summary IS NOT NULL AND jsonb_typeof(v_cur.summary) = 'object' THEN
    v_next_summary := v_cur.summary;
    IF v_added_sessions > 0 THEN
      v_next_summary := jsonb_set(
        v_next_summary,
        ARRAY['sessions'],
        to_jsonb(COALESCE((v_next_summary ->> 'sessions')::NUMERIC, 0) + v_added_sessions),
        TRUE
      );
    END IF;
    IF v_added_questions > 0 THEN
      v_next_summary := jsonb_set(
        v_next_summary,
        ARRAY['questions'],
        to_jsonb(COALESCE((v_next_summary ->> 'questions')::NUMERIC, 0) + v_added_questions),
        TRUE
      );
    END IF;
  ELSE
    v_next_summary := public.state_summary(v_next_state);
  END IF;

  v_checksum := encode(pg_catalog.sha256(convert_to(v_next_state::text, 'UTF8')), 'hex');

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

  UPDATE public.user_study_states
     SET schema_version = GREATEST(schema_version, p_schema_version),
         state_json = v_next_state,
         summary = v_next_summary,
         checksum_sha256 = v_checksum,
         device_id = p_device_id,
         client_updated_at = p_client_updated_at,
         server_updated_at = v_now
   WHERE user_id = v_uid;

  RETURN jsonb_build_object('status', 'ok', 'serverUpdatedAt', v_now, 'checksum', v_checksum);
END;
$$;

REVOKE ALL ON FUNCTION public.push_user_state_delta(INTEGER, JSONB, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.push_user_state_delta(INTEGER, JSONB, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;

-- 4. Enxuga get_current_profile(): remove agregação de referrals não usada nas Edge Functions.
CREATE OR REPLACE FUNCTION public.get_current_profile()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id UUID := public.current_profile_id();
  v_jwt_email TEXT := left(NULLIF(trim(auth.jwt() ->> 'email'), ''), 254);
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_profile.referral_code IS NULL THEN
    RETURN NULL;
  END IF;

  IF v_jwt_email IS NOT NULL AND (v_profile.email IS DISTINCT FROM v_jwt_email OR NOT v_profile.email_verified) THEN
    RETURN NULL;
  END IF;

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
    'referralCode', v_profile.referral_code
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_current_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_current_profile() TO authenticated, service_role;

-- 5. RLS com InitPlan caching ((SELECT ...)) e cláusula TO authenticated explícita.
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  TO authenticated
  USING ((SELECT public.current_profile_id()) = id);

DROP POLICY IF EXISTS "study_states_select_own" ON public.user_study_states;
CREATE POLICY "study_states_select_own"
  ON public.user_study_states FOR SELECT
  TO authenticated
  USING ((SELECT public.current_profile_id()) = user_id);

DROP POLICY IF EXISTS "snapshots_select_own" ON public.user_state_snapshots;
CREATE POLICY "snapshots_select_own"
  ON public.user_state_snapshots FOR SELECT
  TO authenticated
  USING ((SELECT public.current_profile_id()) = user_id);

DROP POLICY IF EXISTS "billing_orders_select_own" ON public.billing_orders;
CREATE POLICY "billing_orders_select_own"
  ON public.billing_orders FOR SELECT
  TO authenticated
  USING ((SELECT public.current_profile_id()) = user_id);

DROP POLICY IF EXISTS "admin_audit_logs_select_admin_only" ON public.admin_audit_logs;
CREATE POLICY "admin_audit_logs_select_admin_only"
  ON public.admin_audit_logs FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin((SELECT public.current_profile_id()))));

DROP POLICY IF EXISTS "users_insert_own_usage_events" ON public.app_usage_events;
CREATE POLICY "users_insert_own_usage_events"
  ON public.app_usage_events FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT public.current_profile_id()));

DROP POLICY IF EXISTS "cold_archives_select_own" ON public.user_cold_archives;
CREATE POLICY "cold_archives_select_own"
  ON public.user_cold_archives FOR SELECT
  TO authenticated
  USING ((SELECT public.current_profile_id()) = user_id);

-- Substitui auth.role() depreciado na trigger de telemetria.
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
  IF current_user = 'service_role' OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role' THEN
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

-- 6. RPC agregada para o backoffice admin-api (evita fetchAll de JSONBs inteiros na Edge Function).
CREATE OR REPLACE FUNCTION public.admin_dashboard_extras()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
  WITH reasons AS (
    SELECT COALESCE(reason_code, 'not_informed') AS code, count(*)::INTEGER AS total
    FROM (
      SELECT reason_code FROM public.refund_requests
      UNION ALL
      SELECT reason_code FROM public.cancellation_events
    ) combined
    GROUP BY COALESCE(reason_code, 'not_informed')
  ),
  sync_meta AS (
    SELECT
      s.user_id,
      s.server_updated_at,
      round((pg_column_size(s.state_json) + COALESCE(pg_column_size(c.cold_json), 0)) / 1024.0)::INTEGER AS storage_kb
    FROM public.user_study_states s
    LEFT JOIN public.user_cold_archives c USING (user_id)
  )
  SELECT jsonb_build_object(
    'cancelReasons', COALESCE((SELECT jsonb_object_agg(code, total) FROM reasons), '{}'::jsonb),
    'syncMeta', COALESCE((
      SELECT jsonb_object_agg(
        user_id::text,
        jsonb_build_object(
          'lastSyncedAt', server_updated_at,
          'storageUsageKb', GREATEST(storage_kb, 0)
        )
      )
      FROM sync_meta
    ), '{}'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.admin_dashboard_extras() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_extras() TO service_role;
