-- =============================================================================
-- Saúde dos dados para o backoffice (admin-api /data-health)
-- =============================================================================
-- Em 10/12/2026 um estado ilegível virou vazio e foi enviado por cima da nuvem; ninguém
-- viu até o aluno reclamar. Aqui o admin vê:
--   * contas cuja nuvem encolheu mais da metade frente à maior cópia dos últimos 14 dias;
--   * eventos de proteção dos últimos 30 dias (envio recusado, sem base, estado ilegível).
-- Estados cifrados ficam de fora (não dá para contar o conteúdo). Só o service_role chama.

CREATE OR REPLACE FUNCTION public.state_topic_count(p_state JSONB)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT COALESCE(sum(
    CASE WHEN jsonb_typeof(s -> 'topics') = 'array' THEN jsonb_array_length(s -> 'topics') ELSE 0 END
  ), 0)::INTEGER
  FROM jsonb_array_elements(
    CASE WHEN jsonb_typeof(p_state -> 'subjects') = 'array' THEN p_state -> 'subjects' ELSE '[]'::jsonb END
  ) AS s;
$$;

CREATE OR REPLACE FUNCTION public.admin_data_health(p_ref TIMESTAMPTZ DEFAULT now())
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
  WITH
  current_states AS (
    SELECT user_id, server_updated_at, state_topic_count(state_json) AS topics
    FROM user_study_states
    WHERE NOT (state_json ? 'encrypted')
  ),
  peaks AS (
    SELECT user_id, max(state_topic_count(state_json)) AS topics
    FROM user_state_snapshots
    WHERE created_at > p_ref - INTERVAL '14 days' AND NOT (state_json ? 'encrypted')
    GROUP BY user_id
  ),
  shrunk AS (
    SELECT c.user_id, p.email, c.server_updated_at, c.topics AS current_topics, k.topics AS peak_topics
    FROM current_states c
    JOIN peaks k ON k.user_id = c.user_id
    LEFT JOIN profiles p ON p.id = c.user_id
    WHERE k.topics > 0 AND c.topics * 2 < k.topics
  ),
  events AS (
    SELECT event_name, count(*) AS total, count(DISTINCT user_id) AS users
    FROM app_usage_events
    WHERE event_name IN ('sync_replace_blocked', 'sync_base_required', 'data_state_unreadable')
      AND occurred_on > (p_ref::date - 30)
    GROUP BY event_name
  )
  SELECT jsonb_build_object(
    'shrunkAccounts', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'userId', user_id,
        'email', email,
        'serverUpdatedAt', server_updated_at,
        'currentTopics', current_topics,
        'peakTopics', peak_topics
      ) ORDER BY server_updated_at DESC)
      FROM shrunk
    ), '[]'::jsonb),
    'events', COALESCE((
      SELECT jsonb_object_agg(event_name, jsonb_build_object('total', total, 'users', users))
      FROM events
    ), '{}'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.admin_data_health(TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_data_health(TIMESTAMPTZ) TO service_role;
