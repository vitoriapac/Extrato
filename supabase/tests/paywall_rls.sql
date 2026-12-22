-- Teste manual do paywall (staging/local: psql -f ou SQL editor). Tudo em transação com ROLLBACK.
-- Falha com ASSERT se alguma regra quebrar. Roda no CI (job db-tests) sobre o Supabase local.
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'free@t.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'pro@t.test');
UPDATE public.profiles
   SET plan_tier = 'pro', subscription_status = 'active', subscription_period_end = now() + interval '10 days'
 WHERE id = '00000000-0000-0000-0000-0000000000b2';

CREATE FUNCTION pg_temp.try_as(uid uuid, stmt text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  EXECUTE stmt;
  RESET ROLE;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
  RESET ROLE;
  RETURN 'denied';
END $$;

-- O cliente não tem INSERT/UPDATE/DELETE direto em user_study_states (grava só por push_user_state); SELECT é isolado por RLS ao titular.
DO $$
DECLARE
  free_id uuid := '00000000-0000-0000-0000-0000000000a1';
  pro_id  uuid := '00000000-0000-0000-0000-0000000000b2';
  ins text := 'INSERT INTO public.user_study_states(user_id,schema_version,state_json,checksum_sha256,client_updated_at) VALUES (%L,1,''{}'',''x'',now())';
  push text := 'SELECT public.push_user_state(1, ''{"v":1}'', ''c1'', ''dev-a'', now())';
BEGIN
  ASSERT pg_temp.try_as(pro_id, format(ins, pro_id)) = 'denied', 'nem o Pro grava direto na tabela';
  ASSERT pg_temp.try_as(free_id, push) = 'denied', 'free não grava pelo RPC';
  ASSERT pg_temp.try_as(pro_id, push) = 'ok', 'pro grava pelo RPC';
  ASSERT (SELECT user_id FROM public.user_study_states WHERE user_id = pro_id) = pro_id, 'o RPC grava no titular do token';
  ASSERT pg_temp.try_as(free_id, format('UPDATE public.profiles SET plan_tier=''pro'' WHERE id=%L', free_id)) = 'denied', 'usuário não altera o próprio plano';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', free_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  ASSERT (SELECT count(*) FROM public.user_study_states) = 0, 'free não lê estado de outro';
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', pro_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  ASSERT (SELECT count(*) FROM public.user_study_states) = 1, 'titular lê o próprio estado para /pull e /version';
  RESET ROLE;
END $$;

-- Renovação: settle_billing_order soma sobre um Pro ativo e não herda vencimento de plano revogado.
-- now() é fixo dentro da transação, então as datas esperadas são exatas.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000000c3', 'renova@t.test'),
  ('00000000-0000-0000-0000-0000000000d4', 'reembolsado@t.test'),
  ('00000000-0000-0000-0000-0000000000e5', 'vencido@t.test');
UPDATE public.profiles
   SET plan_tier = 'pro', subscription_status = 'active', subscription_period_end = now() + interval '10 days'
 WHERE id = '00000000-0000-0000-0000-0000000000c3';
UPDATE public.profiles
   SET plan_tier = 'free', subscription_status = 'canceled', subscription_period_end = now() + interval '366 days'
 WHERE id = '00000000-0000-0000-0000-0000000000d4';
UPDATE public.profiles
   SET plan_tier = 'pro', subscription_status = 'active', subscription_period_end = now() - interval '5 days'
 WHERE id = '00000000-0000-0000-0000-0000000000e5';
INSERT INTO public.billing_orders (id, user_id, provider_billing_id, plan_id, amount_cents) VALUES
  ('00000000-0000-0000-0000-00000000f0c3', '00000000-0000-0000-0000-0000000000c3', 'bill_renova', 'pro_monthly', 1990),
  ('00000000-0000-0000-0000-00000000f0d4', '00000000-0000-0000-0000-0000000000d4', 'bill_reembolsado', 'pro_monthly', 1990),
  ('00000000-0000-0000-0000-00000000f0e5', '00000000-0000-0000-0000-0000000000e5', 'bill_vencido', 'pro_monthly', 1990);

DO $$
BEGIN
  ASSERT public.settle_billing_order('00000000-0000-0000-0000-00000000f0c3') = TRUE, 'primeira liquidação deve valer';
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000000c3')
         = now() + interval '41 days', 'renovação com 10 dias restantes soma 31 (total 41)';
  ASSERT public.settle_billing_order('00000000-0000-0000-0000-00000000f0c3') = FALSE, 'liquidar de novo não faz nada';
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000000c3')
         = now() + interval '41 days', 'liquidação repetida não estende o plano';

  PERFORM public.settle_billing_order('00000000-0000-0000-0000-00000000f0d4');
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000000d4')
         = now() + interval '31 days', 'plano revogado não herda o vencimento antigo';

  PERFORM public.settle_billing_order('00000000-0000-0000-0000-00000000f0e5');
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000000e5')
         = now() + interval '31 days', 'Pro vencido recomeça a partir de agora';
END $$;

-- RPCs administrativos: usuário comum não pode chamá-los nem informando o UUID de um admin.
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-0000000000a9', 'admin@t.test');
UPDATE public.profiles SET role = 'admin' WHERE id = '00000000-0000-0000-0000-0000000000a9';

DO $$
DECLARE
  free_id  uuid := '00000000-0000-0000-0000-0000000000a1';
  admin_id uuid := '00000000-0000-0000-0000-0000000000a9';
BEGIN
  ASSERT pg_temp.try_as(free_id, format('SELECT public.admin_change_role(%L, %L, ''admin'', ''x'')', admin_id, free_id)) = 'denied',
    'usuário comum não promove a si mesmo com o UUID de um admin';
  ASSERT pg_temp.try_as(free_id, format('SELECT public.admin_extend_subscription(%L, %L, 30, ''x'')', admin_id, free_id)) = 'denied',
    'usuário comum não concede Pro a si mesmo com o UUID de um admin';
  ASSERT (SELECT role FROM public.profiles WHERE id = free_id) = 'student', 'role do usuário comum permanece student';
END $$;

-- push_user_state: compare-and-set, snapshot do estado anterior e paywall.
DO $$
DECLARE
  pro_id  uuid := '00000000-0000-0000-0000-0000000000b2';
  free_id uuid := '00000000-0000-0000-0000-0000000000a1';
  r jsonb;
  base timestamptz;
BEGIN
  -- o Pro já tem uma linha (gravada pelo RPC acima); a base atual passa e grava
  SELECT server_updated_at INTO base FROM public.user_study_states WHERE user_id = pro_id;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', pro_id, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := public.push_user_state(1, '{"v":2}', 'c2', 'dev-a', now(), base);
  ASSERT r->>'status' = 'ok', 'push com a base atual deve gravar';

  -- base antiga (outro aparelho já avançou): conflito e nada gravado
  r := public.push_user_state(1, '{"v":3}', 'c3', 'dev-b', now(), base - interval '1 minute');
  ASSERT r->>'status' = 'conflict', 'base desatualizada deve dar conflito';
  RESET ROLE;
  ASSERT (SELECT state_json->>'v' FROM public.user_study_states WHERE user_id = pro_id) = '2', 'conflito não grava';
  SET LOCAL ROLE authenticated;

  -- sem base (primeira sincronização) grava
  r := public.push_user_state(1, '{"v":4}', 'c4', 'dev-b', now());
  ASSERT r->>'status' = 'ok', 'push sem base grava';

  RESET ROLE;
  -- o estado anterior foi guardado (um snapshot por dia, horário de Brasília)
  ASSERT (SELECT count(*) FROM public.user_state_snapshots WHERE user_id = pro_id) = 1, 'um snapshot por dia';
  ASSERT pg_temp.try_as(free_id, 'SELECT public.push_user_state(1, ''{}'', ''x'', ''d'', now())') = 'denied', 'free não grava por RPC';
END $$;

-- Identidade Clerk: sub não-UUID ganha perfil free via ensure_profile, com id determinístico.
DO $$
DECLARE
  clerk_id uuid := public.profile_id_for_sub('user_2clerkTeste');
  r jsonb;
BEGIN
  ASSERT public.profile_id_for_sub('00000000-0000-0000-0000-0000000000a1') = '00000000-0000-0000-0000-0000000000a1',
    'sub UUID (login nativo) mantém o próprio id';
  ASSERT clerk_id = public.profile_id_for_sub('user_2clerkTeste'), 'id derivado é determinístico';

  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', 'user_2clerkTeste', 'role', 'authenticated', 'email', 'clerk@t.test')::text, true);
  SET LOCAL ROLE authenticated;
  r := public.ensure_profile('ignorado@t.test', 'Aluna Clerk');
  ASSERT (r->>'id')::uuid = clerk_id, 'ensure_profile usa o id derivado do sub';
  ASSERT r->>'email' = 'clerk@t.test', 'e-mail do token tem prioridade';
  ASSERT (r->>'emailVerified')::boolean, 'e-mail do token é verificado';
  ASSERT r->>'planTier' = 'free', 'perfil novo nasce free';
  ASSERT (SELECT count(*) FROM public.profiles) = 1, 'titular Clerk lê só o próprio perfil';
  r := public.ensure_profile();
  ASSERT (r->>'id')::uuid = clerk_id, 'segunda chamada é idempotente';
  RESET ROLE;

  -- Sem a claim, o e-mail do cliente é só dica: não vira verificado nem troca o do token.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', 'user_2clerkTeste', 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := public.ensure_profile('vitima@t.test');
  ASSERT r->>'email' = 'clerk@t.test' AND (r->>'emailVerified')::boolean, 'dica não sobrescreve e-mail verificado';
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', 'user_2semClaim', 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  r := public.ensure_profile('vitima@t.test');
  ASSERT NOT (r->>'emailVerified')::boolean, 'e-mail sem claim não é verificado';
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', 'user_2clerkTeste', 'role', 'authenticated')::text, true);
  BEGIN
    SET LOCAL ROLE authenticated;
    PERFORM public.push_user_state(1, '{}', 'x', 'd', now());
    RESET ROLE;
    ASSERT FALSE, 'titular Clerk free não deveria gravar estado';
  EXCEPTION WHEN insufficient_privilege THEN
    RESET ROLE;
  END;
END $$;

-- Renovação do cartão: cada pagamento estende uma vez; pedido não pago não renova.
DO $$
DECLARE
  before_end timestamptz := (SELECT subscription_period_end FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000000c3');
BEGIN
  ASSERT public.renew_billing_order('00000000-0000-0000-0000-00000000f0c3', 'card_ciclo2') = TRUE, 'renovação nova vale';
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = '00000000-0000-0000-0000-0000000000c3')
         = before_end + interval '31 days', 'renovação soma 31 dias ao vencimento atual';
  ASSERT public.renew_billing_order('00000000-0000-0000-0000-00000000f0c3', 'card_ciclo2') = FALSE, 'reentrega do mesmo pagamento não soma';
  UPDATE public.billing_orders SET status = 'REFUNDED' WHERE id = '00000000-0000-0000-0000-00000000f0e5';
  ASSERT public.renew_billing_order('00000000-0000-0000-0000-00000000f0e5', 'card_x') = FALSE, 'pedido reembolsado não renova';
  ASSERT pg_temp.try_as('00000000-0000-0000-0000-0000000000a1',
    'SELECT public.renew_billing_order(''00000000-0000-0000-0000-00000000f0c3'', ''forjado'')') = 'denied',
    'usuário não chama a renovação';
END $$;

-- Cartão recusado: past_due mantém o Pro por 3 dias após o vencimento, não mais.
DO $$
DECLARE
  uid uuid := '00000000-0000-0000-0000-0000000000b2';
BEGIN
  -- Sem token de usuário (como o service_role): try_as deixa o token do último usuário na transação.
  PERFORM set_config('request.jwt.claims', '', true);
  UPDATE public.profiles SET subscription_status = 'past_due', subscription_period_end = now() - interval '2 days' WHERE id = uid;
  ASSERT public.has_active_pro(uid), 'past_due dentro da tolerância mantém o Pro';
  UPDATE public.profiles SET subscription_period_end = now() - interval '4 days' WHERE id = uid;
  ASSERT NOT public.has_active_pro(uid), 'past_due após 3 dias perde o Pro';
END $$;

-- Teste grátis: um por conta, liga o Pro por 7 dias e vence sozinho pela data.
DO $$
DECLARE
  trial_id uuid := public.profile_id_for_sub('user_2trialTeste');
  r jsonb;
  denied text := '';
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', 'user_2trialTeste', 'role', 'authenticated', 'email', 'trial@t.test')::text, true);
  SET LOCAL ROLE authenticated;
  r := public.ensure_profile();
  ASSERT NOT (r->>'trialUsed')::boolean, 'perfil novo ainda não usou o teste';
  r := public.start_pro_trial();
  ASSERT r->>'subscriptionStatus' = 'trialing' AND r->>'planTier' = 'pro', 'teste liga o Pro em trialing';
  ASSERT public.has_active_pro(trial_id), 'teste dá acesso Pro';
  BEGIN
    PERFORM public.start_pro_trial();
  EXCEPTION WHEN OTHERS THEN
    denied := SQLERRM;
  END;
  ASSERT denied = 'trial_already_used', 'segundo teste é recusado';
  ASSERT (public.ensure_profile()->>'trialUsed')::boolean, 'ensure_profile informa o teste usado';
  RESET ROLE;
  UPDATE public.profiles SET subscription_period_end = now() - interval '1 minute' WHERE id = trial_id;
  ASSERT NOT public.has_active_pro(trial_id), 'teste vencido perde o Pro';
  ASSERT pg_temp.try_as('00000000-0000-0000-0000-0000000000c3', 'SELECT public.start_pro_trial()') <> 'ok',
    'quem já é Pro não abre teste';
END $$;

-- Indicação: ao pagar, os dois ganham 30 dias; o estorno do pedido indicado devolve os dias.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000001a1', 'indica@t.test'),
  ('00000000-0000-0000-0000-0000000001b2', 'indicado@t.test');
UPDATE public.profiles
   SET referral_code = 'INDICA01', plan_tier = 'pro', subscription_status = 'active',
       subscription_period_end = now() + interval '10 days'
 WHERE id = '00000000-0000-0000-0000-0000000001a1';
INSERT INTO public.billing_orders (id, user_id, provider_billing_id, plan_id, amount_cents, referred_by_code) VALUES
  ('00000000-0000-0000-0000-00000000f1b2', '00000000-0000-0000-0000-0000000001b2', 'bill_indicado', 'pro_monthly', 1990, 'INDICA01');

DO $$
DECLARE
  referrer uuid := '00000000-0000-0000-0000-0000000001a1';
  referred uuid := '00000000-0000-0000-0000-0000000001b2';
BEGIN
  PERFORM public.settle_billing_order('00000000-0000-0000-0000-00000000f1b2');
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = referrer) = now() + interval '40 days',
    'quem indicou ganha 30 dias';
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = referred) = now() + interval '61 days',
    'o indicado ganha 31 + 30 dias';

  UPDATE public.billing_orders SET status = 'REFUNDED' WHERE id = '00000000-0000-0000-0000-00000000f1b2';
  ASSERT (SELECT status FROM public.referrals WHERE referred_id = referred) = 'revoked', 'estorno revoga a indicação';
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = referrer) = now() + interval '10 days',
    'estorno tira os 30 dias de quem indicou';
  ASSERT (SELECT plan_tier FROM public.profiles WHERE id = referrer) = 'pro', 'quem indicou continua no próprio período';
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = referred) = now(),
    'estorno tira os 31 dias do pedido e os 30 da indicação';
  ASSERT (SELECT plan_tier || '/' || subscription_status FROM public.profiles WHERE id = referred) = 'free/canceled',
    'indicado sem período volta ao Free';
