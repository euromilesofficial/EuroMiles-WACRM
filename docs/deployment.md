<!-- Extracted from the documentation portal: index.html#doc-deployment -->

# EuroMilesCRM — Deployment Guide

Enterprise-grade deployment infrastructure. Ships as **Docker images** and is horizontally scalable behind any reverse proxy or Kubernetes ingress.

---

## 1. Artifacts

| File | Purpose |
| --- | --- |
| `Dockerfile` | Multi-stage production image (Node 20, non-root, HEALTHCHECK) |
| `Dockerfile.dev` | Hot-reload dev image (Vite on :8080) |
| `.dockerignore` | Keeps build context lean |
| `docker-compose.yml` | Production stack (app + nginx) |
| `docker-compose.dev.yml` | Local dev |
| `docker-compose.staging.yml` | Staging overrides (merge on top of prod) |
| `deploy/nginx/*` | Reverse proxy: TLS, HSTS, rate-limits, static caching |
| `.env.example` | Complete env-var reference |
| `.github/workflows/ci-cd.yml` | Typecheck → build → multi-arch image → deploy hooks |
| `src/routes/api/public/health.ts` | Liveness probe (fast, no deps) |
| `src/routes/api/public/health.ready.ts` | Readiness probe (checks deps) |

---

## 2. Environment Management

Three files, one template:

```
.env.example         # committed template
      .env.development     # local (git-ignored)
      .env.staging         # staging (git-ignored, or platform secret store)
      .env.production      # production (git-ignored, or platform secret store)
```

Rules:

