<!-- Extracted from the documentation portal: index.html#doc-backend-audit -->

# Backend Audit — EuroMilesCRM (Lovable Cloud / Postgres)

Date: 2026-07-27 Scope: schema (288 public tables), indexes, RLS, functions/triggers, extensions, edge functions, realtime, migrations, runtime hot paths.

## Database health snapshot

| Metric | Value | Note |
| --- | --- | --- |
| DB / PgBouncer | up | healthy |
| Restarts (since boot) | 0 | healthy |
| Memory | 66% | comfortable |
| Data disk | 20% (115.7 MB) | comfortable |
| Connections | 10 / 60 | plenty of headroom |
| Pool clients | 1 / 200 | fine |
| WAL size | 96 MB | fine |
| **Rolled-back transactions since boot** | **164,082** | ⚠️ **high** |

The rolled-back count is the standout. It's cumulative, not a rate — but at that magnitude it indicates a hot path that constantly hits a conflict or a denied-by-RLS insert (webhook idempotency retries, outbox claim races, or client writes stopped by RLS `WITH CHECK`). Worth tracing once the priority- 1 items below are in.

## Findings by priority

### P1 — Real security weakness (fix)

**`plugin_downloads` INSERT is unauthenticated-in-effect.** Policy `Anyone signed in logs downloads` is `FOR INSERT TO authenticated WITH CHECK (true)`. Any signed-in user can log a download for any `user_id`, `plugin_id`, or spoof download counts (which feed `recompute_plugin_installs` / `recompute_plugin_rating`). Scope to `user_id = auth.uid()`.

### P1 — Function search_path mutable (fix)

Five plpgsql helpers do not pin `search_path`, which lets a malicious same-schema object shadow calls to `now()`, `pg_catalog.*`, etc. All are trigger functions and safe to lock down:

- `public.touch_updated_at()`
- `public.ai_settings_touch()`
- `public.kb_articles_tsv_update()`
- `public.set_updated_at()`
- `public.enforce_single_default_ai_provider()`

### P2 — SECURITY DEFINER functions callable by `anon` (fix)

The Data API exposes every `EXECUTE`-to-`anon` function as a public POST endpoint. Most of the ~40 `SECURITY DEFINER` functions in `public` are legitimately anon-callable (RLS helpers such as `has_role`, `has_permission`, `is_workspace_member`, `is_org_member`, `is_inbox_member`, `is_super_admin` — RLS policies depend on them). The following should NOT be reachable without a session — they are cron/worker/internal helpers:

```
_wa_cron_post(text, jsonb)
      run_retention_policies()
      outbox_claim_batch(text, int)
      export_jobs_claim_batch(text, int)
      dispatch_notification_push()
      seed_default_ai_provider()
      cleanup_rate_limit_buckets()
      cleanup_whatsapp_qr_sessions()
      claim_expired_media(int)
      recompute_plugin_installs()
      recompute_plugin_rating()
      increment_webhook_failure(uuid)
      enforce_rate_limit(text, int, int, uuid)
      mark_media_accessed(uuid, text)
      log_security_event(uuid, text, text, text, text, jsonb)
      next_document_number(uuid, text)
      assign_ticket_number()
```

Revoke `EXECUTE` from `PUBLIC` and `anon`; keep `service_role` (and `authenticated` for any the app truly needs). pg_cron / edge functions run as `service_role`, so cron jobs keep working.

### P2 — Overly-permissive write policy (noise, not a leak)

`rate_limit_buckets.service manages rate limits` is `ALL USING(true) WITH CHECK(true)` **`TO service_role`**. `service_role` already bypasses RLS, so this policy grants nothing extra. Not a security issue; the linter flags the `true` predicate shape. Optional cleanup: drop the policy and rely on the role-based bypass.

### P2 — Client hot paths pulling entire tables (client bug)

Top-2 offenders in `pg_stat_statements`:

```
1843 calls  SELECT organizations.* FROM organizations ORDER BY created_at ASC LIMIT ? OFFSET ?
      2043 calls  SELECT workspaces.*    FROM workspaces    ORDER BY created_at ASC LIMIT ? OFFSET ?
```

These are unfiltered `.from('workspaces').select('*').order('created_at')` calls from the client — no `workspace_id` / member filter, no column projection. Response times are fine today (~4ms) because both tables are tiny, but this is O(N) per request and will degrade as tenants grow. **Action:** in the client hooks that load workspaces/organizations, filter to the current user's memberships and project only needed columns.

### P3 — Missing indexes on foreign keys

