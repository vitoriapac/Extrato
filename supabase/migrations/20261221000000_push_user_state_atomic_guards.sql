-- =============================================================================
-- Leitura rápida de perfil (sem escrita) + guardas atômicas no push_user_state
-- =============================================================================

-- 1. Leitura somente-consulta do perfil autenticado; retorna NULL quando o perfil
--    ainda não existe ou precisa sincronizar o e-mail do JWT (fallback para ensure_profile).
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
  v_ref_count INTEGER := 0;
  v_ref_days INTEGER := 0;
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

REVOKE ALL ON FUNCTION public.get_current_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_current_profile() TO authenticated, service_role;

-- 2. Move base_required e replacementRisk para dentro da transação travada (FOR UPDATE)
--    de push_user_state, eliminando a leitura prévia na Edge Function state-sync.
DROP FUNCTION IF EXISTS public.push_user_state(INTEGER, JSONB, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ);

CREATE OR REPLACE FUNCTION public.push_user_state(
  p_schema_version INTEGER,
  p_state JSONB,
  p_checksum TEXT,
  p_device_id TEXT,
  p_client_updated_at TIMESTAMPTZ,
  p_base_version TIMESTAMPTZ DEFAULT NULL,
  p_confirm_replace BOOLEAN DEFAULT FALSE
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

  RETURN jsonb_build_object('status', 'ok', 'serverUpdatedAt', v_now, 'checksum', p_checksum);
END;
$$;

REVOKE ALL ON FUNCTION public.push_user_state(INTEGER, JSONB, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.push_user_state(INTEGER, JSONB, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN) TO authenticated;