END $$;

-- Estorno de renovação: ter um pedido pago mais antigo não deixa ficar com os dias estornados.
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-0000000001c9', 'reembolso@t.test');
UPDATE public.profiles
   SET plan_tier = 'pro', subscription_status = 'active', subscription_period_end = now() + interval '5 days'
 WHERE id = '00000000-0000-0000-0000-0000000001c9';
INSERT INTO public.billing_orders (id, user_id, provider_billing_id, plan_id, amount_cents, status, paid_at) VALUES
  ('00000000-0000-0000-0000-00000000f1c8', '00000000-0000-0000-0000-0000000001c9', 'bill_antigo', 'pro_monthly', 1990, 'PAID', now() - interval '26 days');
INSERT INTO public.billing_orders (id, user_id, provider_billing_id, plan_id, amount_cents) VALUES
  ('00000000-0000-0000-0000-00000000f1c9', '00000000-0000-0000-0000-0000000001c9', 'bill_renovacao', 'pro_monthly', 1990);

DO $$
DECLARE
  uid uuid := '00000000-0000-0000-0000-0000000001c9';
BEGIN
  PERFORM public.settle_billing_order('00000000-0000-0000-0000-00000000f1c9');
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = uid) = now() + interval '36 days',
    'renovação soma 31 dias aos 5 que restavam';
  UPDATE public.billing_orders SET status = 'REFUNDED' WHERE id = '00000000-0000-0000-0000-00000000f1c9';
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = uid) = now() + interval '5 days',
    'estorno da renovação tira os 31 dias mesmo com pedido antigo pago';
  ASSERT (SELECT plan_tier FROM public.profiles WHERE id = uid) = 'pro', 'os 5 dias do pedido antigo continuam';
  UPDATE public.billing_orders SET status = 'REFUNDED' WHERE id = '00000000-0000-0000-0000-00000000f1c8';
  ASSERT (SELECT plan_tier || '/' || subscription_status FROM public.profiles WHERE id = uid) = 'free/canceled',
    'estornar o último período volta ao Free';
