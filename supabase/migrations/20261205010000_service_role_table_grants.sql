-- =============================================================================
-- Devolve ao service_role o acesso às tabelas do schema public
-- =============================================================================
-- As Edge Functions (checkout, webhook, cron, admin, exclusão de conta, alertas)
-- usam o service_role e falhavam com "permission denied for table billing_orders":
-- o service_role tinha só REFERENCES/TRIGGER/TRUNCATE nas tabelas e os default
-- privileges do postgres em public não davam SELECT/INSERT/UPDATE/DELETE.
-- anon e authenticated não mudam: o acesso deles continua só pelo que já foi concedido.

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Tabelas e sequências criadas depois por migrations (dono postgres) já nascem acessíveis.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO service_role;
