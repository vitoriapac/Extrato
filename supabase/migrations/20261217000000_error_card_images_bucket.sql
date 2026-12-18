-- =============================================================================
-- Bucket privado para prints das questões do Caderno de Erros (Plano Pro)
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'error-card-images',
  'error-card-images',
  false,
  262144,
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "error_card_images_select_own" ON storage.objects;
CREATE POLICY "error_card_images_select_own"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'error-card-images'
    AND (storage.foldername(name))[1] = (SELECT public.current_profile_id())::text
  );

DROP POLICY IF EXISTS "error_card_images_insert_pro_own" ON storage.objects;
CREATE POLICY "error_card_images_insert_pro_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'error-card-images'
    AND (storage.foldername(name))[1] = (SELECT public.current_profile_id())::text
    AND public.has_active_pro((SELECT public.current_profile_id()))
  );

DROP POLICY IF EXISTS "error_card_images_update_pro_own" ON storage.objects;
CREATE POLICY "error_card_images_update_pro_own"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'error-card-images'
    AND (storage.foldername(name))[1] = (SELECT public.current_profile_id())::text
    AND public.has_active_pro((SELECT public.current_profile_id()))
  )
  WITH CHECK (
    bucket_id = 'error-card-images'
    AND (storage.foldername(name))[1] = (SELECT public.current_profile_id())::text
    AND public.has_active_pro((SELECT public.current_profile_id()))
  );

DROP POLICY IF EXISTS "error_card_images_delete_own" ON storage.objects;
CREATE POLICY "error_card_images_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'error-card-images'
    AND (storage.foldername(name))[1] = (SELECT public.current_profile_id())::text
  );
