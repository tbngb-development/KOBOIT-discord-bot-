# KOOI Discord Notification Service

Independently deployable **internal** notification service for the KOOI SaaS
platform. Discord is a notification surface only — KOOI remains the source of
truth for all business data and lifecycle state.

> **Current scope: seven registered event contracts with Phase 6 verification.**
> Unknown/future event types are acknowledged without enqueue.

---

## Architecture decisions

| Decision | Rationale |
|---|---|
| HMAC over **raw bytes**, not parsed JSON | Recomputing from parsed JSON is unreliable (key order, whitespace). `express.json({ verify })` captures the exact bytes. |
| Signature = `HMAC_SHA256(secret, "<timestamp>.<rawBytes>")` + 5-minute replay window | Authenticates the KOOI backend and limits replay. Constant-time comparison via `timingSafeEqual`. |
| Header names `x-kooi-timestamp` / `x-kooi-signature` | Deliberately distinct from provider→KOOI webhooks (`x-webhook-secret`, Razorpay signatures). |
| `eventSink` seam in `createApp` | HTTP ingest stays decoupled from delivery. `server.ts` injects the real pipeline; tests inject fakes. |
| Redis via BullMQ as **transport only** | Distinct prefix `{discord}` and queue `discord-delivery`. No delivery-status keys, no Postgres delivery table. |
| In-memory dedupe with TTL | Process-local `Map`; no Redis/DB dedupe records. Deterministic event IDs and the backend outbox provide durability while this process discards its cache. |
| Sensitive-data deny-list **before** Zod | Runs on raw `data`, so smuggled unknown keys (phone, transcript, recording, secrets, CSV, raw URLs, Cloudinary URLs) are caught even though Zod would strip them. |
| Supported events only; unknown acknowledged | `payment.completed`, `batch.uploaded`, `batch.completed`, `batch.failed`, `campaign.created`, `campaign.completed`, and `wallet.low_balance` are registered; other event types are logged and skipped (no enqueue). |
| Money displayed from integer paisa | `49900` paise → `₹499.00`. Currency-aware formatting in the template. |
| Environment label from the envelope, service fallback | The backend stamps `environment` on every event; the service falls back to `APP_ENV` when it is missing (legacy outbox rows), and normalizes unknown labels instead of rejecting them so a bad row cannot poison the relay. |
| Least privilege: `GatewayIntentBits.Guilds` only | No privileged intents; no message/member reading. Bot permissions: View Channels + Send Messages + Embed Links + Mention Roles (`150528`). |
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
2. Typed contract resolution (registered v1 contracts)
3. In-memory dedupe (`eventId`, TTL)
4. Channel routing
5. Embed rendering (allow-listed fields only)
6. Environment footer badge (`KOOI internal notification • STAGING`)
7. Enqueue to BullMQ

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
│   │   ├── contracts/                # five typed Zod contracts
│   │   ├── event-contracts.ts        # resolves registered event types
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
│   ├── templates/                    # five allow-listed embed templates
│   └── types/express.d.ts            # Request.rawBody augmentation
├── tests/                            # Vitest + supertest (24 files, 175 tests)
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
  "environment": "staging",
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

`environment` is optional and limited to `local-dev | development | staging |
production`. Every embed footer is suffixed with the label, e.g.
`KOOI internal notification • STAGING`. When the field is absent or unknown,
the service uses its own `APP_ENV` (then `NODE_ENV`, defaulting to
`development`). The delivery-failure alert is labelled the same way.

### Registered events

| Event type | Channel config | Backend condition |
|---|---|---|
| `payment.completed` | payments | Payment captured successfully |
| `batch.uploaded` | batches | Batch accepted for processing |
| `batch.completed` | batches | Provider finalization completed |
| `batch.failed` | batches | Processing failed; user-friendly reason only |
| `campaign.created` | campaigns | Campaign persisted in DRAFT (Bolna or Sarvam) |
| `campaign.completed` | campaigns | Campaign reached terminal COMPLETED state |
| `wallet.low_balance` | payments | Active-plan threshold crossing; re-arms after recovery |

