-- =============================================================================
-- Resumo de uso para o portal de analytics (admin-api /analytics-summary)
-- =============================================================================
-- Antes o portal mostrava WAU = MAU = DAU, retenção zerada e funil vazio.
-- Tudo aqui vem de app_usage_events, profiles e billing_orders, numa janela que
-- termina em p_ref (inclusive). Só o service_role (Edge Function) chama.

CREATE OR REPLACE FUNCTION public.admin_usage_summary(p_ref DATE DEFAULT CURRENT_DATE)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
  WITH
  active AS (
    SELECT
      count(DISTINCT user_id) FILTER (WHERE occurred_on > p_ref - 7) AS wau,
      count(DISTINCT user_id) AS mau
    FROM app_usage_events
    WHERE occurred_on > p_ref - 30 AND occurred_on <= p_ref AND user_id IS NOT NULL
  ),
  -- Retenção DN: dos cadastrados nos 30 dias antes de poderem ter completado N dias,
  -- quantos tiveram algum evento exatamente N dias depois do cadastro.
  retention AS (
    SELECT n, CASE WHEN count(*) = 0 THEN 0
      ELSE round(100.0 * count(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM app_usage_events e
         WHERE e.user_id = p.id AND e.occurred_on = p.created_at::date + n
      )) / count(*)) END AS pct
    FROM (VALUES (1), (7), (30)) AS d(n)
    JOIN profiles p
      ON p.created_at::date <= p_ref - n AND p.created_at::date > p_ref - n - 30
    GROUP BY n
  ),
  -- Funil da coorte de cadastros dos últimos 30 dias.
  cohort AS (
    SELECT id FROM profiles WHERE created_at::date > p_ref - 30 AND created_at::date <= p_ref
  ),
  cohort_events AS (
    SELECT DISTINCT e.user_id, e.event_name
    FROM app_usage_events e JOIN cohort c ON c.id = e.user_id
    WHERE e.occurred_on <= p_ref
  ),
  funnel AS (
    SELECT jsonb_agg(jsonb_build_object('stepKey', k, 'label', l, 'usersCount', c) ORDER BY o) AS steps
    FROM (
      SELECT 1 AS o, 'account_created' AS k, 'Criaram conta' AS l, (SELECT count(*) FROM cohort) AS c
      UNION ALL SELECT 2, 'app_opened', 'Abriram o app',
        (SELECT count(*) FROM cohort_events WHERE event_name = 'app_opened')
      UNION ALL SELECT 3, 'first_session', '1ª sessão concluída',
        (SELECT count(*) FROM cohort_events WHERE event_name = 'study_session_completed')
      UNION ALL SELECT 4, 'paywall_opened', 'Viram o Pro',
        (SELECT count(*) FROM cohort_events WHERE event_name = 'paywall_opened')
      UNION ALL SELECT 5, 'pro_checkout_started', 'Iniciaram o checkout',
        (SELECT count(*) FROM cohort_events WHERE event_name = 'pro_checkout_started')
      UNION ALL SELECT 6, 'pro_upgrade', 'Assinaram o Pro',
        (SELECT count(DISTINCT b.user_id) FROM billing_orders b JOIN cohort c ON c.id = b.user_id
          WHERE b.status = 'PAID' AND b.paid_at::date <= p_ref)
    ) s
  ),
  -- Sequência atual de dias com sessão de estudo (ilhas consecutivas), para quem estudou hoje ou ontem.
  study_days AS (
    SELECT DISTINCT user_id, occurred_on
    FROM app_usage_events
    WHERE event_name = 'study_session_completed' AND occurred_on <= p_ref AND occurred_on > p_ref - 366
  ),
  islands AS (
    SELECT user_id, occurred_on,
           occurred_on - (row_number() OVER (PARTITION BY user_id ORDER BY occurred_on))::int AS grp
    FROM study_days
  ),
  streaks AS (
    SELECT user_id, count(*) AS len, max(occurred_on) AS last_day
    FROM islands GROUP BY user_id, grp
  )
  SELECT jsonb_build_object(
    'referenceDate', p_ref,
    'wau', (SELECT wau FROM active),
    'mau', (SELECT mau FROM active),
    'retention', jsonb_build_object(
      'd1Pct', COALESCE((SELECT pct FROM retention WHERE n = 1), 0),
      'd7Pct', COALESCE((SELECT pct FROM retention WHERE n = 7), 0),
      'd30Pct', COALESCE((SELECT pct FROM retention WHERE n = 30), 0)
    ),
    'funnelSteps', COALESCE((SELECT steps FROM funnel), '[]'::jsonb),
    'avgStreakDays', COALESCE((
      SELECT round(avg(len), 1) FROM streaks WHERE last_day >= p_ref - 1
    ), 0)
  );
$$;

REVOKE ALL ON FUNCTION public.admin_usage_summary(DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_usage_summary(DATE) TO service_role;
