-- Enterprise-grade SEO gap: no sitemap.xml, no robots.txt, and no way to
-- exclude a page from either (noindex) anywhere in this module. seo_title/
-- seo_description/seo_canonical_url already existed (00000000000007) but
-- nothing to tell search engines which pages exist, or which to skip.
ALTER TABLE public.cms_pages
  ADD COLUMN IF NOT EXISTS seo_noindex boolean NOT NULL DEFAULT false;
