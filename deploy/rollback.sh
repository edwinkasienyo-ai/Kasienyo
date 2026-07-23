#!/usr/bin/env bash
# Rollback to previous git commit and restart
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
STEPS="${1:-1}"

cd "${APP_DIR}"
echo "[rollback] git reset --hard HEAD~${STEPS}"
git reset --hard "HEAD~${STEPS}"
npm ci --omit=dev
pm2 restart imis
pm2 save
curl -sf "http://127.0.0.1:${PORT:-5002}/api/build-info" || echo "[rollback] health check failed — verify manually"
echo "[rollback] Done."
