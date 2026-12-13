# CMS + Email/Newsletter — unified build spec (v2)

Supersedes `BUILD_SPEC.md`'s scope on one point only: email/newsletter
building is now in-scope (user decision, this session) because the real CRM
has none — `campaign-wizard.tsx` is WhatsApp-template broadcast only, no
email channel exists. Everything else in `BUILD_SPEC.md` / `MANIFEST.md`
still stands; this doc adds the email piece and folds in 3 new exhaustive
catalogs written this session:

- `ELMAPICMS_FULL_CATALOG.md` — every ElmapiCMS feature, zero filtering.
- `MAILPURSE_CMS_CATALOG.md` — Mailpurse's page-builder/AI/template-gallery side only.
- `MAILPURSE_EMAIL_BUILDER_CATALOG.md` — Mailpurse's email/newsletter side only.

Scope rule applied throughout (user's words): CMS- and email-building
features only, from both providers, merged, deduplicated. Mailpurse's
sending/lists/billing/WordPress-plugin/analytics and ElmapiCMS's
end-user-auth-as-a-service stay out unless flagged otherwise below.

## 1. The single biggest finding: email building is NOT a separate system

Mailpurse's "email builder" is the exact same page-builder engine
(`page-builder/`, already ported, 113 files) with `mode="email"` and a
14-widget palette filter (`heading, rich_text, image, button, button_group,
divider, spacer, logo, link, rating, social_icons, copyright, badge, icon`).
No second editor to build. Work needed is additive, not a new engine:

1. Thread a `mode: "page" | "email"` prop through the already-ported builder
   down to the palette/element-registry filter (mirrors
   `elementRegistry.js:listPalette(mode)` — same idea, already present in our
   copy's structure, just needs the filter list added).
2. A real email-content storage shape — see §2.
3. A merge-tag/personalization service — see §3 (ported below, this session).
4. An email HTML renderer — see §4. This is the real new-build item, not a
   port (Mailpurse's own version is unsafe for production email — no CSS
   inliner, no table layout, Alpine.js artifacts leak into the markup).
5. A campaign composer UI (subject/from/reply-to/A-B variants) — net-new
   UI work, schema below, no existing CRM screen to extend (WhatsApp
   campaigns are a different data model entirely).

## 2. Data model additions (new migration, additive to `cms_core`)

```sql
-- cms_email_templates: same shape as cms pages' builder_data, reused for email
create table cms_email_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id),
  name text not null,
  category_id uuid references cms_email_template_categories(id),
  builder_data jsonb not null default '{"builder":"euromiles","version":1,"sections":[]}',
  html_content text,           -- cached render, same pattern as cms pages
  plain_text_content text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table cms_email_template_categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id),
  name text not null,
  slug text not null,
  sort_order int not null default 0,
  is_active boolean not null default true
);

-- cms_email_campaigns: composer content only — sending/scheduling is this
-- CRM's own existing automation/workflow layer, NOT rebuilt here
create table cms_email_campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id),
  name text not null,
  subject text not null,
  from_name text,
  from_email text,
  reply_to text,
  builder_data jsonb not null default '{"builder":"euromiles","version":1,"sections":[]}',
  html_content text,
  plain_text_content text,
  preview_text text,           -- real column from day 1 — Mailpurse's own
                                -- "preheader" field was dead/unwired, don't
                                -- repeat that mistake
  status text not null default 'draft',  -- draft|scheduled|sent (sending
                                          -- itself is out of scope here)
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table cms_email_campaign_variants (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references cms_email_campaigns(id) on delete cascade,
  name text not null,          -- "Variant A" / "Variant B"
  subject text,
  builder_data jsonb,
  html_content text,
  split_percentage numeric,
  is_winner boolean not null default false
);
```

RLS on all 4 tables follows the same `is_workspace_member(workspace_id,
user_id)` pattern as `cms_core`'s tables — confirm that function's real
signature before applying (same open item `BUILD_SPEC.md` already flagged).

## 3. Merge-tag / personalization service — PORTED THIS SESSION

Real file written: `UNIFIED_FOR_ARENA/src/features/cms/email/merge-tags.ts`.
Ports `app/Services/PersonalizationService.php` faithfully: 3 tag syntaxes
(`{{tag}}`, `{tag}`, `@{{tag}}`), longest-pattern-first replacement, standard
tags (`first_name, last_name, email, full_name, name, unsubscribe_url`),
custom-field tags (`{{cf:key}}` / `{{cf_key}}` variants). Deliberately
**dropped** Mailpurse's bare-word fallback (`replaceBareStandardTags` —
replacing unbraced literal words like "name" or "email" in body text) as a
real bug-prone behavior flagged in the catalog, not a feature worth keeping.
No ESP merge-tag conversion ported (`convertPlaceholdersToZeptoMergeTags`) —
sending-side, out of scope; this CRM's own send path (whatever it is) can
decide whether it pre-renders tags or hands raw tags to its own provider.

## 4. Email HTML renderer — NOT a port, new work, sequenced after the page renderer

Both page publish/preview and email rendering depend on one shared renderer
(`PageBuilderRenderer.php`, 9,866 lines in Mailpurse — the single largest
file in that whole codebase, converts `builder_data` JSON into HTML). No TS
port of this exists yet anywhere in this package — it is the actual blocker
for shipping *either* pages or email, not an email-specific gap. Build order:

1. Port the page/section/widget → HTML renderer first (shared core), scoped
   initially to the real widget type list already in
   `src/features/cms/builder/` (don't invent types Mailpurse doesn't have).
2. Add the email wrapping layer on top: one outer `<table role="presentation">`
   shell (matches Mailpurse's own approach — this part is fine to copy), font
   `<link>` injection for non-system fonts.
3. Add what Mailpurse is missing and we should not repeat: a real CSS
   inliner (use an existing npm package — e.g. `juice` — don't hand-roll one)
   and table-based inner layout for the email path specifically, since flexbox
   output breaks in Outlook. Page-mode rendering can stay div/flexbox-based;
   only email-mode needs table-safe output — these can share 90% of the
   widget-level rendering logic and branch only at the layout-container level.
4. No MJML — not present in Mailpurse either, and adding it is a bigger
   decision (new dependency, new compile step) than this spec should make
   unilaterally. Flag for a product decision if email-client coverage beyond
   Gmail/Apple Mail/modern Outlook matters.

This is a large, standalone, multi-day Arena task — do not attempt to compress
it into a "quick wire-up" the way the image-upload files turned out to be.

## 5. AI page/email generation backend — exact contract found, still a large port

`useAiBuilder.js` (already ported, client-side) talks to a real backend found
in full this session: `PageBuilderAiController` / `PageBuilderAiAgent`
(1,091 lines) / `PageBuilderAiTools` / `PageBuilderAiContract`. Full contract
(routes, SSE event names, the 13 tool names, guardrail constants, the
plan/checklist mechanism, `email_rules` system-prompt block) is documented in
`MAILPURSE_CMS_CATALOG.md` §2.1 — treat that section as the spec, don't
re-derive it. Key port decisions already made by reading the real code:

- It is a **hand-rolled JSON-per-turn protocol**, not the model API's native
  tool-calling — the model replies with one JSON object per turn
  (`{action, narration, ...}`), PHP-side code decides what to execute. Port
  this same way against `ai-gateway.server.ts`, don't "upgrade" it to native
  tool-calling as a side effect of porting — that's a bigger behavior change
  than asked for here.
- Execute tool calls against an in-memory workspace object (not the DB)
  mirroring the page document, emit `section_ready` after each one — this is
  why the UI can render incrementally. Replicate, don't skip, the
  per-turn-validate-and-assign-ids step (`Validator::validate()` +
  `assignIds()` equivalent) before committing into the workspace.
- Mailpurse's legacy screenshot-upload fallback path (§2.2 in the catalog) —
  port only the **intent gate** concept (classify "is this actually a build
  request or just chat" before running the expensive agent loop); skip
  porting a second parallel agent implementation, the primary tool-calling
  one can serve both roles per the catalog's own recommendation.
- `toolGetStylePresets`'s 14 background presets — small, fully
  self-contained — **PORTED THIS SESSION**, see §6.

Also a large, standalone, multi-day Arena task.

## 6. Style-preset catalog — PORTED THIS SESSION

Real file written: `UNIFIED_FOR_ARENA/src/features/cms/builder/style-presets.ts`.
Direct port of `toolGetStylePresets()` — 14 background presets across 3
categories (`css`, `svg`, `webgl`), matching Mailpurse's own preset keys
exactly (`css-none` through `gradflow-neon`) so AI-generated `backgroundPreset`
values from the ported prompt/schema stay valid. CSS/SVG preset *values*
(actual gradient/pattern definitions) are placeholders pending real asset
work — flagged honestly in the file's own comment, not pretended complete.

## 7. Template gallery — do not port the vendor proxy, port only the data model

Mailpurse's gallery UI calls its own paid vendor API
(`api.getmailpurse.com`) with a hardcoded product secret — confirmed
non-portable, see `MAILPURSE_CMS_CATALOG.md` §3 (secret redacted from that
file; do not go looking for or reusing it). What's reusable: the
`PublicTemplate`/`PublicTemplateCategory` schema shape (category, per-group
gating, `is_active`, `builder_data`-as-template-body) as the basis for a new,
fully self-hosted gallery — same `cms_email_template_categories` table
pattern in §2 generalizes to page templates too; one shared
`cms_template_categories` table could serve both page and email templates
if that dedup is wanted (product call, not made here).

## 8. AI-system dedup decision — 5 systems found across both providers, needs a call

1. ElmapiCMS `ElmapiAssistant` — big tool-calling, product-navigation/CRUD assistant (chat sidebar). Not page-builder-specific.
2. ElmapiCMS `ContentTextAgent` — tiny per-field "improve/generate this text" helper.
3. ElmapiCMS `translateWithAi` — machine-translate an entry into another locale.
4. Mailpurse `PageBuilderAiAgent` — the page/email section-building tool-calling agent (§5 above).
5. Mailpurse's standalone single-shot email-text generator (`AiToolController::generateEmailText`) — separate from #4, no tool-calling, just subject+body text generation.

Recommendation, not yet approved: build #4 first (it's the one
`useAiBuilder.js` already calls), reuse #4's agent loop for #5's job too
(a `operation: "email_copy"` variant is a smaller addition than a 6th
parallel system), defer #1-3 — they're real but not page/email-builder
blockers, and #1 in particular is CRM-navigation scope creep beyond "CMS
module." Needs explicit user sign-off before Arena builds any of #1-3.

## 9. What changed in `UNIFIED_FOR_ARENA/` this session

- `src/features/cms/email/merge-tags.ts` — new, real, done (§3).
- `src/features/cms/builder/style-presets.ts` — new, real, done (§6).
- `MANIFEST.md` already updated earlier this session for the 2 image-upload
  rewires — this doc doesn't repeat that, see `MANIFEST.md` directly.
- `migrations-sketch/003_cms_email.sql` — new, sketch-only, mirrors §2 above.

## 10. Honest status — what this spec is and isn't

This is a complete, cross-referenced plan, not a complete build. Real code
shipped this session: 2 image-upload rewires (prior pass) + merge-tag
service + style-preset catalog — all small, bounded, done-for-real. Not
done, correctly sized as large standalone efforts: the shared page/email
renderer (§4), the AI agent backend (§5), the campaign composer UI, the
self-hosted template gallery UI. None of these should be represented to the
user as "almost done" — they are multi-day builds with a now-exact spec,
which is what was missing before, not a shortcut around the size.
