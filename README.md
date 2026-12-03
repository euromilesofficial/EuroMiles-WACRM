# EuroMilesCRM

**EuroMilesCRM** (`euromiles-crm` v7.3.4) is a multi-tenant omnichannel CRM, WhatsApp Business & Meta Inbox, AI Automation, Commerce, Booking, and Helpdesk platform built with **TanStack Start**, **React 18**, **Vite 8**, **Nitro**, **Tailwind CSS**, and **Supabase** (PostgreSQL + Row-Level Security + Auth + Storage + Realtime).

---

## Architecture & Tech Stack

- **Web & SSR Runtime**: [TanStack Start](https://tanstack.com/start) (`@tanstack/react-start` + `@tanstack/react-router`) with **Vite 8** and **Nitro** (`cloudflare-module` worker output by default, or `node-server` for Docker / self-hosted Node deployments).
- **UI & Design System**: React 18, TypeScript, Tailwind CSS, Radix UI primitives, Lucide icons, TanStack Query, and tenant-scoped CSS accent variables.
- **Database & Auth**: Supabase PostgreSQL with strict tenant-scoped Row-Level Security (`workspace_id` isolation via security-definer helpers `is_workspace_member` / `has_workspace_role`), Supabase Auth, Storage, Vault, and `pg_cron` scheduled hooks.
- **Validation & Security**: Zod v4 request/function input validation, HMAC-SHA256 webhook verification, encrypted provider credentials at rest, demo-mode server write guards, and automated static security gates.
- **Companion Services**:
  - [`qr-worker/`](./qr-worker/README.md) — Optional Baileys-based WhatsApp QR session worker (`Dockerfile` included).
  - [`mobile/`](./mobile/README.md) — Companion Expo / React Native mobile client (`euromiles-crm-mobile`).
  - [`docs/`](./docs/index.html) — Static HTML documentation portal served at `/docs`.

---

## Prerequisites

- **Node.js**: `>=22` (verified on Node `22.x`)
- **Package Manager**: `npm` (`package-lock.json` is the canonical lockfile at the repository root)
- **Supabase Project**: Local Supabase CLI stack or a hosted Supabase project (PostgreSQL 15+, Auth, Realtime, Storage, and `pg_cron` + `pg_net` for scheduled jobs)

---

## Quick Start (Local Development)

1. **Install dependencies**:
   ```bash
   npm ci
   ```

2. **Configure environment variables**:
   Copy [`.env.example`](./.env.example) to `.env` (or `.env.development`) and populate your Supabase URL and keys:
   ```bash
   cp .env.example .env
   ```
   Required minimum variables for local startup:
   - `VITE_SUPABASE_URL` & `SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` & `SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only `sb_secret_...` or `service_role` JWT; never exposed to the client)
   - `SESSION_SECRET` & `WEBHOOK_SECRET` (`openssl rand -hex 32`)
   - `SETUP_BOOTSTRAP_TOKEN` (random 16+ char secret used once on `/setup` or `/install` to bootstrap the initial Super Admin)

3. **Apply database migrations**:
   All SQL migrations live in [`supabase/migrations/`](./supabase/migrations/README.md). Push them to your target database:
   ```bash
   npm run db:push:dry   # preview pending migrations
   npm run db:push       # apply migrations
   ```

4. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` (and `http://localhost:5173/docs` for the documentation portal).

---

## Environment Modes (`production` vs `demo`)

Runtime mode is controlled by `APP_MODE` (server) and `VITE_APP_MODE` (client bundle), defaulting to **`production`**:

- `APP_MODE=production` / `VITE_APP_MODE=production`: Full production behavior. Dev/probe routes (`/dev/*`, `*-probe`) are excluded from production builds.
- `APP_MODE=demo` / `VITE_APP_MODE=demo`: Read-only showcase mode. Server-side write guards (`assertNotDemoMode` and the `supabaseAdmin` proxy in `src/lib/demo/mode.server.ts`) block mutating operations, admin user changes, and destructive RPCs while permitting read navigation and demo login.

---

## Scripts Reference

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite + TanStack Start development server |
| `npm run build` | Run design/branding prebuild checks, build client + SSR + Nitro (`cloudflare-module` by default), and copy `/docs` into `.output/public/docs` |
| `NITRO_PRESET=node-server npm run build` | Build standalone Node.js server into `.output/server/index.mjs` |
| `npm run lint` | Run ESLint across the repository |
| `npm run typecheck` | Run TypeScript native typechecker (`tsgo --noEmit -p tsconfig.json`) |
| `npm test` | Run offline Vitest unit & policy regression suites (`tests/unit`) |
| `npm run security:scan` | Run static RLS / server-import / secret / service-role security scanner |
| `npm run security:policies` | Verify resolved security policy assertions (`security/policy-assertions.json`) |
| `npm run audit:branding` | Verify zero retired brand identifiers or leaked tokens in outbound source |
| `npm run db:push` | Apply SQL migrations in `supabase/migrations/` |
| `npm run deploy:cloudflare` | Copy static docs and deploy `.output` to Cloudflare Workers |

---

## Deployment

### 1. Docker / Self-Hosted Node.js (`node-server`)

The root [`Dockerfile`](./Dockerfile) and [`docker-compose.yml`](./docker-compose.yml) (plus [`docker-compose.staging.yml`](./docker-compose.staging.yml), [`docker-compose.dev.yml`](./docker-compose.dev.yml), and [`deploy/nginx/nginx.conf`](./deploy/nginx/nginx.conf)) build EuroMilesCRM with `NITRO_PRESET=node-server` and run `.output/server/index.mjs` on port `3000`:

```bash
docker compose up -d --build
```

Health check endpoint: `GET /api/public/health` (`200 OK`).

### 2. Cloudflare Workers (`cloudflare-module`)

The default `npm run build` targets Cloudflare Workers via Nitro (`wrangler.toml` / `.output/server/wrangler.json` with worker name `euromiles-crm`):

```bash
npm run build
npm run deploy:cloudflare
```

### 3. Netlify

[`netlify.toml`](./netlify.toml) is preconfigured for Node 22 with `APP_MODE="production"` and `VITE_APP_MODE="production"`. Configure server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, OAuth & webhook secrets) in your Netlify site environment settings.

