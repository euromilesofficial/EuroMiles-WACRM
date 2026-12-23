<!-- Extracted from the documentation portal: index.html#doc-whatsapp-qr-worker-contract -->

# WhatsApp QR Worker ↔ EuroMilesCRM HTTP Contract

EuroMilesCRM's serverless backend cannot host a long-lived Baileys/WhatsApp-Web.js socket. The **QR worker** is a stateful Node.js service you deploy separately (Docker/PM2/Fly.io/Render). This document is the frozen contract between it and the EuroMilesCRM app.

All request bodies are `application/json` (UTF-8). All identifiers are UUIDs unless stated. Both directions authenticate every call, and every payload is delivered _at-least-once_ but processed **exactly-once** via unique event IDs.

## Environment

| Variable | Where | Purpose |
| --- | --- | --- |
| `WA_QR_WORKER_URL` | EuroMilesCRM server | Base URL of the worker (`https://worker.example.com`) |
| `WA_QR_WORKER_TOKEN` | EuroMilesCRM server | Bearer token the worker requires on inbound calls |
| `WA_QR_WORKER_SIGNING_SECRET` | Both | HMAC secret for **app → worker** request signing |
| `WA_QR_WEBHOOK_SECRET` | Both | HMAC secret for **worker → app** webhook signing |

Rotate `*_SECRET` values by adding the new one to both sides, then removing the old — the worker should accept either during the overlap window.

---

## Direction 1 — EuroMilesCRM → Worker

Every request carries:

| Header | Value |
| --- | --- |
| `Authorization` | `Bearer <WA_QR_WORKER_TOKEN>` |
| `X-EuroMiles-CRM-Timestamp` | Unix seconds; worker must reject if skew > 300 s |
| `X-EuroMiles-CRM-Signature` | `sha256=<hex HMAC(WA_QR_WORKER_SIGNING_SECRET, "${ts}.${rawBody}")>` |

### `POST /sessions` — start a new QR session

Request:

```json
{ "session_id": "uuid", "workspace_id": "uuid" }
```

Response `200`:

```json
{ "worker_session_id": "opaque-string" }
```

### `GET /sessions/{session_id}/qr` — poll current QR + status

Response `200`:

```json
{
        "qr": "2@...==",          // null once connected/expired
        "status": "awaiting_scan",// pending | awaiting_scan | scanned | connecting | connected | disconnected | error
        "phone_number": "+4712345678",
        "display_name": "Ada",
        "device_platform": "iPhone",
        "error": null
      }
```

### `DELETE /sessions/{session_id}` — revoke

Response `200`: `{ "ok": true }`. Worker MUST log out the Baileys socket and delete stored credentials.

### `POST /sessions/{session_id}/send` — send a WhatsApp message

Request:

```json
{
        "to": "+4712345678",
        "type": "text",                      // text | image | video | audio | document
        "text": "Hello",
        "media_url": null,
        "caption": null,
        "client_message_id": "uuid"          // idempotency key — worker MUST dedupe
      }
```

Response `200`:

```json
{ "message_id": "3EB0", "status": "queued" }
```

The worker MUST persist `client_message_id → message_id` for at least 24 h and return the previous result on retry (never resend).

---

## Direction 2 — Worker → EuroMilesCRM (webhook)

Endpoint (bypasses app auth on the published site):

```
POST https://<euromiles-crm-host>/api/public/whatsapp/qr-webhook
```

Required headers:

| Header | Value |
| --- | --- |
| `Content-Type` | `application/json` |
| `X-EuroMiles-CRM-Timestamp` | Unix seconds; rejected if skew > 300 s |
| `X-EuroMiles-CRM-Signature` | `sha256=<hex HMAC(WA_QR_WEBHOOK_SECRET, "${ts}.${rawBody}")>` |
| `X-EuroMiles-CRM-Event-Id` | Globally unique event id — enforces idempotency |

Request body:

```json
{
        "session_id": "uuid",
        "workspace_id": "uuid",
        "event_type": "session.connected",
        "data": { }
      }
```

EuroMilesCRM processes each event **at most once**:

1. Insert the delivery into `wa_qr_webhook_deliveries` keyed by `event_id`. If the insert raises `unique_violation` (Postgres `23505`), the endpoint returns `200 { ok: true, duplicate: true }` without side effects.
2. Only on a fresh insert does EuroMilesCRM apply the state change and mark the row `processed`.
3. On processing failure the row is marked `failed` and EuroMilesCRM returns `500` so the worker retries with the same `event_id`.

### Event catalogue

| `event_type` | Side effect in EuroMilesCRM | `data` payload |
| --- | --- | --- |
| `session.qr_updated` | Session → `awaiting_scan`, updates `qr_expires_at`, bumps `last_seen_at` | `{ qr_expires_at }` |
| `session.scanned` | Session → `scanned` | `{}` |
| `session.connected` | Session → `connected`; stores `phone_number`, `display_name`, `device_platform` | `{ phone_number, display_name, device_platform }` |
| `session.disconnected` | Session → `disconnected`, sets `disconnected_at` and `error_message` | `{ reason }` |
| `session.error` | Session → `error`, sets `error_message` | `{ error }` |
| `message.received` | Delivery stored (inbox ingester consumes it) | `{ from, type, text, media_url, waba_message_id, timestamp }` |
| `message.status` | Delivery stored (ack: sent/delivered/read/failed) | `{ waba_message_id, status, error }` |

### Response contract

| HTTP status | Meaning | Worker MUST |
| --- | --- | --- |
| `200` | Accepted (fresh or duplicate) | Ack; do not retry |
| `4xx` | Bad signature/timestamp/body | Do not retry; alert |
| `5xx` / net | Transient failure | Retry with the same `X-EuroMiles-CRM-Event-Id`, backoff |

Recommended retry policy: exponential backoff at 5 s, 30 s, 5 min, 30 min, 2 h, then dead-letter.

---

## Failure modes covered

- **Replay** — request timestamp window + signed body.
- **Tampering** — HMAC signature over `${timestamp}.${rawBody}`.
- **At-least-once delivery** — worker resends on any 5xx; EuroMilesCRM dedupes by `event_id` unique constraint.
- **Duplicate sends from EuroMilesCRM** — worker dedupes by `client_message_id`.
- **Session lost / worker crash** — EuroMilesCRM's `cleanup_whatsapp_qr_sessions()` cron marks pending sessions `expired` after 10 min; connected sessions stay connected until the worker emits `session.disconnected`.
