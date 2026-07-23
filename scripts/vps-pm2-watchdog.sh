#!/bin/bash
# Start IMIS via PM2 if nothing is listening on port 5002 (502 recovery).
set -e
PORT="${PORT:-5002}"
APP_DIR="${APP_DIR:-/var/www/imis}"
LOG="/var/log/imis_pm2_watchdog.log"

if curl -sf --max-time 3 "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
  exit 0
fi

if ss -tln | grep -q ":${PORT} "; then
  exit 0
fi

echo "$(date -Is) PM2/API down — starting imis" >> "$LOG"
cd "$APP_DIR"
pkill -9 -f "/var/www/imis/src/server.js" 2>/dev/null || true
sleep 1
PM2_INSTANCES=1 pm2 start ecosystem.config.js --env production --only imis --update-env >> "$LOG" 2>&1 || true
pm2 save >> "$LOG" 2>&1 || true
