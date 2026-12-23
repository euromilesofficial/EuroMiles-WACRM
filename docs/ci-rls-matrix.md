# The RLS matrix: what runs, where, and what it still does not cover

Status: **built and running.** 15 tests through a real PostgREST in front of a
Postgres carrying this repository's own 400 migrations. No secrets required.

```bash
RLS_PG_URL=postgres://postgres@127.0.0.1:5432/postgres bash scripts/rls-stack/run.sh
```

That single command recreates the database, applies every migration, downloads
PostgREST (cached in `.rls-stack/`), starts it, and runs `tests/rls/**.test.ts`.

## Why this exists (the earlier finding)

`vitest.rls.config.ts` pointed at `tests/rls/**` and that directory had never been
committed. The CI step was gated on three secrets, so provisioning them would have
turned a placeholder into a job that fails on *"No test files found"*. Both halves
are fixed: the suite exists, and CI runs it without needing a Supabase project.

## What is real

| Layer | Status |
|---|---|
| Policies | Every one comes from `supabase/migrations/*.sql`. No hand-written fixture. |
| Schema | 400/400 migration files applied; 4,876 statements. 41 statements need extensions a bare PostgreSQL cannot provide (`pgvector`, `supabase_vault`, `pg_cron`, `pg_net`) and 8 more are known cascades from them — all listed in `.rls-stack/migrations.json`, and CI fails if a *non-environmental* statement is skipped. |
| Enforcement | PostgREST 16.6, the same server Supabase ships. `authenticator` → `SET ROLE anon`/`authenticated`/`service_role`. |
| Tokens | HS256 JWTs signed with the project secret, verified by PostgREST — the exact thing GoTrue issues and PostgREST checks. |
| Roles | `anon`, `authenticated`, `service_role` (BYPASSRLS), `authenticator`, as Supabase creates them. |
| Supabase-only tables | `auth.users`, `auth.identities`, `storage.buckets/objects`, `vault.secrets`, `realtime.messages` are provided by `scripts/rls-stack/prelude.sql` — the parts of a project that live outside the repo. |

## What the 15 tests assert

- Anonymous callers read nothing from `contacts`, `workspaces`, `automations`,
  `workflow_queue`, `messages`.
- A member reads their own tenant's rows and only those; asking for another
  tenant's row by id returns an empty set rather than an error.
- A user outside a tenant sees none of its rows. (It **cannot** be asserted that
  they see nothing at all: `on_auth_user_created` provisions a workspace for every
  new user, which the real stack surfaced.)
- Cross-tenant `INSERT` is refused by the database with `42501`, not by
  application code.
- Cross-tenant `UPDATE`/`DELETE` affect zero rows and leave the row intact.
- An `agent` cannot promote themselves to `owner`.
- A member can still write in their own tenant, so the policies are not
  accidentally over-tight.
- Expired token → 401; token signed with the wrong secret → 401; a token claiming
  `role: anon` gets the anon policies, not the authenticated ones.
- `is_workspace_member` is not callable by `anon` and answers honestly for a
  member (true for their own workspace, false for another).
- The `auth` schema is not exposed through the API (`/users` → 404).
- `service_role` sees both tenants — the bypass the server-side code depends on,
  and the reason RLS is not a substitute for keeping that key server-side.

## Running the same suite against a real Supabase project

The suite reads three environment variables and skips itself when they are absent,
so nothing is hard-wired to the local stack:

| Variable | Value for a hosted project |
|---|---|
| `RLS_POSTGREST_URL` | `https://<ref>.supabase.co/rest/v1` |
| `RLS_JWT_SECRET` | Project Settings → API → JWT secret |
| `RLS_SEED_PG_URL` | The project's direct/session-pooler connection string (used only to seed fixtures and to insert `auth.users` rows) |

Point these at a **dedicated staging project**: the fixtures create and delete
workspaces and users. Do not point them at production.

## What this still does not cover

- **GoTrue itself.** Token *issuance* (sign-up, refresh, revocation) is not run;
  the tests mint tokens with the same secret and claim shape. A GoTrue bug that
  issued over-privileged tokens would not be caught here.
- **Storage.** `storage.objects` policies are created by the migrations but the
  storage API is a separate service; signed URLs, bucket-level access and
  `storage.foldername`-based policies are untested.
- **Realtime.** `realtime.messages` authorization and Postgres-changes respect RLS
  through the same policies, but the Elixir service is not run.
- **Edge functions / PostgREST RPC side effects** beyond `is_workspace_member`.

Each of those needs either a hosted project (the table above) or the relevant
service running; they are listed here so "green" is read for what it is.
