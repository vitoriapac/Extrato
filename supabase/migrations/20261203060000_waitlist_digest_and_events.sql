-- =============================================================================
-- Pré-reserva do Pro, resumo semanal e eventos novos de telemetria
-- =============================================================================
--   * pro_waitlist: o e-mail da pré-reserva sai do navegador e vai para o banco,
--     gravado só pela RPC join_pro_waitlist (validada, idempotente por e-mail).
--   * profiles.weekly_digest_*: a preferência do resumo semanal e o último resumo
--     que o app calculou localmente (os dados de estudo ficam no aparelho; o
--     servidor recebe só estes totais, e só com o opt-in ligado).
--   * sanitize_app_usage_event aceita os eventos que o app passou a enviar.

-- 1. Pré-reserva do Pro -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pro_waitlist (
  email TEXT PRIMARY KEY CHECK (email = lower(email) AND char_length(email) <= 254),
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.pro_waitlist ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pro_waitlist FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.join_pro_waitlist(p_email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_email TEXT := lower(trim(COALESCE(p_email, '')));
BEGIN
  IF char_length(v_email) > 254 OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'e-mail inválido' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.pro_waitlist (email, profile_id)
  VALUES (v_email, public.current_profile_id())
  ON CONFLICT (email) DO UPDATE
    SET profile_id = COALESCE(public.pro_waitlist.profile_id, EXCLUDED.profile_id);
  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.join_pro_waitlist(TEXT) FROM PUBLIC;
-- anon também: a pré-reserva aparece no paywall antes do login.
GRANT EXECUTE ON FUNCTION public.join_pro_waitlist(TEXT) TO anon, authenticated, service_role;

-- 2. Resumo semanal -----------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS weekly_digest_opt_in BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS weekly_digest_summary JSONB,
  ADD COLUMN IF NOT EXISTS weekly_digest_summary_at TIMESTAMPTZ;

-- Grava a preferência e, com opt-in, os totais da semana (validados e limitados).
-- Desligar apaga o resumo guardado.
CREATE OR REPLACE FUNCTION public.set_weekly_digest(p_opt_in BOOLEAN, p_summary JSONB DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id UUID := public.current_profile_id();
  v_summary JSONB := NULL;
  v_key TEXT;
  v_limit INTEGER;
  v_raw TEXT;
BEGIN
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;

  IF COALESCE(p_opt_in, false) AND jsonb_typeof(p_summary) = 'object' THEN
    v_summary := '{}'::jsonb;
    FOREACH v_key IN ARRAY ARRAY['totalMinutes', 'questionsTotal', 'questionsCorrect', 'sessionsCount', 'activeDaysCount'] LOOP
      v_limit := CASE v_key
        WHEN 'totalMinutes' THEN 10080
        WHEN 'activeDaysCount' THEN 7
        ELSE 5000
      END;
      v_raw := p_summary ->> v_key;
      IF v_raw ~ '^\d{1,5}$' AND v_raw::INTEGER <= v_limit THEN
        v_summary := v_summary || jsonb_build_object(v_key, v_raw::INTEGER);
      ELSE
        v_summary := v_summary || jsonb_build_object(v_key, 0);
      END IF;
    END LOOP;
    IF (v_summary ->> 'questionsCorrect')::INTEGER > (v_summary ->> 'questionsTotal')::INTEGER THEN
      v_summary := jsonb_set(v_summary, '{questionsCorrect}', v_summary -> 'questionsTotal');
    END IF;
    v_summary := v_summary || jsonb_build_object(
      'periodLabel', left(regexp_replace(COALESCE(p_summary ->> 'periodLabel', ''), '[^0-9A-Za-zÀ-ÿ /.\-]', '', 'g'), 40)
    );
  END IF;

  UPDATE public.profiles
     SET weekly_digest_opt_in = COALESCE(p_opt_in, false),
         weekly_digest_summary = CASE WHEN COALESCE(p_opt_in, false) THEN COALESCE(v_summary, weekly_digest_summary) END,
         weekly_digest_summary_at = CASE
           WHEN NOT COALESCE(p_opt_in, false) THEN NULL
           WHEN v_summary IS NOT NULL THEN now()
           ELSE weekly_digest_summary_at
         END,
         updated_at = now()
   WHERE id = v_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.set_weekly_digest(BOOLEAN, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_weekly_digest(BOOLEAN, JSONB) TO authenticated, service_role;

-- 3. Eventos aceitos pela telemetria -------------------------------------------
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
  -- service_role (jobs internos) grava como quiser; o cliente passa pela validação.
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.event_name NOT IN (
    'landing_cta_click', 'app_opened', 'tab_viewed',
    'study_session_completed', 'paywall_opened', 'pro_checkout_started',
    'pro_waitlist_joined', 'cloud_sync_manual', 'weekly_digest_opt_in_changed',
    'weekly_share_card_opened'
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

  -- Só números conhecidos, inteiros e dentro de faixas plausíveis por evento.
  IF NEW.event_name = 'study_session_completed' AND jsonb_typeof(NEW.properties) = 'object' THEN
    FOREACH v_key IN ARRAY ARRAY['minutes', 'questions', 'correct', 'reviews'] LOOP
      v_limit := CASE v_key WHEN 'minutes' THEN 720 ELSE 500 END;
      v_raw := NEW.properties ->> v_key;
      IF v_raw ~ '^\d{1,6}$' AND v_raw::INTEGER <= v_limit THEN
        v_props := v_props || jsonb_build_object(v_key, v_raw::INTEGER);
      END IF;
    END LOOP;
    IF (v_props ->> 'correct')::INTEGER > COALESCE((v_props ->> 'questions')::INTEGER, 0) THEN
      v_props := v_props - 'correct';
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

-- CREATE OR REPLACE mantém os privilégios, mas reforça o que a 20261203050000 revogou.
REVOKE EXECUTE ON FUNCTION public.sanitize_app_usage_event() FROM PUBLIC, anon, authenticated;

-- 4. Exclusão de conta preserva o registro fiscal ------------------------------
-- A cobrança é obrigação fiscal (guarda por 5 anos); excluir a conta desliga o
-- registro do titular em vez de apagá-lo em cascata.
ALTER TABLE public.billing_orders ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.billing_orders DROP CONSTRAINT IF EXISTS billing_orders_user_id_fkey;
ALTER TABLE public.billing_orders
  ADD CONSTRAINT billing_orders_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
