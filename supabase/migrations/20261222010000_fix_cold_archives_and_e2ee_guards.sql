-- =============================================================================
-- Correções de cold storage (limpeza ao zerar) e guarda E2EE em push_user_state
-- =============================================================================

DROP FUNCTION IF EXISTS public.push_user_state(INTEGER, JSONB, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, JSONB, TEXT);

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
  ELSIF COALESCE(p_clear_cold, FALSE) THEN
    DELETE FROM public.user_cold_archives WHERE user_id = v_uid;
  END IF;

  RETURN jsonb_build_object('status', 'ok', 'serverUpdatedAt', v_now, 'checksum', p_checksum);
END;
$$;

REVOKE ALL ON FUNCTION public.push_user_state(INTEGER, JSONB, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, JSONB, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.push_user_state(INTEGER, JSONB, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, JSONB, TEXT, BOOLEAN) TO authenticated;
