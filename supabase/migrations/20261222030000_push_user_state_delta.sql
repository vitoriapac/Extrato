-- =============================================================================
-- Sincronização incremental (delta append) para coleções de log sem reenviar
-- o documento completo (até 5 MB) a cada sessão/questão registrada.
-- =============================================================================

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
  v_key TEXT;
  v_items JSONB;
  v_existing JSONB;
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
      v_next_state := jsonb_set(v_next_state, ARRAY[v_key], v_existing || v_items, TRUE);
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
