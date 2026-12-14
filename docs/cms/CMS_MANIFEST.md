# CMS unified package — for Arena

One consolidated drop-in, both pre-built providers merged into the target
repo's actual folder layout. Verified against the real files on disk before
this was assembled — file counts below match what's physically in this
package, not BUILD_SPEC.md's claims taken on faith.

128 files total: 113 (Mailpurse builder) + 12 (ElmapiCMS reference, 10 .ts
files + elmapicms-ai-tools/ with 2 files) + 2 migrations + this manifest's
sibling BUILD_SPEC.md. (Grown well past 128 across later commits on this
branch — this count is stale, kept for history; see the tables below for
what each commit actually added.)

## Audit pass (this round) — gaps found and closed

A deep pass cross-checking every file actually on this branch against
the 3 catalog docs turned up real interconnection gaps — code that was
written but never wired to anything, not just missing features. Closed:

- `merge-tags.ts`'s `personalizeContent()` was dead code — nothing called
  it. Added `previewEmailCampaignPersonalized` (campaigns.functions.ts) +
  a real "Preview as recipient" button/dialog in the composer screen that
  renders the cached HTML/subject with a sample recipient's merge tags
  resolved.
- `cms_site_layouts` (header/footer/mega-menu) was a migration table with
  zero server functions and zero screen. Added `site-layouts.functions.ts`
  (full CRUD + publish) and `cms.site-layouts.tsx` (list + inline builder
  editor, same `PageBuilderMount` reused in page mode).
- Mailpurse's standalone single-shot `AiToolController::generateEmailText`
  (distinct from the tool-calling `PageBuilderAiAgent`) was never ported.
  Added `generateEmailText` (one `generateText` call via the real
  `ai-gateway.server.ts`) + a "Write with AI" button in the composer.
- Entry editor only had plain-text inputs for every field type — `relation`
  and `enumeration` fields silently fell back to a text box. Added a real
  dropdown for `enumeration` (from the field's `validations.options`), a
  real relation picker for `relation` (queries the target content type's
  entries), plus `json`/`slug` inputs.
- ElmapiCMS's bulk/duplicate/restore entry actions (`bulkDestroy`,
  `bulkUpdate`'s publish path, `duplicate`, `restore`, `forceDestroy`) were
  never ported. Added all 5 as real server functions
  (`entries.functions.ts`) and wired checkboxes + a state-filter tab strip
  + duplicate/restore buttons into the content-type detail screen.
- No sidebar/nav link existed anywhere to `/cms`. Found the real nav
  config at `src/components/app/nav-config.ts` (the `marketing` group,
  `"Campaigns"` category) and added a `CMS` entry there directly — not a
  "trivial follow-up for Arena" anymore, it's done.

## Second audit pass — deep source diff vs. real Mailpurse/ElmapiCMS PHP

Cross-checked the branch against the real `.php` source directly (not the
catalog docs, which already proved fallible once), focused on
`ContentRequest.php`, `ContentEntryVersioningService.php`,
`PageBuilderAiContract.php`/`PageBuilderElementCatalog.php`,
`PageBuilderContext::summarize()`. Confirmed matching exactly: the 13-tool
contract, 11 SSE event names, all 6 guardrail constants, and
`EmailTemplateRenderer.php`'s lack of a CSS inliner (already documented).
Found and fixed real gaps:

- **Field-schema validation was entirely missing.** `entries.functions.ts`
  accepted any JSON with no required/min/max/pattern enforcement — a
  required field could be published empty. Added
  `validateAgainstFieldSchema()`, enforced strictly on publish, leniently
  (format only, not required-ness) on draft save, matching
  `ContentRequest.php`'s dynamic per-schema validation.
- **Enumeration/relation fields were actually broken, not just
  unstyled.** The "Add field" dialog had no way to enter enumeration
  choices or a relation target at all, and the entry editor read them
  from the wrong place (`field.validations.options` instead of
  `field.options.choices`/`field.options.targetContentTypeId`, which is
  where `fields.functions.ts` actually stores them). Fixed both: the
  dialog now has a choices input and a relation-target picker, and the
  entry editor reads the right column.
- **No version retention cap.** `cms_entry_versions` grew unbounded.
  Added `enforceVersionRetention()` (cap 50), called after every publish.
- **`unpublishEntry` didn't exist** (pages had it, entries didn't).
  Added the server fn + an Unpublish button in the entry editor.
- **`revertEntryToVersion` diverged from the real source.** It only
  restored into `draft_content`, requiring a separate manual publish.
  The real `revert()` re-publishes immediately with an auto-generated
  label — changed to match.
- **`find_element` was a no-op** telling the model to look at the system
  prompt instead of returning real per-widget data. Added a real
  `findElement()` payload, and enriched `WIDGET_PROP_HINTS` with the
  `fontFamily`/`lineHeight`/`letterSpacing`/`wordSpacing`/`bold` props
  the real `PageBuilderElementCatalog.php` documents per widget (the
  flattened version had silently dropped these, measurably reducing
  generated-widget fidelity).
- **`summarizeSections()` dropped two real signals.** The real
  `PageBuilderContext::summarize()` tracks `used_backgrounds` (so the
  agent varies section backgrounds) and page meta title/description —
  both were missing from the port. Added both.

## Third audit pass — an entire category of "reference" files was dead

Checked whether `src/features/cms/reference/*.ts` (9 files, ~790 lines of
real designed logic — SEO/redirects, page hierarchy, scheduled
publishing, menu builder, reusable components, webhook model,
content-versioning, design-system) was actually imported from anywhere
outside itself. `grep` across every CMS file and route: **none of them
were.** Worse, the real migration (00000000000002) added the
SEO/hierarchy/scheduling columns to `cms_entries`, but the Pages feature
that actually needs them runs on a *separate* `cms_pages` table added
later (00000000000004) that never got those columns — a schema-level
split that orphaned the whole feature set from day one. Fixed:

- New migration `00000000000007` adds `parent_page_id`, `path`,
  `seo_canonical_url`, `scheduled_publish_at` to `cms_pages` directly
  (`seo_title`/`seo_description`/`seo_og_image_url` were already covered
  by the existing `meta` jsonb column, not duplicated).
