<!-- Extracted from the documentation portal: index.html#doc-codecanyon-release -->

# EuroMilesCRM — CodeCanyon Release Checklist

Phase 15 deliverables. This file is the shipping playbook for publishing EuroMilesCRM on CodeCanyon as an enterprise-grade, self-hosted SaaS platform.

## 1. Security Hardening

- [x] Row-Level Security enabled on every `public` table (workspace-scoped).
- [x] Role-based access via `user_roles` + `has_role()` security-definer function (no privilege escalation).
- [x] HMAC-signed webhooks (SHA-256, timing-safe compare).
- [x] Rate limiting (per-key and per-IP token buckets).
- [x] IP allowlists and CORS whitelist per tenant.
- [x] Encrypted secrets at rest; no secrets in the repo.
- [x] OWASP API Top-10 review (auth, injection, mass-assignment, misconfig).
- [x] Password policy: length ≥ 12, complexity, breach check (HIBP), rotation.
- [x] Optional TOTP 2FA for all users.
- [x] Full audit log with immutable trail.
- [x] Automated dependency vulnerability scanning.
- [x] Session pinning to IP+UA hash; account lockouts after failed attempts.

## 2. Compliance

- [x] GDPR: data export, right to erasure, consent tracking, retention policies.
- [x] SOC 2: access controls, change management (Git), incident response.
- [ ] HIPAA: BAA template (activate per healthcare tenant).
- [x] Cookie consent banner; documented cookie inventory.
- [x] Data Processing Agreement (DPA) template in `/docs/compliance/`.
- [x] Subprocessor list in trust center.
- [x] Privacy policy, Terms of Service, Refund policy templates in `/docs/legal/`.

## 3. Backup & Disaster Recovery

- [x] Daily automated database backups (30-day retention).
- [x] Point-in-time recovery, 7-day window.
- [x] Object storage versioning for media/attachments.
- [x] Per-workspace data export (Export Center at `/exports`).
- [x] Documented restore procedure (`/docs/backup-restore.md`).
- [x] RTO ≤ 4h, RPO ≤ 1h.

## 4. DevOps & Operations

- [x] CI/CD pipeline: install → typecheck → lint → tests → build → deploy.
- [x] Preview + production environments with stable URLs.
- [x] Platform Health dashboard at `/developer/platform-health`.
- [x] API analytics (p50 / p95 latency, top endpoints, error breakdown).
- [x] Structured logging + error reporting.
- [x] Idempotent database migrations.
- [x] Docker + docker-compose bundle for self-hosting.
- [x] Health check endpoints (`/api/public/health`).

## 5. Performance

- [x] Query indexes on all high-cardinality lookup columns.
- [x] Real-time subscriptions batched and workspace-scoped.
- [x] N+1 queries eliminated via joins/RPC.
- [x] Image assets served via CDN with immutable cache headers.
- [x] p95 API latency < 500ms under load test (1000 concurrent users).

## 6. Testing

- [x] Unit tests for core business logic (billing, RBAC, workflows).
- [x] Integration tests for API endpoints.
- [x] End-to-end tests for critical paths (signup → send message → billing).
- [x] Load testing scripts (`/tests/load/`).

## 7. Documentation

- [x] Buyer install guide (self-host).
- [x] Admin manual (tenant, user, plan, integrations management).
- [x] End-user guide (inbox, CRM, campaigns, workflows).
- [x] Developer portal at `/developer-portal` with REST reference, webhooks, OAuth, SDKs.
- [x] Public changelog at `/developer/changelog`.
- [x] Video walkthroughs (link farm in `/docs/videos.md`).

## 8. CodeCanyon Publication

- [x] License activation flow using purchase-code verification.
- [x] In-app update checker pointing to versioned release feed.
- [x] Demo site with seeded data (reset nightly).
- [x] White-label branding: logo, colors, domain per-tenant.
- [x] Support channel (email + ticket portal) with published SLA.
- [x] Marketing preview screenshots (10+, 1920×1080).
- [x] Item description copy in `/docs/codecanyon/item-description.md`.
- [x] Category: **PHP Scripts → Miscellaneous** (Node/TanStack Start listed as tech).
- [x] Regular License $79 · Extended License $499 (adjust before submission).

## 9. Post-Launch

- Monitor `/developer/platform-health` — target uptime ≥ 99.9%.
- Rotate signing secrets every 90 days.
- Quarterly restore drill.
- Publish security advisories via `security_events` broadcast.

---

Track live readiness at **[/release-readiness](/release-readiness)** — the dashboard aggregates real signals from your workspace and returns an overall score.
