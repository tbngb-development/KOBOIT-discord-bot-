# KOOI Discord Notification Service

Independently deployable **internal** notification service for the KOOI SaaS
platform. Discord is a notification surface only — KOOI remains the source of
truth for all business data and lifecycle state.

> **Current scope: Phase 4 — `payment.completed` delivery end-to-end.**
> Other event types are acknowledged without enqueue until their contracts and
> templates are added in later slices.

---

## Phase 4 decisions

| Decision | Rationale |
|---|---|
| HMAC over **raw bytes**, not parsed JSON | Recomputing from parsed JSON is unreliable (key order, whitespace). `express.json({ verify })` captures the exact bytes. |
| Signature = `HMAC_SHA256(secret, "<timestamp>.<rawBytes>")` + 5-minute replay window | Authenticates the KOOI backend and limits replay. Constant-time comparison via `timingSafeEqual`. |
| Header names `x-kooi-timestamp` / `x-kooi-signature` | Deliberately distinct from provider→KOOI webhooks (`x-webhook-secret`, Razorpay signatures). |
| `eventSink` seam in `createApp` | HTTP ingest stays decoupled from delivery. `server.ts` injects the real pipeline; tests inject fakes. |
| Redis via BullMQ as **transport only** | Distinct prefix `{discord}` and queue `discord-delivery`. No delivery-status keys, no Postgres delivery table. |
| In-memory dedupe with TTL | Process-local `Map`; no Redis/DB dedupe records. Deterministic event IDs + Phase 5 outbox give durability later. |
| Sensitive-data deny-list **before** Zod | Runs on raw `data`, so smuggled unknown keys (phone, transcript, recording, secrets, CSV, raw URLs, Cloudinary URLs) are caught even though Zod would strip them. |
| Supported events only; unknown acknowledged | `campaign.*`, `batch.*`, `wallet.*`, etc. are logged and skipped (no enqueue) so the backend is never blocked by this service knowing one event type. |
| Money displayed from integer paisa | `49900` paise → `₹499.00`. Currency-aware formatting in the template. |
| Least privilege: `GatewayIntentBits.Guilds` only | No privileged intents; no message/member reading. Bot permissions: View Channels + Send Messages + Embed Links (`19456`). |
| No delivery persistence | Status lives in structured Winston logs. After final retry failure a system-channel embed is posted. |

### Event routing

| Prefix | Channel config key |
|---|---|
| `payment.*`, `wallet.*` | `DISCORD_CHANNEL_PAYMENTS` |
| `campaign.*` | `DISCORD_CHANNEL_CAMPAIGNS` |
| `batch.*` | `DISCORD_CHANNEL_BATCHES` |
| `system.*` | `DISCORD_CHANNEL_SYSTEM` |

### Delivery pipeline order

1. Raw sensitive-data deny-list
2. Typed contract resolution (`payment.completed` v1 only for now)
3. In-memory dedupe (`eventId`, TTL)
4. Channel routing
5. Embed rendering (allow-listed fields only)
6. Enqueue to BullMQ

Retry/backoff and the final-failure system alert are owned by the worker.

---

## Project structure

```
discord-notification-service/
├── src/
│   ├── app.ts                        # Express app factory (DI seam)
│   ├── server.ts                     # bootstrap: pipeline, producer, worker, Discord, shutdown
│   ├── config/env.ts                 # validated configuration (Redis + dedupe included)
│   ├── discord/
│   │   ├── discord-client.ts         # DiscordGateway seam + sendEmbed + discord.js impl
│   │   ├── embed.types.ts            # serializable embed DTO
│   ├── errors/app-error.ts           # HTTP-mappable error types
│   ├── events/
│   │   ├── contracts/payment-completed.ts  # typed Zod contract
│   │   ├── event-contracts.ts        # resolves supported event types
│   │   ├── event-validator.ts        # generic versioned envelope validation + EventSink
│   │   ├── routing.ts                # event type -> channel; dashboard URL builder
│   │   ├── sensitive-data.ts         # deny-list guard
│   │   └── webhook.routes.ts         # POST /api/v1/events
│   ├── health/health.routes.ts       # GET /health, GET /health/ready
│   ├── logging/logger.ts             # Winston JSON logger
│   ├── middleware/
│   │   ├── verify-kooi-signature.ts
│   │   └── error-handler.ts
│   ├── queue/delivery-queue.ts       # BullMQ producer, worker, processor, failure handler
│   ├── server/shutdown.ts            # idempotent graceful shutdown
│   ├── services/
│   │   ├── event-delivery-pipeline.ts
│   │   └── idempotency.ts
│   ├── templates/payment-completed.template.ts
│   └── types/express.d.ts            # Request.rawBody augmentation
├── tests/                            # Vitest + supertest (13 files, 90 tests)
├── .env.example
├── vitest.config.mts
└── tsconfig.json
```

