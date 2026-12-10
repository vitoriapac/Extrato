-- Versões na nuvem: a state-sync lê user_state_snapshots com o token da própria conta, mas
-- authenticated não tinha SELECT na tabela ("permission denied") e a lista saía sempre vazia.
-- A RLS snapshots_select_own continua limitando cada conta às próprias cópias.
GRANT SELECT ON TABLE public.user_state_snapshots TO authenticated;
