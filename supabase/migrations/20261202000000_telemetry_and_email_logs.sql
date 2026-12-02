-- Fase 10 (Resend) & Etapa 3 (Telemetria Própria para /analytics.html)

CREATE TABLE IF NOT EXISTS public.email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
  recipient_email TEXT NOT NULL,
  template_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  provider_message_id TEXT,
  status TEXT NOT NULL DEFAULT 'sent',
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.email_logs FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.app_usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_name TEXT NOT NULL,
  feature_key TEXT,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_on DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_usage_events_occurred_on
  ON public.app_usage_events (occurred_on DESC, event_name);

ALTER TABLE public.app_usage_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_insert_own_usage_events" ON public.app_usage_events;
CREATE POLICY "users_insert_own_usage_events"
  ON public.app_usage_events
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (auth.jwt()->>'sub'));

CREATE TABLE IF NOT EXISTS public.daily_product_metrics (
  metric_date DATE PRIMARY KEY,
  dau INTEGER NOT NULL DEFAULT 0,
  sessions_count INTEGER NOT NULL DEFAULT 0,
  new_signups INTEGER NOT NULL DEFAULT 0,
  free_to_pro_conversions INTEGER NOT NULL DEFAULT 0,
  total_study_minutes INTEGER NOT NULL DEFAULT 0,
  questions_solved INTEGER NOT NULL DEFAULT 0,
  correct_answers INTEGER NOT NULL DEFAULT 0,
  reviews_completed INTEGER NOT NULL DEFAULT 0,
  active_students INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.daily_product_metrics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.daily_product_metrics FROM anon, authenticated;
