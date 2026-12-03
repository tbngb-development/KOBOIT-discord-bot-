#!/usr/bin/env bash
#
# Deploy one already-cloned release of the KOOI Discord notification service.
#
# Usage (on the VPS, as kooi-dev):
#   ./scripts/deploy.sh /srv/apps/notification-hub/releases/v0.1.0
#
# The release directory must already exist and contain the checkout. This script
# installs dependencies, builds, repoints `current`, reloads PM2, and verifies
# health. It never touches `.env` and never prints secrets.
set -euo pipefail

APP_ROOT="${APP_ROOT:-/srv/apps/notification-hub}"
PM2_NAME="${PM2_NAME:-kooi-discord-notifications}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3005/health}"
READY_URL="${READY_URL:-http://127.0.0.1:3005/health/ready}"

RELEASE_DIR="${1:-}"
if [[ -z "$RELEASE_DIR" ]]; then
  echo "Usage: $0 <release-dir>"
  echo "Example: $0 $APP_ROOT/releases/v0.1.0"
  exit 1
fi

if [[ ! -d "$RELEASE_DIR" ]]; then
  echo "Release directory not found: $RELEASE_DIR" >&2
  exit 1
fi

if [[ ! -e "$RELEASE_DIR/.env" ]]; then
  echo "Missing $RELEASE_DIR/.env (symlink it from $APP_ROOT/shared/.env first)." >&2
  exit 1
fi

echo "==> Building $RELEASE_DIR"
cd "$RELEASE_DIR"
# Build needs TypeScript (a devDependency), so do not let NODE_ENV=production
# make npm omit dev packages.
npm ci --include=dev
npm run build

if [[ ! -f "$RELEASE_DIR/dist/server.js" ]]; then
  echo "Build did not produce dist/server.js. Check tsconfig rootDir/outDir." >&2
  exit 1
fi

echo "==> Refreshing PM2 ecosystem file"
ln -sfn "$RELEASE_DIR/ecosystem.config.js" "$APP_ROOT/shared/ecosystem.config.js"

echo "==> Activating release"
ln -sfn "$RELEASE_DIR" "$APP_ROOT/current"

if pm2 describe "$PM2_NAME" >/dev/null 2>&1; then
  pm2 reload "$PM2_NAME" --update-env
else
  pm2 start "$APP_ROOT/shared/ecosystem.config.js" --env production
fi
pm2 save

echo "==> Waiting for health"
sleep 3
curl --fail --silent --show-error --retry 5 --retry-delay 2 "$HEALTH_URL"
echo
curl --fail --silent --show-error --retry 5 --retry-delay 2 "$READY_URL"
echo

echo "==> Deployed $(readlink -f "$APP_ROOT/current")"
