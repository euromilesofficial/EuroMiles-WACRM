<!-- Extracted from the documentation portal: index.html#doc-security-audit -->

# EuroMilesCRM Enterprise Security Audit

_Read-only inspection across authentication, authorization, injection surfaces, storage, secrets, headers, and OWASP Top 10 (2021). Two Critical XSS sinks were fixed in this pass; everything else is reported for approval._

---

## 1. Executive summary

| # | Area | Verdict | Highest-priority action |
| --- | --- | --- | --- |
| 1 | Authentication | Good | Enable HIBP password check; enforce provider disable of email if only SSO desired. |
| 2 | Authorization / RLS | Good | Resolve `plugin_downloads` (already fixed) + remaining linter WARN rows. |
| 3 | JWT / Session | Good | Idle-logout & auth-attacher in place; ensure `getUser()` (not `getSession`) server. |
| 4 | Supabase Auth | Good | 2 unfiltered `onAuthStateChange` remain (see perf audit). |
| 5 | XSS | **Fixed** | 2 Critical OAuth-callback sinks patched this pass. Docs markdown allowlisted. |
| 6 | CSRF | Good | Server functions are same-origin RPC; webhooks HMAC-verified. |
| 7 | SQL Injection | Good | 100% parameterized (`.rpc`, `.eq`, PostgREST) — no string SQL found. |
| 8 | File Uploads / Storage | Watch | Enforce MIME + size validation on `widget/upload`; keep bucket privacy audit. |
| 9 | Secrets | Good | Service-role key read only inside handlers; no `VITE_` leaks detected. |
| 10 | Permissions | Watch | Revoke `EXECUTE` on ~15 `SECURITY DEFINER` cron helpers from `PUBLIC`/`anon`. |
| 11 | HTTP Headers | **Poor** | No CSP / HSTS / X-Frame / X-Content-Type-Options in `app.js`/`app.cjs`. |
| 12 | Rate limits | Partial | AI + auth via `enforce_rate_limit` RPC; public endpoints unrated. |
| 13 | Input validation | Good | Zod validators on server fns + booking; a few public POSTs lack length caps. |
| 14 | Output encoding | **Fixed** | OAuth HTML pages now HTML-escape user-derived strings + safe-return URL guard. |
| 15 | Dangerous sinks | Watch | 5 `new Function()` usages — 3 by-design (playground, plugin loader, workflow eval). |

---

## 2. What was fixed in this pass

### 2.1 Critical XSS — Meta OAuth callback pages (Messenger + Instagram)

**Files:** `src/routes/api/public/messenger/callback.ts`, `src/routes/api/public/instagram/callback.ts`

`title`, `message`, and `returnTo` (from `error_description` query param, provider error bodies, and `state.return_to`) were interpolated raw into an HTML string and into `<a href="">`. Any Meta OAuth failure whose `error_description` contained `"><script>alert(1)</script>` executed in the callback origin, with the ability to `postMessage` to `window.opener`.

**Patch (both files):**

- Added HTML-entity `esc()` and `safeReturn()` (only allows same-origin absolute paths `/`, blocking `javascript:`, `data:`, `//evil.com`, protocol-relative, and absolute external URLs).
- `${ok}` normalized to a literal `true`/`false` inside the inline `<script>`.
- Added `x-content-type-options: nosniff` and `referrer-policy: no-referrer` to response headers.

Typecheck passes. OWASP references: **A03:2021 Injection**, **A01:2021 Broken Access Control** (via open redirect).

---

## 3. Findings still requiring approval

### 3.1 High — Missing baseline HTTP security headers (server: `app.js` / `app.cjs`)

Static file responses set `Content-Type`/`Content-Length` only. Recommend adding to every response:

