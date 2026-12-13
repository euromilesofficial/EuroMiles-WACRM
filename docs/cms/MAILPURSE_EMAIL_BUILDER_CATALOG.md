# Mailpurse email/newsletter builder — catalog

Scope: email/newsletter content-building only. Sending, lists/subscribers, billing, WordPress plugin, analytics dashboards excluded per directive.

## 0. Top-line finding

Mailpurse ships **two** separate email editors, not one:

1. **"Unlayer" mode** — the actual default. Despite the folder/view name `unlayer`, this is Mailpurse's **own custom GrapesJS-style drag-drop builder** (`resources/views/customer/templates/unlayer/_custom_builder.blade.php`), not the third-party Unlayer SaaS product. No `unlayer.com` script tag or Unlayer API key found anywhere in the repo — "Unlayer" here is just a naming leftover, not an integration.
2. **"Email" mode** (`resources/views/customer/templates/email_builder.blade.php`) — **reuses the same React page-builder engine as the page/site builder** (`resources/js/page-builder/main/index.js`, mounted into `#page-builder-react` with `data-mode="email"`). This is NOT a separate system. Confirmed in `resources/js/page-builder/elementRegistry.js:33-55`: `listPalette(mode)` just filters the identical element registry down to a 14-type allow-list when `mode === 'email'`:
   `heading, rich_text, image, button, button_group, divider, spacer, logo, link, rating, social_icons, copyright, badge, icon`
   (no grid/columns/tabs/forms/nav-menu/video/map/etc. — those stay registered but hidden from the email palette).

Which mode a template uses is picked at creation (`resources/views/customer/templates/unlayer/create.blade.php:76-80`): `@if(($initialBuilder ?? 'unlayer') === 'email') email_builder @else unlayer/_custom_builder @endif`. Template types: `email, campaign, transactional, autoresponder, footer, signature` (same create form, `<select name="type">`).

**Porting implication:** since email mode is just the page-builder with a filtered palette, no separate email-builder engine needs to be built — only (a) wire the existing CMS page-builder with `mode="email"` and the same 14-type filter, and (b) build the email-specific HTML render/export path below, which is genuinely separate code.

## 1. Email template storage

