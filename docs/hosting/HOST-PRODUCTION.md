# HOST-PRODUCTION.md — KOOI Discord Notification Service

> **Scope:** Discord notification service only. This runbook is intentionally
> separate from the KOOI API/frontend hosting runbook (`PROJECT/Docs/BRANCHING.md`).
> Do not merge the two.
>
> **Server:** Hostinger VPS (Ubuntu 20.04) — same VPS as `kooi` and `kooi-staging`
> **App root:** `/srv/apps/notification-hub`
> **Environment:** production only
> **Exposure:** loopback only (`127.0.0.1:3005`) — no Nginx, DNS, or TLS

---

## Table of Contents

1. [Service Summary](#1-service-summary)
2. [Architecture](#2-architecture)
3. [Server Overview](#3-server-overview)
4. [Folder Structure](#4-folder-structure)
5. [Network & Exposure](#5-network--exposure)
6. [PM2 Process Manager](#6-pm2-process-manager)
7. [Redis](#7-redis)
8. [Environment Variables](#8-environment-variables)
9. [Discord Bot Setup](#9-discord-bot-setup)
10. [Backend Coupling Checklist](#10-backend-coupling-checklist)
11. [First Deployment](#11-first-deployment)
12. [Redeployment & Rollback](#12-redeployment--rollback)
13. [Verification & Smoke Tests](#13-verification--smoke-tests)
14. [Useful Commands](#14-useful-commands)
15. [Troubleshooting](#15-troubleshooting)
16. [Access & Permissions](#16-access--permissions)
17. [Security Notes](#17-security-notes)
18. [Deployment Checklist](#18-deployment-checklist)

---

## 1. Service Summary

This is a **separate internal service**, not part of the KOOI API process. The
KOOI backend writes business events to a Postgres outbox; a relay signs each
envelope with HMAC and POSTs it to this service. This service verifies the
signature, renders a Discord embed, enqueues a BullMQ job, and a worker posts the
embed to a fixed guild channel with role pings.

| Property | Value |
| --- | --- |
| Package name | `kooi-discord-notification-service` |
| GitHub repo | `git@github-tbngb:tbngb-development/KOBOIT-discord-bot-.git` |
| Deploy branch | `master` |
| Release tag | `v0.1.0` (tag-named release directories) |
| Runtime entry point | `dist/server.js` (HTTP server **and** BullMQ worker) |
| HTTP port | `3005` (loopback only) |
| Own database | None — dedupe is in-memory; the outbox lives in the backend DB |
| Public domain / TLS | None — deliberately not exposed |
| Process manager | PM2, single instance |

### Registered events

| Event type | Discord channel | Role ping |
| --- | --- | --- |
| `payment.completed` | payments | Admin |
| `wallet.low_balance` | payments | Admin |
| `batch.uploaded` | batches | Developer |
| `batch.completed` | batches | Developer |
| `batch.failed` | batches | Developer |
| `campaign.created` | campaigns | Developer |
| `campaign.completed` | campaigns | Developer |
| `system.*` (delivery-failure alerts) | system | Admin + Developer |

Unknown/future event types are acknowledged with `202` but not enqueued. There is
no delivery-status persistence: no Redis status keys and no Postgres
delivery-status table. BullMQ owns retries (`attempts: 5`, exponential backoff
starting at `1000 ms`, successful and failed jobs removed).

---

## 2. Architecture

```
KOOI backend business operation
        │
        ▼
DiscordEventOutbox (Postgres, pending only)
        │  polling relay every 5s
        ▼
HMAC-SHA256 signature  ──►  POST http://127.0.0.1:3005/api/v1/events
                                      │
                                      ▼
                         verify signature + replay window
                                      │
                         sensitive-data deny-list
                                      │
                         typed contract validation
                                      │
                         in-memory dedupe (eventId, TTL)
                                      │
                         channel routing + embed rendering
                                      │
                         environment badge
                                      │
                         BullMQ queue: discord-delivery
                                      │
                         worker posts embed via discord.js
                                      ▼
                            KOOI internal Discord server
```

Discord is a notification surface only. KOOI remains the source of truth for all
business data and lifecycle state. Discord is never called synchronously from a
payment, campaign, or batch operation.

**Signature scheme**

```
HMAC_SHA256(KOOI_WEBHOOK_SECRET, "<x-kooi-timestamp>.<exact raw request bytes>")
```

Headers: `x-kooi-timestamp`, `x-kooi-signature`. Replay window:
`WEBHOOK_TIMESTAMP_SKEW_MS` (default 5 minutes), compared in constant time.

---

## 3. Server Overview

| Property | Value |
| --- | --- |
| Provider | Hostinger VPS |
| OS | Ubuntu 20.04 |
| SSH user | `kooi-dev` |
| SSH access | Password-based |
| Sudo access | No — requires the server manager |
| Node.js | v20+ (currently v24.x on the VPS) |
| PM2 | v7.x |
| Redis | Shared with the KOOI backend (approved instance) |
| PostgreSQL | Not used by this service |

> `kooi-dev` can clone, build, run PM2, and read logs. Anything requiring
> `sudo` (creating the app root, installing packages, `pm2 startup`) is a
> one-time manager task documented in [Access & Permissions](#16-access--permissions).

---

## 4. Folder Structure

```
/srv/apps/notification-hub/
├── current -> /srv/apps/notification-hub/releases/v0.1.0   # symlink
├── releases/
│   ├── v0.1.0/                                             # tag-named checkout
│   │   ├── .env -> /srv/apps/notification-hub/shared/.env  # symlink
│   │   ├── dist/
│   │   │   └── server.js                                   # built entry point
│   │   ├── ecosystem.config.js                             # tracked PM2 config
│   │   ├── scripts/deploy.sh
│   │   ├── src/
│   │   ├── node_modules/
│   │   ├── package.json
│   │   └── package-lock.json
│   └── v0.0.9/                                             # previous release, rollback
├── shared/
│   ├── .env                                                # single source of truth (mode 600)
│   └── ecosystem.config.js -> releases/v0.1.0/ecosystem.config.js
└── logs/
    ├── out.log
    └── error.log
```

### Key symlinks

| From | To |
| --- | --- |
| `/srv/apps/notification-hub/current` | `/srv/apps/notification-hub/releases/v0.1.0` |
| `/srv/apps/notification-hub/releases/v0.1.0/.env` | `/srv/apps/notification-hub/shared/.env` |
| `/srv/apps/notification-hub/shared/ecosystem.config.js` | `/srv/apps/notification-hub/current/ecosystem.config.js` |

There is **no Nginx config symlink** and no public endpoint.

---

## 5. Network & Exposure

| Setting | Value |
| --- | --- |
| Bind address | `127.0.0.1:3005` (enforced in `src/server.ts`) |
| Intended caller | the KOOI backend process on the same VPS |
| Backend URL | `http://127.0.0.1:3005` |
| Health | `GET http://127.0.0.1:3005/health` |
| Readiness | `GET http://127.0.0.1:3005/health/ready` |
| Webhook | `POST http://127.0.0.1:3005/api/v1/events` |

**Do not** add a DNS record, Nginx server block, or Let's Encrypt certificate for
this service. The backend posts over loopback; a public endpoint would add attack
surface with no benefit.

Verify the bind address after starting:

```bash
ss -ltnp | grep 3005
# Expected: 127.0.0.1:3005, NOT 0.0.0.0:3005
```

---

## 6. PM2 Process Manager

A single app runs the HTTP receiver and the delivery worker together in
`dist/server.js`.

### Ecosystem config

The tracked file is `ecosystem.config.js` in the repo root:

```javascript
module.exports = {
  apps: [
    {
      name: "kooi-discord-notifications",
      script: "/srv/apps/notification-hub/current/dist/server.js",
      cwd: "/srv/apps/notification-hub/current",
      instances: 1,
      exec_mode: "fork",
      watch: false,
      autorestart: true,
      env: { NODE_ENV: "production" },
      env_production: { NODE_ENV: "production" },
      error_file: "/srv/apps/notification-hub/logs/error.log",
      out_file: "/srv/apps/notification-hub/logs/out.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss",
      max_memory_restart: "512M",
      restart_delay: 5000,
      max_restarts: 10,
      kill_timeout: 10000,
    },
  ],
};
```

> ⚠️ `instances` must stay `1`. The duplicate-event guard is process-local;
> adding instances would allow duplicate Discord posts for the same event ID.

### Common commands

```bash
pm2 status
pm2 logs kooi-discord-notifications --lines 50
pm2 restart kooi-discord-notifications --update-env
pm2 reload kooi-discord-notifications --update-env
pm2 stop kooi-discord-notifications
pm2 reset kooi-discord-notifications
pm2 save
pm2 monit
```

---

## 7. Redis

| Property | Value |
| --- | --- |
| Provider | Same Redis instance as the KOOI backend |
| Queue | `discord-delivery` |
| Prefix | `REDIS_PREFIX={discord:production}` |
| Purpose | BullMQ delivery jobs and retries only |

The prefix **must differ** from the backend's queue prefixes so jobs cannot be
stolen across environments. Production backend uses `{production}`; this service
uses `{discord:production}`.

```bash
# Presence only — never print the full URL
grep -c '^REDIS_URL=' /srv/apps/notification-hub/shared/.env
grep '^REDIS_PREFIX=' /srv/apps/notification-hub/shared/.env
grep '^REDIS_PREFIX=' /srv/apps/kooi/shared/.env
```

The service preserves `rediss://` TLS and ACL usernames when parsing `REDIS_URL`.
If the shared Redis URL is `redis://` (current production setup), no TLS is used.
If it is later rotated to `rediss://`, no code change is required.

---

## 8. Environment Variables

File: `/srv/apps/notification-hub/shared/.env` (mode `600`, owned by `kooi-dev`).
Never commit it. Never paste real values into chat, tickets, or this document.

```env
# Server
PORT=3005
NODE_ENV=production
APP_ENV=production
LOG_LEVEL=info

# Frontend links inside embeds
FRONTEND_URL=https://kooi.in

# Redis — reuse the approved backend instance; distinct prefix is mandatory
REDIS_URL=<copy the backend REDIS_URL>
REDIS_PREFIX={discord:production}

# In-memory dedupe window (ms)
EVENT_DEDUPE_TTL_MS=3600000

# HMAC replay window (ms) — must be identical in backend and service
WEBHOOK_TIMESTAMP_SKEW_MS=300000

# Discord application — DISCORD_BOT_TOKEN is a SECRET
DISCORD_BOT_TOKEN=<bot-token>
DISCORD_CLIENT_ID=<application-id>
DISCORD_GUILD_ID=1548304381080772660

# Approved channels
DISCORD_CHANNEL_PAYMENTS=1572258340875010118
DISCORD_CHANNEL_CAMPAIGNS=1572258363427790948
DISCORD_CHANNEL_BATCHES=1572258390854467704
DISCORD_CHANNEL_SYSTEM=1572258432378208407

# Role-ping targets — unset means "no ping" for that role
DISCORD_ROLE_ADMIN=<admin-role-id>
DISCORD_ROLE_DEVELOPER=<developer-role-id>

# Backend -> service HMAC secret — MUST equal backend DISCORD_WEBHOOK_SECRET
KOOI_WEBHOOK_SECRET=<shared-hex-secret>
```

Generate the shared secret once with `openssl rand -hex 32`, then put the **same**
value in:

- `/srv/apps/notification-hub/shared/.env` → `KOOI_WEBHOOK_SECRET`
- `/srv/apps/kooi/shared/.env` → `DISCORD_WEBHOOK_SECRET`

To create the file without exposing it in shell history, copy the template and
edit it interactively:

```bash
install -m 600 /srv/apps/notification-hub/current/.env.example /srv/apps/notification-hub/shared/.env
chmod 600 /srv/apps/notification-hub/shared/.env
nano /srv/apps/notification-hub/shared/.env
```

---

## 9. Discord Bot Setup

The bot must already exist in the KOOI Discord application and be invited to the
guild.

| Setting | Required value |
| --- | --- |
| OAuth2 scope | `bot` only |
| Administrator | OFF |
| Privileged gateway intents | ALL OFF |
| Gateway intent used in code | `Guilds` only |
| Permissions integer | `150528` (View Channels + Send Messages + Embed Links + Mention Roles) |

The **Mention Roles** permission is required for `<@&roleId>` pings to notify
users. If pings appear as plain text, the bot is missing it:

1. Update the permissions integer to `150528` in the Discord Developer Portal.
2. Re-authorize the bot on the guild.
3. Confirm `DISCORD_ROLE_ADMIN` / `DISCORD_ROLE_DEVELOPER` are real role IDs.

Role pings use `allowedMentions.parse: []` with `roles` restricted to the
configured IDs, so `@everyone`, `@here`, and unlisted roles cannot be triggered.

---

## 10. Backend Coupling Checklist

Everything below lives in `/srv/apps/kooi/shared/.env` (production backend), not
in this service.

```env
DISCORD_NOTIFICATIONS_ENABLED=true
DISCORD_NOTIFICATION_SERVICE_URL=http://127.0.0.1:3005
DISCORD_WEBHOOK_SECRET=<same value as this service's KOOI_WEBHOOK_SECRET>
DISCORD_NOTIFICATION_TIMEOUT_MS=3000
DISCORD_OUTBOX_ENABLED=true
DISCORD_OUTBOX_POLL_MS=5000
DISCORD_OUTBOX_BATCH_SIZE=50
APP_ENV=production
```

Before enabling publishing, confirm the outbox migration is applied on the
**production** database:

```bash
cd /srv/apps/kooi/current
npx prisma migrate status
# If 20261118120500_add_discord_event_outbox is pending:
npx prisma migrate deploy
```

Then reload the backend:

```bash
pm2 reload kooi-api --update-env
sleep 3
curl --fail https://api.kooi.in/api/health
# Local port may be 5000 or 5001; check without printing secrets:
grep '^PORT=' /srv/apps/kooi/shared/.env
```

> The outbox stores pending events only. If this service is briefly down, events
> stay in `DiscordEventOutbox` and the relay retries them. There is no
> delivery-status table to reconcile.

Emission points: `payment.completed` after successful capture, `batch.uploaded`
after batch acceptance, `batch.completed`/`batch.failed` after the batch worker
reaches a terminal state, `campaign.created` after a campaign is persisted,
`campaign.completed` on the first transition to COMPLETED, and
`wallet.low_balance` on the active-plan threshold crossing.

---

## 11. First Deployment

Requires `/srv/apps/notification-hub` to exist and be owned by `kooi-dev` (see
[Access & Permissions](#16-access--permissions)).

### 11.1 Clone the release

The VPS uses the `github-tbngb` SSH alias / read-only deploy key. If it is not
configured, the manager must add it first.

```bash
cd /srv/apps/notification-hub/releases
git clone git@github-tbngb:tbngb-development/KOBOIT-discord-bot-.git v0.1.0
cd v0.1.0
git checkout v0.1.0
```

If the tag does not exist yet, create and push it from a workstation first:

```bash
git tag -a v0.1.0 -m "Discord notification service v0.1.0"
git push origin v0.1.0
```

### 11.2 Link the shared env file

```bash
ln -s /srv/apps/notification-hub/shared/.env /srv/apps/notification-hub/releases/v0.1.0/.env
```

### 11.3 Install and build

```bash
cd /srv/apps/notification-hub/releases/v0.1.0
npm ci --include=dev
npm run build
test -f dist/server.js   # must exist
```

If `npm ci --include=dev` fails with an `ioredis` v6 peer-dependency conflict, retry with
`npm ci --include=dev --legacy-peer-deps` and record the reason in the deployment ticket.

### 11.4 Activate and start

```bash
ln -sfn /srv/apps/notification-hub/releases/v0.1.0 /srv/apps/notification-hub/current
ln -sfn /srv/apps/notification-hub/current/ecosystem.config.js /srv/apps/notification-hub/shared/ecosystem.config.js

pm2 start /srv/apps/notification-hub/shared/ecosystem.config.js --env production
pm2 save
```

### 11.5 Verify

```bash
sleep 3
pm2 status
curl -s http://127.0.0.1:3005/health
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3005/health/ready
ss -ltnp | grep 3005
```

Expected: PM2 shows `online`, `/health` returns `200`, `/health/ready` returns
`200` only after the Discord gateway connects, and the bind address is
`127.0.0.1:3005`.

### 11.6 Subsequent releases

Use the tracked deploy script:

```bash
cd /srv/apps/notification-hub/releases/v0.2.0
chmod +x scripts/deploy.sh
./scripts/deploy.sh /srv/apps/notification-hub/releases/v0.2.0
```

It runs `npm ci --include=dev`, `npm run build`, verifies `dist/server.js`, repoints `current`,
reloads PM2, saves the process list, and checks health.

---

## 12. Redeployment & Rollback

### Quick redeploy (same release directory)

```bash
cd /srv/apps/notification-hub/releases/v0.1.0
git pull --ff-only origin master
npm ci --include=dev
npm run build
pm2 reload kooi-discord-notifications --update-env
sleep 3 && pm2 status
curl -s http://127.0.0.1:3005/health
```

### Full deploy (new release)

```bash
cd /srv/apps/notification-hub/releases
git clone git@github-tbngb:tbngb-development/KOBOIT-discord-bot-.git v0.2.0
cd v0.2.0
git checkout v0.2.0
ln -s /srv/apps/notification-hub/shared/.env .env
chmod +x scripts/deploy.sh
./scripts/deploy.sh /srv/apps/notification-hub/releases/v0.2.0
```

### Rollback

```bash
ln -sfn /srv/apps/notification-hub/releases/v0.1.0 /srv/apps/notification-hub/current
ln -sfn /srv/apps/notification-hub/current/ecosystem.config.js /srv/apps/notification-hub/shared/ecosystem.config.js
pm2 reload kooi-discord-notifications --update-env
sleep 3 && pm2 status
curl -s http://127.0.0.1:3005/health
```

> Rolling back changes the running code only. Pending BullMQ jobs keep their
> original payload shape; only roll back across compatible releases.

---

## 13. Verification & Smoke Tests

### Health

```bash
curl -s http://127.0.0.1:3005/health
```

```json
{
  "status": "ok",
  "service": "kooi-discord-notification-service",
  "version": "0.1.0",
  "timestamp": "2026-12-03T00:00:00.000Z"
}
```

`GET /health/ready` returns `{ "status": "ready" }` only after the Discord
gateway connects; otherwise `503 { "status": "not_ready" }`.

### Webhook auth

```bash
curl -i -X POST http://127.0.0.1:3005/api/v1/events \
  -H 'content-type: application/json' \
  -d '{}'
# Expected: 401 (unsigned)
```

### Event smoke tests

Trigger each event through the KOOI UI/API and confirm the embed appears in the
correct channel:

| Trigger | Expected channel | Expected ping |
| --- | --- | --- |
| Successful payment | payments | Admin |
| Active-plan low-balance crossing | payments | Admin |
| Batch upload accepted | batches | Developer |
| Batch completed | batches | Developer |
| Batch failed | batches | Developer |
| Campaign created | campaigns | Developer |
| Campaign completed | campaigns | Developer |
| Force a final delivery failure | system | Admin + Dev |

Acceptance checks:

- Amounts render as `₹499.00` for integer paisa `49900`.
- No phone numbers, CSV content, transcripts, recordings, raw file URLs, or
  credentials appear in any message.
- `@everyone` and `@here` are never pinged.
- Duplicate `eventId` produces one message only.
- Unknown event types are acknowledged with `202` but not enqueued.
- Embeds carry the `KOOI internal notification • PRODUCTION` footer.

### Outbox check (run on the backend release dir)

```bash
cd /srv/apps/kooi/current
psql -h 127.0.0.1 -U kooi_app -d kooi \
  -c 'SELECT count(*) FROM "DiscordEventOutbox" WHERE "publishedAt" IS NULL;'
```

A steadily growing pending count means the relay cannot reach this service or
the secret does not match.

---

## 14. Useful Commands

```bash
# Health
curl -s http://127.0.0.1:3005/health
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3005/health/ready

# Bind check
ss -ltnp | grep 3005

# Logs
pm2 logs kooi-discord-notifications --lines 100
tail -f /srv/apps/notification-hub/logs/out.log
tail -f /srv/apps/notification-hub/logs/error.log

# Release / env
readlink -f /srv/apps/notification-hub/current
ls -l /srv/apps/notification-hub/releases/v0.1.0/.env
cd /srv/apps/notification-hub/current && git rev-parse --short HEAD

# Redis env presence
grep '^REDIS_PREFIX=' /srv/apps/notification-hub/shared/.env
```

---

## 15. Troubleshooting

### `/health/ready` returns 503

The Discord gateway has not connected. Check the bot token, outbound network
access to Discord, and that no privileged intent is required.

```bash
pm2 logs kooi-discord-notifications --err --lines 50
grep -c '^DISCORD_BOT_TOKEN=' /srv/apps/notification-hub/shared/.env   # presence only
```

### Webhook returns 401/403

HMAC verification failed. Confirm:

- backend `DISCORD_WEBHOOK_SECRET` === service `KOOI_WEBHOOK_SECRET`
- both server clocks are within `WEBHOOK_TIMESTAMP_SKEW_MS` (5 minutes)
- the backend uses the exact raw JSON bytes for signing (it does)

### Events accepted but no Discord message

Check the queue and gateway:

```bash
pm2 logs kooi-discord-notifications --lines 100
grep '^REDIS_PREFIX=' /srv/apps/notification-hub/shared/.env
grep -c '^REDIS_URL=' /srv/apps/notification-hub/shared/.env
```

Common causes: wrong channel ID, bot not in the guild, bot lacks Send
Messages/Embed Links, Redis unreachable, or a Redis prefix collision.

### Role pings show as plain text

The bot is missing the Mention Roles permission. Update the permissions integer
to `150528` in the Discord Developer Portal, re-authorize the bot, and confirm
`DISCORD_ROLE_ADMIN` / `DISCORD_ROLE_DEVELOPER` are real role IDs.

### Duplicate Discord messages

Confirm only one PM2 instance is online and two releases are not sharing a Redis
prefix:

```bash
pm2 list
grep '^REDIS_PREFIX=' /srv/apps/notification-hub/shared/.env
```

### `pm2 start` fails: `Cannot find module .../dist/server.js`

The build output is wrong. Confirm:

```bash
grep '"rootDir"' tsconfig.json     # must be "src"
npm run build
ls -l dist/server.js
```

### Connection refused from the backend

The service process is down, or it is bound somewhere unexpected.

```bash
pm2 status
curl -s http://127.0.0.1:3005/health
ss -ltnp | grep 3005
grep '^PORT=' /srv/apps/notification-hub/shared/.env
```

### Redis connection errors

Verify the shared Redis URL works from the VPS using the app's own parser:

```bash
cd /srv/apps/notification-hub/current
node -e "const {parseRedisConnection}=require('./dist/queue/delivery-queue'); console.log(parseRedisConnection(process.env.REDIS_URL || require('dotenv').config().parsed?.REDIS_URL || ''))"
```

Do not print the password. If the URL is `rediss://`, TLS is enabled
automatically by the current parser.

---

## 16. Access & Permissions

### Manager must do once (`kooi-dev` has no sudo)

```bash
sudo mkdir -p /srv/apps/notification-hub/releases \
              /srv/apps/notification-hub/shared \
              /srv/apps/notification-hub/logs
sudo chown -R kooi-dev:kooi-dev /srv/apps/notification-hub
sudo chmod 700 /srv/apps/notification-hub/shared
sudo chmod 600 /srv/apps/notification-hub/shared/.env
```

If an SSH deploy key is not already configured under the `github-tbngb` alias,
the manager must register a read-only key on
`tbngb-development/KOBOIT-discord-bot-`.

PM2 startup on boot (only if not already configured for `kooi-api`):

```bash
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u kooi-dev --hp /home/kooi-dev
```

### `kooi-dev` can then

- ✅ `git clone` / `git pull`, `npm ci --include=dev`, `npm run build`
- ✅ edit `.env` and the ecosystem file in `shared/`
- ✅ PM2 start / stop / reload / logs / save
- ✅ read the backend outbox and run backend Prisma migrations
- ❌ `sudo`, system package installs, Nginx reload, certificate management

No Nginx or certificate task is required.

---

## 17. Security Notes

- Internal-only by design: loopback bind, no public DNS, no Nginx, no TLS
  endpoint.
- `DISCORD_BOT_TOKEN` and `KOOI_WEBHOOK_SECRET` are secrets. Store them only in
  `/srv/apps/notification-hub/shared/.env`; never commit, print, or paste them.
- `.env` is mode `600`; `shared/` is mode `700`.
- The HMAC scheme is
  `HMAC_SHA256(KOOI_WEBHOOK_SECRET, "<x-kooi-timestamp>.<exact raw request bytes>")`,
  compared in constant time with a 5-minute replay window.
- Least privilege: `bot` scope only, Administrator OFF, all privileged intents
  OFF, `Guilds` intent only, permissions integer `150528`.
- Pings use real `<@&roleId>` content with `allowedMentions.parse: []` and
  `roles` limited to the two configured IDs.
- No customer phone numbers, CSV contents, recordings, transcripts, raw file
  URLs, or credentials are ever sent to Discord.
- No delivery-history persistence: the outbox holds pending events only, and
  BullMQ owns retry state.
- Keep `instances: 1` to preserve the in-memory dedupe guarantee.

---

## 18. Deployment Checklist

Copy this into the deployment ticket and tick each item.

### Pre-flight

- [ ] `/srv/apps/notification-hub` exists and is owned by `kooi-dev`
- [ ] `shared/.env` exists, mode `600`, all required variables set
- [ ] `KOOI_WEBHOOK_SECRET` matches backend `DISCORD_WEBHOOK_SECRET`
- [ ] `REDIS_URL` reachable; `REDIS_PREFIX={discord:production}` differs from backend
- [ ] Bot is in guild `1548304381080772660` with permissions `150528`
- [ ] `APP_ENV=production`, `NODE_ENV=production`, `FRONTEND_URL` correct
- [ ] Release tag `v0.1.0` exists and is pushed
- [ ] `ss -ltnp | grep 3005` shows nothing (port free)

### Deploy

- [ ] Clone tag into `releases/vX.Y.Z`
- [ ] Symlink `shared/.env` into the release
- [ ] `npm ci --include=dev && npm run build`
- [ ] `dist/server.js` exists
- [ ] Repoint `current`
- [ ] `pm2 start ... --env production` (or `pm2 reload`)
- [ ] `pm2 save`

### Verify

- [ ] `pm2 status` shows one `online` process
- [ ] `GET /health` returns `200`
- [ ] `GET /health/ready` returns `200`
- [ ] Unsigned `POST /api/v1/events` returns `401`
- [ ] `ss -ltnp | grep 3005` shows `127.0.0.1:3005`
- [ ] One real event posts to the correct channel with the right ping
- [ ] No sensitive data appears in the embed
- [ ] Duplicate `eventId` produces one message

### Backend coupling

- [ ] `DISCORD_NOTIFICATIONS_ENABLED=true`
- [ ] `DISCORD_NOTIFICATION_SERVICE_URL=http://127.0.0.1:3005`
- [ ] `DISCORD_OUTBOX_ENABLED=true`
- [ ] Outbox migration applied (`npx prisma migrate status`)
- [ ] Backend reloaded and healthy
- [ ] Pending `DiscordEventOutbox` count drains

### Documentation

- [ ] This runbook reflects the deployed tag and paths
- [ ] Secrets are only on the server, never in Git or chat
