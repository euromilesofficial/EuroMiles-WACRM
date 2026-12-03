<!-- Extracted from the documentation portal: ../index.html#doc-architecture-routing -->

# EuroMilesCRM — Routing Architecture

File-based routing on TanStack Router v1. Every URL surface is exactly one of: **public**, **guest-only**, **authenticated (workspace)**, **admin (workspace-role gated)**, or **super-admin (platform-role gated)**.

## Route classes

| Class | Location | Guard | SSR |
| --- | --- | --- | --- |
| Public | `src/routes/*.tsx` (top-level) | none | on |
| Guest-only | `src/routes/auth.tsx` | `beforeLoad`: redirect to `/dashboard` if session exists | off |
| Authenticated | `src/routes/_authenticated/*` | Managed `beforeLoad`: `supabase.auth.getUser()` → `/auth` | off |
| Workspace-admin | `src/routes/_authenticated/_workspace-admin/*` | `has_workspace_role(ws, uid, ['owner','admin'])` → `/403` | off |
| Super-admin | `src/routes/_authenticated/_super-admin/*` | `has_role(uid, 'superadmin' | 'support')`→`/403` |

Pathless layouts (`_authenticated`, `_super-admin`) add no URL segment, so the URLs stay clean: `/dashboard`, `/admin`, `/admin/workspaces`.

## Current URL surface

```
Public
        /                     Landing
        /features             Feature marketing
        /pricing              Plans
        /about                Company
        /contact              Contact channels
        /legal/privacy        Privacy policy
        /legal/terms          Terms of service
        /403                  Forbidden
        /maintenance          Scheduled maintenance (auto-refresh)
        /sitemap.xml          SEO sitemap

      Guest-only
        /auth                 Sign-in / sign-up

      Authenticated (workspace)
        /dashboard            Overview
        /inbox                Unified inbox
        /contacts             Contacts list
        /contacts/$contactId  Contact detail  (dynamic)
        /companies            Companies
        /deals                Sales pipeline
        /campaigns            Marketing campaigns
        /automations          Workflow builder
        /ai-studio            AI features
        /analytics            Live metrics
        /reports              Reporting
        /team                 Members & roles
        /settings             Workspace settings
        /billing              Plan & invoices

      Super-admin (platform-role gated)
        /admin                Overview
        /admin/workspaces     All tenant workspaces
        /admin/users          Platform users
```

## Guards

**Authentication guard** (managed) — `src/routes/_authenticated/route.tsx` Runs client-side (`ssr: false`) because the Supabase session lives in `localStorage`. Redirects to `/auth` when no session. All authenticated URLs inherit this — no per-page checks required.

**Guest guard** — `src/routes/auth.tsx` `beforeLoad` reads the session and redirects signed-in visitors to `/dashboard`. Prevents the "sign-in loop after login" bug.

**Workspace-role guard (permissions)** — `_workspace-admin` pathless layout Reads the active workspace's `workspace_members.role` via `useWorkspacePermissions()` (hook that queries the `has_workspace_role` security-definer function). Non-`owner`/`admin` are redirected to `/403`.

**Platform-role guard** — `_super-admin` pathless layout Reads `user_roles.role` via `usePlatformRole()`. Only `superadmin` and `support` pass; everyone else lands on `/403`.

**Defense in depth:** UI guards drive visibility only. Every server function that a guarded route calls repeats the check server-side (`requireSupabaseAuth` + `assertRole`), and RLS enforces the final layer at the database.

## Error, 404, 403, maintenance

- **404 unmatched URL** — root `notFoundComponent` in `__root.tsx` + router `defaultNotFoundComponent` in `router.tsx`.
- **404 missing resource** — a route's loader throws `notFound()`; the route's own `notFoundComponent` receives the params (see `contacts.$contactId.tsx`).
- **403** — dedicated `/403` route. Guards `navigate({ to: '/403', replace: true })` on failed permission checks.
- **Maintenance** — dedicated `/maintenance` route with `<meta http-equiv="refresh" content="60">` for auto-recovery. Toggled by an env flag / feature flag in a future edge middleware.
- **Route errors** — every route with a loader defines `errorComponent`; the router provides a `defaultErrorComponent` fallback. Loader retry uses `router.invalidate() + reset()` together — `reset()` alone does not re-run the loader.

