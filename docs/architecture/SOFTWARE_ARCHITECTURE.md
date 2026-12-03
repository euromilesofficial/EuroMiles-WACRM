<!-- Extracted from the documentation portal: ../index.html#doc-architecture-software-architecture -->

# EuroMilesCRM — Software Architecture

Enterprise, multi-tenant, edge-first SaaS. Layered architecture with strict boundaries: each layer talks only to the one directly beneath it (or to explicit cross-cutting layers: logging, monitoring, errors). No layer reaches "up".

```
┌─────────────────────────────────────────────────────────────────┐
      │                    PRESENTATION (React 19)                       │
      │   Routes · Layouts · Feature Components · Design System          │
      └───────────────▲───────────────────────────────▲─────────────────┘
                      │ hooks / query                 │ realtime channels
      ┌───────────────┴────────────┐   ┌──────────────┴─────────────────┐
      │   STATE MANAGEMENT         │   │       REALTIME LAYER            │
      │  TanStack Query (server)   │   │  Postgres CDC · presence · WS   │
      │  Zustand (client/UI)       │   │                                 │
      └───────────────▲────────────┘   └──────────────▲─────────────────┘
                      │                                │
      ┌───────────────┴────────────────────────────────┴─────────────────┐
      │                    BUSINESS LOGIC (features/*)                   │
      │  Use-cases · domain rules · orchestration · validators (Zod)     │
      └───────────────▲──────────────────────────────────────────────────┘
                      │
      ┌───────────────┴──────────────────────────────────────────────────┐
      │                        SERVICE LAYER                              │
      │  MessageProvider adapter · AI Gateway · Billing · Notifications   │
      │  Storage · Email · Webhooks · Search                              │
      └───────────────▲──────────────────────────────────────────────────┘
                      │
      ┌───────────────┴──────────────────────────────────────────────────┐
      │              API LAYER (createServerFn + api/public/*)            │
      │   Auth middleware · input validation · rate-limit · RPC contract  │
      └───────────────▲──────────────────────────────────────────────────┘
                      │
      ┌───────────────┴──────────────────────────────────────────────────┐
      │                     REPOSITORY LAYER                              │
      │  Typed data-access modules · pagination · RLS-aware queries       │
      └───────────────▲──────────────────────────────────────────────────┘
                      │
      ┌───────────────┴──────────────────────────────────────────────────┐
      │              DATABASE (Postgres · RLS · pg_cron · pgvector)       │
      └──────────────────────────────────────────────────────────────────┘

      Cross-cutting: Authentication · Permissions · Caching · Logging ·
      Monitoring · Error Handling · Notifications · Storage
```

---

## 1. Component Architecture (Presentation)

**Location:** `src/features/*/components`, `src/shared/components`, `src/routes/*`, `src/shared/layouts`.

Three tiers:

1. **Design-system primitives** (`shared/components/ui`) — shadcn/Radix wrappers, no business logic, fully themable via CSS tokens.
2. **Composite components** (`shared/components/*`) — reusable building blocks (DataTable, KanbanBoard, FilterBar, EmptyState, ChannelBadge).
3. **Feature components** (`features/<domain>/components`) — bound to a domain (e.g. `InboxThreadList`, `DealPipelineColumn`, `CampaignComposer`).

**Rules**

- Components are pure view + interaction. They read data via hooks, never call `supabase.*` directly.
- Presentational vs container split: containers own hooks and state; presentational components take props.
- Every feature exposes a public surface via `features/<name>/index.ts`; internal files are not imported cross-feature.
- Routes (`src/routes`) compose layouts + feature containers; they own SEO `head()` and loader wiring.

---

## 2. Business Logic Layer

**Location:** `src/features/*/hooks`, `src/features/*/utils`, `src/features/*/api/*.functions.ts` (handler bodies).

Encapsulates **use-cases** and **domain rules**:

- `assignConversation(threadId, agentId)` — validates workspace membership, checks agent capacity, writes assignment, emits event.
- `scoreLead(contactId)` — computes a lead score from signals (recency, message volume, tags).
- `canSendCampaign(campaign, workspace)` — plan-limit + template-approval + rate-window rules.

**Rules**

- Domain logic lives here — **not** in components, **not** in repositories.
- Input is validated with Zod at the entry point of every server function.
- Pure where possible; side effects delegated to the Service layer.

---

## 3. Service Layer

**Location:** `src/shared/services/*`.

Adapters over external systems, each behind an **interface** so implementations are swappable.