- `app/Models/Template.php` (not separately read; inferred from controller/migration usage) — columns per `database/migrations` for templates: `name, description, type, is_public, html_content, plain_text_content, grapesjs_data, settings`.
- `grapesjs_data` is the generic page-builder JSON tree (`{sections:[...]}`), tagged `grapesjs_data['builder'] === 'mailpurse'` to distinguish from legacy/imported data (`email_builder.blade.php:3`).
- `app/Http/Controllers/Customer/TemplateController.php` — CRUD for templates; `customer.templates.gallery` / `gallery-fetch` routes serve a template gallery (not read in full — same gallery mechanism as page-builder's, reused for email templates too, per `data-templates-list-url`/`data-templates-product-id="7"` in `email_builder.blade.php:21-23`).
- No separate "email template category" model found distinct from the generic template gallery — categories are presumably the gallery's existing product/category taxonomy (shared with page templates), not an email-specific one.

## 2. Campaign composer flow

`database/migrations/2025_12_13_073702_create_campaigns_table.php` — `campaigns` table fields relevant to content: `name, subject, from_name, from_email, reply_to, type (regular/autoresponder/recurring), html_content, plain_text_content, template_data, segments, settings`.

- **Subject line**: real, stored field (`subject`), required.
- **From name/email, reply-to**: real, stored fields.
- **Preheader/preview text**: **dead feature** — `resources/views/customer/campaigns/show.blade.php:482-486` reads `$campaign->preheader` and displays it, but no migration anywhere creates a `preheader` column (`grep -rl preheader database/migrations/` → no hits). This will silently always be null/hidden. Do not port as-is; if wanted, needs an actual column + input added.
- **A/B subject-line testing**: real — `database/migrations/2025_12_13_154419_create_campaign_variants_table.php`. `campaign_variants` table: `campaign_id, name (Variant A/B), subject, html_content, plain_text_content, split_percentage, is_winner`, plus per-variant send/open/click/bounce counters (those counters are sending-side, ignore for build scope — only the variant content/subject/split fields are build-relevant).
- `app/Services/CampaignService.php` and `app/Http/Controllers/Customer/CampaignController.php` exist for the composer/CRUD flow; not read line-by-line (out of budget) — the schema above is the authoritative content contract.

## 3. Merge-tag / personalization system

`app/Services/PersonalizationService.php` — full file read, real logic:

- Standard tags, every one of 3 syntaxes accepted and normalized: `{{tag}}`, `{tag}` (single-brace legacy), and `@{{tag}}` (an "@"-prefixed UI variant, likely from an autocomplete/mention-style tag picker in the composer). Longest-pattern-first replacement order to avoid partial matches.
- Standard tag keys: `first_name, last_name, email, full_name, name, unsubscribe_url`. Two near-identical methods, `personalizeForSubscriber()` (list sends) and `personalizeForCampaignRecipient()` (campaign sends) — same tag set, different source model (`ListSubscriber` vs `CampaignRecipient`).
- **Bare-word fallback**: `replaceBareStandardTags()` also replaces unbraced standalone words matching tag names (e.g. literal `first_name` with no braces) via word-boundary regex — a non-obvious, somewhat risky behavior (any email body text that happens to contain the literal word "name" or "email" outside braces gets replaced). Worth flagging, not necessarily worth porting as-is.
- **Custom fields**: `{{cf:key}}` / `{{cf_key}}` / single-brace / `@`-prefixed variants, via `replaceCustomFieldTags()`, pulled from `subscriber->custom_fields` (JSON column) or `recipient->meta['custom_fields']`.
- `convertPlaceholdersToZeptoMergeTags()` — converts all the above UI-facing tag syntaxes into ZeptoMail's own merge-tag format (`{{first_name}}`, `{{cf_key}}`) for API-level personalization at send time via that specific ESP (`app/Services/ZeptoMailApiService.php`). This is an ESP-integration detail (sending-side) but shows the two-tier design: Mailpurse can either pre-render merge tags itself per-recipient, or hand off the raw template + tags to an ESP that does its own merge at send time. Not a build-scope concern itself, but explains why the tag replacement methods exist in near-duplicate pairs.

No subject-line merge-tag personalization found separately — the same `personalizeFor*` methods are presumably called on `subject` too by the campaign service (not confirmed by direct read; inferred from the generic `string $content` signature with no body-specific logic).

## 4. Rendering / HTML export

`app/Services/EmailTemplateRenderer.php` — full file read:

- Delegates body rendering to **the same `PageBuilderRenderer`** used for pages (`$this->pageRenderer->render($builderData)`) — confirms finding in §0 again at the render layer, not just the editor UI.
- Strips `<script>` tags only (regex).
- Wraps the rendered body in **one** outer `<table role="presentation">` shell (600px, centered, `#f3f4f6` background) — this is the *only* table-based structure in the whole email. Google Fonts `<link>` injected if any non-system font is used anywhere in the tree (recursive walk of `heading/rich_text/link/button/copyright/nav_menu/mega_menu/badge/icon` widgets, including inside grid columns and tabs).
- `plainText()` — naive `strip_tags()` + whitespace-collapse + HTML-entity-decode. No link-preservation, no list/paragraph-break handling.

**Critical honest limitation, not mentioned in any prior doc**: `PageBuilderRenderer` (the shared renderer, `app/Services/PageBuilder/PageBuilderRenderer.php`, 9866 lines, spot-checked not fully read) emits `<div>`-based flexbox layout, CSS `<style>` blocks, and **Alpine.js directives** (`@click`, `:style` bindings — found live in the pricing-widget renderer, e.g. `app/Services/PageBuilder/PageBuilderRenderer.php:146-184`). None of this is safe for email:
- Outlook (desktop, Word rendering engine) does not support flexbox or most CSS3 at all — needs table-based layout.
- Alpine.js directives will render as inert/broken attributes in every email client (no JS execution in email).
- No CSS inliner step exists anywhere — `EmailTemplateRenderer` does not inline the `<style>` block's rules into `style=""` attributes, which most email clients (Gmail especially) strip or ignore for `<head>`-level `<style>` blocks depending on context.
- No MJML or other email-safe compilation layer exists. There is no dark-mode handling, no client-targeting logic, no documented "tested against X clients" comment anywhere in the file.

**Conclusion**: Mailpurse's real email rendering is a reused, email-*un*aware HTML renderer wrapped in one table shell — it works for rendering-to-browser preview and probably for Gmail's own webmail (which tolerates flexbox reasonably), but is not production-safe across Outlook/older clients as shipped. This is a build decision point: either (a) port as-is (acceptable if the business accepts "Gmail/Apple Mail only" email-client support — common for many SaaS CRMs that only officially support modern clients), or (b) add a proper table-based email renderer + CSS inliner (e.g. equivalent of PHP `pelago/emogrifier` or similar) as new work, not something present in Mailpurse to copy.

## 5. Email-specific AI assistance

`app/Http/Controllers/Customer/AiToolController.php` (`emailTextGenerator()`, `generateEmailText()`, `exportEmailTextToTemplate()`):

- Standalone AI tool, **separate from the page-builder's AI agent** (`PageBuilderAiAgent`/`useAiBuilder.js`'s SSE tool-calling protocol — not reused here, this is a single-shot prompt/response, no multi-turn tool-calling).
- Input: `email_type` (required string — a category like "welcome email", "promo", etc., free text or dropdown not confirmed) plus other fields (form not fully read).
- Prompt construction (`app/Http/Controllers/Customer/AiToolController.php:86-89`): fixed instruction — "Write an email.", "Include a subject line and the email body.", "Email type: {type}." — a plain string-built prompt sent to the configured AI provider (same provider abstraction as the page-builder: `AiProviderInterface` + per-provider clients in `app/Services/AI/*`).
- `exportEmailTextToTemplate()` — takes the generated text and creates a new template record with `type: 'email'` — i.e., the AI tool's output can be saved directly as a reusable email template, bridging this standalone generator into the template/campaign system in §1-2.
- No subject-line-specific A/B generation tool found (the A/B variant content in `campaign_variants` is user-authored per variant, not AI-generated per variant).