- `VITE_*` values are baked into the client bundle at **build time** — never put secrets there.
- Server-only vars (`SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, ) are read at **runtime** and must never be shipped to the browser.
- Generate high-entropy secrets: `openssl rand -hex 32`.
- Never commit real values. `.env*` files are in `.gitignore` and `.dockerignore`.

### Secret stores (recommended per platform)

| Platform | Store |
| --- | --- |
| Docker Swarm | `docker secret` mounted at `/run/secrets/*` |
| Kubernetes | `Secret` + `envFrom` (or External Secrets Operator → AWS/GCP/Vault) |
| AWS ECS/Fargate | SSM Parameter Store or Secrets Manager |
| Google Cloud Run | Secret Manager (mounted as env) |
| Fly.io | `fly secrets set` |
| Railway / Render | Native env-var UI |
| Self-hosted | `.env.production` (chmod 600, root-owned) or HashiCorp Vault |

---

## 3. Configurations

### Development

```bash
cp .env.example .env.development
      docker compose -f docker-compose.dev.yml up
      # → http://localhost:8080  (HMR enabled)
```

### Staging

```bash
cp .env.example .env.staging
      docker compose \
        -f docker-compose.yml \
        -f docker-compose.staging.yml \
        --env-file .env.staging up -d
```

### Production

```bash
cp .env.example .env.production   # fill in real values
      docker compose --env-file .env.production up -d
      docker compose up -d --scale app=4     # horizontal scaling
```

---

## 4. Health & Readiness

| Endpoint | Purpose | Use for |
| --- | --- | --- |
| `GET /api/public/health` | Liveness — process is up | Docker HEALTHCHECK, K8s `livenessProbe`, LB health checks |
| `GET /api/public/health/ready` | Readiness — deps reachable (DB, queue, provider) | K8s `readinessProbe`, blue/green traffic switching |
| `GET /healthz` (nginx) | Edge-level LB probe | Cloud LB / CDN health checks |

Kubernetes example:

```yaml
livenessProbe:
        httpGet: { path: /api/public/health, port: 3000 }
        initialDelaySeconds: 15
        periodSeconds: 30
      readinessProbe:
        httpGet: { path: /api/public/health/ready, port: 3000 }
        initialDelaySeconds: 5
        periodSeconds: 10
```

---

## 5. Reverse Proxy & SSL

`deploy/nginx/` ships a hardened config:

- HTTP → HTTPS 301 redirect
- TLS 1.2 / 1.3, modern ciphers, OCSP stapling, HSTS preload
- Per-IP rate limits: `30r/s` API, `5r/s` auth
- Static assets: 30-day immutable cache
- Security headers: HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy
- WebSocket upgrade support (Supabase Realtime, live dashboards)

### Getting certificates

**Certbot (recommended, self-hosted):**

```bash
docker run --rm -v ./deploy/certs:/etc/letsencrypt/live/app.example.com \
        -v /var/www/certbot:/var/www/certbot \
        certbot/certbot certonly --webroot -w /var/www/certbot \
        -d app.example.com -m ops@example.com --agree-tos -n
```

**Kubernetes:** cert-manager + Let's Encrypt ClusterIssuer. **Cloud LBs:** Terminate TLS at the LB (ALB / GCLB / Cloudflare) and forward HTTP to the app.

---

## 6. Horizontal Scaling

The app is **stateless** — no local session storage, no on-disk caches. Scale freely:

```bash
docker compose up -d --scale app=8
```

Requirements for horizontal scaling:

- Session state in Supabase (default) — already scalable.
- Sticky sessions **not required** for Realtime (Supabase handles it).
- Background jobs run through the DB-backed queue (`workflow_queue`, `campaign_dispatch_queue`, `backup_jobs`) — safe with multiple workers, claims use `FOR UPDATE SKIP LOCKED`.
- File uploads go directly to Supabase Storage (no local disk).

Kubernetes HPA example:

```yaml
apiVersion: autoscaling/v2
      kind: HorizontalPodAutoscaler
      metadata: { name: euromiles-crm-app }
      spec:
        scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: euromiles-crm-app }
        minReplicas: 2
        maxReplicas: 20
        metrics:
          - type: Resource
            resource: { name: cpu, target: { type: Utilization, averageUtilization: 70 } }
```

---

## 7. CI/CD

`.github/workflows/ci-cd.yml`:

1. **lint-and-test** — install, typecheck, build.
2. **docker** — multi-arch (`linux/amd64`, `linux/arm64`) build & push to GHCR with GitHub Actions cache. Tags: branch, SHA, semver.
3. **deploy-staging** — triggers on push to `staging`.
4. **deploy-production** — triggers on `v*` tags.

Wire the deploy steps to your platform: SSH `docker compose pull && up -d`, ArgoCD sync, `kubectl rollout`, Cloud Run deploy, Fly.io, etc.

Required repository secrets: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, plus any platform- specific deploy tokens.

---

## 8. Deployment Targets

### Self-hosted (single host)

```bash
git clone  && cd euromiles-crm
      cp .env.example .env.production && $EDITOR .env.production
      docker compose --env-file .env.production up -d
```

Point DNS at the host, drop certs into `deploy/certs/`, restart the proxy.

### Self-hosted (cluster)

- **Docker Swarm** — `docker stack deploy -c docker-compose.yml euromiles-crm`
- **Kubernetes** — use the image `ghcr.io/<org>/euromiles-crm:<tag>`, mount env as a Secret, expose behind an Ingress (nginx-ingress / Traefik / Istio).
- **Nomad** — `docker` driver, template env from Vault.

### Cloud

| Provider | Notes |
| --- | --- |
| AWS ECS Fargate | Task def with health check `/api/public/health`, ALB TLS termination |
| Google Cloud Run | `--port 3000 --min-instances 1 --cpu-boost`, Secret Manager for env |
| Azure Container Apps | Ingress on 3000, revisions for blue/green |
| Fly.io | `fly launch` — image already listens on `PORT` |
| Railway / Render | Point at the repo; both auto-detect the Dockerfile |
| DigitalOcean App Platform | Component type = Docker, health path `/api/public/health` |

---

## 9. Best Practices

- **Immutable images.** Bake the git SHA into `APP_COMMIT` at build time and redeploy by rolling the image tag, never by editing a live container.
- **Zero-downtime.** Use readiness probes and `strategy: RollingUpdate` (K8s) or `--update-parallelism 1 --update-order start-first` (Swarm).
- **Log to stdout.** Never write logs to disk in the container; let the platform aggregate.
- **Backups run out-of-band.** The Backup Center schedules DB/storage/media backups — do not `docker cp` production data.
- **Rotate secrets quarterly.** `SESSION_SECRET`, `WEBHOOK_SECRET`, `WHATSAPP_APP_SECRET`, `GEMINI_API_KEY`.
- **Monitor the golden signals** via `/monitoring-center` and pipe alerts to PagerDuty / Opsgenie through the provider abstraction.
- **Right-size resources.** Start at 512 MB / 0.5 vCPU per replica; scale on CPU + p95 latency, not RAM.
- **Publish only over TLS.** Never expose port 3000 directly to the internet; always front it with a proxy that terminates HTTPS.
- **Pin base image digests** (`node:20-alpine@sha256:`) for reproducible builds in regulated environments.

---

## 10. Verifying a Deployment

```bash
# Liveness
      curl -sf https://app.example.com/api/public/health | jq

      # Readiness (checks DB/queue/providers)
      curl -sf https://app.example.com/api/public/health/ready | jq

      # Security headers
      curl -sI https://app.example.com | grep -Ei 'strict-transport|x-frame|x-content-type|referrer'

      # Rolling scale test
      docker compose up -d --scale app=6
      docker compose ps
```

If any check fails, inspect `docker compose logs -f app` and `/monitoring-center` before promoting the release.