## Nested routes

Two conventions:

1. **Dot-nested leaves** (flat filesystem, one segment per dot): `_authenticated/contacts.$contactId.tsx` → `/contacts/$contactId`.
2. **Pathless layouts** (grouping without adding to URL): `_authenticated/_super-admin.tsx` groups `/admin`, `/admin/workspaces`, `/admin/users` under one gate.

Parent layouts always render `<Outlet />` so children mount. Never gate `<Outlet />` on `pathname`.

## Dynamic routes

- Segments use `$name` — never `:name` or template strings.
- Detail routes fetch in the loader via `context.queryClient.ensureQueryData(...)` and read in the component with `useSuspenseQuery(...)`. Route params reach the loader through `({ params })`.
- Optional segments use `{-$param}` (e.g. `/{-$locale}/about`).
- Splat routes use bare `$` (e.g. `docs/$.tsx` → `_splat`).

## Lazy loading & code splitting

Enabled by default via TanStack Router's Vite plugin (`autoCodeSplitting: true`):

- `component`, `errorComponent`, `pendingComponent`, `notFoundComponent` are split out of each route module and lazy-loaded.
- `loader`, `beforeLoad`, `validateSearch`, `head`, and route context stay in the main critical chunk so navigation and preloading are instant.
- **Never `export` a component from a route file** — exported functions bypass splitting. Components stay as internal `function XPage()`.
- For heavier client-only libraries inside a route (map, editor), use `React.lazy` behind `<ClientOnly>` — don't import the browser-only module at module scope.

## Preloading & scroll

Router defaults (in `src/router.tsx`):

```ts
defaultPreload: "intent",     // preload on hover/focus
      defaultPreloadStaleTime: 0,    // Query owns freshness
      scrollRestoration: true,
```

Every `<Link>` benefits automatically. Use `preload="viewport"` for below-the-fold prefetches when needed.

## Breadcrumbs

Route files opt in with `staticData: { breadcrumb: "Contacts" }`. `useBreadcrumbs()` walks the current match chain and returns `{ label, to }[]`; `<Breadcrumbs />` renders it.

Dynamic routes can override with a computed label from `loaderData` via an inline `<Breadcrumbs items=...>` prop (planned) or by naming the route's `staticData` and enriching in the page shell.

## Error boundaries — placement

1. **Router-level default** — `defaultErrorComponent`, catches any un-handled loader/component error.
2. **Root** — `__root.tsx` `errorComponent` handles catastrophic failures (bad providers, etc.) and reports via `reportLovableError`.
3. **Route-level** — every route with a loader owns its own `errorComponent` so a single feature failure never blanks the shell.
4. **Component-level** — `<ErrorBoundary>` wrappers inside features that render external widgets or heavy async subtrees.

## Scaling this router

- **Add a new authenticated feature** → drop `src/routes/_authenticated/<slug>.tsx`. Zero wiring.
- **Add a new sub-page** → dot-nest: `<slug>.<sub>.tsx`. Its URL is `/<slug>/<sub>` automatically.
- **Add a new access class** → new pathless layout under the appropriate parent with its own `beforeLoad` guard.
- **Introduce SSR for a public route** → remove `ssr: false`; ensure the loader uses only public server fns.
- **Rate-limit or i18n prefix** → wrap the whole tree in an `_optional-locale` layout (`{-$locale}`) or add a Cloudflare Worker route middleware for rate limits — routing stays the same.

The current tree already accommodates hundreds of routes without restructuring: features are independent files, guards are single pathless layouts, and TanStack's plugin handles the split/preload/tree generation.
