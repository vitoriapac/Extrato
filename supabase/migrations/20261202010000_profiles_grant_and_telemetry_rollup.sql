-- Versiona permissão SELECT em public.profiles e consolidação automática de telemetria

GRANT SELECT ON public.profiles TO authenticated;
GRANT INSERT ON public.app_usage_events TO authenticated;

CREATE OR REPLACE FUNCTION public.rollup_app_usage_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_minutes INTEGER := COALESCE(NULLIF(NEW.properties->>'minutes', '')::INTEGER, 0);
  v_questions INTEGER := COALESCE(NULLIF(NEW.properties->>'questions', '')::INTEGER, 0);
  v_correct INTEGER := COALESCE(NULLIF(NEW.properties->>'correct', '')::INTEGER, 0);
  v_reviews INTEGER := COALESCE(NULLIF(NEW.properties->>'reviews', '')::INTEGER, 0);
  v_dau INTEGER := 0;
BEGIN
  SELECT COUNT(DISTINCT user_id)
    INTO v_dau
    FROM public.app_usage_events
   WHERE occurred_on = NEW.occurred_on
     AND user_id IS NOT NULL;

  INSERT INTO public.daily_product_metrics (
    metric_date,
    dau,
    sessions_count,
    new_signups,
    free_to_pro_conversions,
    total_study_minutes,
    questions_solved,
    correct_answers,
    reviews_completed,
    active_students,
    updated_at
  )
  VALUES (
    NEW.occurred_on,
    GREATEST(v_dau, 1),
    CASE WHEN NEW.event_name = 'study_session_completed' THEN 1 ELSE 0 END,
    CASE WHEN NEW.event_name = 'account_created' THEN 1 ELSE 0 END,
    CASE WHEN NEW.event_name = 'pro_upgrade' THEN 1 ELSE 0 END,
    GREATEST(v_minutes, 0),
    GREATEST(v_questions, 0),
    GREATEST(v_correct, 0),
    GREATEST(v_reviews, 0),
    GREATEST(v_dau, 1),
    now()
  )
  ON CONFLICT (metric_date) DO UPDATE SET
    dau = GREATEST(public.daily_product_metrics.dau, v_dau),
    sessions_count = public.daily_product_metrics.sessions_count
      + CASE WHEN NEW.event_name = 'study_session_completed' THEN 1 ELSE 0 END,
    new_signups = public.daily_product_metrics.new_signups
      + CASE WHEN NEW.event_name = 'account_created' THEN 1 ELSE 0 END,
    free_to_pro_conversions = public.daily_product_metrics.free_to_pro_conversions
      + CASE WHEN NEW.event_name = 'pro_upgrade' THEN 1 ELSE 0 END,
    total_study_minutes = public.daily_product_metrics.total_study_minutes + GREATEST(v_minutes, 0),
    questions_solved = public.daily_product_metrics.questions_solved + GREATEST(v_questions, 0),
    correct_answers = public.daily_product_metrics.correct_answers + GREATEST(v_correct, 0),
    reviews_completed = public.daily_product_metrics.reviews_completed + GREATEST(v_reviews, 0),
    active_students = GREATEST(public.daily_product_metrics.active_students, v_dau),
    updated_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rollup_app_usage_event ON public.app_usage_events;
CREATE TRIGGER trg_rollup_app_usage_event
  AFTER INSERT ON public.app_usage_events
  FOR EACH ROW
  EXECUTE FUNCTION public.rollup_app_usage_event();
