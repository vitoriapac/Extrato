-- =============================================================================
-- Melhorias de sincronização e armazenamento (summary em user_study_states + mídia E2EE)
-- =============================================================================

-- 1. Evita ler até 5 MB de state_json na Edge Function state-sync em cada /push apenas
--    para calcular o resumo de matérias/tópicos (mesma função imutável de snapshots).
ALTER TABLE public.user_study_states
  ADD COLUMN IF NOT EXISTS summary JSONB
  GENERATED ALWAYS AS (public.state_summary(state_json)) STORED;

-- 2. Permite upload de blobs cifrados (E2EE AES-GCM) no bucket privado error-card-images.
UPDATE storage.buckets
   SET allowed_mime_types = ARRAY['image/webp', 'image/jpeg', 'image/png', 'application/octet-stream']
 WHERE id = 'error-card-images';
