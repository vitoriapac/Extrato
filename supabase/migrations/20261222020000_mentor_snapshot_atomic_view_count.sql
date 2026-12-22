-- =============================================================================
-- Incremento atômico de visualizações em mentor_share_links
-- =============================================================================

CREATE OR REPLACE FUNCTION public.increment_mentor_link_view(p_link_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER SET search_path = public
AS $$
  UPDATE public.mentor_share_links
     SET view_count = COALESCE(view_count, 0) + 1,
         last_viewed_at = now()
   WHERE id = p_link_id
     AND revoked_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.increment_mentor_link_view(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_mentor_link_view(UUID) TO service_role;
