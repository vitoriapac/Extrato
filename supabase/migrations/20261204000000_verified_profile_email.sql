-- =============================================================================
-- E-mail do perfil: só o do token conta como verificado
-- =============================================================================
-- ensure_profile aceitava p_email do cliente quando o token não trazia a claim
-- `email`. Com isso, uma conta podia gravar o e-mail de outra pessoa e fazê-la
-- receber o resumo semanal (com o nome escolhido pelo atacante) pelo remetente
-- oficial. Agora:
--   * profiles.email_verified marca o e-mail que veio da claim do Clerk;
--   * p_email continua só como dica para um perfil ainda sem e-mail (checkout e
--     tela de conta), sem marcar como verificado e sem sobrescrever o do token;
--   * e-mails que o sistema manda por conta própria (resumo semanal) e a limpeza
--     da pré-reserva na exclusão só usam e-mail verificado.
-- Requer no Clerk (Sessions > Customize session token):
--   "email": "{{user.primary_email_address}}"

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false;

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
    'paymentMethod', v_profile.payment_method
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_profile(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_profile(TEXT, TEXT) TO authenticated, service_role;