## 6. Excluded (confirmed out of scope, found but not cataloged in detail)

- `app/Jobs/SendCampaignChunkJob.php`, `SendSmsCampaignJob.php`, `SendWhatsAppCampaignJob.php` — sending/delivery, excluded.
- `app/Mail/CampaignMailable.php`, `app/Mail/Transport/SendGridTransport.php`, `app/Services/ZeptoMailApiService.php`, `app/Services/DeliveryServerService.php` — ESP/delivery integration, excluded.
- `app/Models/EmailWarmup.php`, `app/Services/EmailWarmupService.php` — deliverability/warmup, excluded.
- `app/Services/SpamScoringService.php` — content-adjacent (scores the built email for spam-trigger words) but is an analysis/scoring service tied to send-readiness, not content building; flagged here in case the user wants it added, not cataloged in detail since it's borderline-excluded per directive (sending-side quality gate, not a builder feature).
- `app/Services/SpintaxService.php` — spintax (`{option1|option2}` text randomization) found referenced across campaign/automation files; likely a content-variation feature for outreach/cold-email rather than newsletter building specifically — flagged, not detailed, borderline.
- `app/Http/Controllers/Api/V1/Customer/TransactionalEmailController.php`, `create_transactional_emails_table` migration — transactional email API, a distinct product surface from newsletter/campaign building; excluded per "campaigns/newsletter" scope, flagged in case it's wanted later.

## Summary

4 real distinct pieces found:
1. Email builder = page-builder engine reused with a 14-element palette filter (not a separate system) — §0.
2. Campaign composer schema (subject/from/reply-to/A-B variants; preheader field is dead/unwired) — §2.
3. Merge-tag personalization service, two near-duplicate methods, 3 tag syntaxes + custom fields + ESP-format conversion — §3.
4. Email HTML renderer = same page renderer + one outer table wrapper + font-link injection; **no CSS inlining, no table-based inner layout, no MJML, Alpine.js artifacts likely leak into output** — the single biggest real limitation found, not previously documented — §4.

Plus one standalone single-shot AI email-text generator, separate from the page-builder's AI agent — §5.
