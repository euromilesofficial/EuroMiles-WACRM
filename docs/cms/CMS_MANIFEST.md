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
- `content-versioning.ts` and `design-system.ts` were left unwired: the
  former is a duplicate type reference for behavior that's already real
  and independently implemented in `entries.functions.ts`, not dead code
  needing a caller; the latter (global design tokens) is a real gap, see
  below.

## Known remaining gaps (not hidden, not done)

- `useAiBuilder.js` itself still makes its original CSRF/fetch calls — it
  has NOT been rewired to call the real `/api/cms/builder-ai-message` route
  with a Supabase bearer token. The backend exists and is real; the one
  frontend file that talks to it is the one piece of the original 5
  "needs rewiring" files still untouched. This means the AI panel inside
  the mounted builder will not work yet until that file is rewired.
- `AiBuilderFoundryPanel.jsx`'s suggestions endpoint: still not wired.
- `AppDashboardPanel.jsx`: still recommended to drop, not ported.
- `juice` is not in `package.json` — email CSS inlining no-ops until added.
- No media-library browser screen (upload/reuse existing images across
  entries/pages) — entry `media` fields and builder image widgets upload
  directly via `uploadCmsImage()`, but there's no "pick an existing asset"
  UI yet.
- Multi-locale content (ElmapiCMS §5), content-type schema templates (§2),
  end-user auth-as-a-service (§9), ElmapiAssistant's own nav/CRUD AI agent
  (distinct from the page-builder agent and from the now-ported
  single-shot email-text generator): not built — flagged in
  `docs/cms/ELMAPICMS_FULL_CATALOG.md` as real ElmapiCMS features,
  explicitly deferred pending product decisions (see
  `docs/cms/UNIFIED_BUILD_SPEC_V2.md` §8 for the AI-system dedup question).
