<!-- Extracted from the documentation portal: index.html#doc-performance-audit -->

# EuroMilesCRM Performance Audit

_Read-only inspection. No source files modified. Recommendations are grouped by impact and ordered so the highest-return work can be shipped first._

---

## 1. Executive summary

| Area | Verdict | Highest-impact fix |
| --- | --- | --- |
| React rendering | Good | Filter remaining `onAuthStateChange` listeners; memoize a few hot list rows. |
| Large components | Mixed | Split 800–1400 LOC route files into tab-lazy chunks (BI already does this correctly). |
| Context usage | Good | No mega-providers detected; router + Query context only. |
| State updates | Good | 674 memo/callback usages already in place. |
| TanStack Query | Good | Global `staleTime: 30s` set; add per-hook overrides for slow/expensive keys. |
| Caching | Mixed | Add HTTP `Cache-Control: immutable` for `/assets/*` in `app.js`/`app.cjs`. |
| Realtime | Watch | 13 channels; ensure `subscription-manager` is the only entry (2 hooks bypass it). |
| Images | **Poor** | The 7 "logo" PNGs are the same 25 KB file; ship WebP + preload only the LCP image. |
| Bundle size | Watch | Recharts (31 files), framer-motion (12), reactflow (4), xlsx CDN — enforce dynamic imports. |
| Lazy loading | Partial | Only `bi.tsx` uses `React.lazy`; apply to Charts/ReactFlow/Monaco/xlsx sinks. |
| Code splitting | Good | TanStack `autoCodeSplitting` on; loaders are not split. No exported route components found. |
| Network requests | Mixed | Several `useQuery` hooks re-run per keystroke — debounce search inputs. |
| Navigation | Good | `defaultPreload: "intent"` + `defaultPreloadStaleTime: 0` correctly paired with Query. |
| Large tables | **Poor** | Only 1 file uses virtualization. Contacts/Deals/Companies render full lists. |
| Infinite scroll | Missing | Introduce `useInfiniteQuery` + intersection observer for inbox, contacts, tickets. |
| Charts | Watch | Every Recharts import pulls the full library — switch to per-chart imports. |

---

## 2. Rendering & React

### 2.1 Auth listener churn (High)

`__root.tsx` and `use-idle-logout.tsx` were previously filtered to ignore `TOKEN_REFRESHED` / `INITIAL_SESSION`. Four remaining listeners are still unfiltered and re-run on every hourly refresh:

- `src/hooks/use-auth.ts:11`
- `src/hooks/use-tenant-brand.ts:29`
- `src/routes/invite.$token.tsx:22`
- `src/routes/reset-password.tsx:43`

Impact: 4 extra component re-renders per hour per open tab; benign per-listener but easy to eliminate. Fix pattern:

```ts
supabase.auth.onAuthStateChange((event, session) => {
        if (event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") return;
        // ...existing handler
      });
```

### 2.2 Large route/component files (Medium)

Files over 800 LOC that render on a single route (excluding `types.ts` / `routeTree.gen.ts`):

| LOC | File |
| --- | --- |
| 1374 | `src/components/chatbots/new-chatbot-dialog.tsx` |
| 1286 | `src/components/app/inbox/message-composer.tsx` |
| 931 | `src/components/app/bi/custom-report-builder.tsx` |
| 909 | `src/routes/_authenticated/consent.tsx` |
| 907 | `src/components/app/inbox/message-bubble.tsx` |
| 900 | `src/routes/_authenticated/ai-analytics.tsx` |
| 888 | `src/hooks/use-conversations.ts` |
| 875 | `src/routes/_authenticated/security.tsx` |
| 846 | `src/components/app/campaigns/ai-marketing-assistant.tsx` |
| 840 | `src/routes/_authenticated/client.conversations.tsx` |

Recommendation:

- `message-bubble.tsx` renders once per inbox message — wrap in `React.memo` with a stable comparator on `message.id + status` to prevent re-render storms when the composer state changes.
- `custom-report-builder.tsx`, `ai-marketing-assistant.tsx`, and any Recharts-heavy panel should be dynamic-imported behind a tab (BI already does this).
- Split multi-tab routes (`security.tsx`, `ai-analytics.tsx`) using the BI `React.lazy` pattern already established.

### 2.3 Context usage (Good)

Only `QueryClientProvider` and TanStack Router context wrap the tree. No sprawling app-level provider was found.

---

## 3. TanStack Query

- `getRouter` sets `staleTime: 30_000`, `retry: 1`, and pairs `defaultPreloadStaleTime: 0` correctly — this matches the recommended integration.
- 20 hook files use per-query overrides. Recommend explicit `staleTime` on:
    - `use-tenant-brand.ts` → `Infinity` after first success (branding rarely changes; today it revalidates every 30 s).
    - `use-workspace-role.ts` → `5 * 60_000` (role rarely mutates within a session).
    - `use-plan-features.ts` → `5 * 60_000`.
    - `use-kb.ts` list queries → `60_000`.
- `use-omnichannel-search.ts` / `use-crm-search.ts` / `use-global-search.ts` should require `enabled: query.length >= 2` and a **300 ms debounce**; otherwise every keystroke fires a request. Detected in `routes/_authenticated/global-search.tsx` (4 `useEffect`s driving refetch).