### Role pings

A real ping is sent as `<@&roleId>` in the message content, with
`allowedMentions.parse: []` and `roles` restricted to the configured IDs. This
prevents `@everyone`, `@here`, or unlisted roles from being pinged by text inside
an embed. Embed-only mentions are deliberately avoided because they do not
notify Discord users.

| Event prefix | Role ping |
|---|---|
| `payment.*`, `wallet.*` | `DISCORD_ROLE_ADMIN` |
| `batch.*`, `campaign.*` | `DISCORD_ROLE_DEVELOPER` |
| `system.*` (including final delivery failure alerts) | both roles |

An unset role ID simply skips that ping; delivery still succeeds. The bot needs
the **Mention @everyone, @here and All Roles** permission bit for pings to work.

---

## Local setup

1. `npm install`
2. `cp .env.example .env` and fill the real values.
   - `DISCORD_BOT_TOKEN` and `KOOI_WEBHOOK_SECRET` are secrets — never commit or paste them.
   - Generate the shared secret with `openssl rand -hex 32`. The **same** value is added to the KOOI backend as `DISCORD_WEBHOOK_SECRET`.
   - `REDIS_URL` must point at a reachable Redis instance (transport only).
   - Set `APP_ENV` to `local-dev` on a developer machine, `staging` or `production` on deployed hosts. It labels every embed footer.
3. The bot must already be invited to guild `1548304381080772660` with View Channels + Send Messages + Embed Links + Mention Roles (permissions integer `150528`). Fill `DISCORD_ROLE_ADMIN` and `DISCORD_ROLE_DEVELOPER` to enable pings.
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

### Backend publisher wiring

The KOOI backend emits all seven registered events through a shared publisher.
By default the envelope is appended to the Postgres `DiscordEventOutbox` and a
polling relay signs and POSTs it; set `DISCORD_OUTBOX_ENABLED=false` to use the
direct HTTP publisher instead. Add these to the **backend** `.env`:

```bash
DISCORD_NOTIFICATIONS_ENABLED=true
DISCORD_NOTIFICATION_SERVICE_URL=http://localhost:3005
DISCORD_WEBHOOK_SECRET=<same value as this service's KOOI_WEBHOOK_SECRET>
DISCORD_NOTIFICATION_TIMEOUT_MS=3000
DISCORD_OUTBOX_ENABLED=true
DISCORD_OUTBOX_POLL_MS=5000
DISCORD_OUTBOX_BATCH_SIZE=50
# Deployment label stamped on every event: local-dev | development | staging | production
# Falls back to NODE_ENV when unset, then "development".
APP_ENV=local-dev
```

Publishing is a no-op unless `DISCORD_NOTIFICATIONS_ENABLED=true` **and** the
secret is non-empty. Outbox append failures and relay transport failures are
logged, never propagated to the business operation. The backend signs with
`HMAC_SHA256(secret, "<x-kooi-timestamp>.<exact raw JSON bytes>")`, matching
`src/middleware/verify-kooi-signature.ts`.

Emission points: `payment.completed` after successful capture, `batch.uploaded`
after batch acceptance, `batch.completed`/`batch.failed` after the batch worker
reaches a terminal state, `campaign.created` after a campaign is persisted,
`campaign.completed` on the first transition to COMPLETED (manual status update,
Sarvam lifecycle sync, or webhook settlement), and `wallet.low_balance` on the
active-plan threshold crossing. Batch failure payloads contain only the
user-friendly reason; no technical error, phone number, CSV content, recording,
transcript, or raw file URL is sent.

---

## Testing instructions

```bash
npm test       # 202 tests across 28 files, all should pass
npm run build  # TypeScript compile check
```

