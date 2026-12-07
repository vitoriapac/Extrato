-- E-mails de acompanhamento (primeira sessão, revisões acumuladas, marcos de estudo).
--   * profiles.engagement_emails_opt_in: ligado por padrão; o usuário desliga em Minha conta.
--   * profiles.study_snapshot: poucos números calculados no aparelho (nada de matérias, notas ou textos).
--     Só é gravado com a opção ligada; desligar apaga o retrato.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS engagement_emails_opt_in BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS study_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS study_snapshot_at TIMESTAMPTZ;

-- Grava o retrato se a opção estiver ligada. Devolve a opção do servidor (o app espelha no aparelho).
CREATE OR REPLACE FUNCTION public.set_study_snapshot(p_snapshot JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id UUID := public.current_profile_id();
  v_opt_in BOOLEAN;
  v_snapshot JSONB := '{}'::jsonb;
  v_key TEXT;
  v_limit INTEGER;
  v_raw TEXT;
BEGIN
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;

  SELECT engagement_emails_opt_in INTO v_opt_in FROM public.profiles WHERE id = v_id;
  IF NOT COALESCE(v_opt_in, false) THEN
    RETURN false;
  END IF;

  IF jsonb_typeof(p_snapshot) = 'object' THEN
    FOREACH v_key IN ARRAY ARRAY['dueReviewsCount', 'streakDays', 'totalMinutesAllTime', 'sessionsCountAllTime'] LOOP
      v_limit := CASE v_key
        WHEN 'streakDays' THEN 3650
        WHEN 'totalMinutesAllTime' THEN 5000000
        ELSE 100000
      END;
      v_raw := p_snapshot ->> v_key;
      IF v_raw ~ '^\d{1,7}$' AND v_raw::INTEGER <= v_limit THEN
        v_snapshot := v_snapshot || jsonb_build_object(v_key, v_raw::INTEGER);
      ELSE
        v_snapshot := v_snapshot || jsonb_build_object(v_key, 0);
      END IF;
    END LOOP;
    v_raw := p_snapshot ->> 'lastStudyOn';
    IF v_raw ~ '^\d{4}-\d{2}-\d{2}$' AND v_raw::DATE <= CURRENT_DATE + 1 THEN
      v_snapshot := v_snapshot || jsonb_build_object('lastStudyOn', v_raw);
    END IF;
  END IF;

  UPDATE public.profiles
     SET study_snapshot = v_snapshot,
         study_snapshot_at = now()
   WHERE id = v_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.set_study_snapshot(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_study_snapshot(JSONB) TO authenticated, service_role;

-- Liga ou desliga os e-mails de acompanhamento; desligar apaga o retrato de estudo.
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
         updated_at = now()
   WHERE id = v_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.set_engagement_emails(BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_engagement_emails(BOOLEAN) TO authenticated, service_role;
