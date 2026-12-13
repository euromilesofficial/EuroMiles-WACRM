-- Fixes a real schema split found in audit: 00000000000002 added SEO/
-- hierarchy/scheduling columns to cms_entries, but cms_pages (the table
-- the actual Pages feature/pages.functions.ts uses, added later in
-- 00000000000004) never got them — so none of it was reachable from the
-- Pages screens. Pages, not generic entries, are the URL-addressable
-- things that actually need hierarchy/redirects/SEO/scheduling in
-- practice, so add the columns here instead.

ALTER TABLE public.cms_pages
  ADD COLUMN IF NOT EXISTS parent_page_id uuid REFERENCES public.cms_pages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS path text,
  ADD COLUMN IF NOT EXISTS seo_canonical_url text,
  ADD COLUMN IF NOT EXISTS scheduled_publish_at timestamptz;
-- seo_title/seo_description/seo_og_image_url are already covered by
-- cms_pages.meta jsonb ({ title, description, keywords, featuredImage }) —
-- not duplicated as separate columns.

CREATE UNIQUE INDEX IF NOT EXISTS cms_pages_workspace_path_uidx
  ON public.cms_pages(workspace_id, path)
  WHERE path IS NOT NULL;

CREATE INDEX IF NOT EXISTS cms_pages_scheduled_idx
  ON public.cms_pages(scheduled_publish_at)
  WHERE scheduled_publish_at IS NOT NULL AND status = 'draft';

-- Real cron entry, same public._wa_cron_post() helper already defined for
-- wa-process-outbox/wa-process-scheduled/etc (see
-- 20260717131036_0982300b-906f-4b8b-89f8-8c96ed33283f.sql) — found that
-- existing scheduler instead of inventing a new one, as the reference file
-- asked.
SELECT cron.schedule('cms-scheduled-publish', '* * * * *',
  $q$ SELECT public._wa_cron_post('/api/public/hooks/cms-scheduled-publish'); $q$);