- `design-system.ts` (global design tokens — shared color/font palette
  applied across the whole site) and `webhook-model.ts` (CMS events →
  this CRM's existing webhook system) remain unwired — real features,
  genuinely out of scope for this pass; flagging explicitly rather than
  silently dropping, same as the other deferred items below.
- The public page route (`cms-pages.$slug.ts`) resolves by flat `slug`
  only — hierarchical nested paths (`about/team`) from `movePage`'s
  `path` column aren't resolved by the route itself yet, only stored and
  redirect-checked. A visitor hitting a nested page's real `path` won't
  resolve correctly until the route's `$slug` param is changed to a
  catch-all and matched against `path` instead of `slug`.
- Component library is one-way: "Save as component" captures a snapshot;
  there's no "insert this saved component into the canvas" action in the
  page builder toolbar yet, so the library is reachable and real but not
  yet a live, editable-in-one-place component the way symbols usually
  work.
- This build has not been run through `tsc`/the app's own build — no
  `node_modules` in the verification checkout used this session. Every
  new import was checked by hand against the real exported names, but
  that is not the same guarantee as a clean compile. Arena should run a
  type-check before integrating.

## Where each piece lands in the real repo

| This package | Drop into target repo at | Provider | Status |
|---|---|---|---|
| `src/features/cms/builder/` | same path | Mailpurse | Copy as-is (108 of 113 files) — backend-agnostic React, only fix import paths if any break under the new mount point |
| `src/features/cms/media-upload.ts` | same path | New (this package) | **Done, real** — the Supabase storage upload the two files below now call, mirroring the real `src/lib/branding/upload.ts` pattern exactly. Needs a `cms-media` storage bucket created (RLS shaped like `branding`'s) before use — not created here |
| `src/features/cms/builder/page-builder-internals/reusable/imageUploadControl.jsx` | same path | Mailpurse | **Done, rewired for real** — `uploadUrl` prop renamed to `workspaceId` everywhere in the file, body now calls `uploadCmsImage()`. No CSRF/fetch left |
| `src/features/cms/builder/page-builder-internals/InlineEditToolbar.jsx` | same path | Mailpurse | **Done, rewired for real** — same change, its own `imageUploadUrl` prop renamed to `workspaceId`. No CSRF/fetch left |
| `src/features/cms/builder/page-builder-internals/AiBuilderFoundryPanel.jsx` | same path | Mailpurse | **Not done — genuinely small, Arena's to finish.** One `fetch` call (suggestions), real request/response shape documented below |
| `src/features/cms/builder/page-builder-internals/AppDashboardPanel.jsx` | same path | Mailpurse | **Not done — recommend dropping, not porting.** See below |
| `src/features/cms/builder/page-builder-internals/useAiBuilder.js` | same path | Mailpurse | **Not done — this is the real long pole, not a quick rewire.** See below |
| `src/features/cms/reference/*.ts` | same path, or inline into real server files as Arena builds each feature | ElmapiCMS (ported patterns) | Already ported to TS, unverified against a live Postgres/build (see honest limitations below) |
| `src/features/cms/reference/elmapicms-ai-tools/` | pattern reference only — not meant to be imported as-is | ElmapiCMS | Reference shape for the AI tool-calling agent; only `create-schema.ts` is done, rest (`manage-schema.ts`, `manage-content.ts`, `search-content.ts`, `navigate-to.ts`) follow its README's mapping table |
| `supabase/migrations/00000000000001_cms_core__RENAME_TIMESTAMP.sql` | `supabase/migrations/<real-timestamp>_cms_core.sql` | ElmapiCMS (ported schema pattern) | **Sketch only** — rename timestamp to actual next-in-sequence, and confirm `public.is_workspace_member(workspace_id, user_id)` exists with that exact signature before applying |
| `supabase/migrations/00000000000002_cms_enterprise_additions__RENAME_TIMESTAMP.sql` | same, after 001 | Mixed (§5b research) | Same caveat as above |
| `supabase/migrations/00000000000003_cms_email__RENAME_TIMESTAMP.sql` | same, after 002 | Mixed (new, this session) | **Sketch only**, same caveat — email templates/campaigns/variants schema, see `UNIFIED_BUILD_SPEC_V2.md` §2 |
| `src/features/cms/email/merge-tags.ts` | same path | Mailpurse (ported) | **Done, real** — personalization/merge-tag service, see `UNIFIED_BUILD_SPEC_V2.md` §3 |
| `src/features/cms/builder/style-presets.ts` | same path | Mailpurse (ported) | **Done, real** — 14 background presets, see `UNIFIED_BUILD_SPEC_V2.md` §6 |
| `src/features/cms/builder/schema.ts` | same path | Mailpurse (ported, v1 scope) | **Done, real** — document/section/column/widget types, validator, sanitizer. 14 email + 14 page widget types; Mailpurse's fuller page-mode list (pricing_table/faqs/tabs/etc) not yet added, see file header |
| `src/features/cms/builder/render.ts` | same path | Mailpurse (new work at reduced scope, not a port) | **Done, real v1** — flexbox HTML renderer for every widget type in schema.ts. NOT a port of PageBuilderRenderer.php (9,866 lines) — real but intentionally smaller scope, see file header for exactly which widget types render vs. comment-out |
| `src/features/cms/email/email-renderer.ts` | same path | New work (not in either provider as shipped) | **Done, real** — table-based email HTML + CSS inlining (needs `juice` added to package.json; degrades to uninlined output if missing, does not throw) |
| `src/features/cms/builder/contract.ts` | same path | Mailpurse (ported) | **Done, real** — AI agent constants/event names/tool names, 1:1 with the real Mailpurse contract |
| `src/features/cms/builder/ai-agent/tools.ts` | same path | Mailpurse (ported, v1 scope) | **Done, real** — system prompt + tool definitions. Widget prop hints cover the 14 implemented types in render.ts, not Mailpurse's fuller catalog |
| `src/features/cms/builder/ai-agent/agent.ts` | same path | Mailpurse (ported, v1 scope) | **Done, real** — the agent loop: JSON-per-turn protocol, in-memory workspace mutation, plan tracking, finalize guard. Does not yet port the legacy screenshot-fallback's intent-gate (flagged as a follow-up in `UNIFIED_BUILD_SPEC_V2.md` §5, not done here) |
| `src/routes/api/cms/builder-ai-message.ts` | same path | New (wires the above to the real repo's route/auth conventions) | **Done, real** — the actual endpoint `useAiBuilder.js` calls once its `aiMessageUrl` is pointed here. Auth + workspace-membership check verified against real `workspace_members` table |
| `src/features/cms/content/content-types.functions.ts` | same path | ElmapiCMS (ported, this session) | **Done, real** — content-type (collection) CRUD. Uses this repo's real `createServerFn().validator().handler()` + `requireSupabaseAuth` convention, confirmed as the dominant pattern (987 vs 30 call sites for the older `.inputValidator()` style) |
| `src/features/cms/content/fields.functions.ts` | same path | ElmapiCMS (ported, this session) | **Done, real** — field-definition CRUD + reorder, validated against `CMS_FIELD_TYPES` from `reference/field-types.ts` |
| `src/features/cms/content/entries.functions.ts` | same path | ElmapiCMS (ported, this session) | **Done, real** — entry CRUD + draft/publish/revert/discard versioning, mirrors `ContentEntryVersioningService`. Immutable version rows, same invariant as the source |
| `src/features/cms/pages/pages.functions.ts` | same path | New (wires builder/schema.ts + builder/render.ts to real CRUD) | **Done, real** — page CRUD + publish, refreshes cached `html_content` via `render.ts` on every save, mirrors Mailpurse's `applyBuilderHtml()`-on-save pattern |
| `src/routes/api/public/cms-pages.$slug.ts` | same path | New (mirrors `PublicPageController::show`) | **Done, real** — public page-serving route, publishable-key only, serves cached `html_content` for published pages |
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

## The 5 files that need real rewiring, with exact lines and exact real targets

Verified by reading both sides — the file as shipped, and the actual target
repo's real APIs (not guessed):

1. **`useAiBuilder.js`** — lines 81, 119, 186, 202: `fetch(aiModelsUrl/aiMessagesUrl/endpoint)` with `credentials: 'same-origin'` and a CSRF meta tag. Replace with a `createServerFn` calling the repo's real `src/lib/ai-gateway.server.ts` (currently exports `createDirectGeminiProvider` and siblings for OpenAI/Anthropic — check that file's full export list, more than Gemini alone, when wiring this).
2. **`AppDashboardPanel.jsx`** — line 215: `fetch('/admin/pages/${savedPageId}/supabase/auth-providers')` + CSRF header (line 219). This specific endpoint is Laravel/Supabase-auth-provider admin plumbing that may not have a CRM equivalent at all — confirm with the user whether this panel's feature (managing auth providers per page) is even wanted before porting it, rather than assuming it transfers.
3. **`InlineEditToolbar.jsx`** — line 445 (CSRF token into FormData), line 447 (`fetch(imageUploadUrl)`). Route through whatever file-upload server fn the CRM already uses for other image uploads (grep the real repo for an existing upload `createServerFn` before writing a new one — don't duplicate upload infrastructure).
4. **`AiBuilderFoundryPanel.jsx`** — line 5 (CSRF meta read), line 264 (`fetch(suggestionsUrl)`). Same `ai-gateway.server.ts` target as #1.
5. **`reusable/imageUploadControl.jsx`** — line 4 (CSRF), line 16 (`fetch(uploadUrl)`). Same upload-plumbing note as #3 — likely the same underlying server fn as InlineEditToolbar's upload.

The real `createServerFn` shape to follow (verified from `src/lib/demo/demo.functions.ts` in the target repo):

```ts
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const inputSchema = z.object({ /* ... */ });

export const myCmsAction = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => inputSchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    // real logic here
  });
```

Webhook event registration (for `webhook-model.ts`'s ported event catalogue):
the real event list lives in `src/lib/webhooks/events.ts` as a `WEBHOOK_EVENTS`
const array (currently `contact.*`, `conversation.*`, `message.*`, `deal.*`,
`campaign.*`, `invoice.*`, `workflow.*`) — add `cms.*` event types there, and
register dispatch through `src/lib/webhooks/dispatch.server.ts`, not a new
delivery path.

## Honest limitations, carried over from BUILD_SPEC.md §5c — don't skip these

- `block-library.ts` leaves most `style` objects empty on purpose — real
  Mailpurse style-control shape wasn't fully reverse-engineered. Use each
  element's own `getElementDefaults()`, then do one manual styling pass.
- `reusable-components.ts` and `block-library.ts` use a generic
  `{ type, props, children }` block shape as a stand-in for Mailpurse's real
  internal node format. Confirm real field names against
  `page-builder/page-builder-internals/schemas/section.js` and `column.js`
  (both included in this package) before wiring the resolver into the real
  rendering path.
- None of the `reference/*.ts` files have been run against a live
  Postgres/Supabase instance or a real build. Same verification bar as
  everything else this project ships: prove it, don't claim it.

## What NOT to build yet (BUILD_SPEC.md §6)

No Next.js/Nuxt/Astro frontend templates. No public headless content API in
phase 1. No MCP server until the AI tools it wraps exist and work in-app
first. Smallest real pilot to ship end-to-end first: the announcement bar
(one global content block, no page-builder complexity).

## Supersession notice, unchanged from BUILD_SPEC.md

`wacrm-app` (real React UI + `BACKEND-PLAN.md`) is the primary skeleton as of
2026-11-29. This package is secondary/supporting material under that plan,
not a replacement for it. Where anything here conflicts with `BACKEND-PLAN.md`
or the `wacrm-app` UI, those win.