No real Discord token, Redis, or KOOI backend is required for tests — all tests
use fakes and a fixed test secret.

What the suite proves:

- **Baseline:** config fails fast; HMAC accepts valid requests and rejects
  tampered, stale, future, malformed, and non-hex signatures; health routes and
  graceful shutdown work.
- **Contracts:** all seven registered events resolve to typed v1 contracts;
  invalid versions, amounts, statuses, providers, paths, and missing fields are
  rejected.
- **Sensitive data:** phone keys/values, transcripts, recordings, API keys,
  secrets, CSV contents, raw file URLs, Cloudinary URLs, and arbitrary `http(s)`
  URLs are rejected — including nested objects.
- **Dedupe:** only repeated IDs are skipped; entries expire after the TTL.
- **Routing:** all `payment.*`/`wallet.*`, `campaign.*`, `batch.*`, and
  `system.*` prefixes map to configured channels; dashboard URLs join correctly.
- **Role pings:** domain-based role resolution, exact `<@&roleId>` content,
  `allowedMentions` restricted to those roles, no-role fallback, and both roles
  on final-failure alerts are covered.
- **Templates:** all seven embeds use allow-listed fields, `₹499.00` formatting,
  and no sensitive strings.
- **Environment labels:** `APP_ENV` parsing and fallbacks; the footer badge is
  appended once and never duplicated; the pipeline stamps the event's label and
  falls back to the service environment for unknown or missing values; the
  delivery-failure alert carries the label too.
- **Queue:** processor sends to the routed channel and logs the message ID;
  failures propagate for retry; final-attempt system alerts are posted and
  alert failures are swallowed; bounded exponential backoff is configured for
  rate limits and outages.
- **Pipeline:** validate → resolve → dedupe → route → render → enqueue order;
  duplicates and unknown types skip enqueue; sensitive/broken events are
  rejected; enqueue failures propagate.
- **Phase 6 integration/security:** signed HTTP requests reach the queue for all
  seven events; duplicate IDs produce one job; swapped bodies get `401`;
  signed sensitive data gets `400`; queue outages return `500` without crashing;
  the bot opens only the non-privileged `Guilds` intent.

The backend suite separately covers outbox append, relay retry/deferral, 429
surfacing, business-operation isolation during notification failures, and the
`batch.completed` / `batch.failed` / `campaign.created` / `campaign.completed` /
`wallet.low_balance` emission rules.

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
3. Repeat with the notification service stopped — the upload must still succeed.
   With the outbox enabled, the relay logs `Discord outbox delivery deferred`
   and retries on the next tick; with direct publishing, the backend logs
   `failed to publish KOOI event`.
4. Send a `batch.uploaded` event with a phone key or `rawFileUrl` and confirm it
   is rejected by the sensitive-data guard before enqueue.

---

## Deployment

Production hosting is documented separately from the KOOI API runbook in
[`docs/hosting/HOST-PRODUCTION.md`](docs/hosting/HOST-PRODUCTION.md).

Summary: the service runs on the shared VPS at `/srv/apps/notification-hub`,
binds to `127.0.0.1:3005` (no Nginx, DNS, or TLS), runs under PM2 as a single
`kooi-discord-notifications` instance, and uses the backend Redis instance with
`REDIS_PREFIX={discord:production}`. The backend reaches it at
`http://127.0.0.1:3005` and signs every envelope with the shared
`KOOI_WEBHOOK_SECRET`.

## Remaining rollout prerequisites

- Discord Admin and Developer role IDs still need to be supplied for the final
  channel-access review. The service only posts to the four approved internal
  channel IDs, uses no privileged intents, and never reads messages or member
  data.
- **Phase 7:** Hosting, PM2, VPS secrets, and restart policy are captured in
  [`docs/hosting/HOST-PRODUCTION.md`](docs/hosting/HOST-PRODUCTION.md). No
  Nginx/TLS is required because the service is loopback-only.