| Service | Interface | Implementations |
| --- | --- | --- |
| Messaging | `MessageProvider` | `MockProvider`, `MetaCloudProvider`, `OnPremWAProvider` |
| AI | `AIProvider` | `LovableAIGateway` (default), pluggable |
| Billing | `BillingProvider` | `StripeProvider`, `PaddleProvider` |
| Notifications | `NotificationChannel` | `EmailChannel`, `PushChannel`, `InAppChannel`, `WebhookChannel` |
| Storage | `StorageProvider` | `SupabaseStorage` |
| Search | `SearchProvider` | `PostgresFTS`, future: `MeilisearchProvider` |
| Audit | `AuditLogger` | `SupabaseAuditLogger` |

**Rules**

- Services are stateless factories/objects; they never import features or repositories.
- Selection of implementation happens once in `shared/providers/services.ts` from `shared/config`.
- Retries, timeouts, and circuit-breaker behavior live here — not in features.

---

## 4. Repository Pattern

**Location:** `src/features/*/api/repositories/*.ts` (server-only helpers, `.server.ts` when they hold secrets).

One repository per aggregate root: `ContactsRepository`, `ConversationsRepository`, `MessagesRepository`, `DealsRepository`, `CampaignsRepository`, `AutomationsRepository`, `WorkspacesRepository`, `MembersRepository`, `BillingRepository`, `AuditRepository`.

Each exposes a typed API:

```ts
interface ContactsRepository {
        findById(id: string): Promise<Contact | null>;
        list(params: ListContactsParams): Promise<Page<Contact>>;
        create(input: NewContact): Promise<Contact>;
        update(id: string, patch: Partial<Contact>): Promise<Contact>;
        softDelete(id: string): Promise<void>;
      }
```

**Rules**

- Repositories are the **only** place that speaks SQL / PostgREST.
- They accept the Supabase client from context (`context.supabase` for user-scoped, `supabaseAdmin` for privileged) — never construct one themselves.
- They do not enforce authorization (RLS does) — they enforce **shape** (pagination bounds, allowed sort keys, projection).
- Return DTOs, not raw provider rows. Map at the boundary.

---

## 5. API Layer

**Location:** `src/features/*/api/*.functions.ts` and `src/routes/api/public/*`.

Two entry types:

- **`createServerFn`** — typed RPC for the app's own client. Default choice.
- **Server routes** under `src/routes/api/public/*` — webhooks (Meta, Stripe/Paddle), cron, third-party integrations. Signature-verified.

Every server function follows the same pipeline:

```
requireSupabaseAuth  ──▶  input validation (Zod)  ──▶  permission check
                          ──▶  use-case (business)      ──▶  repository call(s)
                          ──▶  side-effects (services)  ──▶  audit log
                          ──▶  DTO return
```

**Rules**

- Public endpoints (unauthenticated `createServerFn` or `api/public/*`) are opt-in and explicitly documented.
- Rate limiting is applied per workspace + IP at this layer.
- No business logic inline — orchestrate only.

---

## 6. State Management

**Server state:** TanStack Query — the single source of truth for anything that came from the API. Keys are stable (`['contacts', workspaceId, filters]`), invalidation is explicit.

**Client state:** Zustand slices in `shared/store/`:

- `uiStore` — sidebar collapse, modals, command palette.
- `workspaceStore` — active workspace, active channel.
- `presenceStore` — realtime presence cache.
- `draftsStore` — persisted composer drafts (localStorage).

**Form state:** React Hook Form + Zod resolver, scoped to the form.

**Rules**

- Never mirror server data into Zustand. If it came from the server, it stays in Query.
- No global Redux-style singletons; each store is a self-contained slice.

---

## 7. Authentication Layer

**Location:** `src/features/auth`, `src/integrations/supabase/*` (managed), `src/routes/_authenticated/route.tsx` (managed gate).

- Supabase Auth (email/password + Google OAuth via the Lovable broker).
- Session persisted client-side; server functions receive it as a bearer via `functionMiddleware` (`attachSupabaseAuth`).
- `requireSupabaseAuth` middleware on every protected server fn — validates JWT, injects `supabase`, `userId`, `claims`.
- OAuth `redirect_uri` points to a public callback route, then navigates to the intended destination after session hydration.
- Sign-out clears TanStack Query cache, cancels in-flight queries, then `signOut()`, then `navigate({ to: '/auth', replace: true })`.

---

