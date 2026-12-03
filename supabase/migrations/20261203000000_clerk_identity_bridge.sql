-- =============================================================================
-- Ponte de identidade Clerk <-> Supabase
-- =============================================================================
-- O app autentica pelo Clerk (Third-Party Auth): o `sub` do token é "user_2abc...",
-- que não é UUID nem existe em auth.users. auth.uid() faz `sub::uuid` e quebra com
-- esse valor, e profiles.id exigia uma linha em auth.users. Resultado: nenhum
-- usuário do Clerk tinha perfil, RLS falhava e as Edge Functions recusavam o token.
--
-- Solução sem trocar o tipo das colunas (o admin do /analytics.html continua no
-- login nativo do Supabase, com sub UUID):
--   * profile_id_for_sub: sub UUID vira ele mesmo; qualquer outro sub vira um UUID
--     determinístico (primeiros 128 bits do SHA-256 do sub).
--   * current_profile_id(): o id do titular do request, usado no lugar de auth.uid().
--   * ensure_profile(): cria o perfil free no primeiro acesso e devolve o plano.
--   * profiles.id deixa de referenciar auth.users.

CREATE OR REPLACE FUNCTION public.profile_id_for_sub(p_sub TEXT)
RETURNS UUID
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_sub IS NULL OR p_sub = '' THEN NULL
    WHEN p_sub ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN p_sub::UUID
    ELSE substr(encode(sha256(convert_to(p_sub, 'UTF8')), 'hex'), 1, 32)::UUID
  END;
$$;

CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT public.profile_id_for_sub(auth.jwt() ->> 'sub');
$$;

GRANT EXECUTE ON FUNCTION public.profile_id_for_sub(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_profile_id() TO anon, authenticated, service_role;

-- Usuários do Clerk não existem em auth.users.
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;

-- Cria (se faltar) e devolve o perfil do titular. O e-mail do token tem prioridade;
-- o do parâmetro só preenche um perfil ainda sem e-mail.
CREATE OR REPLACE FUNCTION public.ensure_profile(p_email TEXT DEFAULT NULL, p_display_name TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id UUID := public.current_profile_id();
  v_jwt_email TEXT := NULLIF(trim(auth.jwt() ->> 'email'), '');
  v_email TEXT := left(COALESCE(v_jwt_email, NULLIF(trim(p_email), ''), ''), 254);
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;

  INSERT INTO public.profiles (id, email, display_name)
  VALUES (v_id, v_email, left(NULLIF(trim(p_display_name), ''), 120))
  ON CONFLICT (id) DO NOTHING;

  -- Só escreve quando muda: as Edge Functions chamam isto a cada request.
  IF v_jwt_email IS NOT NULL THEN
    UPDATE public.profiles SET email = v_email, updated_at = now()
     WHERE id = v_id AND email IS DISTINCT FROM v_email;
  ELSIF v_email <> '' THEN
    UPDATE public.profiles SET email = v_email, updated_at = now()
     WHERE id = v_id AND email = '';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_id;

  RETURN jsonb_build_object(
    'id', v_profile.id,
    'email', v_profile.email,
    'displayName', v_profile.display_name,
    'role', v_profile.role,
    'planTier', v_profile.plan_tier,
    'subscriptionStatus', v_profile.subscription_status,
    'subscriptionPeriodEnd', v_profile.subscription_period_end,
    'paymentMethod', v_profile.payment_method
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_profile(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_profile(TEXT, TEXT) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Policies: auth.uid() -> current_profile_id()
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  USING (public.current_profile_id() = id);

DROP POLICY IF EXISTS "study_states_select_own" ON public.user_study_states;
CREATE POLICY "study_states_select_own"
  ON public.user_study_states FOR SELECT
  USING (public.current_profile_id() = user_id);

DROP POLICY IF EXISTS "study_states_insert_pro" ON public.user_study_states;
CREATE POLICY "study_states_insert_pro"
  ON public.user_study_states FOR INSERT
  WITH CHECK (public.current_profile_id() = user_id AND public.has_active_pro(public.current_profile_id()));

DROP POLICY IF EXISTS "study_states_update_pro" ON public.user_study_states;
CREATE POLICY "study_states_update_pro"
  ON public.user_study_states FOR UPDATE
  USING (public.current_profile_id() = user_id AND public.has_active_pro(public.current_profile_id()))
  WITH CHECK (public.current_profile_id() = user_id AND public.has_active_pro(public.current_profile_id()));

DROP POLICY IF EXISTS "snapshots_select_own" ON public.user_state_snapshots;
CREATE POLICY "snapshots_select_own"
  ON public.user_state_snapshots FOR SELECT
  USING (public.current_profile_id() = user_id);

DROP POLICY IF EXISTS "billing_orders_select_own" ON public.billing_orders;
CREATE POLICY "billing_orders_select_own"
  ON public.billing_orders FOR SELECT
  USING (public.current_profile_id() = user_id);

DROP POLICY IF EXISTS "admin_audit_logs_select_admin_only" ON public.admin_audit_logs;
CREATE POLICY "admin_audit_logs_select_admin_only"
  ON public.admin_audit_logs FOR SELECT
  USING (public.is_admin(public.current_profile_id()));

-- O cliente não sabe o UUID derivado: o banco preenche user_id.
ALTER TABLE public.app_usage_events ALTER COLUMN user_id SET DEFAULT public.current_profile_id();
DROP POLICY IF EXISTS "users_insert_own_usage_events" ON public.app_usage_events;
CREATE POLICY "users_insert_own_usage_events"
  ON public.app_usage_events FOR INSERT
  TO authenticated
  WITH CHECK (user_id = public.current_profile_id());

-- -----------------------------------------------------------------------------
-- push_user_state: mesma lógica, titular via current_profile_id()
-- -----------------------------------------------------------------------------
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
       WHERE user_id = v_uid AND created_at > v_now - INTERVAL '7 days'
    ) THEN
      INSERT INTO public.user_state_snapshots (user_id, schema_version, state_json, checksum_sha256, reason)
      VALUES (v_uid, v_cur.schema_version, v_cur.state_json, v_cur.checksum_sha256, 'auto_weekly');

      DELETE FROM public.user_state_snapshots
       WHERE user_id = v_uid
         AND id NOT IN (
           SELECT id FROM public.user_state_snapshots
            WHERE user_id = v_uid ORDER BY created_at DESC LIMIT 8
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
