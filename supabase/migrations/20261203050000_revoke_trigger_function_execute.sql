-- =============================================================================
-- Funções de trigger fora da API pública
-- =============================================================================
-- handle_new_user e sanitize_app_usage_event só rodam como trigger, mas o EXECUTE
-- padrão (PUBLIC) as expunha em /rest/v1/rpc. Trigger não depende de EXECUTE do
-- usuário que dispara o evento, então revogar não muda o comportamento.

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sanitize_app_usage_event() FROM PUBLIC, anon, authenticated;