`pg_constraint` shows **150+ FK columns with no supporting index** across almost every domain (billing_*, booking_*, chatbot_*, commerce_*, campaign_*, bi_*, ticket_*, wa_*, plugin_*, workflow_*, message_*, etc). Impact today is low because rows/table are small; impact grows with tenant data. Batch-add `btree` indexes on the highest-write / cascading-delete FKs first (a few examples):

```
addresses(workspace_id)
      attachments(workspace_id), attachments(attached_by)
      campaign_dispatch_queue(workspace_id, recipient_id, contact_id, variant_id)
      campaigns(created_by, contact_list_id, segment_id, template_id)
      commerce_cart_items(cart_id, product_id)
      commerce_order_items(product_id)
      commerce_orders(cart_id, conversation_id)
      communications(organization_id, performed_by)
      companies(created_by, organization_id)
      booking_appointments(event_type_id, reschedule_of)
      booking_reminders(appointment_id, rule_id, template_id)
```

Full list is in the queued migration below (behind approval so the DBA can prune).

### P3 — Extensions installed in `public`

`pg_trgm`, `pg_net`, `vector`, `btree_gist` all live in `public`. Standard Supabase warning. Moving them requires re-typing every dependent column (`vector`, `tsvector`) and is disruptive. **Recommendation: accept.**

### P4 — RLS enabled without policies (deny-all, intentional)

5 tables: `messenger_oauth_states`, `webhook_endpoint_secrets`, `instagram_oauth_states`, `oauth_refresh_tokens`, `oauth_authorization_codes`. All are internal / OAuth secrets touched only by `service_role` in edge functions. Deny-all-to-users is correct. **No action.**

### P4 — RLS coverage

Every user-facing table has RLS enabled (spot-checked against `pg_class`). No table returned in a "RLS disabled with public grants" query. Good baseline.

## Storage / Realtime / Edge Functions / Migrations

- **Storage / Realtime / auth schemas**: not touched (managed by Supabase, per agent rules). No changes required.
- **Edge Functions**: existing set continues to deploy; policy for this stack is "maintain only, no new". `provider_logs` / `ai_audit_logs` show ingest, suggesting logs are wired. Nothing to fix from the schema side.
- **Migrations**: no broken/half-applied migrations detected — schema is internally consistent (all FKs resolve, no orphaned RLS policies referencing missing columns).

## Recommended migration (needs your approval)

Below is the safe, minimal migration that addresses P1 + P2:

```sql
-- 1) Tighten plugin_downloads INSERT
      DROP POLICY IF EXISTS "Anyone signed in logs downloads" ON public.plugin_downloads;
      CREATE POLICY "Users log their own downloads"
        ON public.plugin_downloads FOR INSERT TO authenticated
        WITH CHECK (user_id = auth.uid());

      -- 2) Pin search_path on user trigger functions
      ALTER FUNCTION public.touch_updated_at()              SET search_path = public;
      ALTER FUNCTION public.ai_settings_touch()             SET search_path = public;
      ALTER FUNCTION public.kb_articles_tsv_update()        SET search_path = public;
      ALTER FUNCTION public.set_updated_at()                SET search_path = public;
      ALTER FUNCTION public.enforce_single_default_ai_provider() SET search_path = public;

      -- 3) Lock cron/worker SECURITY DEFINER helpers to service_role
      REVOKE EXECUTE ON FUNCTION public._wa_cron_post(text, jsonb)              FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.run_retention_policies()                FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.outbox_claim_batch(text, integer)       FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.export_jobs_claim_batch(text, integer)  FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.dispatch_notification_push()            FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.seed_default_ai_provider()              FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.cleanup_rate_limit_buckets()            FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.cleanup_whatsapp_qr_sessions()          FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.claim_expired_media(integer)            FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.recompute_plugin_installs()             FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.recompute_plugin_rating()               FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.increment_webhook_failure(uuid)         FROM PUBLIC, anon, authenticated;
      REVOKE EXECUTE ON FUNCTION public.enforce_rate_limit(text, integer, integer, uuid) FROM PUBLIC, anon, authenticated;
      -- (Kept anon-executable: has_role, has_permission, is_workspace_member,
      --  is_org_member, is_inbox_member, is_super_admin — required by RLS.)
```

An index migration (P3) is deferred until you say which subsystem to target first (billing? chatbot? commerce?) — 150+ indexes at once is more churn than this DB needs today.

## What I did NOT change

- Did not apply any migration — production DB is unchanged.
- Did not touch `auth`, `storage`, `realtime`, `supabase_functions`, `vault` schemas (managed by Supabase).
- Did not modify extensions or their placement in `public`.
- Did not alter client hooks (the workspaces/organizations select-all is a frontend concern; happy to fix on request).
