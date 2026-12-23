-- The first-party marketplace listings were published without any release, so
-- Buy / Install stayed disabled ("no runnable release"). Their features ship
-- inside the app, so each gets a stable v1.0.0 whose entry is the no-op module
-- /plugins/builtin.js (resolved against the app origin, https in production).
insert into public.plugin_versions (plugin_id, version, changelog, manifest, entry_url, permissions, is_stable, published_at)
select p.id, '1.0.0', 'First release. Built into the app.', jsonb_build_object('builtin', true),
       '/plugins/builtin.js', '{}'::text[], true, now()
from public.plugins p
where p.status = 'published'
  and p.publisher_name = 'WRAPCODERS'
  and not exists (select 1 from public.plugin_versions v where v.plugin_id = p.id);
