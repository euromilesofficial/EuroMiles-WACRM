# CI: making the RLS matrix actually run

Status: **partly done in this repo, partly needs repository settings you own.**

## What I found first (it changes the task)

The workflow has carried this step since it was written:

```yaml
- name: Run live Supabase RLS matrix (gated on secrets)
  if: ${{ env.RLS_TEST_HARNESS_SECRET != '' && env.VITE_SUPABASE_URL != '' }}
  run: npm run test:rls
```

`npm run test:rls` runs `vitest run --config vitest.rls.config.ts`, and that config
includes `tests/rls/**/*.test.ts`.

**`tests/rls/` does not exist in this repository.** Not on `main`, not on
`workflow-builder-ui`, and `git log --all --diff-filter=D -- tests/rls` finds no
deletion — the directory was never committed. Two consequences:

1. Provisioning the three secrets would not turn a security gate green. Vitest
   exits non-zero when a configured include pattern matches nothing, so the job
   would fail on *"No test files found"* the first time it ran.
2. Everything the CI comment implies is covered ("live Supabase cross-tenant RLS
   matrix") has, to date, been covered by nothing in CI.

The harness *routes* do exist (`src/routes/api/public/rls-test-harness/*`), so the
intent was real; the tests were never written, or lived outside the repo.

## What runs now, with no secrets at all

`tests/integration/rls-cross-tenant-matrix.postgres.test.ts` — 17 assertions over
real Postgres: RLS enabled on every tenant table, member-of-A reads only A,
member-of-B reads only B, a user in no workspace reads nothing, cross-tenant
INSERT is refused (`WITH CHECK`), cross-tenant UPDATE and DELETE affect zero rows
and leave the row intact, an unauthenticated request reads nothing, and — the
check that stops a policy from being silently over-tight — a member can still
write inside their own workspace.

It uses the production-shaped fixture (`tests/integration/support/crm-real-schema.sql`)
with a non-superuser `app_user` role and `request.jwt.claim.sub` set the way
PostgREST sets it, so RLS is genuinely enforced rather than assumed.

Run it locally:

```bash
E2E_PG_URL=postgres://postgres@127.0.0.1:5432/postgres npx vitest run tests/integration/rls-cross-tenant-matrix.postgres.test.ts
```

What it cannot prove: the *Supabase* layer — PostgREST's role switching, GoTrue
tokens, storage policies, realtime. That still needs a project, which is why the
secret-gated job should stay — after the tests it points at exist.

## 1. Secrets to provision (your call — repository settings)

| Secret | What it is | Where it comes from |
|---|---|---|
| `VITE_SUPABASE_URL` | URL of a **dedicated staging** Supabase project. Never production. | Supabase dashboard → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key for that staging project. The harness needs it to create and tear down two throwaway tenants. | Same page. Treat as a master credential: staging only. |
| `RLS_TEST_HARNESS_SECRET` | A random string shared between the test runner and `/api/public/rls-test-harness/*`, so the harness endpoints refuse to run without it. | `openssl rand -hex 32` |

```bash
gh secret set VITE_SUPABASE_URL            --body "https://<staging-ref>.supabase.co"
gh secret set SUPABASE_SERVICE_ROLE_KEY    --body "<staging service role key>"
gh secret set RLS_TEST_HARNESS_SECRET       --body "$(openssl rand -hex 32)"
```

Do not point these at production: the harness creates and deletes workspaces.

## 2. A job that closes today's gap without any secret

Add this as a third job in `.github/workflows/ci.yml`. It starts a Postgres 16
service container, applies the production-shaped fixtures, and runs every
`.postgres.test.ts` suite — including the new cross-tenant matrix and the two
suites added this week.

```yaml
  postgres-integration:
    name: Postgres integration suites (real DB, no secrets)
    runs-on: ubuntu-latest
    timeout-minutes: 20
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_USER: postgres
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: postgres
        ports: ["5432:5432"]
        options: >-
          --health-cmd "pg_isready -U postgres"
          --health-interval 5s
          --health-timeout 5s
          --health-retries 20
    env:
      E2E_PG_URL: postgres://postgres:postgres@localhost:5432/postgres
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: "npm"

      - name: Install dependencies
        run: npm ci

      # Each suite creates and drops its own database, so they can run in one
      # process; a suite without E2E_PG_URL skips rather than fails, which is why
      # the env var is set at job level rather than per step.
      - name: Run the Postgres-backed suites
        run: npx vitest run tests/integration
```

Why a job-level job rather than extending the existing one: the `quality-and-security`
job runs the offline suite first, and the offline suite must stay green on a
machine with no database. Keeping them separate keeps that property visible.

Copy the block into `ci.yml` yourself, or grant a token `workflows: write` — this
agent will not silently widen a scope you own.

## 3. When the Supabase tests are written

`npm run test:rls` stays as-is. The next honest step is the actual cross-org
matrix against the harness routes (`setup.ts`, `tables.ts`, `members.ts`,
`teardown.ts` already exist), and then the secret-gated step turns from a
placeholder into a gate. Until then, leave its condition alone: a job that runs
nothing is cheaper than a job that fails for the wrong reason.
