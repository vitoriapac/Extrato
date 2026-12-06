-- =============================================================================
-- Endurece permissões de tabela: escrita em user_study_states só via push_user_state
-- e bloqueio total de anon/authenticated em promo_coupons, cancellation_events e mentor_share_links.
-- =============================================================================

-- 1. user_study_states: cliente não faz INSERT/UPDATE/DELETE direto (usa RPC push_user_state);
--    SELECT continua permitido para authenticated protegido pela RLS study_states_select_own
--    (usado por state-sync GET /version e GET /pull).
DROP POLICY IF EXISTS "study_states_insert_pro" ON public.user_study_states;
DROP POLICY IF EXISTS "study_states_update_pro" ON public.user_study_states;

REVOKE ALL ON TABLE public.user_study_states FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.user_study_states FROM authenticated;
GRANT SELECT ON TABLE public.user_study_states TO authenticated;

-- 2. Tabelas exclusivas do backend (Edge Functions com service_role): bloqueio total a clientes.
REVOKE ALL ON TABLE public.promo_coupons, public.cancellation_events, public.mentor_share_links
  FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.promo_coupons, public.cancellation_events, public.mentor_share_links
  TO service_role;
