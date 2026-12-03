-- =============================================================================
-- Telemetria confiável: validação na entrada e consolidado recalculado
-- =============================================================================
-- Antes, qualquer usuário logado podia gravar `pro_upgrade`, `minutes: 999999` ou
-- uma data qualquer, e o trigger somava tudo em daily_product_metrics. Um valor
-- não numérico em properties quebrava o insert, e cada evento fazia um
-- COUNT(DISTINCT) do dia inteiro.
--
-- Agora:
--   * BEFORE INSERT: só nomes de evento conhecidos, data e titular definidos pelo
--     servidor, feature_key curta, properties pequenas e números limitados,
--     no máximo 500 eventos por titular por dia;
--   * cadastros e conversões vêm de profiles e billing_orders, não do cliente;
--   * o consolidado é recalculado por dia (idempotente) via pg_cron, sem trigger.

CREATE INDEX IF NOT EXISTS idx_app_usage_events_user_day
  ON public.app_usage_events (user_id, occurred_on);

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
    'study_session_completed', 'paywall_opened', 'pro_checkout_started'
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

DROP TRIGGER IF EXISTS trg_sanitize_app_usage_event ON public.app_usage_events;
CREATE TRIGGER trg_sanitize_app_usage_event
  BEFORE INSERT ON public.app_usage_events
  FOR EACH ROW
  EXECUTE FUNCTION public.sanitize_app_usage_event();

-- O consolidado por evento sai: era manipulável e O(n) por insert.
DROP TRIGGER IF EXISTS trg_rollup_app_usage_event ON public.app_usage_events;
DROP FUNCTION IF EXISTS public.rollup_app_usage_event();

-- Recalcula um dia inteiro (idempotente). Cadastros e conversões vêm das tabelas de verdade.
CREATE OR REPLACE FUNCTION public.rollup_daily_product_metrics(p_date DATE)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER SET search_path = public
AS $$
  INSERT INTO public.daily_product_metrics AS m (
    metric_date, dau, sessions_count, new_signups, free_to_pro_conversions,
    total_study_minutes, questions_solved, correct_answers, reviews_completed,
    active_students, updated_at
  )
  SELECT
    p_date,
    COALESCE(e.dau, 0),
    COALESCE(e.sessions, 0),
    (SELECT count(*) FROM public.profiles WHERE created_at >= p_date AND created_at < p_date + 1),
    (SELECT count(DISTINCT user_id) FROM public.billing_orders
      WHERE status = 'PAID' AND paid_at >= p_date AND paid_at < p_date + 1),
    COALESCE(e.minutes, 0),
    COALESCE(e.questions, 0),
    COALESCE(e.correct, 0),
    COALESCE(e.reviews, 0),
    COALESCE(e.students, 0),
    now()
  FROM (
    SELECT
      count(DISTINCT user_id) AS dau,
      count(*) FILTER (WHERE event_name = 'study_session_completed') AS sessions,
      sum((properties ->> 'minutes')::INTEGER) FILTER (WHERE event_name = 'study_session_completed') AS minutes,
      sum((properties ->> 'questions')::INTEGER) FILTER (WHERE event_name = 'study_session_completed') AS questions,
      sum((properties ->> 'correct')::INTEGER) FILTER (WHERE event_name = 'study_session_completed') AS correct,
      sum((properties ->> 'reviews')::INTEGER) FILTER (WHERE event_name = 'study_session_completed') AS reviews,
      count(DISTINCT user_id) FILTER (WHERE event_name = 'study_session_completed') AS students
    FROM public.app_usage_events
    WHERE occurred_on = p_date
  ) e
  ON CONFLICT (metric_date) DO UPDATE SET
    dau = EXCLUDED.dau,
    sessions_count = EXCLUDED.sessions_count,
    new_signups = EXCLUDED.new_signups,
    free_to_pro_conversions = EXCLUDED.free_to_pro_conversions,
    total_study_minutes = EXCLUDED.total_study_minutes,
    questions_solved = EXCLUDED.questions_solved,
    correct_answers = EXCLUDED.correct_answers,
    reviews_completed = EXCLUDED.reviews_completed,
    active_students = EXCLUDED.active_students,
    updated_at = now();
$$;

REVOKE ALL ON FUNCTION public.rollup_daily_product_metrics(DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rollup_daily_product_metrics(DATE) TO service_role;

-- Refaz os dias já existentes com a regra nova (números antigos podiam estar inflados).
DO $$
DECLARE d DATE;
BEGIN
  FOR d IN SELECT DISTINCT occurred_on FROM public.app_usage_events LOOP
    PERFORM public.rollup_daily_product_metrics(d);
  END LOOP;
END $$;

-- De hora em hora: hoje e ontem (eventos que chegam perto da meia-noite).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'rollup-daily-product-metrics';
    PERFORM cron.schedule(
      'rollup-daily-product-metrics',
      '7 * * * *',
      'SELECT public.rollup_daily_product_metrics(CURRENT_DATE); SELECT public.rollup_daily_product_metrics(CURRENT_DATE - 1);'
    );
  ELSE
    RAISE NOTICE 'pg_cron ausente: agende public.rollup_daily_product_metrics manualmente.';
  END IF;
END $$;
