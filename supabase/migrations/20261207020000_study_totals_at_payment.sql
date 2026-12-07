-- Extrato do período na renovação: guarda as contagens do retrato de estudo no momento de cada
-- pagamento, para a renovação seguinte mostrar quanto foi estudado no período pago.
-- Mesma regra do retrato: só existe com "E-mails de acompanhamento" ligado; desligar apaga.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS study_totals_at_payment JSONB;

CREATE OR REPLACE FUNCTION public.set_engagement_emails(p_opt_in BOOLEAN)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id UUID := public.current_profile_id();
BEGIN
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;

  UPDATE public.profiles
     SET engagement_emails_opt_in = COALESCE(p_opt_in, false),
         study_snapshot = CASE WHEN COALESCE(p_opt_in, false) THEN study_snapshot END,
         study_snapshot_at = CASE WHEN COALESCE(p_opt_in, false) THEN study_snapshot_at END,
         study_totals_at_payment = CASE WHEN COALESCE(p_opt_in, false) THEN study_totals_at_payment END,
         updated_at = now()
   WHERE id = v_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.set_engagement_emails(BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_engagement_emails(BOOLEAN) TO authenticated, service_role;