### 4. Scheduled Jobs (`pg_cron` + Supabase Vault)

Database-scheduled background jobs (`public._wa_cron_post`) invoke `/api/public/hooks/*` using internal secrets stored in Supabase Vault (kept on their legacy Vault keys for backwards compatibility with existing `pg_cron` functions and Release Readiness checks):

```sql
select vault.create_secret('https://crm.yourdomain.com', 'wacrm_cron_base_url');
select vault.create_secret('<INTERNAL_CRON_TOKEN>',      'wacrm_cron_token');
```

Ensure `INTERNAL_CRON_TOKEN` in your server environment matches `wacrm_cron_token` in Vault.

---

## Project Layout

- [`src/routes/`](./src/routes/README.md) — File-based TanStack Start UI routes and `/api/*` server endpoints
- `src/lib/` — Server functions (`*.functions.ts`), server-only modules (`*.server.ts`), branding (`src/lib/branding/brand.ts`), billing, messaging, AI, workflows, and security helpers
- `src/components/` & [`src/shared/`](./src/shared/components/README.md) — Application UI components, inbox, automations builder, and shared design primitives
- [`supabase/migrations/`](./supabase/migrations/README.md) — Timestamped PostgreSQL schema & RLS migrations
- [`tests/`](./tests/setup.ts) — Offline Vitest unit tests (`tests/unit/*.test.ts`)
- [`security/`](./security/policy-assertions.json) — Security scanner baseline and policy assertions
- [`docs/`](./docs/index.html) — Static HTML documentation site served at `/docs`
- [`qr-worker/`](./qr-worker/README.md) — Optional WhatsApp Web QR session microservice
- [`mobile/`](./mobile/README.md) — Expo / React Native mobile companion app

---

## License

Proprietary / Commercial — Copyright (c) EuroMiles. See [`LICENSE`](./LICENSE) for details.
