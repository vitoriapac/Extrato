-- Versões diárias na nuvem (Pro): o primeiro envio de cada dia (horário de Brasília) guarda o
-- estado anterior em user_state_snapshots; ficam as 7 cópias automáticas mais recentes.
-- Antes a cópia era semanal e ninguém conseguia restaurá-la; a leitura agora sai pela state-sync.
-- Remove a restrição antiga de reason pelo conteúdo, qualquer que seja o nome gerado.
DO $$
DECLARE
  v_name TEXT;
BEGIN
  FOR v_name IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'public.user_state_snapshots'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%reason%'
  LOOP
    EXECUTE format('ALTER TABLE public.user_state_snapshots DROP CONSTRAINT %I', v_name);
  END LOOP;
END;
$$;
ALTER TABLE public.user_state_snapshots
  ADD CONSTRAINT user_state_snapshots_reason_check
  CHECK (reason IN ('auto_weekly', 'auto_daily', 'pre_import', 'manual'));

CREATE INDEX IF NOT EXISTS user_state_snapshots_user_created_idx
  ON public.user_state_snapshots (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.push_user_state(
  p_schema_version INTEGER,
  p_state JSONB,
  p_checksum TEXT,
  p_device_id TEXT,
  p_client_updated_at TIMESTAMPTZ,
  p_base_version TIMESTAMPTZ DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid UUID := public.current_profile_id();
  v_cur public.user_study_states%ROWTYPE;
  v_now TIMESTAMPTZ := clock_timestamp();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;
  IF NOT public.has_active_pro(v_uid) THEN
    RAISE EXCEPTION 'subscription_required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_cur FROM public.user_study_states WHERE user_id = v_uid FOR UPDATE;

  IF FOUND THEN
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

  RETURN jsonb_build_object('status', 'ok', 'serverUpdatedAt', v_now, 'checksum', p_checksum);
END;
$$;