## 8. Permission Layer

**Roles** (per workspace): `owner`, `admin`, `manager`, `agent`, `viewer`. **Platform roles** (global): `superadmin`, `support`.

**Storage:** `workspace_members(workspace_id, user_id, role)` — never on `profiles`. Global roles in `user_roles(user_id, role app_role)`.

**Enforcement — defense in depth:**

1. **DB (authoritative):** RLS policies use `SECURITY DEFINER` helpers `is_workspace_member(ws, user)` and `has_workspace_role(ws, user, roles[])`. Every domain table is scoped by `workspace_id`.
2. **API:** server functions call `assertRole(context, workspaceId, ['owner','admin'])` before privileged writes; superadmin actions call `has_role(userId, 'superadmin')` before importing `supabaseAdmin`.
3. **UI:** `usePermissions()` hook drives visibility of controls — presentational only, never a security boundary.

---

## 9. Realtime Layer

**Location:** `src/shared/services/realtime/`, feature-scoped subscriptions in `features/*/hooks`.

- Postgres CDC via Supabase Realtime for `messages`, `conversations`, `deals`, `presence`.
- One channel per resource-scope, e.g. `workspace:{id}:inbox`, `conversation:{id}`.
- Subscriptions live inside `useEffect` with teardown; never at module or component-body scope.
- Payloads flow into TanStack Query via `queryClient.setQueryData` for the affected key — no duplicate stores.
- RLS applies to Realtime too: policies gate which rows any subscriber receives.

**Presence** (typing, agent-online) uses Realtime's presence primitive, cached in `presenceStore`.

---

## 10. Notification Layer

**Location:** `src/shared/services/notifications/`.

Fan-out design:

```
Event ──▶ NotificationRouter ──▶ [InAppChannel, EmailChannel, PushChannel, WebhookChannel]
                                    ▲
                                    └── per-user preferences + workspace policy
```

- Events are emitted from the Business layer (`emit('conversation.assigned', payload)`).
- `notifications` table stores in-app entries; Realtime pushes them to the recipient's session.
- Email uses the platform provider; webhooks are signed (HMAC-SHA256) with per-workspace secrets.
- Digest/quiet-hours logic lives in the router, not in emitters.

---

## 11. Storage Layer

**Location:** `src/shared/services/storage/`.

- Supabase Storage buckets: `avatars` (public), `attachments` (private, signed URLs), `imports` (private, TTL), `exports` (private, TTL).
- Uploads go through server functions that:
    1. Validate MIME + size against workspace plan.
    2. Scan for malware hooks (pluggable).
    3. Write metadata to `attachments` table with `workspace_id`.
    4. Return a signed URL scoped by expiry.
- Direct client uploads use short-lived signed upload URLs — never long-lived service credentials.

---

## 12. Database Layer

**Postgres** with strict conventions:

- Every domain table has `id uuid pk`, `workspace_id uuid not null references workspaces(id) on delete cascade`, `created_at`, `updated_at`, and a `tg_set_updated_at` trigger.
- `CREATE TABLE` in `public` is always followed by `GRANT` + `ENABLE RLS` + policies in the same migration.
- Soft-delete via `deleted_at timestamptz` for user-recoverable entities; partial indexes exclude soft-deleted rows.
- Indexes: `(workspace_id, created_at desc)` on hot lists; GIN on `tsvector` search columns; `pgvector` for AI embeddings.
- `pg_cron` for retention, digest emails, campaign schedulers.
- Migrations are the source of truth; no ad-hoc schema changes.

---

## 13. Logging Layer

**Location:** `src/shared/services/logging/`.

- Structured JSON logs with fixed fields: `ts`, `level`, `event`, `workspace_id`, `user_id`, `request_id`, `duration_ms`, `error`.
- Server-side: emitted from server-fn middleware wrapping every handler.
- Client-side: only `warn` / `error` are shipped, sampled, and stripped of PII.
- Audit events (security-relevant: role change, export, sign-in from new device) go to an append-only `audit_log` table with RLS restricting reads to workspace admins + platform superadmins.

---

## 14. Monitoring Layer

**Location:** `src/shared/services/monitoring/`.

- Health: `/api/public/health` returns db + provider reachability.
- Metrics counters per server fn: `requests_total`, `errors_total`, `latency_ms_p95`, `provider_calls_total`.
- Realtime dashboards in Super Admin: MAU/DAU, message volume, campaign throughput, AI token spend per workspace.
- Alerts on error-rate spikes and provider failures fire through the Notification layer to a `platform-ops` channel.

