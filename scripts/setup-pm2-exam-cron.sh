#!/bin/bash
set -eu
ROOT="${1:-/var/www/imis}"
cd "$ROOT"

CRON_NAME="imis-exam-nightly-reconcile"
CRON_SCHEDULE="0 2 * * *"
CRON_CMD="node scripts/nightly-exam-reconcile-cron.js"

echo "=== PM2 exam cron setup ($CRON_NAME) ==="

if ! command -v pm2 >/dev/null 2>&1; then
  echo "ERROR: pm2 not found"
  exit 1
fi

# Remove prior instance if present (idempotent)
pm2 delete "$CRON_NAME" 2>/dev/null || true

pm2 start "$ROOT/scripts/nightly-exam-reconcile-cron.js" \
  --name "$CRON_NAME" \
  --cwd "$ROOT" \
  --cron "$CRON_SCHEDULE" \
  --no-autorestart

pm2 save
pm2 list | grep -E "$CRON_NAME|imis" || true

echo "[setup-pm2-exam-cron] Scheduled: $CRON_SCHEDULE $CRON_CMD"