```
Strict-Transport-Security: max-age=31536000; includeSubDomains
      X-Content-Type-Options: nosniff
      X-Frame-Options: DENY               (or CSP frame-ancestors)
      Referrer-Policy: strict-origin-when-cross-origin
      Permissions-Policy: geolocation=(), microphone=(), camera=()
      Content-Security-Policy: default-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.openai.com https://generativelanguage.googleapis.com; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'
```

Notes: CSP needs a nonce or `'unsafe-inline'` for TanStack's SSR script; the embeddable live-chat widget page must allow `frame-ancestors *` on the widget route only.

### 3.2 High — `SECURITY DEFINER` helpers exposed to anon

Backend audit already flagged ~15 helpers (`enforce_rate_limit`, `next_document_number`, `heartbeat`, etc.) with `EXECUTE` granted to `PUBLIC`. Recommend:

```sql
REVOKE EXECUTE ON FUNCTION public.enforce_rate_limit(...) FROM PUBLIC, anon;
      GRANT  EXECUTE ON FUNCTION public.enforce_rate_limit(...) TO authenticated, service_role;
```

(Full list already enumerated in `docs/backend-audit.md`.)

### 3.3 High — `dangerouslySetInnerHTML` on admin template preview

**File:** `src/routes/_authenticated/_super-admin.admin.template-preview.tsx:228,236`

Renders `subjectHtml`/`bodyHtml` from a super-admin-editable template. Even though the surface is admin-only, a hostile template placed by any compromised super-admin executes in the EuroMilesCRM origin with full session. Recommend:

- Sanitize with DOMPurify (`sanitize(html, { USE_PROFILES: { html: true } })`) before render.
- Or render in a sandboxed iframe: `<iframe sandbox srcdoc={html} />`.

### 3.4 Medium — `dangerouslySetInnerHTML` in `src/components/docs/markdown.tsx`

`renderInline()` now uses the `safeUrl()` allowlist (from a prior audit), so `javascript:` is blocked. Still: raw HTML fragments from markdown content are inserted. Add DOMPurify or move to a real Markdown renderer (`react-markdown` + `rehype-sanitize`) for defense-in-depth.

### 3.5 Medium — Dynamic-code sinks (`new Function`)

Reviewed each:

| File | Verdict |
| --- | --- |
| `src/lib/plugins/module-loader.ts:137` | By design (plugin sandbox); already HTTPS-restricted for `entryUrl`. Add `Subresource Integrity` (`sha256-`) if plugin registry supports it. |
| `src/components/app/widget/live-chat-widget-preview.tsx:109` | Runs owner-controlled `customJs` inside preview iframe. Confirm the preview is rendered inside `<iframe sandbox>` — it must be. |
| `src/components/app/bi/custom-report-builder.tsx:887` | User-supplied expression eval — restrict to a safe expression parser (`expr-eval`, `mathjs`) instead of `new Function`. |
| `src/routes/_authenticated/developer-tools.playground.tsx:54` | Explicit developer playground; keep gated behind role check. |
| `src/lib/workflows/logic-eval.ts:240` | Workflow condition eval — replace with `expr-eval` for defense-in-depth. |

### 3.6 Medium — Widget upload endpoint

`src/routes/api/public/widget/upload.ts` is public (widget-facing). Verify:

- Max size (e.g. 10 MB) enforced before streaming to storage.
- MIME allowlist (`image/*`, `application/pdf`) checked against **actual** magic bytes, not just header.
- Storage path prefixed with `workspace_id/session_id/` so RLS scoping holds.
- Rate limit per session (`enforce_rate_limit(session_id, 'widget_upload', 20/min)`).

### 3.7 Medium — `target="_blank"` without `rel="noopener noreferrer"`

Files: `app-topbar.tsx`, `app-footer.tsx` (×4), `whatsapp-webhook-panel.tsx`, `attachment-previews.tsx`, `book.manage.$token.tsx`, `booking.tsx`. Modern Chromium implicitly adds `noopener` but Safari/Firefox still leak `window.opener` on some paths. Add `rel="noopener noreferrer"`.

