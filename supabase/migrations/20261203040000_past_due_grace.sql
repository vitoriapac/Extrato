-- =============================================================================
-- Tolerância de 3 dias para cartão recusado (past_due) também no banco
-- =============================================================================
-- O app (resolveEntitlements) e o e-mail de cobrança prometem 3 dias de Pro após
-- o vencimento quando a renovação do cartão falha, mas has_active_pro só aceitava
-- active/trialing: as políticas de user_study_states e push_user_state cortavam o
-- sync na hora. O webhook só marca past_due depois do vencimento, então a janela
-- é subscription_period_end + 3 dias.

CREATE OR REPLACE FUNCTION public.has_active_pro(uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = uid
      AND p.plan_tier IN ('pro', 'mentor')
      AND (
        (p.subscription_status IN ('active', 'trialing')
          AND (p.subscription_period_end IS NULL OR p.subscription_period_end > now()))
        OR (p.subscription_status = 'past_due'
          AND p.subscription_period_end + INTERVAL '3 days' > now())
      )
  );
$$;
