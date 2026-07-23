#!/usr/bin/env bash
# One-command deploy: pull, install, migrate (via server start), restart PM2, health check
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
BRANCH="${BRANCH:-main}"

cd "${APP_DIR}"
echo "[deploy] Pulling ${BRANCH}..."
git fetch origin
git checkout "${BRANCH}"
git pull --ff-only origin "${BRANCH}" || echo "[deploy] git pull skipped"

echo "[deploy] npm ci..."
npm ci --omit=dev

echo "[deploy] Restarting..."
npm run restart 2>/dev/null || pm2 restart imis
pm2 save

echo "[deploy] Health..."
sleep 3
curl -sf "http://127.0.0.1:${PORT:-5002}/api/build-info" | head -c 400
echo ""
curl -sf "http://127.0.0.1:${PORT:-5002}/api/health" | head -c 400
echo ""
echo "[deploy] Done — verify https://www.theimis.com/api/build-info"