END $$;

-- Plano semestral (183 dias): liquidação soma 183 dias e estorno remove 183 dias.
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-0000000001d1', 'semestral@t.test');
INSERT INTO public.billing_orders (id, user_id, provider_billing_id, plan_id, amount_cents) VALUES
  ('00000000-0000-0000-0000-00000000f1d1', '00000000-0000-0000-0000-0000000001d1', 'bill_semestral', 'pro_semiannual', 9990);

DO $$
DECLARE
  uid uuid := '00000000-0000-0000-0000-0000000001d1';
BEGIN
  PERFORM public.settle_billing_order('00000000-0000-0000-0000-00000000f1d1');
  ASSERT (SELECT subscription_period_end FROM public.profiles WHERE id = uid) = now() + interval '183 days',
    'semestral soma 183 dias';
  UPDATE public.billing_orders SET status = 'REFUNDED' WHERE id = '00000000-0000-0000-0000-00000000f1d1';
  ASSERT (SELECT plan_tier || '/' || subscription_status FROM public.profiles WHERE id = uid) = 'free/canceled',
    'estorno do semestral tira 183 dias e volta ao Free';
END $$;

-- Cupons, resgate atômico no settle_billing_order e RLS de promo_coupons / mentor_share_links.
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-0000000001e2', 'cupom@t.test');
INSERT INTO public.promo_coupons (code, discount_kind, discount_value, max_redeems, restricted_user_id, campaign_tag)
VALUES ('RET20SQL', 'PERCENTAGE', 20, 1, '00000000-0000-0000-0000-0000000001e2', 'retention_20');
INSERT INTO public.billing_orders (id, user_id, provider_billing_id, plan_id, amount_cents, coupon_code, discount_cents, campaign_tag)
VALUES ('00000000-0000-0000-0000-00000000f1e2', '00000000-0000-0000-0000-0000000001e2', 'bill_cupom', 'pro_annual', 14304, 'RET20SQL', 3576, 'retention_20');

