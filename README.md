# KOOI Discord Notification Service

Independently deployable **internal** notification service for the KOOI SaaS
platform. Discord is a notification surface only — KOOI remains the source of
truth for all business data and lifecycle state.

> **Current scope: Phase 3 — Foundation only.**
> No event routing, embeds, queue, retries, idempotency store, or delivery
> history exists yet. Those arrive in Phase 4+.

---

## Phase 3 decisions

| Decision | Rationale |
|---|---|
| Separate sibling service, not code inside `express-backend` | Discord downtime must never block KOOI business operations. Independent deploy/restart. |
| HMAC over **raw bytes**, not parsed JSON | Recomputing from parsed JSON is unreliable (key order, whitespace). `express.json({ verify })` captures the exact bytes. |
| Signature = `HMAC_SHA256(secret, "<timestamp>.<rawBytes>")` + 5-minute replay window | Authenticates the KOOI backend and limits replay. Constant-time comparison via `timingSafeEqual`. |
| Header names `x-kooi-timestamp` / `x-kooi-signature` | Deliberately distinct from provider→KOOI webhooks (`x-webhook-secret`, Razorpay signatures). |
| `eventSink` function seam in `createApp` | HTTP ingest is decoupled from delivery. Phase 4 swaps the logging sink for an enqueue step without touching the receiver. |
| `DiscordGateway` interface | Health checks and tests use a fake; no gateway connection required to test HTTP behavior. |
| `loadConfig(env)` is a pure function | Config failures are testable and startup fails fast with a clear variable name. |
| Least privilege: `GatewayIntentBits.Guilds` only | No privileged intents; no message/member reading. Bot permissions: View Channels + Send Messages + Embed Links (`19456`). |
| No delivery persistence | Per decision: status lives in structured Winston logs. No Redis status keys, no Postgres delivery table. |
| No queue yet | Phase 4 introduces BullMQ with a distinct Redis prefix/queue name. Phase 3 has no Redis dependency at all. |

---

## Project structure

```
discord-notification-service/
├── src/
│   ├── app.ts                      # Express app factory (DI seam)
│   ├── server.ts                   # bootstrap: config, logger, Discord login, listen
│   ├── config/env.ts               # validated configuration
│   ├── discord/discord-client.ts   # DiscordGateway seam + discord.js implementation
│   ├── errors/app-error.ts         # HTTP-mappable error types
│   ├── events/
│   │   ├── event-validator.ts      # versioned envelope validation + EventSink type
│   │   └── webhook.routes.ts       # POST /api/v1/events
│   ├── health/health.routes.ts     # GET /health, GET /health/ready
│   ├── logging/logger.ts           # Winston JSON logger
│   ├── middleware/
│   │   ├── verify-kooi-signature.ts
│   │   └── error-handler.ts
│   ├── server/shutdown.ts          # idempotent graceful shutdown
│   └── types/express.d.ts          # Request.rawBody augmentation
├── tests/                          # Vitest + supertest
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
| `POST` | `/api/v1/events` | HMAC-SHA256 | `202` accepted, `401` bad signature, `400` invalid envelope |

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

Accepted Phase 3 envelope (the `data` shape is intentionally still open):

```json
{
  "eventId": "payment.completed:recharge-1:success",
  "eventType": "payment.completed",
  "eventVersion": 1,
  "occurredAt": "2026-11-17T10:00:00.000Z",
  "tenantId": "tenant-1",
  "source": "kooi-backend",
  "data": { "rechargeId": "recharge-1" }
}
```

---

## Local setup

1. `npm install`
2. `cp .env.example .env` and fill the real values.
   - `DISCORD_BOT_TOKEN` and `KOOI_WEBHOOK_SECRET` are secrets — never commit or paste them.
   - Generate the shared secret with `openssl rand -hex 32`. The **same** value is added to the KOOI backend in Phase 5.
3. The bot must already be invited to guild `1548304381080772660` with View Channels + Send Messages + Embed Links.
4. `npm run dev`

---

## Testing instructions (Phase 3)

```bash
npm test       # 34 tests, all should pass
npm run build  # TypeScript compile check
```

No real Discord token or KOOI backend is required for tests — all tests use
fakes and a fixed test secret.

What the suite proves:

- Config fails fast with the exact missing variable name; parses overrides.
- Valid HMAC accepted; wrong secret, tampered body, stale/future/malformed
  timestamp, and non-hex signature all rejected with `401`.
- Valid signed envelope returns `202` and is handed to the sink exactly once.
- Signed but malformed envelope returns `400` without reaching the sink.
- `/health` never touches Discord; `/health/ready` returns `200`/`503`.
- Shutdown is idempotent and closes all targets even after a failure.

### Manual smoke test (optional, needs a configured bot)

```bash
curl http://localhost:3005/health
curl -i http://localhost:3005/health/ready
curl -i -X POST http://localhost:3005/api/v1/events \
  -H 'content-type: application/json' \
  -d '{}'   # expect 401 (unsigned)
```

---

## Not included until later phases

- **Phase 4:** versioned per-event Zod contracts, sensitive-data deny-list,
  idempotency, BullMQ delivery, channel routing, Discord embeds, retries and
  system alerts.
- **Phase 5:** KOOI backend publisher/outbox + relay, then `payment.completed`
  end-to-end first.
- **Phase 6:** failure/duplicate/downtime/rate-limit test matrix.
- **Phase 7:** PM2, Nginx/TLS, VPS secrets and restart policy.

Stop here for approval before starting Phase 4.
