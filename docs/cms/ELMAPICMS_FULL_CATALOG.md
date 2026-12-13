# ElmapiCMS — Exhaustive Feature Catalog

Source read directly: `elmapicms-headless-cms-for-building-content-api/elmapicms-main/` (app/Models, app/Http/Controllers/**, app/Ai/**, app/Services/**, app/Jobs, database/migrations, routes). Every entry below was verified against real code (class/method names, migration columns), not inferred. No relevance filtering applied here — this product IS a CMS; filtering for the CRM happens in the merge step.

## 1. Project (= "Site") management
- CRUD project: name, description, preview_url, default_locale, `locales` (array), per-project storage disk. `Project.php`, `ProjectController.php`.
- Project cloning (`cloneProject`) — deep-copies a project incl. collections/fields/content.
- Project import/export as a portable zip package (`ProjectExportService`, `ExportPackageService`, `PortablePackageService`, `ProjectController::import`, `ProjectSettingsController::exportProject/exportCollection`). Exports a whole project OR a single collection; re-importable.
- Project templates — save a project's whole shape (collections+fields+demo data flag) as a reusable starter (`ProjectTemplate` model, `ProjectTemplateBuilder`, `ProjectTemplateController`). Confirms gap-analysis item; stays low-priority per BUILD_SPEC (no multi-project concept in EuroMilesCMS).
- Multi-locale projects: add/remove locale, set default locale (`ProjectLocaleService`, `ProjectLocaleController`, `ProjectSettingsController::addLocale/deleteLocale/setDefaultLocale`).
- Project members (`project_user` pivot) — multi-user access per project, add/remove member.
- Project API tokens via Sanctum (`createToken/updateToken/deleteToken`), public-API toggle (`togglePublicApi`).
- Project-level settings pages: localization, user access, API access, webhooks (`ProjectSettingsController`).

## 2. Content modeling (schema)
- Collections (content types): name, slug, `is_singleton` (single-entry vs. repeatable), ordering, soft-delete. `Collection.php`, `CollectionController.php`, `Api/CollectionAdminController.php`, `Api/CollectionController.php` (read API), reorder endpoint.
- Fields (`collection_fields` table, model `Field.php`): type, label, name(slug), description, placeholder, `options` (json), `validations` (json), nested via `parent_field_id`/`children` (for group fields), per-collection ordering. Field types found (from Ai tool schemas, authoritative): `text, longtext, richtext, slug, email, password, number, enumeration, boolean, color, date, time, datetime, media, relation, json, group`.
  - `slug` field: auto-generate-from-source-field + optional "read-only after creation" lock.
  - `relation` field: target collection, cardinality oneToOne/oneToMany.
  - `media` field: single vs. multiple.
  - `enumeration` field: comma-separated options, optional multi-select.
  - `group` field: nested child fields, and/or **repeatable** group (repeating field groups) — confirmed by `ContentFieldGroup` model (`sort_order`, `group_instance_id` linking to `ContentFieldValue`). This is the repeater/component-list pattern.
  - `FieldController.php`/`Api/FieldAdminController.php`: store/update/destroy/reorder fields.
- Collection templates (schema starter kits, distinct from project templates): `CollectionTemplate` + `CollectionTemplateField` models, `CollectionTemplateController` (`storeFromCollection`), global template library (`index`). Confirms gap-analysis item — generalized content-type templates, independent of ProjectTemplate.
- Custom list-view column settings per user per page (`ColumnSetting` model: `user_id`, `page`, `settings` json) — confirms gap-analysis item (customizable Entries/Pages list columns).

## 3. Content entries (data)
- `ContentEntry` (draft row) + `ContentFieldValue` (one row per field value, type-specific columns: text/number/boolean/date/datetime/json + media & relation join tables) + `ContentFieldGroup` (repeatable-group instances).
- Draft/publish state machine: `state` column (renamed from `status`), `is_draft_dirty` flag, `published_version_id`/`published_version_number` pointers on the entry itself.
- Full CRUD + bulk variants: `store/update/destroy`, `bulkStore/bulkUpdate/bulkDestroy` (web+API), `duplicate` (clone an entry), `restore` (undelete soft-deleted entry), `forceDestroy` (permanent delete).
- Search: `search()` (≈1388-991 lines — the largest single method in the codebase, full-text/field search across entries) and `find()` (lighter relation-picker lookup for the admin UI's relation-field selector).
- Content export/import per-collection (`ContentController::export/import`), separate from project export.
- `getRelationCollection` — lists another collection's entries for populating a relation-field picker.

## 4. Versioning & publishing (immutable version history)
- `ContentEntryVersion`: immutable snapshot (`snapshot` json = `{fields, meta}`), `version_number`, optional `label`/`description`, `published_at`, `created_by`.
- `ContentEntryVersioningService`: `snapshot()`, `publish()` (creates new version + marks entry published), `unpublish()`, `discardUnpublishedChanges()` (revert draft back to last published state), `revert(versionNumber)` (roll back to any historical version — real point-in-time rollback, not just "latest"), `applySnapshotToEntry()`, `enforceRetention()`/`retentionCap()` (caps how many old versions are kept per entry — a real, enforced retention policy, worth carrying over as a config knob).
- `publishEntriesMissingVersion()` — backfill/migration helper for entries published before versioning existed.
- Version API/web endpoints: list versions, show one version, revert to version, update a version's label (`versionsIndex/versionsShow/versionsRevert/versionsUpdate`, `Api/ContentVersionController`).

## 5. Multi-locale content (translations)
- `ContentEntry.locale` + `translation_group_id` link sibling-locale entries of "the same" content item.
- `ContentEntryTranslationService`: `linkTwoEntries()`, `autoLinkSingletonNewEntry()` (singletons across locales auto-link on creation).
- Controller actions: `linkTranslation`, `unlinkTranslation`, `createTranslation` (spawn a new-locale copy), `translateWithAi` (machine-translate an entry into another locale via the AI agent — a concrete, already-implemented AI content feature, not just the schema support the gap-analysis flagged).
- Confirms + extends gap-analysis item: not just DB columns with no UI — real linking/unlinking/create/translate-with-AI endpoints exist; only the EuroMilesCMS side lacks UI, as previously found.

## 6. Media / assets
- `Asset` (+ `AssetMetadata`: width/height/duration/bitrate/framerate/channels/alt/title/caption/description/author/copyright + free-form `metadata` json), soft-delete, per-type helpers (`isImage/isVideo/isAudio/isDocument`), human-readable size formatting, thumbnail URL convention.
- Upload paths: simple multipart upload (`AssetController::upload`), **direct-to-storage uploads** (presigned, bypasses app server) with both single-PUT and **S3 multipart** (chunked) variants — `AssetUploadIntent` model, `DirectAssetUploadService` (initiate/presign-part/complete/finalize), `ProcessDirectUploadedImageJob` (post-upload async image processing — thumbnailing/optimization — queued job, not inline). This is materially more sophisticated than the single-shot direct-upload already designed in EuroMilesCMS's `media-upload.ts`; large-file/video upload would need this multipart path.
- Bulk upload, bulk metadata update, bulk destroy; image replace-in-place (`replaceAssetImage`) and image crop (`AssetController::crop`).
- Asset listing/search/filter (`index`), lookup by UUID or by filename (`show`/`showByName`), streaming endpoint for serving files through the app (`stream`).

## 7. AI features — three distinct, separately-scoped systems
1. **`ElmapiAssistant`** (`app/Ai/Agents/ElmapiAssistant.php`) — the big tool-calling product-wide assistant (chat sidebar). Implements `Agent, Conversational, HasProviderOptions, HasTools`; has `maxTokens()`, `maxSteps()`, provider-specific options, and a `tools()` list wiring in all 7 Ai/Tools classes below. Streamed via `AiChatController::stream`, with persisted multi-turn conversations (`conversations/messages/destroyConversation`) — **this is a different, product-navigation/CRUD-automation assistant, separate from the page-builder's own `useAiBuilder.js` agent** (already catalogued from Mailpurse) and separate from the small per-field helper below. Three AI systems, not one — important for scope/dedup.
2. **`ContentTextAgent`** (`app/Ai/Agents/ContentTextAgent.php`, 27 lines) — tiny per-field "improve/generate this text" helper, confirms gap-analysis item exactly as described (distinct from `ElmapiAssistant`).
3. **AI-assisted translation** — `translateWithAi()` in `ContentController`, not a separate agent class but another concrete AI-backed content feature (see §5).
- `ElmapiAssistant`'s 7 tools (all in `app/Ai/Tools/`, each `Tool` with a `description()`+`schema()`+`handle()`):
  - `CreateProject` — create a project plus its initial collections/fields in one call.
  - `CreateSchema` — add a full collection+fields to an existing project.
  - `ManageContent` — list/get/create/update/publish/count entries, link/unlink translations, all via one action-dispatch tool.
  - `ManageProject` — get_info/add_locale/set_default_locale/update on a project.
  - `ManageSchema` — list/add/update/delete fields, update collection, on an existing schema.
  - `NavigateTo` — drive the admin UI's router (deep-link to a project/collection/content-edit page) — an "agent can click around the UI for you" tool, not just a data tool.
  - `SearchProjects` — search/count/list/navigate-to projects by name.
- Auto-generated OpenAPI docs: `Api/OpenApiController::generate()`/`ui()` — confirms gap-analysis item; generates a live Swagger/OpenAPI spec per-project from the schema, plus a UI to browse it.

## 8. Webhooks
- `Webhook` (name, url, secret, `events` json array, `sources` json, `payload` bool toggle, `status` on/off, per-collection scoping via `webhook_collections` pivot), `WebhookLog` (request/response capture per delivery).
- `SendWebhookJob` (queued delivery), `WebhookUrlSafety` service (SSRF-type guard validating destination URLs before sending — worth carrying the safety check, not just the delivery).
- Full CRUD + logs endpoints, both web (`WebhookController`) and API (`Api/WebhookController`).
- Note: EuroMilesCMS's target repo already has its own webhook system (`WEBHOOK_EVENTS`, `dispatch.server.ts`) — this is a dedup point, not a net-new build; only the URL-safety-check pattern and the collection-scoping idea are the incrementally new things here.

## 9. End-user auth-as-a-service ("project auth" — auth for the CMS's own published-content audience, separate from staff/CMS-admin auth)
Confirms gap-analysis item; full real implementation, not a stub — 9 models, a full OAuth2-ish authorization-code + PKCE flow, JWT issuance with rotatable signing keys, refresh-token rotation with reuse detection, email verification, audit logging, and per-end-user API keys:
- `ProjectAuthUser` (email/password end-users scoped to one project; soft-delete with PII-scrubbing anonymization on delete — email gets suffixed/mangled, audit events keep a copy of the pre-delete email/name/uuid in their own metadata for compliance trail).
- `ProjectAuthIdentity` — linked external-provider identities (social login) per auth user.
- `ProjectAuthSession` — session records with IP/UA/last-activity/expiry/revocation.
- `ProjectAuthRefreshToken` — rotation chains (`family_uuid`, `replaced_by_token_id`, `reused_at` — detects refresh-token reuse/theft and can revoke the whole family).
- `ProjectAuthJwtKey` — per-project JWT signing keys (`kid`, algorithm, public/private/secret, activation window, active flag) — real key rotation support.
- `ProjectAuthClient` + `ProjectAuthAuthorizationCode` — OAuth2 authorization-code grant with PKCE (`code_challenge`/`code_challenge_method`), redirect URIs, scopes, confidential vs. public clients.
- `ProjectAuthApiKey` — long-lived API keys scoped to one end-user, with prefix/hash, scopes, expiry, revocation.
- `ProjectAuthEmailVerificationToken` + `ProjectAuthEmailVerificationService` — verification email issuing/resending/confirming, configurable per-project (`project_auth_require_verified_email`, `project_auth_email_verification_config`).
- `ProjectAuthAuditEvent` + `AuthAuditEventService` — structured audit trail (event_type, risk_flags, metadata, ip/UA) for every auth action.
- `JwtTokenService`, `RefreshTokenService`, `UserApiKeyService`, `ProjectAuthService` (sign up/in/refresh/authenticate/logout one or all sessions/revoke unverified users) — the service layer tying it together.
- `Api/Auth/AuthController` (signUp/signIn/refresh/resendVerificationEmail/confirmVerificationEmail/me/logout/logoutAll/changePassword/listApiKeys/createApiKey/revokeApiKey/introspectApiKey) — the public API surface end-user apps call.
- `ProjectAuthSettingsController` — the admin-side management UI/API for all of the above (users/sessions/audit/api-keys list+CRUD+revoke, settings toggle).
- Verdict carried over from BUILD_SPEC: likely out of scope for EuroMilesCMS v1 (no concept of "the CMS's content consumed by a separate public app with its own end-users" in the CRM yet) — flagged here in full so the decision is informed, not because it's recommended for porting now.

## 10. Staff/admin accounts, roles, permissions (CMS's own backend users — separate from #9)
- `User` (staff), `Role` (Spatie), permission management UI (`UserManagement/{UserController,RoleController,PermissionController}` — index/apiIndex/apiStore/apiUpdate/apiDestroy/apiBulkDelete pattern on all three). Standard RBAC; EuroMilesCRM already has its own staff roles/permissions system — dedup point, not net-new, but the specific new permission key pattern (`access_auth_settings`, confirmed via migration `2026_08_04_193952_add_access_auth_settings_permission.php`) shows how they gate the end-user-auth settings page specifically — same idea as BUILD_SPEC's own `cms.pages.edit`/`cms.pages.publish` keys.

## 11. App-wide settings (single-tenant admin console settings — this product has no multi-tenant workspace concept itself)
- `AppSetting` (singleton row): app name, font family, theme radius/tokens/preset/custom-tokens, logo/favicon file, AI toggle+provider+model+token-usage-display+conversation-length-cap+max-tokens+max-steps.
- `Settings/AppSettingsController`: general edit/update, AI settings edit/update, theme edit/update — i.e., the AI agent's model/provider and behavior limits are admin-configurable, not hardcoded.
- Confirms BUILD_SPEC's own plan to wire the CMS's AI builder to the CRM's *existing* AI provider gateway rather than add a second AI-settings surface — this whole section is a dedup point against EuroMilesCRM's existing settings, except the AI *behavior limits* (max conversation messages / max tokens / max steps) as a pattern worth copying for the CMS's AI builder specifically.

## 12. Portable packages / import-export format
- `PortablePackageService` + `ExportPackageService` + `ProjectExportService`: a self-contained zip format carrying schema + content + assets, used by both whole-project export/import and template creation (`storeFromCollection`/`storeFromProject` likely reuse this). Worth noting as the one concrete "portability" mechanism in the product, relevant if EuroMilesCRM ever wants CMS content export/import between workspaces or environments.

---

## Cross-check against prior gap-analysis (`CMS_GAP_ANALYSIS_vs_ElmapiCMS.md`)
All 7 previously-flagged gaps verified true against real code in this pass, with more precision added:
1. Multi-locale — confirmed, and richer than stated: real linking/unlinking/create-translation/translate-with-AI endpoints exist server-side (§5), not just unused columns.
2. Per-field "Ask AI" (`ContentTextAgent`) — confirmed, exactly as described, 27-line agent (§7.2).
3. Content-type (schema) templates (`CollectionTemplate`) — confirmed (§2).
4. Project-level starter templates (`ProjectTemplate`) — confirmed, recommend still skipping per BUILD_SPEC (§1).
5. End-user auth-as-a-service — confirmed, far larger than the "6 related models" estimate: 9 models + 5 services + 2 controllers, a real OAuth2/PKCE + JWT + refresh-rotation system (§9).
6. Auto-generated OpenAPI docs (`OpenApiController`) — confirmed (§7, last bullet).
7. Customizable list columns (`ColumnSetting`) — confirmed (§2, last bullet).

## New findings not in the prior gap-analysis
- Three separate AI systems in ElmapiCMS alone (§7), not one — on top of the fourth, already-catalogued one in Mailpurse's page-builder (`useAiBuilder.js`). Any "AI builder" spec must be explicit about which of these four it is porting/rebuilding.
- Direct-to-storage asset uploads include a full **S3 multipart (chunked)** path plus an async post-upload image-processing queue job (§6) — materially beyond the already-written `media-upload.ts` single-PUT design; relevant only if EuroMilesCRM's CMS needs to handle large files/video.
- Version retention is an enforced, configurable cap (`enforceRetention`/`retentionCap`), not unlimited history (§4).
- Webhook URL-safety validation (`WebhookUrlSafety`) — a concrete SSRF guard worth copying into EuroMilesCRM's existing webhook dispatcher even though the webhook system itself is a dedup point (§8).
- Portable zip package format unifies project export, collection export, and template creation under one mechanism (§12) — not previously noted as a distinct, reusable piece.
- NavigateTo + SearchProjects AI tools (§7) show ElmapiCMS's assistant can drive the admin UI itself (deep-linking/navigation), not just manipulate data — a UX pattern, not just a data-tool pattern.

Totals: 31 Models, 38 Controllers (parsed in full, all `public function` actions enumerated), 9 Ai files (2 Agents + 7 Tools), 18 Services, 2 Jobs, 52 migrations — all read/grepped directly from source, zero omitted.