DO $$
DECLARE
  uid uuid := '00000000-0000-0000-0000-0000000001e2';
BEGIN
  ASSERT pg_temp.try_as(uid, 'SELECT count(*) FROM public.promo_coupons') = 'denied', 'cliente não lê promo_coupons direto';
  ASSERT pg_temp.try_as(uid, 'SELECT count(*) FROM public.cancellation_events') = 'denied', 'cliente não lê cancellation_events direto';
  ASSERT pg_temp.try_as(uid, 'SELECT count(*) FROM public.mentor_share_links') = 'denied', 'cliente não lê mentor_share_links direto';
  PERFORM public.settle_billing_order('00000000-0000-0000-0000-00000000f1e2');
  ASSERT (SELECT redeems_count FROM public.promo_coupons WHERE code = 'RET20SQL') = 1,
    'settle_billing_order incrementa redeems_count uma única vez';
  PERFORM public.settle_billing_order('00000000-0000-0000-0000-00000000f1e2');
  ASSERT (SELECT redeems_count FROM public.promo_coupons WHERE code = 'RET20SQL') = 1,
    'reexecução idempotente não soma redeems_count de novo';
END $$;

-- is_admin / has_active_pro: usuário logado só consulta o próprio id; sem token de usuário, livre.
CREATE FUNCTION pg_temp.check_as(claims jsonb, expr text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE r boolean;
BEGIN
  PERFORM set_config('request.jwt.claims', COALESCE(claims::text, ''), true);
  IF claims IS NOT NULL THEN EXECUTE format('SET LOCAL ROLE %I', claims ->> 'role'); END IF;
  EXECUTE 'SELECT ' || expr INTO r;
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  RETURN r;
END $$;

DO $$
DECLARE
  free_c jsonb := '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
  pro_c jsonb := '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
  admin_c jsonb := '{"sub":"00000000-0000-0000-0000-0000000000a9","role":"authenticated"}';
  is_adm text := 'public.is_admin(''00000000-0000-0000-0000-0000000000a9'')';
  pro_ok text := 'public.has_active_pro(''00000000-0000-0000-0000-0000000000b2'')';
BEGIN
  -- O bloco de past_due deixou o b2 vencido.
  UPDATE public.profiles SET subscription_status = 'active', subscription_period_end = now() + interval '10 days'
   WHERE id = '00000000-0000-0000-0000-0000000000b2';
  ASSERT NOT pg_temp.check_as(free_c, is_adm), 'usuário não descobre se outro id é admin';
  ASSERT NOT pg_temp.check_as(free_c, pro_ok), 'usuário não descobre se outro id é Pro';
  ASSERT pg_temp.check_as(admin_c, is_adm), 'admin confirma o próprio papel';
  ASSERT pg_temp.check_as(pro_c, pro_ok), 'Pro confirma o próprio plano';
  ASSERT pg_temp.check_as(NULL, is_adm), 'sem token de usuário (service_role, cron) consulta qualquer id';
  ASSERT pg_temp.check_as(NULL, pro_ok), 'sem token de usuário consulta qualquer Pro';
END $$;

-- join_pro_waitlist: visitante tem teto de 30 e-mails novos por hora; e-mail repetido e conta logada passam.
INSERT INTO public.pro_waitlist (email)
SELECT 'teto' || g || '@t.test' FROM generate_series(1, 30) g;
DO $$
DECLARE
  anon_c jsonb := '{"role":"anon"}';
BEGIN
  PERFORM set_config('request.jwt.claims', anon_c::text, true);
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM public.join_pro_waitlist('novo@t.test');
    RAISE EXCEPTION 'passou do teto';
  EXCEPTION WHEN SQLSTATE '54000' THEN NULL;
  END;
  PERFORM public.join_pro_waitlist('teto1@t.test');
  RESET ROLE;
  ASSERT pg_temp.try_as('00000000-0000-0000-0000-0000000000a1', 'SELECT public.join_pro_waitlist(''logado@t.test'')') = 'ok',
    'conta logada não entra no teto de visitantes';
END $$;

-- Endurecimento de sincronização (20261222040000): base_required (inclusive E2EE),
-- replace_requires_confirmation, confirm_replace, user_cold_archives,
-- deduplicação + summary incremental em push_user_state_delta, get_current_profile e admin_dashboard_extras.
DO $$
DECLARE
  sync_id uuid := '00000000-0000-0000-0000-0000000002b2';
  free_id uuid := '00000000-0000-0000-0000-0000000000a1';
  r jsonb;
  v_base timestamptz;
  v_summary jsonb;
  v_profile jsonb;
  v_extras jsonb;
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  INSERT INTO auth.users (id, email) VALUES (sync_id, 'sync-hard@t.test');
  UPDATE public.profiles
     SET plan_tier = 'pro',
         subscription_status = 'active',
         subscription_period_end = now() + interval '15 days',
         email_verified = TRUE,
         referral_code = 'SYNCHRD1'
   WHERE id = sync_id;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', sync_id, 'role', 'authenticated', 'email', 'sync-hard@t.test')::text, true);
  SET LOCAL ROLE authenticated;

  -- Estado inicial com 1 matéria, 2 tópicos, 1 sessão, 5 questões e cold archive.
  r := public.push_user_state(
    42,
    '{"subjects":[{"id":"s1","topics":[{"id":"t1"},{"id":"t2"}]}],"studySessions":[{"id":"sess-1"}],"questoes":[{"id":"q-1","resolved":5}]}'::jsonb,
    'chk-init',
    'dev-1',
    now(),
    NULL,
    FALSE,
    '{"archivedExamCycles":[{"id":"cyc-1"}]}'::jsonb,
    'cold-chk-1',
    FALSE
  );
  ASSERT r->>'status' = 'ok', 'push inicial com cold archive deve gravar';
  v_base := (r->>'serverUpdatedAt')::timestamptz;

  -- base_required quando p_base_version é NULL e há matérias.
  r := public.push_user_state(42, '{"subjects":[{"id":"s2"}]}'::jsonb, 'chk-nobase', 'dev-2', now(), NULL);
  ASSERT r->>'status' = 'base_required', 'push sem base sobre nuvem com matérias deve retornar base_required';

  -- replace_requires_confirmation quando estado local encolhe demais.
  r := public.push_user_state(42, '{"subjects":[]}'::jsonb, 'chk-shrink', 'dev-1', now(), v_base, FALSE);
  ASSERT r->>'status' = 'replace_requires_confirmation', 'push vazio deve exigir confirmação';

  -- push_user_state_delta: anexa novos itens, ignora IDs duplicados (existentes e no lote) e atualiza summary.
  r := public.push_user_state_delta(
    42,
    '{"studySessions":[{"id":"sess-1"},{"id":"sess-2"},{"id":"sess-2"}],"questoes":[{"id":"q-1","resolved":5},{"id":"q-2","resolved":12},{"id":"q-2","resolved":12}]}'::jsonb,
    'dev-1',
    now(),
    v_base
  );
  ASSERT r->>'status' = 'ok', 'delta válido deve gravar';
  v_base := (r->>'serverUpdatedAt')::timestamptz;

  SELECT summary INTO v_summary FROM public.user_study_states WHERE user_id = sync_id;
  ASSERT jsonb_array_length((SELECT state_json->'studySessions' FROM public.user_study_states WHERE user_id = sync_id)) = 2,
    'delta deve deduplicar studySessions por id';
  ASSERT (v_summary->>'sessions')::numeric = 2, 'summary.sessions deve atualizar incrementalmente para 2';
  ASSERT (v_summary->>'questions')::numeric = 17, 'summary.questions deve atualizar incrementalmente para 17';

  -- get_current_profile retorna o perfil autenticado enxuto sem depender de referrals.
  v_profile := public.get_current_profile();
  ASSERT v_profile->>'email' = 'sync-hard@t.test' AND (v_profile->>'id')::uuid = sync_id,
    'get_current_profile deve retornar perfil autenticado';

  -- E2EE: sobrescrita com p_clear_cold = TRUE limpa user_cold_archives e exige base na sequência.
  r := public.push_user_state(
    42,
    '{"encrypted":true,"envelope":{"v":1}}'::jsonb,
    'chk-e2ee',
    'dev-1',
    now(),
    v_base,
    TRUE,
    NULL,
    NULL,
    TRUE
  );
  ASSERT r->>'status' = 'ok', 'push E2EE com confirmReplace deve gravar e limpar cold archive';
  ASSERT (SELECT count(*) FROM public.user_cold_archives WHERE user_id = sync_id) = 0,
    'p_clear_cold deve remover user_cold_archives';

  r := public.push_user_state(42, '{"subjects":[{"id":"x"}]}'::jsonb, 'chk-after-e2ee', 'dev-2', now(), NULL);
  ASSERT r->>'status' = 'base_required', 'estado E2EE deve exigir base_version';

  RESET ROLE;

  -- admin_dashboard_extras: negado para authenticated, permitido para service_role.
  ASSERT pg_temp.try_as(free_id, 'SELECT public.admin_dashboard_extras()') = 'denied',
    'authenticated não deve executar admin_dashboard_extras';
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  SET LOCAL ROLE service_role;
  v_extras := public.admin_dashboard_extras();
  RESET ROLE;
  ASSERT v_extras ? 'cancelReasons' AND v_extras ? 'syncMeta',
    'admin_dashboard_extras deve retornar cancelReasons e syncMeta';
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

ROLLBACK;