### 3.8 Medium — Rate limiting on public endpoints

`/api/public/booking/book`, `/api/public/booking/slots`, `/api/public/widget/*`, `/api/public/surveys/*` are unrated. Even with Zod validation these are cheap-to-abuse. Suggest per-IP token-bucket via `enforce_rate_limit(ip, endpoint, cost)`.

### 3.9 Low — Auth hardening

- Enable **HIBP leaked-password check** (`supabase--configure_auth password_hibp_enabled=true`) — one call, no code change.
- Confirm password policy: min length ≥ 12, complexity required.
- Recommend enabling MFA for super-admins (`user_2fa` table exists; check enforcement in `_super-admin` layout).

### 3.10 Low — CSRF posture

Server functions are same-origin RPC over `fetch()` with `Content-Type: application/json` — not a simple CORS request, so browsers preflight; combined with bearer-token auth (not cookie-only) this is safe. Webhook endpoints verify HMAC. **No action required.**

### 3.11 Low — Open redirect surfaces

- `src/routes/_authenticated/oauth.consent.tsx:78,82` navigates to `r.redirect_to` from the RPC response. Since the value originates server-side from `oauth_clients.redirect_uris`, this is safe **iff** consent validates the requested redirect against the client's stored allow-list. Verify server-side.
- `book.$slug.tsx:231` sets `window.location.href = eventType.redirect_url!` — booking owner controls this, so trust boundary is intra-workspace. Add a scheme allowlist (`https:` only).

---

## 4. OWASP Top 10 mapping

| OWASP 2021 | Status | Notes |
| --- | --- | --- |
| A01 Broken Access Control | ✅ / ⚠ | RLS strong; verify open-redirect + oauth.consent redirect allow-list. |
| A02 Cryptographic Failures | ✅ | HMAC-SHA256 + `timingSafeEqual` used for all webhooks; tokens encrypted at rest. |
| A03 Injection | ✅ | **Fixed** the two OAuth XSS sinks; SQLi not possible via PostgREST usage. |
| A04 Insecure Design | ✅ | Provider abstraction, outbox, and RLS-first design. |
| A05 Security Misconfiguration | ❌ | Missing baseline HTTP headers (§3.1) — highest remaining item. |
| A06 Vulnerable Components | ✅ | `xlsx` moved to CDN sheetjs; `code--dependency_scan` will re-verify on demand. |
| A07 Identification/Auth Failures | ⚠ | Enable HIBP (§3.9); MFA enforcement for super-admin. |
| A08 Software/Data Integrity | ⚠ | Plugin loader accepts arbitrary HTTPS modules — add SRI (§3.5). |
| A09 Logging & Monitoring | ✅ | `security_events` + `audit_logs` + `ai_audit_logs` in place. |
| A10 Server-Side Request Forgery | ✅ | External fetches use fixed Meta / Lovable / Stripe URLs; no user-supplied host fetch. |

---

## 5. Proposed remediation rollout

1. **Ship now (already done this turn):** OAuth callback XSS patches (§2.1).
2. **Zero-risk (1 PR):** HIBP toggle (§3.9), `rel="noopener noreferrer"` (§3.7), `X-Content-Type-Options` + `Referrer-Policy` on all `app.js`/`app.cjs` responses.
3. **Low-risk (1 PR):** Full baseline security headers incl. tight CSP (§3.1); revoke `EXECUTE` on definer helpers (§3.2).
4. **Medium-risk (per-feature):** DOMPurify on admin template preview (§3.3) + docs markdown (§3.4); swap `new Function` in report/workflow builders for `expr-eval` (§3.5); widget upload hardening (§3.6); rate-limit public endpoints (§3.8).

Each step is independently shippable and validated by `tsgo` + the existing Playwright security suite (`npm run test:security`).

---

_Fixed this pass: 2 Critical XSS sinks (Messenger + Instagram OAuth callbacks). All other findings await approval._
