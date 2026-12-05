-- =============================================================================
-- Retenção (PLANO-EVOLUCAO-SAAS 3.1, 3.2 e 3.3)
-- =============================================================================
--   * set_weekly_digest aceita lastStudyOn e examDate (datas AAAA-MM-DD): o cron avisa
--     quem passou 7 dias sem estudar e quem tem prova em 30 dias (só com o resumo ligado).
--   * sanitize_app_usage_event: study_session_completed aceita secondsSinceFirstOpen
--     (tempo até a 1ª sessão, 3.1) e entra o evento pro_cancel_reason (3.3).
--   * refund_requests.reason_code: motivo do cancelamento em um clique.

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
    -- Datas só no formato AAAA-MM-DD e plausíveis; o resto é descartado.
    FOREACH v_key IN ARRAY ARRAY['lastStudyOn', 'examDate'] LOOP
      v_raw := p_summary ->> v_key;
      IF v_raw ~ '^\d{4}-\d{2}-\d{2}$' THEN
        BEGIN
          IF v_raw::DATE BETWEEN DATE '2020-01-01' AND CURRENT_DATE + 3650 THEN
            v_summary := v_summary || jsonb_build_object(v_key, v_raw);
          END IF;
        EXCEPTION WHEN OTHERS THEN
          NULL;
        END;
      END IF;
    END LOOP;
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

-- Telemetria: igual à 20261205000000, mais secondsSinceFirstOpen e pro_cancel_reason.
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
    'weekly_share_card_opened', 'pro_trial_started', 'pro_cancel_reason'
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
    -- Só o código do motivo, nada de texto livre.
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

ALTER TABLE public.refund_requests
  ADD COLUMN IF NOT EXISTS reason_code TEXT
  CHECK (reason_code IS NULL OR reason_code IN ('price', 'not_using', 'missing_feature', 'passed_exam', 'other'));
