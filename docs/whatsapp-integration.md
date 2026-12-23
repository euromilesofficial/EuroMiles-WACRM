<!-- Extracted from the documentation portal: index.html#doc-whatsapp-integration -->

# WhatsApp Cloud API Integration

Enterprise messaging stack built on the official Meta WhatsApp Cloud API with a provider abstraction that lets additional channel providers slot in without touching call sites.

## Architecture

```
       ┌───────────────────────────────┐
Meta Cloud ─▶│  /api/public/webhooks/whatsapp│──▶ webhook_events (HMAC + SHA-256 idempotency)
             └───────────────────────────────┘
                              │  pg_cron every minute
                              ▼
             ┌───────────────────────────────┐
             │/api/public/hooks/process-webhooks│──▶ conversations / messages / statuses
             └───────────────────────────────┘

Compose ──▶ send.functions.ts ──▶ message_outbox ──▶ /hooks/process-outbox ──▶ Provider (WhatsApp Cloud)
                                                     │
                                                     └── retries w/ exponential backoff + dead-letter
```

## Modules (`src/lib/messaging/`)

| File | Purpose |
| --- | --- |
| `types.ts` | Provider-agnostic message + payload types |
| `errors.ts` | `ProviderError`, `computeBackoffMs` |
| `registry.server.ts` | Provider registry, credential loader |
| `providers/whatsapp-cloud.server.ts` | Meta Cloud API implementation |
| `builders.ts` | Typed message builders (text, media, interactive, template) |
| `send.functions.ts` | Public server fns for sending / scheduling |
| `queue.server.ts` | Outbox worker (SKIP LOCKED, backoff, dead-letter) |
| `webhook.server.ts` | HMAC verification + idempotent enqueue |
| `media.server.ts` / `media.functions.ts` / `media.client.ts` | Upload, download, signed URLs, WebP conversion |
| `templates.server.ts` / `templates.functions.ts` | Bidirectional Meta template sync |
| `sync.server.ts` / `sync.functions.ts` | Incremental syncs w/ cursor & idempotency |
| `monitoring.functions.ts` | KPIs, throughput, logs |
| `scheduler.server.ts` | Scheduled-message dispatch |

## Server routes

- `POST /api/public/webhooks/whatsapp` — Meta webhook receiver
- `POST /api/public/hooks/process-outbox` — drain outbox (cron: `* * * * *`)
- `POST /api/public/hooks/process-webhooks` — drain webhook queue (cron: `* * * * *`)
- `POST /api/public/hooks/process-scheduled` — send-at-time messages (cron: `* * * * *`)
- `POST /api/public/hooks/flush-scheduled-messages` — composer drafts (cron: `* * * * *`)
- `POST /api/public/hooks/run-scheduled-syncs` — contacts / templates / statuses (cron: `*/5 * * * *`)
- `POST /api/public/hooks/cleanup-media` — expired media (cron: `17 * * * *`)

All hooks are idempotent, claim rows with `FOR UPDATE SKIP LOCKED`, and exit fast when the queue is empty.

## Security

- Webhooks require valid `x-hub-signature-256` HMAC-SHA256; timing-safe compare
- Provider tokens encrypted at rest, decrypted only inside server handlers
- Every table has RLS scoped to `workspace_id` + `is_workspace_member`
- Media served through short-lived signed URLs, never public buckets
- Rate limits + IP allowlists available via the Enterprise Security panel
- Bearer-attached `createServerFn` for all authenticated calls

## Extending with a new provider

1. Implement the `Provider` contract in `providers/<name>.server.ts`
2. Register it in `registry.server.ts`
3. Add credentials via `accounts.functions.ts`; existing UI, outbox, and webhook engines work unchanged.

## Reliability guarantees

- At-least-once outbound delivery via outbox + retries (dedupe by `external_message_id`)
- At-least-once webhook processing with SHA-256 payload idempotency
- Exponential backoff (`computeBackoffMs`) bounded by `max_attempts`
- Dead-letter queue surfaced in Monitoring dashboard

## What's next

The engine is ready for AI layers (auto-reply, routing, summarisation, sentiment), which will plug into `send.functions.ts` on the outbound side and the webhook processor on the inbound side.
