-- Histórico da nuvem: a lista de versões lia as 7 cópias completas (até 5 MB cada) só para contar
-- disciplinas, tópicos, sessões e questões. As contagens passam a ficar numa coluna calculada pelo
-- banco: vale para as cópias antigas e as novas, sem mexer em push_user_state.
-- Mesmas regras de summarizeState (supabase/functions/_shared/request-validation.ts); mudar os dois juntos.
CREATE OR REPLACE FUNCTION public.state_summary(p_state JSONB)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN p_state IS NULL OR jsonb_typeof(p_state) <> 'object' THEN NULL
    -- Cópia cifrada: só `encrypted` ausente ou falso segue para a contagem.
    WHEN COALESCE(p_state -> 'encrypted', 'false'::jsonb) NOT IN ('false'::jsonb, 'null'::jsonb, '0'::jsonb, '""'::jsonb) THEN NULL
    ELSE jsonb_build_object(
      'subjects', CASE WHEN jsonb_typeof(p_state -> 'subjects') = 'array'
        THEN jsonb_array_length(p_state -> 'subjects') ELSE 0 END,
      'topics', (
        SELECT COALESCE(sum(CASE WHEN jsonb_typeof(s -> 'topics') = 'array'
          THEN jsonb_array_length(s -> 'topics') ELSE 0 END), 0)
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_state -> 'subjects') = 'array'
          THEN p_state -> 'subjects' ELSE '[]'::jsonb END) AS s
      ),
      'sessions', CASE WHEN jsonb_typeof(p_state -> 'studySessions') = 'array'
        THEN jsonb_array_length(p_state -> 'studySessions') ELSE 0 END,
      'questions', (
        -- Número em texto ("12") também conta, como no app; o resto vale zero.
        SELECT COALESCE(sum(CASE WHEN q ->> 'resolved' ~ '^\d{1,9}(\.\d{1,6})?$'
          THEN (q ->> 'resolved')::numeric ELSE 0 END), 0)
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_state -> 'questoes') = 'array'
          THEN p_state -> 'questoes' ELSE '[]'::jsonb END) AS q
      )
    )
  END;
$$;
REVOKE ALL ON FUNCTION public.state_summary(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.state_summary(JSONB) TO service_role;

ALTER TABLE public.user_state_snapshots
  ADD COLUMN IF NOT EXISTS summary JSONB
  GENERATED ALWAYS AS (public.state_summary(state_json)) STORED;