---

## Endpoints

| Method | Path | Auth | Response |
|---|---|---|---|
| `GET` | `/health` | public | `200` liveness payload (service, version, timestamp) |
| `GET` | `/health/ready` | public | `200 { status: "ready" }` when Discord is ready, else `503 { status: "not_ready" }` |
| `POST` | `/api/v1/events` | HMAC-SHA256 | `202` accepted, `401` bad signature, `400` invalid envelope/contract |

### Signing a webhook

```ts
import { createHmac } from "node:crypto";

const timestamp = String(Date.now());
const raw = JSON.stringify(event);
const signature = createHmac("sha256", process.env.KOOI_WEBHOOK_SECRET!)
  .update(`${timestamp}.`)
  .update(Buffer.from(raw, "utf8"))
  .digest("hex");

await fetch("http://localhost:3005/api/v1/events", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-kooi-timestamp": timestamp,
    "x-kooi-signature": signature,
  },
  body: raw,
});
```

`payment.completed` v1 contract:

```json
{
  "eventId": "payment.completed:recharge-1:success",
  "eventType": "payment.completed",
  "eventVersion": 1,
  "occurredAt": "2026-11-17T10:00:00.000Z",
  "tenantId": "tenant-1",
  "source": "kooi-backend",
  "data": {
    "tenantName": "Acme Motors",
    "tenantId": "tenant-1",
    "rechargeId": "recharge-1",
    "razorpayOrderId": "order_ABC123",
    "razorpayPaymentId": "pay_XYZ789",
    "amountPaisa": 49900,
    "currency": "INR",
    "purpose": "WALLET_TOPUP",
    "paymentMethod": "upi",
    "dashboardPath": "/billing"
  }
}
```

`purpose` ∈ `ONBOARDING | WALLET_TOPUP`. `dashboardPath` must start with `/`
and is composed with `FRONTEND_URL` (e.g. `http://localhost:3001/billing`).

---

## Local setup

1. `npm install`
2. `cp .env.example .env` and fill the real values.
   - `DISCORD_BOT_TOKEN` and `KOOI_WEBHOOK_SECRET` are secrets — never commit or paste them.
   - Generate the shared secret with `openssl rand -hex 32`. The **same** value is added to the KOOI backend in Phase 5.
   - `REDIS_URL` must point at a reachable Redis instance (transport only).
3. The bot must already be invited to guild `1548304381080772660` with View Channels + Send Messages + Embed Links.
4. Start a Redis instance reachable at `REDIS_URL` (job transport only — no
   delivery-status keys are written).
5. `npm run dev`

### Troubleshooting: `BullMQ could not load the optional 'ioredis' package`

BullMQ 6.x treats Redis drivers as **optional peer dependencies**. If `ioredis`
is missing, the `Queue`/`Worker` constructors throw at startup (tests still pass
because they use a fake producer and never construct a real queue).

- Fix: keep `ioredis` installed as a declared dependency (`npm install ioredis`).
  It is listed in `package.json` `dependencies` (`>=5.0.0` peer range; v6 works).
- The "native ESM" hint in that error does **not** apply here — this service is
  CommonJS (`package.json` has no `"type": "module"`), so plain connection
  options from `parseRedisConnection()` are fine.
- After installing, **restart** `npm run dev` (tsx watch does not reload on a
  new dependency).
- If the ioredis error is gone but you now see `ECONNREFUSED`, the driver is
  loading correctly and Redis itself is not reachable — start Redis or fix
  `REDIS_URL`.

### Phase 5 — backend publisher wiring

The KOOI backend emits `payment.completed` from `CompletePaymentUseCase` via
`HttpDiscordEventsPublisher`. Add these to the **backend** `.env`:

