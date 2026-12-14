-- MAILPURSE_CMS_CATALOG.md §1.6 flags this exactly: media-upload.ts's
-- validateCmsImageFile()/scanSvgForXss() are client-side only. Upload goes
-- straight from the browser to Supabase Storage (see media-upload.ts) —
-- RLS on storage.objects (00000000000009) checks workspace membership and
-- path, but nothing there checks file size or mime type, so a client that
-- skips media-upload.ts entirely (a direct Storage API call) could upload
-- an arbitrarily large file or any content-type. These two bucket
-- settings are Supabase Storage's own server-side enforcement, independent
-- of any application code path.
UPDATE storage.buckets
SET file_size_limit = 10485760, -- 10 MB, matches CMS_MEDIA_MAX_BYTES in media-upload.ts
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif']
WHERE id = 'cms-media';