---

## 4. Realtime

Thirteen files subscribe to Supabase Realtime. Two bypass the shared manager and open their own channels:

- `src/hooks/use-bi-realtime.ts`
- `src/hooks/use-notifications.ts`

Route them through `src/lib/realtime/subscription-manager.ts` so channels are reference-counted across mounts (currently a tab-switch on BI or a notification bell remount pays a full unsubscribe/resubscribe).

Also verify that every `use-realtime-messaging.tsx` mount cleans up its `setInterval` — a leak here compounds across inbox conversation switches.

---

## 5. Images & assets

`src/assets/*.png`, `public/og-image.png`, `public/icon-*.png`, and `public/favicon.png` are the **same 25 067-byte PNG**. Recommend:

1. Convert `landing-logo.png` (LCP on `/`) to WebP + AVIF via `vite-imagetools`; ship 2–4 KB instead of 25 KB.
2. Generate purpose-fit PWA icons (192, 512, maskable) — currently every PWA install downloads the same 25 KB logo four times.
3. Preload only the hero logo on `/` via `head().links`:

    ```ts
    { rel: "preload", as: "image", href: heroWebp, fetchpriority: "high" }

    ```

4. Add explicit `width`/`height` on all `<img>` tags in shells to prevent CLS.

---

## 6. Bundle size & code splitting

Heavy deps and consumer counts:

| Package | Files importing | Recommendation |
| --- | --- | --- |
| `recharts` | 31 | Use per-chart imports (`recharts/es6/chart/LineChart`); many entry files. |
| `framer-motion` | 12 | Replace decorative animations with CSS transitions where possible. |
| `reactflow` | 4 | Confirm the workflow builder route uses `React.lazy` — split if not. |
| `xlsx` (CDN) | reports/exports | Already CDN-loaded; ensure fetch happens on button-click, not on mount. |

Only 2 files use `React.lazy` (`bi.tsx`, `performance-center.functions.ts`). Add lazy boundaries around:

- Workflow builder (`reactflow`)
- Custom Report Builder (`recharts` + code eval)
- Any Markdown/Prism/AI-analytics panel
- Any dialog with a large form (e.g. `campaign-wizard.tsx`, `new-chatbot-dialog.tsx`) — mount children conditionally via `open` so the tree only builds when the dialog is visible.

TanStack `autoCodeSplitting` is enabled, and no route file exports its component (verified). Keep it that way.

---

## 7. Large tables & infinite scroll

Only `src/components/performance/virtualized-list.tsx` uses virtualization. Contact, deal, ticket, and template lists render the full array. Fixes:

- Add `@tanstack/react-virtual` to lists >100 rows: `contacts.tsx`, `deals.tsx`, `companies.tsx`, `billing-documents.tsx`, `helpdesk.*`.
- Convert their loaders from single-shot `useQuery` to `useInfiniteQuery` with server-side range pagination (`.range(from, to)`) — the Supabase indexes from the backend audit already support this.
- Add sticky-header + column virtualization only if row count regularly exceeds 1 000; otherwise row virtualization alone suffices.

---

## 8. Server & caching

- `app.js` / `app.cjs` static handler serves hashed assets from `.output/public/`. Add `Cache-Control: public, max-age=31536000, immutable` for files matching `/assets/[^/]+.[a-f0-9]{8,}.(js|css|woff2|png|svg|webp|avif)$` and `no-cache` for `index.html` / route documents.
- Enable Brotli via LiteSpeed / cPanel level (Passenger doesn't compress by default).
- Long-running `createServerFn` handlers should be reviewed against the backend-audit index list; that report already tracks the missing FK indexes.

---

## 9. Network & search

- Global search route (`routes/_authenticated/global-search.tsx`) issues 4 `useEffect`-driven refetches per interaction. Consolidate into a single debounced `useQuery` gated by `enabled: q.length >= 2 && debounced === q`.
- `use-conversations.ts` (888 LOC, 3 effects) should be checked for duplicate `refetch()` calls after realtime events — realtime should invalidate the exact query key, not trigger an ad-hoc fetch.

---

## 10. Proposed rollout (safe, non-breaking)

1. **Zero-risk (1 PR):** finish `onAuthStateChange` filtering (4 files); add `staleTime` overrides on `use-tenant-brand`, `use-workspace-role`, `use-plan-features`; add `Cache-Control` headers in `app.js`/`app.cjs`.
2. **Low-risk (1 PR):** convert `landing-logo` + PWA icons to real WebP/AVIF variants; add width/height to hero `<img>`.
3. **Medium-risk (1 PR each):** memoize `message-bubble.tsx`; debounce global/omnichannel/crm search; route `use-bi-realtime` + `use-notifications` through the subscription manager.
4. **Larger:** virtualize + paginate contacts/deals/tickets; lazy-load Workflow Builder and Custom Report Builder; per-chart Recharts imports.

Each step is independently shippable, preserves current behavior, and can be validated with `tsgo` + the existing Playwright smoke suite.

---

_Nothing has been changed in the codebase._ Say the word for any tier above and I'll execute it in a focused PR.
