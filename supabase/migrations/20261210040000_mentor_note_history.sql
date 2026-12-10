-- Histórico dos recados do mentor: o recado novo substituía o anterior e o aluno perdia o que já
-- tinha sido dito. mentor_share_links.mentor_note continua sendo o recado atual; aqui fica cada
-- recado gravado. Só a edge function mentor-snapshot lê e escreve (service role).
CREATE TABLE IF NOT EXISTS public.mentor_note_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id UUID NOT NULL REFERENCES public.mentor_share_links(id) ON DELETE CASCADE,
  note TEXT NOT NULL CHECK (char_length(note) BETWEEN 1 AND 600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mentor_note_history_link
  ON public.mentor_note_history (link_id, created_at DESC);

ALTER TABLE public.mentor_note_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.mentor_note_history FROM anon, authenticated;

-- Recados que já existem entram como o primeiro item do histórico.
INSERT INTO public.mentor_note_history (link_id, note, created_at)
SELECT id, mentor_note, COALESCE(mentor_note_at, now())
FROM public.mentor_share_links
WHERE mentor_note IS NOT NULL AND char_length(mentor_note) > 0
  AND NOT EXISTS (SELECT 1 FROM public.mentor_note_history h WHERE h.link_id = mentor_share_links.id);