---

## 15. Caching Layer

Tiered:

| Tier | Where | TTL / Invalidation |
| --- | --- | --- |
| Browser query cache | TanStack Query | Stale-while-revalidate; invalidated on mutation + Realtime events |
| Edge cache | CDN for public GET routes | `Cache-Control` + `stale-while-revalidate` |
| Server memoization | Per-request memo in server fns | Request lifetime |
| DB materialized views | Reports/analytics | Refreshed by `pg_cron` |
| Precomputed rollups | `workspace_daily_stats` etc. | Trigger + nightly reconciliation |

**Rule:** cache keys always include `workspace_id` to prevent cross-tenant bleed.

---

## 16. Error Handling Layer

**Location:** `src/shared/lib/errors.ts`, route `errorComponent`/`notFoundComponent`, server-fn middleware.

- Typed error hierarchy: `AppError` → `ValidationError`, `AuthError`, `PermissionError`, `NotFoundError`, `ConflictError`, `RateLimitError`, `ProviderError`, `InternalError`.
- Server functions convert unknown errors into `InternalError` and log the original — clients never see raw provider errors or stack traces.
- Every route with a loader defines `errorComponent` + `notFoundComponent`; root defines `notFoundComponent` + `defaultErrorComponent`.
- Client boundary: `ErrorBoundary` around each feature shell, plus a global one in `__root.tsx`.
- Retries: only for idempotent GETs with exponential backoff, capped; never for POST/PATCH/DELETE.

---

## Module Communication — end-to-end flow

**Example: agent sends a WhatsApp reply.**

```
1. Inbox composer (component)
         └── calls hook useSendMessage()  ── React Hook Form + Zod

      2. Hook invokes server fn sendMessage()   [API layer]
         └── functionMiddleware attaches bearer

      3. sendMessage() handler:
         a. requireSupabaseAuth              → context.supabase, userId
         b. Zod validates payload            [Business validator]
         c. assertRole(ctx, wsId, ['owner','admin','manager','agent'])   [Permission]
         d. ConversationsRepository.findById(threadId)                    [Repository]
         e. MessageProvider.send(...)         [Service — Meta/Mock/OnPrem]
         f. MessagesRepository.insert(...)                                [Repository]
         g. AuditLogger.record('message.sent', ...)                       [Logging]
         h. NotificationRouter.emit('message.sent', ...)                  [Notification]
         i. return DTO

      4. Postgres trigger publishes CDC row → Realtime channel
         conversation:{id}

      5. Other agents' clients receive the payload → queryClient.setQueryData
         updates the thread in place; unread counters recompute.  [State + Realtime]

      6. Failures:
         - ValidationError → 400 to caller, form field errors
         - ProviderError   → 502, retry banner in UI, logged with correlation id
         - Any error       → structured log + metric increment + audit entry
```

**Example: superadmin suspends a workspace.**

```
UI action ─▶ server fn suspendWorkspace()
                ─▶ requireSupabaseAuth
                ─▶ has_role(userId, 'superadmin')   [Permission — global]
                ─▶ dynamic import supabaseAdmin      [Admin service role]
                ─▶ WorkspacesRepository.setStatus('suspended')
                ─▶ NotificationRouter.emit('workspace.suspended')
                ─▶ AuditLogger.record(...)
                ─▶ Realtime CDC broadcasts to affected workspace sessions
                   → clients invalidate queries → app shell renders suspended state
```

---

## Enterprise Principles Applied

- **Separation of concerns** — each layer has one responsibility and one direction of dependency.
- **Dependency inversion** — features depend on service _interfaces_, not implementations; providers wire concretes at composition root.
- **Multi-tenancy by construction** — `workspace_id` is a first-class column and appears in every RLS policy, cache key, log entry, and metric label.
- **Defense in depth** — auth at edge, RLS at DB, permission checks in code, UI gating for UX only.
- **Observability by default** — every server fn is wrapped with logging, metrics, and audit hooks; nothing opts in ad-hoc.
- **Idempotency and safety** — mutations accept an optional `idempotency_key`; retries are bounded and only for safe verbs.
- **Failure isolation** — provider outages degrade a single feature (banner + queued retry), never the whole app.
- **Scalability** — stateless edge runtime, Postgres as the durable core, CDN + query cache for reads, `pg_cron` + queues for async work; horizontal scale is a config change, not a rewrite.