```bash
DISCORD_NOTIFICATIONS_ENABLED=true
DISCORD_NOTIFICATION_SERVICE_URL=http://localhost:3005
DISCORD_WEBHOOK_SECRET=<same value as this service's KOOI_WEBHOOK_SECRET>
DISCORD_NOTIFICATION_TIMEOUT_MS=3000
```

Publishing is a no-op unless `DISCORD_NOTIFICATIONS_ENABLED=true` **and** the
secret is non-empty. Publish failures are logged only — they never fail the
payment. The backend signs with
`HMAC_SHA256(secret, "<x-kooi-timestamp>.<exact raw JSON bytes>")`, matching
`src/middleware/verify-kooi-signature.ts`.

The same publisher now also emits `batch.uploaded` from
`EnqueueBatchUploadUseCase` on both the CSV and manual upload paths. It is
routed to `#batch-notifications` with an allow-listed data set (tenant,
campaign, batch IDs/names, status, provider, relative dashboard path) — never
phone numbers, CSV contents, or raw file URLs.

---

## Testing instructions

```bash
npm test       # 101 tests across 15 files, all should pass
npm run build  # TypeScript compile check
```

No real Discord token, Redis, or KOOI backend is required for tests — all tests
use fakes and a fixed test secret.

What the suite proves:

- **Phase 3 baseline:** config fails fast; HMAC accepts valid/tampered/stale/
  future/non-hex cases correctly; `202`/`400`/`401` responses; health routes;
  idempotent shutdown.
- **Contracts:** `payment.completed` and `batch.uploaded` resolve typed; wrong
  version, negative/fractional amount, unknown purpose/status/provider, relative
  path without `/`, and missing required fields are rejected.
- **Sensitive data:** phone keys/values, transcript, recording, API keys,
  secrets, CSV contents, raw file URLs, Cloudinary URLs and arbitrary `http(s)`
  URLs rejected — including nested objects.
- **Dedupe:** only repeated IDs flagged; forgotten after TTL.
- **Routing:** all `payment.*`/`wallet.*`, `campaign.*`, `batch.*`, `system.*`
  prefixes mapped; dashboard URL joined correctly.
- **Template:** allow-listed fields rendered for both events, `₹499.00`
  formatting, optional Razorpay fields omitted, no sensitive strings serialized.
- **Queue:** processor sends to routed channel and logs message id/attempt;
  failures propagate for BullMQ retry; final-attempt system alert posted and
  alert failures swallowed; Redis URL parsed (host/port/password/db).
- **Pipeline:** validate → resolve → dedupe → route → render → enqueue order;
  duplicates/unknown events skipped; sensitive/broken events rejected before
  enqueue; enqueue failures propagated.

### Manual smoke test (needs configured bot + Redis)

```bash
curl http://localhost:3005/health
curl -i http://localhost:3005/health/ready
curl -i -X POST http://localhost:3005/api/v1/events \
  -H 'content-type: application/json' \
  -d '{}'   # expect 401 (unsigned)
```

With a valid signature and the `payment.completed` payload above, expect a
`💰 Payment received` embed in `#payment-notifications` after the worker picks
up the job.

### Testing `batch.uploaded`

With both services running, Redis up, and the backend env vars above set:

1. Upload a CSV/XLSX via `POST /v1/campaigns/:campaignId/batches` (or the manual
   JSON path `POST /v1/campaigns/:campaignId/batches/manual`).
2. Expect a `📥 Batch uploaded` embed in `#batch-notifications` with the tenant,
   campaign, generated batch name, `PROCESSING` status, provider, and a
   dashboard link.
3. Repeat with the notification service stopped — the upload must still succeed;
   the backend only logs `failed to publish KOOI event`.
4. Send a `batch.uploaded` event with a phone key or `rawFileUrl` and confirm it
   is rejected by the sensitive-data guard before enqueue.

---

## Not included until later phases

- **Phase 5 remainder:** outbox/relay for durable delivery; then `batch.completed`,
  `batch.failed`, and `wallet.low_balance` (from active
  `PlanVersion.lowBalanceThreshold` crossing/re-arm semantics).
- **Phase 6:** failure/duplicate/downtime/rate-limit test matrix.
- **Phase 7:** PM2, Nginx/TLS, VPS secrets and restart policy.

Stop here for approval before starting Phase 5.