- `pages.functions.ts`: `savePageDraft` now saves SEO meta + canonical
  URL + scheduled-publish time; added `movePage` (wires
  `page-hierarchy.ts`'s `recomputeSubtreePaths`/`wouldCreateCycle`, which
  existed as pure untested logic with nothing calling it, and
  `seo-and-redirects.ts`'s `buildRedirectForPathChange` to auto-create a
  301 when a move changes a page's path); `schedulePagePublish` +
  `processDueScheduledPages` (status-gated claim, same anti-double-fire
  pattern as the real `scheduler.server.ts`); full CRUD for
  `cms_redirects`, `cms_menus`/`cms_menu_items`, `cms_components` — all
  three tables existed since migration 002 with zero server functions.
- New cron route `src/routes/api/public/hooks/cms-scheduled-publish.ts`,
  following the real `process-scheduled.ts` convention exactly
  (`guardCronRequest` + `supabaseAdmin`), plus the real `cron.schedule()`
  entry in the new migration using the actual `public._wa_cron_post()`
  helper (found the existing scheduler instead of inventing one, as the
  reference file's own comment asked).
- `src/routes/api/public/cms-pages.$slug.ts`: now checks `cms_redirects`
  before returning 404, and serves real canonical/og:image tags via
  `resolveMetaTags()` instead of only title/description.
- Three new screens wired to all of the above: `cms.redirects.tsx`,
  `cms.menus.tsx`, `cms.components.tsx`, plus SEO fields, a schedule
  picker, and "Save as component" added to the page editor toolbar. All
  linked from the CMS landing page (which was also missing a tile for
  the already-built Site Layouts screen — added that too).
- `content-versioning.ts` was left unwired: it's a duplicate type
  reference for behavior that's already real and independently
  implemented in `entries.functions.ts`, not dead code needing a caller.
  `design-system.ts` (global design tokens) was a real gap at the time
  this was written — closed round 4, see "Fourth audit pass" above.

## Fourth audit pass — the actual build had never been run, and it failed

The user's explicit instruction for this round: find everything remaining
AND close it, not just document it. A dedicated verification fork checked
6 previously-unaudited areas (password field handling, RLS on the newer
tables, `group`/nested fields, media upload wiring, editor/renderer widget
parity, singleton enforcement) while this session ran `npm install` and a
real `vite build` for the first time ever on this branch — the "never
type-checked" gap from the third pass was itself hiding a worse problem.

**Build-breaking bugs found and fixed (nothing in the CMS module could run
in production before these):**

- `page-builder.jsx` had **50 import statements** pointing at
  `./page-builder/...`, a directory that doesn't exist — the real ported
  files live under `./page-builder-internals/...`. Every single import in
  the file's own module path prefix was wrong. The whole page/email
  builder failed to even bundle. Fixed by correcting all 50 paths.
- `page-builder-internals/reusable/imageUploadControl.jsx` imported
  `uploadCmsImage` from `'../../media-upload'` (2 levels up, lands at
  `builder/media-upload`) instead of `'../../../media-upload'` (3 levels,
  the real location at `cms/media-upload.ts`). Fixed.
- Three real npm dependencies the ported editor imports
  (`react-range`, `react-color`, `gradflow`) were never added to
  `package.json` — confirmed each one's exact version from the real
  Mailpurse `package.json` and installed the same versions here.
- `media-upload.ts`'s `uploadCmsImage()` has uploaded to a `cms-media`
  storage bucket and returned `/api/public/cms-media/<path>` URLs since
  this module's first commit — but no migration ever created that bucket,
  and no route ever served that URL. Every "uploaded" image would have
  failed at upload and 404'd if it hadn't. Added migration
  `00000000000009` (bucket + workspace-scoped RLS, matching every other
  CMS table's `is_workspace_member` pattern) and
  `src/routes/api/public/cms-media/$.ts` (mirrors the real
  `branding/$.ts` serving-route convention exactly).
- `PageBuilderMount.tsx` hardcoded `uploadUrl=""` — but
  `imageUploadControl.jsx`'s own comment says this prop IS the workspace
  id, passed through 30+ call sites inside `page-builder.jsx`. Every image
  upload from inside the builder's own canvas (not the entry editor) was
  silently broken. Fixed to `uploadUrl={workspaceId}`.

**Verification fork's findings, fixed:**

- **Editor/renderer widget-vocabulary mismatch (highest severity).** The
  real ported editor (`page-builder-internals/elements/*.jsx`) can create
  19 widget types `render.ts` had no case for — `faqs`, `pricing_table`,
  `login_form`, `register_form`, `newsletter_form`, `nav_menu`,
  `social_proof`, `tabs`, `testimonial(s)`, `text_timeline`,
  `ai_prompt_input`, and the 7 `form_*` field types. Worse than just
  "renders empty": none of these were in `schema.ts`'s
  `ALLOWED_WIDGET_TYPES.page` list either, so `validateSection` was
  silently remapping every one of them to `rich_text` **at save time**,
  destroying the real structured props before the widget ever reached
  `render.ts`. Verified every real `type:` literal against each element
  file directly (not guessed), added all 19 to the allow-list, and wrote
  a real HTML renderer for each in `render.ts`.
- **Singleton content types were decorative.** `is_singleton` was stored
  and shown in the UI but `createEntry` never checked it — a "Site
  Settings" singleton type could have unlimited entries. Added a
  singleton check in `entries.functions.ts`'s `createEntry` (rejects a
  second non-trashed entry) and hid the "New entry" button client-side
  once one exists.
- **`group`/nested fields silently corrupted on edit.** `CMS_FIELD_TYPES`
  includes `"group"` (nesting via `parent_field_id`), but the entry
  editor's `FieldInput` switch had no case for it — it fell to `default`,
  a plain `<Input>` bound to what's actually a nested object, rendering
  `"[object Object]"` and overwriting the group's data with a string on
  any edit. Added a real recursive group case that renders each child
  field and merges edits into the nested object.
- **Media upload button was a no-op.** `uploadCmsImage()` was real and
  exported but the entry editor's upload icon had no `onClick` at all —
  wired it, and added a "browse existing asset" picker next to it (see
  below).
- Password field plaintext storage and RLS on `cms_menus`/`cms_components`/
  `cms_redirects`/`cms_site_layouts`/`cms_templates` were checked and are
  correct — verified against real ElmapiCMS source and the actual
  migration files; not gaps.

**The remaining 7-item list from the third pass — closed:**

- `design-system.ts` (global brand tokens) — wired. The file's own
  proposed storage (shared `settings` table, `scope='workspace'`) would
  have silently failed: that table's real RLS has no write policy for
  `scope='workspace'` at all, only read. Gave it a dedicated
  `cms_design_tokens` table instead (migration `00000000000008`, same
  `is_workspace_member` RLS as every other CMS table) with real
  get/save server fns, a `cms.design-system` settings screen, and the
  resulting CSS variables injected into every published page's `<head>`.
- `webhook-model.ts` — wired. It stopped at an event-name catalogue and an
  unused, speculative `CmsWebhookSubscription` type that duplicated a real
  table. Discovered `webhook_endpoints`/`webhook_deliveries` are
  **organization**-scoped, not workspace-scoped like every CMS table —
  added `emitCmsWebhookEvent()`, which looks up the workspace's
  `organization_id` and calls the real, already-built
  `enqueueWebhookEvent()` (`src/lib/webhooks/enqueue.server.ts`). Wired
  real calls into `createPage`/`savePageDraft`/`publishPage`/
  `unpublishPage`/`deletePage` and `createEntry`/`publishEntry`/
  `unpublishEntry`/trash/restore. Registered the new `cms.page.*` /
  `cms.entry.*` event names into the real `WEBHOOK_EVENTS` list
  (`src/lib/webhooks/events.ts`) so they show up in the endpoint-config UI.
- Nested page paths — fixed. Replaced the flat `cms-pages.$slug.ts` route
  with a real splat route (`cms-pages/$.ts`, same `_splat` convention as
  `branding/$.ts`) that resolves by the page's real `path` column first,
  falling back to `slug` for root-level pages.
- Component library insert-into-canvas — added. "Insert component" button
  on the page editor lists saved components, clones their sections with
  fresh ids (new `cloneSectionsWithNewIds()` in `schema.ts` — reusing the
  same component twice would otherwise collide on section/column/widget
  ids), and remounts the canvas with the merged document.
- `useAiBuilder.js` rewiring — done. It was still sending Laravel
  CSRF/FormData with `credentials: 'same-origin'`, and the real backend
  (`builder-ai-message.ts`) is a Supabase Bearer-token route with a fixed
  JSON body shape that doesn't match the old `section_index`/`page`/
  `raw_prompt`/`strategy`/`screenshot` fields at all. Also found
  `PageBuilderApp`'s own function signature never destructured
  `workspaceId` even though `PageBuilderMount.tsx` was already passing it
  — the value had nowhere to go. Threaded `workspaceId`/`accessToken`
  through `PageBuilderMount` → `PageBuilderApp` → `useAiBuilder`, and
  rewired the real fetch to send the real payload shape with a Bearer
  header. Also fixed `aiModelsUrl`, which pointed at the same POST-only
  endpoint (a GET to it 404/405'd on every mount) — disabled it; the
  hook's own static `MODEL_OPTIONS` fallback covers the picker.
- No media-library browser — added `cms.media` (list/upload/delete/
  copy-URL grid for a workspace's uploaded images) plus a "browse
  existing asset" picker wired into the entry editor's media field, both
  on top of new `listCmsMedia()`/`deleteCmsMedia()` in `media-upload.ts`.
- Never run through a real build — now has been. `npm install` (1091
  packages) + `vite build --mode development` succeed end-to-end after the
  fixes above. `npx tsgo --noEmit` was also run; see below for what it
  still surfaces.

## Fifth audit pass — nav menus had no consumer, no real template library, no install script

Done overnight under explicit user authorization to close every remaining
gap without further check-ins, build a real template library, and build
a non-destructive install script (no migration or write ever applied to
the live `wacrm-dev` Supabase project from this session — that stays
Arena's call).

- `cms_menus`/`cms_menu_items` — a fully CRUD-able admin screen
  (`cms.menus.tsx`) with **zero consumers anywhere** in the app. Fixed:
  `reference/menu-builder.ts` gained `fetchResolvedMenus()` /
  `listMenusForEditor()`; `render.ts`'s `nav_menu` case now renders real
  nested dropdowns (CSS-only hover, no JS) from the widget's own saved
  snapshot `items` first — matching how the real editor
  (`navMenuInspectors.jsx`'s `selectMenu()`) actually bakes a selected
  menu onto the widget — falling back to a fresh DB resolution via a new
  `RenderContext` param only for stale/legacy widgets with
  `nav_menu_id` set but no snapshot. Wired into `savePageDraft`,
  `saveSiteLayoutDraft`, and `applyTemplateToPage`.
  `PageBuilderMount.tsx`'s `navMenus` prop was hardcoded to `[]` — now a
  real `useMenusForEditor()` query.
- `navMenuInspectors.jsx`'s `selectMenu()` did `nav_menu_id: Number(menuId)`
  on a real UUID — always `NaN`, silently breaking every attempt to bind
  a menu from the UI even after the above fix. Changed to `String(menuId)`.
- `seed-templates.ts` — exported `PAGE_STARTER_TEMPLATES`/
  `EMAIL_STARTER_TEMPLATES` but **nothing in the app ever imported this
  file**; the real seed path is the static-SQL
  `00000000000006_cms_seed_templates.sql` migration, which the file's own
  header claimed to "mirror exactly" — and did, but both were stuck at 2
  placeholder-grade templates each. Per the user's explicit request for
  "a template library with beautiful, modern templates... for landing
  pages, lead forms and email newsletters": expanded to 15 templates —
  6 landing pages (SaaS, agency portfolio, product launch, event/webinar,
  startup about, the original hero+features+cta) + 1 blank, a new "Lead
  forms" category (newsletter signup, full contact form, webinar
  registration — built from the real `form_text`/`form_email`/
  `form_select`/`form_textarea`/`form_checkbox`/`form_submit` widgets),
  and 4 newsletter emails (product update, promo announcement, welcome)
  + the original simple newsletter + blank. Every widget type/prop name
  used is confirmed against `render.ts`'s actual `renderWidget()` switch
  (including less-common ones: `grid`, `pricing_table`, `faqs`,
  `text_timeline`, `testimonial`, `social_proof`, `badge`,
  `button_group`), not guessed. Regenerated the SQL seed migration
  (15 rows, 4 categories including new "Lead forms") to match, with every
  `builder_data` JSON blob validated.
- `cms.templates.tsx`'s gallery already fetched each template's joined
  category name (`listTemplates()` selects `cms_template_categories(name)`)
  but rendered every template in one flat, ungrouped grid — fine for 4
  templates, not for 15. Now groups by category.
- No install/integration tooling existed at all — `MANIFEST.md` itself
  documented a manual "rename timestamp to actual next-in-sequence,
  confirm `is_workspace_member` exists, then apply" process for every one
  of the 9 migrations, never automated. Added
  `scripts/install-cms-module.mjs`: copies `src/features/cms` + the
  `cms.*.tsx` routes + the public media route into a target CRM repo,
  diffs this module's real npm deps (`framer-motion`, `gradflow`,
  `juice`, `react-color`, `react-range` — exact versions) against the
  target's `package.json`, and renames the 9 migrations to real
  sequential timestamps that sort after the target's existing ones.
  Never runs `npm install` and never applies a migration itself in any
  mode — only ever prints the `supabase db push` command. Smoke-tested
  end to end against a scratch directory, not this repo and not any live
  database.
- Verified `seed-templates.ts`'s (and the new templates') use of the
  `"grid"` widget type against `render.ts`'s `case "grid":` — real,
  already-implemented, prop shape (`columns`, `gap`,
  `items: [{text}]`) matches exactly. No bug here, unlike the earlier
  `block-library.ts` mismatch found in round 5 proper.
- The new "Lead forms" templates rendered real `form_text`/`form_email`/
  etc. widgets, but tracing the path further: `render.ts` never wrapped
  them in a `<form>` element, no route existed to receive a submission,
  and no table stored one — the templates would have looked complete and
  done nothing. Pages serve as static, unhydrated HTML, so this needed a
  zero-JS native-POST design, not a client-side handler. Fixed:
  `renderColumn()` now wraps any column containing form-field widgets in
  a real `<form method="POST" action="/api/public/cms-forms/submit">`
  with a hidden `page_id` (new `RenderContext.pageId`, baked in at save
  time — `pages.functions.ts`/`templates.functions.ts` already had the
  page id in scope) and a honeypot field. New migration
  `00000000000010_cms_form_submissions` (workspace-scoped, no public
  INSERT policy — the new `src/routes/api/public/cms-forms/submit.ts` is
  the only writer, via the admin client, same pattern as
  `cms-scheduled-publish.ts`/`cms-media/$.ts`). That route stores the
  submission and emits a new `cms.form.submitted` webhook event
  (`webhook-model.ts`) — the real integration point for a workspace to
  wire a captured lead into its own CRM pipeline. New
  `cms.form-submissions.tsx` admin screen (+ `listFormSubmissions`/
  `deleteFormSubmission`) so leads are visible even before that webhook
  is wired to anything, linked from the CMS landing page.

## What a real build/typecheck still surfaces — honest, not hidden

- `npx tsgo --noEmit -p tsconfig.json` is genuinely slow on this
  repository's size (15+ minutes of CPU time observed) — Arena should run
  it in CI with headroom, not expect a quick local pass.
- Most of the TS errors seen on the first typecheck attempt (routes
  "not assignable to `keyof FileRoutesByPath`", `cms_entries`/`cms_pages`/
  `cms_design_tokens` "not assignable to `workspace_invitation_audit`")
  were **generated-file staleness**, not real code defects:
  `src/routeTree.gen.ts` and the Supabase `types.ts` hadn't been
  regenerated to know about this branch's new routes/tables. Running the
  real `vite build` regenerates `routeTree.gen.ts` automatically and
  cleared the route-tree class of errors. The Supabase `types.ts` errors
  need a live Postgres instance (`supabase gen types typescript`) to
  regenerate — no credentials in this environment to do that; Arena should
  run that generation step once the new migrations are applied to a real
  database, before trusting a fully clean typecheck.
- A handful of pre-existing TS errors on this branch (`crm.tsx`'s
  `brand.name`, `pricing.tsx`'s `supportEmail`, `dashboard.tsx`'s
  `/tasks` search param) are **not CMS code** and were not introduced by
  this work — confirmed they sit in files this module never touches.
- `juice` (email CSS inlining) — closed round 5: real dependency added
  (`^12.2.8`, ships its own types), `email-renderer.ts`'s dynamic-import
  fallback replaced with a plain static import.
- `MergeTagRecipient`'s `custom_fields` type and `pages.functions.ts`'s
  `BuilderDocument` schema cast — 2 pre-existing (not round-4) type errors
  the real typecheck surfaced, closed round 5: widened `custom_fields` to
  `Record<string, unknown>` (merge-tags.ts only stringifies it, never
  depended on the narrower type) and routed the intentionally-loose Zod
  schema cast through `unknown` first, as the compiler itself suggested.
- Verified round 5 that `AppDashboardPanel.jsx`, `AiBuilderFoundryPanel.jsx`,
  `AiBuilderPreloader.jsx`, and `InlineEditToolbar.jsx` are all real but
  unreachable: grepped Mailpurse's own source and confirmed all 4 are
  imported only by `resources/js/page-ai-builder.jsx` — Mailpurse's
  separate whole-app-from-a-prompt generator, never the ported
  `page-builder.jsx`. Not a wiring gap; correctly excluded.
- The 2 new CMS migrations (`cms_design_tokens`, `cms-media` bucket) were
  deliberately NOT applied to the live `wacrm-dev` Supabase project this
  round — user's explicit call, so the Supabase `types.ts` staleness noted
  below stays open for Arena rather than this session pushing schema
  changes to a shared database on its own judgment.
- Multi-locale content (ElmapiCMS §5), content-type schema templates (§2),
  end-user auth-as-a-service (§9), and ElmapiAssistant's own nav/CRUD AI
  agent (distinct from the page-builder agent and the single-shot
  email-text generator) remain genuinely deferred by product decision —
  flagged in `docs/cms/ELMAPICMS_FULL_CATALOG.md`, cross-checked against
  Arena's own independent `CMS_GAP_ANALYSIS_vs_ElmapiCMS.md`, which flags
  the same items as intentional deferrals, not newly-discovered gaps.

## Where each piece lands in the real repo

| This package | Drop into target repo at | Provider | Status |
|---|---|---|---|
| `src/features/cms/builder/` | same path | Mailpurse | Copy as-is (108 of 113 files) — backend-agnostic React, only fix import paths if any break under the new mount point |
| `src/features/cms/media-upload.ts` | same path | New (this package) | **Done, real** — the Supabase storage upload the two files below now call, mirroring the real `src/lib/branding/upload.ts` pattern exactly. Needs a `cms-media` storage bucket created (RLS shaped like `branding`'s) before use — not created here |
| `src/features/cms/builder/page-builder-internals/reusable/imageUploadControl.jsx` | same path | Mailpurse | **Done, rewired for real** — `uploadUrl` prop renamed to `workspaceId` everywhere in the file, body now calls `uploadCmsImage()`. No CSRF/fetch left |
| `src/features/cms/builder/page-builder-internals/InlineEditToolbar.jsx` | same path | Mailpurse | **Correctly excluded, verified (round 5).** Earlier rounds' "Done, rewired" claim here was wrong — grepped Mailpurse's own source: this file is imported only by `resources/js/page-ai-builder.jsx`, never by the actual ported `page-builder.jsx`. It belongs to Mailpurse's separate whole-app AI generator entry point, not the page/email builder this module ports. Still has its own unfixed CSRF fetch (line 445/447) but is dead code in this product — not reachable, not worth rewiring |
| `src/features/cms/builder/page-builder-internals/AiBuilderFoundryPanel.jsx` | same path | Mailpurse | **Correctly excluded, verified (round 5).** Same check: imported only by `page-ai-builder.jsx`. Its "suggestions" fetch, and `AiBuilderPreloader.jsx`/`AppDashboardPanel.jsx` below it, are the same unported whole-app-generator feature, not a gap in the page/email builder |
| `src/features/cms/builder/page-builder-internals/AppDashboardPanel.jsx` | same path | Mailpurse | **Correctly excluded, verified (round 5)** — same `page-ai-builder.jsx`-only import, confirmed dead in this product. The "recommend dropping" call from earlier rounds was right for the reason now confirmed, not just a guess |
| `src/features/cms/builder/page-builder-internals/AiBuilderPreloader.jsx` | same path | Mailpurse | **Correctly excluded, verified (round 5)** — same `page-ai-builder.jsx`-only import |
| `src/features/cms/builder/page-builder-internals/useAiBuilder.js` | same path | Mailpurse | **Done, rewired for real (round 4).** See "Fourth audit pass" above — real Supabase-bearer JSON contract, `workspaceId`/`accessToken` threaded through `PageBuilderApp`/`PageBuilderMount` |
| `src/features/cms/reference/*.ts` | same path, or inline into real server files as Arena builds each feature | ElmapiCMS (ported patterns) | Already ported to TS, unverified against a live Postgres/build (see honest limitations below) |
| `src/features/cms/reference/elmapicms-ai-tools/` | pattern reference only — not meant to be imported as-is | ElmapiCMS | Reference shape for the AI tool-calling agent; only `create-schema.ts` is done, rest (`manage-schema.ts`, `manage-content.ts`, `search-content.ts`, `navigate-to.ts`) follow its README's mapping table |
| `supabase/migrations/00000000000001_cms_core__RENAME_TIMESTAMP.sql` | `supabase/migrations/<real-timestamp>_cms_core.sql` | ElmapiCMS (ported schema pattern) | **Sketch only** — rename timestamp to actual next-in-sequence, and confirm `public.is_workspace_member(workspace_id, user_id)` exists with that exact signature before applying |
| `supabase/migrations/00000000000002_cms_enterprise_additions__RENAME_TIMESTAMP.sql` | same, after 001 | Mixed (§5b research) | Same caveat as above |
| `supabase/migrations/00000000000003_cms_email__RENAME_TIMESTAMP.sql` | same, after 002 | Mixed (new, this session) | **Sketch only**, same caveat — email templates/campaigns/variants schema, see `UNIFIED_BUILD_SPEC_V2.md` §2 |
| `src/features/cms/email/merge-tags.ts` | same path | Mailpurse (ported) | **Done, real** — personalization/merge-tag service, see `UNIFIED_BUILD_SPEC_V2.md` §3 |
| `src/features/cms/builder/style-presets.ts` | same path | Mailpurse (ported) | **Done, real** — 14 background presets, see `UNIFIED_BUILD_SPEC_V2.md` §6 |
| `src/features/cms/builder/schema.ts` | same path | Mailpurse (ported, v1 scope) | **Done, real** — document/section/column/widget types, validator, sanitizer. 14 email + 33 page widget types (19 more added round 4: faqs/pricing_table/tabs/testimonials/forms/etc, verified against real element files) |
| `src/features/cms/builder/render.ts` | same path | Mailpurse (new work at reduced scope, not a port) | **Done, real** — flexbox HTML renderer for every widget type in schema.ts, including the 19 added round 4. NOT a port of PageBuilderRenderer.php (9,866 lines) — real but intentionally smaller scope |
| `src/features/cms/email/email-renderer.ts` | same path | New work (not in either provider as shipped) | **Done, real** — table-based email HTML + real CSS inlining via `juice` (added to `package.json` round 5, static import, no fallback needed) |
| `src/features/cms/builder/contract.ts` | same path | Mailpurse (ported) | **Done, real** — AI agent constants/event names/tool names, 1:1 with the real Mailpurse contract |
| `src/features/cms/builder/ai-agent/tools.ts` | same path | Mailpurse (ported, v1 scope) | **Done, real** — system prompt + tool definitions. Widget prop hints cover the 14 implemented types in render.ts, not Mailpurse's fuller catalog |
| `src/features/cms/builder/ai-agent/agent.ts` | same path | Mailpurse (ported, v1 scope) | **Done, real** — the agent loop: JSON-per-turn protocol, in-memory workspace mutation, plan tracking, finalize guard. Does not yet port the legacy screenshot-fallback's intent-gate (flagged as a follow-up in `UNIFIED_BUILD_SPEC_V2.md` §5, not done here) |
| `src/routes/api/cms/builder-ai-message.ts` | same path | New (wires the above to the real repo's route/auth conventions) | **Done, real** — the actual endpoint `useAiBuilder.js` calls once its `aiMessageUrl` is pointed here. Auth + workspace-membership check verified against real `workspace_members` table |
| `src/features/cms/content/content-types.functions.ts` | same path | ElmapiCMS (ported, this session) | **Done, real** — content-type (collection) CRUD. Uses this repo's real `createServerFn().validator().handler()` + `requireSupabaseAuth` convention, confirmed as the dominant pattern (987 vs 30 call sites for the older `.inputValidator()` style) |
| `src/features/cms/content/fields.functions.ts` | same path | ElmapiCMS (ported, this session) | **Done, real** — field-definition CRUD + reorder, validated against `CMS_FIELD_TYPES` from `reference/field-types.ts` |
| `src/features/cms/content/entries.functions.ts` | same path | ElmapiCMS (ported, this session) | **Done, real** — entry CRUD + draft/publish/revert/discard versioning, mirrors `ContentEntryVersioningService`. Immutable version rows, same invariant as the source |
| `src/features/cms/pages/pages.functions.ts` | same path | New (wires builder/schema.ts + builder/render.ts to real CRUD) | **Done, real** — page CRUD + publish, refreshes cached `html_content` via `render.ts` on every save, mirrors Mailpurse's `applyBuilderHtml()`-on-save pattern |
| `src/routes/api/public/cms-pages/$.ts` | same path (replaces the earlier flat `cms-pages.$slug.ts`, round 4) | New (mirrors `PublicPageController::show`) | **Done, real** — public page-serving splat route, resolves by nested `path` first then `slug`, injects design-tokens CSS, serves cached `html_content` for published pages |
| `src/features/cms/email/campaigns.functions.ts` | same path | Mailpurse (ported, this session) | **Done, real** — email campaign composer CRUD + A/B variants, refreshes cached HTML/plain-text via `email-renderer.ts` on every save |
| `supabase/migrations/00000000000004_cms_pages__RENAME_TIMESTAMP.sql` | same, after 003 | New (this session) | **Sketch only**, same caveat as 001-003 — `cms_pages` + `cms_site_layouts` tables |
| `supabase/migrations/00000000000005_cms_templates__RENAME_TIMESTAMP.sql` | same, after 004 | New (self-hosted gallery, per §3 recommendation) | **Sketch only**, same caveat |
| `supabase/migrations/00000000000006_cms_seed_templates__RENAME_TIMESTAMP.sql` | same, after 005 | New (real seed data) | **Sketch only**, same caveat — 4 real built-in templates, static ids, mirrors `seed-templates.ts` |
| `src/features/cms/templates/templates.functions.ts`, `seed-templates.ts` | same path | New | **Done, real** — gallery CRUD + apply-to-page/apply-to-campaign actions, bumps `usage_count` |
| `src/features/cms/hooks/use-cms.ts` | same path | New | **Done, real** — every CRUD/versioning/template server fn wrapped as a React Query hook, matching this repo's real `useServerFn` + `src/hooks/use-marketing.ts` convention |
| `src/features/cms/builder/PageBuilderMount.tsx` | same path | New | **Done, real** — mounts the actual Mailpurse `PageBuilderApp` (all 113 original files) as idiomatic JSX instead of the original DOM-attribute/hidden-input scheme built for a Blade host page |
| `src/features/cms/builder/page-builder.jsx` | same path | Mailpurse (1-line fix, this session) | Added `export { PageBuilderApp }` alongside the existing `__initPageBuilder` export — needed so `PageBuilderMount.tsx` can render it directly. No other change |
| `src/features/cms/builder/page-builder-internals/reusable/imageUploadControl.jsx` | same path | **Bug found + fixed, this session** | An earlier commit on this branch renamed this file's `uploadUrl` prop to `workspaceId`, but 30+ call sites inside `page-builder.jsx` still pass `uploadUrl={uploadUrl}` — silently broken uploads. Reverted the prop name; the real `uploadCmsImage()` call is unchanged, the value just keeps the name `uploadUrl` and holds a workspace id |
| `src/routes/_authenticated/cms.*.tsx` (9 route files) | same path | New — converts ElmapiCMS's admin screens + Mailpurse's page/campaign composer screens to this stack, not a redesign | **Done, real** — content types list/detail, dynamic entry editor w/ versioning UI, pages list + editor (mounts the real builder), template gallery, email campaigns list + composer (mounts the real builder in email mode) + A/B variants + merge-tag picker |

## The "5 files that need real rewiring" — closed, superseded by rounds 4-5

This section originally listed 5 files with unported CSRF/fetch calls. As of
round 5, re-verified one by one:

1. **`useAiBuilder.js`** — rewired round 4 (see "Fourth audit pass" above).
2. **`AppDashboardPanel.jsx`**, **`AiBuilderFoundryPanel.jsx`** — round 5
   traced both to Mailpurse's separate `page-ai-builder.jsx` entry point
   (whole-app-from-a-prompt generator), confirmed via grep of Mailpurse's
   own source that neither is imported by the actual ported `page-builder.jsx`.
   Not a gap in this module — correctly out of scope, not rewired.
3. **`InlineEditToolbar.jsx`** — same round-5 finding: also
   `page-ai-builder.jsx`-only, not reachable from the ported builder. The
   earlier "Done, rewired for real" note elsewhere in this doc for this file
   was wrong (contradicted itself against this section) and has been
   corrected in the table above.
4. **`reusable/imageUploadControl.jsx`** — rewired in an earlier round (real
   `uploadCmsImage()` call, no CSRF left); round 4 fixed a second bug in it
   (wrong relative-import depth to `media-upload.ts`).

Webhook event registration — done round 4: `cms.page.*`/`cms.entry.*` added
to the real `WEBHOOK_EVENTS` array in `src/lib/webhooks/events.ts`, dispatch
through the real `enqueueWebhookEvent()`/`dispatch.server.ts`, not a new path.

## Honest limitations, carried over from BUILD_SPEC.md §5c — don't skip these

- `block-library.ts` — closed round 5. Rewritten to emit real
  `Section`/`Column`/`Widget` objects (schema.ts's actual shape) with real
  prop names confirmed against `render.ts`'s `renderWidget()` switch
  (`heading` takes `level: "h1"|"h2"|"h3"`, `button` takes `text`/`url`,
  not the placeholder `label`/`href` the earlier generic shape used), not
  the old `reusable-components.ts`-borrowed `{ type, props, children }`
  stand-in. Wired into the page editor as an "Insert block" action next
  to "Insert component", same clone-and-remount mechanism.
- `reusable-components.ts` — reviewed round 5, deliberately left unwired.
  It proposes a *different* component model than what's actually built:
  a live `component_ref` node resolved to the component's current content
  at render time, so editing a saved component would silently change
  every page that placed it. The real "Save as component" / "Insert
  component" feature (`cms_components` + `cloneSectionsWithNewIds()` in
  schema.ts) instead clones a static snapshot on insert — editing the
  saved component later does not retroactively change pages that already
  used it. That's a real design choice, not an oversight: live references
  would need `render.ts` to become async and DB-aware (it's currently a
  pure function with no Supabase access), and would surprise anyone who
  expected "insert" to mean "insert," not "link." Flagging the tradeoff
  explicitly for Arena rather than silently picking one.
- None of the `reference/*.ts` files have been run against a live
  Postgres/Supabase instance or a real build. Same verification bar as
  everything else this project ships: prove it, don't claim it.

## What NOT to build yet (BUILD_SPEC.md §6)

No Next.js/Nuxt/Astro frontend templates. No public headless content API in
phase 1. No MCP server until the AI tools it wraps exist and work in-app
first. Smallest real pilot to ship end-to-end first: the announcement bar
(one global content block, no page-builder complexity).

## Sixth audit pass — gap sweep ("enterprise-grade, no duplication")

Triggered by an explicit instruction to close remaining gaps for an
"enterprise-grade CMS and email newsletter system" while avoiding any
duplication of real CRM infra. Checked `src/features/marketing/campaigns`
and `src/features/marketing/automation` first — both are empty README
scaffolds, no real code — and `src/features/crm/contacts`/`src/lib/email/*`
— both real and extended rather than duplicated. Shipped, in order:

1. **Page version history / revert** — `cms_entries` had real
   publish/revert versioning (`cms_entry_versions`); `cms_pages`, the
   module's primary content type, had none — every save permanently
   overwrote `builder_data`/`html_content` with no undo. Added
   `cms_page_versions` (migration 00000000000012), mirroring the entries
   pattern exactly: snapshot-on-publish only, 50-version retention cap,
   revert re-publishes as a new version (never a dangling draft). UI:
   "History" dialog in the page editor toolbar.
2. **Email campaign sending, audience, delivery reports** — extended the
   real `contacts` table (not a new "subscribers" entity) and the real
   `email_accounts`/`sendResendEmail()` sender (not a second one) to
   actually send `cms_email_campaigns` to a tag-filtered audience, track
   per-recipient delivery (`cms_email_campaign_sends`), and show a
   delivery report. Documented as synchronous/not queued — an honest
   limitation; a real queue belongs to `marketing/automation` once that
   scaffold is built, not duplicated here.
3. **Sitemap.xml, robots.txt, per-page noindex** — nothing generated
   either anywhere in this module. New `cms_pages.seo_noindex` column,
   `cms-sitemap[.]xml.ts`/`cms-robots[.]txt.ts` (per-workspace, same
   `?workspaceId=` convention as `cms-pages/$.ts`), noindex checkbox in
   the SEO popover. Distinct from the platform's own top-level
   `sitemap[.]xml.ts` (marketing site, booking pages, vcards) — checked
   that file first; not a duplicate, a different site's sitemap.
4. **Bounce/complaint suppression** — Resend's `email.bounced`/
   `email.complained` webhook events were never handled (only
   `email.received`, for the inbox). Added a branch in the existing
   per-account webhook endpoint (already signature-verified) that marks
   matching contacts `email_unsubscribed`, closing the loop with the
   sending feature above.
5. **Rate limiting on the public lead-form submit route** — had only a
   honeypot. Reused the chat widget's existing in-memory limiter
   (`checkWidgetRate`) rather than building a second one.
6. Fixed a stale "9 migrations" count in `install-cms-module.mjs`'s help
   text (there are 13 now; the script's actual file-discovery was already
   dynamic, only the printed text was stale).

Still open, lower priority / deliberately deferred: `cms_site_layouts` and
`cms_email_campaigns` have no version history (pages were the priority —
the module's primary content type); scheduled campaign *sending* (the
`status` column has always allowed `'scheduled'` but nothing sets or acts
on it — per that column's own comment from day 1, sending automation
belongs to `marketing/automation` once real, not to this module, so this
was left alone on purpose, not missed).

## Seventh audit pass — migrating remaining cataloged features + bug fixes found along the way

Triggered by an explicit instruction to migrate everything still real and
in-scope from both source catalogs (ELMAPICMS_FULL_CATALOG.md,
MAILPURSE_CMS_CATALOG.md) and keep hunting gaps without stopping. Shipped:

1. **sendEmailCampaign race/stuck-status fix** — no guard against sending
   empty content; a check-then-act race let two concurrent sends
   double-fire; any setup failure after the status flip left the campaign
   stuck in "sending" forever. Fixed with a conditional claim-update and a
   status reset on failure.
2. **AI page-builder chat history** (ElmapiCMS/Mailpurse: `AiBuilderMessage`)
   — useAiBuilder.js already read `aiMessagesUrl`; nothing served it, and
   no `pageId` was even threaded down to the builder. New
   `cms_ai_builder_messages` table + GET/DELETE route; `pageId` now flows
   PageBuilderMount → page-builder.jsx → useAiBuilder.js → the POST body.
3. **SVG upload XSS scan + CSP on cms-media/$.ts** — `image/svg+xml` was an
   allowed upload type with no content scan (Mailpurse's own upload
   handler has one) and no mitigation at serve time; SVG is the one format
   that can carry `<script>`, served same-origin. Added the scan plus,
   as the actual enforcing control, `Content-Security-Policy: script-src
   'none'; sandbox` on any SVG response.
4. **Content-type (collection) templates** (ElmapiCMS `CollectionTemplate`)
   — save a content type's field schema as a reusable starter, apply it
   when creating a new content type. Distinct from the page/email template
   gallery, which stores body content, not field schemas.
5. **Webhook SSRF guard** (ElmapiCMS `WebhookUrlSafety`) — the real,
   pre-existing CRM webhook dispatcher (`src/lib/webhooks/dispatch.server.ts`,
   not CMS code) fetched any endpoint URL with no check beyond
   creation-time HTTPS. A workspace admin could point a webhook at an
   internal service and have the server request it on their behalf. Added
   DNS-resolving IP-range checks on create, update, and — the part that
   actually closes the DNS-rebinding hole — again right before every send.

Continued in the same pass (still under the "migrate everything real and
in-scope from both catalogs" instruction):

6. **Customizable entries list columns** (ElmapiCMS `ColumnSetting`) —
   per-user, per-content-type column picker (`cms_column_settings`, scoped
   to the owning user, not workspace-shared — a personal UI preference).
7. **Per-field "Ask AI" text helper** (ElmapiCMS `ContentTextAgent`) — a
   small single-field improve/generate tool on every longtext/richtext
   field in the entry editor, reusing the same single-shot
   `ai-gateway.server.ts` pattern `generateEmailText` already established.
8. **Multi-locale content linking + translate-with-AI** (ElmapiCMS
   `ContentEntryTranslationService`) — `cms_entries.locale`/
   `translation_group_id` existed since the first migration with zero
   linking/creation logic behind them. Added link/unlink, as-is copy into
   a new locale, and AI machine-translation (collects every string value
   out of `draft_content`, translates in one batched call, restores them
   into the original structure so field types/keys never change).
9. **Per-content-type entry export/import** (ElmapiCMS `ContentController`
   export/import — a narrower, content-only slice of the portable-package
   idea; no project/schema packaging) — download/upload a content type's
   entries as one JSON file.

Still open from the two catalogs, deliberately not built: ElmapiCMS's
end-user-auth-as-a-service (9 models, OAuth2/PKCE, JWT rotation — a
different, much larger product surface than "CMS + email"; the catalog's
own verdict was "likely out of scope for v1," reaffirmed here),
project-level templates (catalog's own "recommend skipping"), OpenAPI doc
generation for the public content API (no public content API exists yet —
BUILD_SPEC's own "what not to build yet" phase-1 decision, so this has no
prerequisite to document against), and direct-to-storage S3 multipart
upload (current single-PUT path is fine until large-file/video needs
arise).

## Eighth audit pass — remaining real gaps found by re-reading both catalogs against current state

1. **Site-layout version history + revert** — `cms_page_versions` gave pages
   real publish/revert versioning (Seventh pass); site layouts (header/
   footer/mega-menu, global chrome reused on every page) never got it —
   arguably higher blast radius than a single page. New
   `cms_site_layout_versions`, same snapshot-on-publish/revert-republishes
   shape, History sheet in `cms.site-layouts.tsx`.
2. **Media library alt text / title / caption** (ElmapiCMS `AssetMetadata`,
   §6) — the media library only ever listed raw storage objects; no alt
   text was ever persisted for a CMS image, a real accessibility/SEO gap.
   New `cms_media_assets` table + a per-asset edit popover in
   `cms.media.tsx`.
3. **A/B subject-line variants made to actually do something** — found
   while re-checking the email catalog: `cms_email_campaign_variants` has
   stored subject/content/split/winner since day 1, and the composer could
   create a variant, but `sendEmailCampaign` never read any of it — every
   recipient always got the main campaign regardless. This was the exact
   "preheader" dead-feature pattern MAILPURSE_EMAIL_BUILDER_CATALOG.md §2
   flagged in Mailpurse itself, except self-built here. Now a real random
   split-send by `split_percentage`, plus edit/delete/winner-toggle UI.
4. **Media upload size/mime-type limits enforced server-side**
   (MAILPURSE_CMS_CATALOG.md §1.6's explicit flag) — `media-upload.ts`'s
   validation was client-side only; a direct Storage API call could bypass
   it entirely. Now enforced on the bucket itself (`file_size_limit`/
   `allowed_mime_types`), independent of any application code path.
5. **Entries list + pages list search** (ElmapiCMS `search()`, §3) — zero
   search existed on either list. Both lists are already fetched
   unpaginated, so this is a client-side substring match rather than a
   server round trip.

Still open, same reasons as before: ElmapiCMS's end-user-auth-as-a-service,
project-level templates, OpenAPI docs (no public content API to document),
S3 multipart upload. Lower-priority/not pursued this pass: bulk media
metadata edit/destroy, image replace-in-place/crop (§6), webhook
collection-scoping (§8 — the webhook system itself is a confirmed dedup
point; only the scoping idea is net-new and is cosmetic next to the SSRF
guard already ported).

## Supersession notice, unchanged from BUILD_SPEC.md

`wacrm-app` (real React UI + `BACKEND-PLAN.md`) is the primary skeleton as of
2026-11-29. This package is secondary/supporting material under that plan,
not a replacement for it. Where anything here conflicts with `BACKEND-PLAN.md`
or the `wacrm-app` UI, those win.
