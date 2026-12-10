-- Recado do mentor: quem tem o link deixa uma mensagem curta, que o aluno vê no app.
-- Um recado por link (o novo substitui o anterior); só a edge function mentor-snapshot escreve (service role).
ALTER TABLE public.mentor_share_links
  ADD COLUMN IF NOT EXISTS mentor_note TEXT NULL CHECK (char_length(mentor_note) <= 600),
  ADD COLUMN IF NOT EXISTS mentor_note_at TIMESTAMPTZ NULL;
