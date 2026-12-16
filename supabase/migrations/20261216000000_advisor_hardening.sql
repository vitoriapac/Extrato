-- =============================================================================
-- Ajustes apontados pelo Supabase Advisor
-- =============================================================================
-- 1. is_admin e has_active_pro seguem chamáveis por `authenticated` (as policies
--    de RLS dependem disso), mas um usuário logado só consulta o próprio id.
--    Antes, qualquer conta descobria se outro id era admin ou Pro. Chamadas sem
--    token de usuário (service_role, cron, migrations) continuam livres.
-- 2. join_pro_waitlist: visitante sem login entra no máximo 30 e-mails novos por
--    hora no total, para a lista não virar depósito de e-mails de terceiros.
-- 3. Índices nas chaves estrangeiras sem cobertura.

CREATE OR REPLACE FUNCTION public.is_admin(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id AND role = 'admin'
      AND (COALESCE(auth.jwt() ->> 'role', '') NOT IN ('authenticated', 'anon')
           OR p_user_id = public.current_profile_id())
  );
$$;

CREATE OR REPLACE FUNCTION public.has_active_pro(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = uid
      AND (COALESCE(auth.jwt() ->> 'role', '') NOT IN ('authenticated', 'anon')
           OR uid = public.current_profile_id())
      AND p.plan_tier IN ('pro', 'mentor')
      AND (
        (p.subscription_status IN ('active', 'trialing')
          AND (p.subscription_period_end IS NULL OR p.subscription_period_end > now()))
        OR (p.subscription_status = 'past_due'
          AND p.subscription_period_end + INTERVAL '3 days' > now())
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.join_pro_waitlist(p_email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_email TEXT := lower(trim(COALESCE(p_email, '')));
  v_profile UUID := public.current_profile_id();
BEGIN
  IF char_length(v_email) > 254 OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'e-mail inválido' USING ERRCODE = '22023';
  END IF;

  -- shortcut: teto global por hora para visitantes; se travar inscrição real, limitar por IP.
  IF v_profile IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.pro_waitlist WHERE email = v_email)
     AND (SELECT count(*) FROM public.pro_waitlist
          WHERE profile_id IS NULL AND created_at > now() - INTERVAL '1 hour') >= 30 THEN
    RAISE EXCEPTION 'muitas inscrições agora, tente mais tarde' USING ERRCODE = '54000';
  END IF;

  INSERT INTO public.pro_waitlist (email, profile_id)
  VALUES (v_email, v_profile)
  ON CONFLICT (email) DO UPDATE
    SET profile_id = COALESCE(public.pro_waitlist.profile_id, EXCLUDED.profile_id);
  RETURN TRUE;
END;
$$;

CREATE INDEX IF NOT EXISTS billing_orders_user_id_idx ON public.billing_orders (user_id);
CREATE INDEX IF NOT EXISTS billing_renewals_order_id_idx ON public.billing_renewals (order_id);
CREATE INDEX IF NOT EXISTS email_logs_user_id_idx ON public.email_logs (user_id);
CREATE INDEX IF NOT EXISTS pro_waitlist_profile_id_idx ON public.pro_waitlist (profile_id);
CREATE INDEX IF NOT EXISTS refund_requests_user_id_idx ON public.refund_requests (user_id);
