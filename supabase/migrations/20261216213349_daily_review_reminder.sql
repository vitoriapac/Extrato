-- Lembrete diário de revisões por e-mail (Pro, desligado por padrão).
--   * profiles.daily_reviews_opt_in: o usuário liga em Minha conta.
--   * profiles.daily_reviews_schedule: só contagens por data ({ "AAAA-MM-DD": n }) das revisões
--     dos próximos 15 dias, calculadas no aparelho. Nada de matérias, tópicos ou textos.
--     Desligar apaga a agenda.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS daily_reviews_opt_in BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS daily_reviews_schedule JSONB,
  ADD COLUMN IF NOT EXISTS daily_reviews_schedule_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.set_daily_reviews(p_opt_in BOOLEAN, p_schedule JSONB DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id UUID := public.current_profile_id();
  v_schedule JSONB := NULL;
  v_key TEXT;
  v_raw TEXT;
  v_count INTEGER := 0;
BEGIN
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;

  IF COALESCE(p_opt_in, false) AND jsonb_typeof(p_schedule) = 'object' THEN
    v_schedule := '{}'::jsonb;
    FOR v_key, v_raw IN SELECT key, value #>> '{}' FROM jsonb_each(p_schedule) ORDER BY key LOOP
      EXIT WHEN v_count >= 16;
      -- Datas de ontem (fuso do app) até 15 dias à frente; contagens de 1 a 10000.
      IF v_key ~ '^\d{4}-\d{2}-\d{2}$'
         AND v_key::DATE BETWEEN CURRENT_DATE - 1 AND CURRENT_DATE + 15
         AND v_raw ~ '^\d{1,5}$'
         AND v_raw::INTEGER BETWEEN 1 AND 10000 THEN
        v_schedule := v_schedule || jsonb_build_object(v_key, v_raw::INTEGER);
        v_count := v_count + 1;
      END IF;
    END LOOP;
  END IF;

  UPDATE public.profiles
     SET daily_reviews_opt_in = COALESCE(p_opt_in, false),
         daily_reviews_schedule = CASE WHEN COALESCE(p_opt_in, false) THEN COALESCE(v_schedule, daily_reviews_schedule) END,
         daily_reviews_schedule_at = CASE
           WHEN NOT COALESCE(p_opt_in, false) THEN NULL
           WHEN v_schedule IS NOT NULL THEN now()
           ELSE daily_reviews_schedule_at
         END,
         updated_at = now()
   WHERE id = v_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.set_daily_reviews(BOOLEAN, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_daily_reviews(BOOLEAN, JSONB) TO authenticated, service_role;
