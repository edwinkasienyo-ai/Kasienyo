#!/usr/bin/env bash
# v192 — Teacher auto-batch from entry auth + auth poll fix + PM2/Docker sync
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v192 teacher-auth-batch deploy"

# Sync static files into Docker (live site via nginx :8080)
if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  sed -i 's/\r$//' scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

# PM2 API restart
if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env || pm2 restart all --update-env || true
  pm2 save || true
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  docker restart "$CONTAINER" || true
  sleep 8
fi

echo "[IMIS] Verify live www.theimis.com assets:"
curl -sS -m 12 -k "https://www.theimis.com/dashboard.html" 2>/dev/null | grep -o '192-teacher-auth-batch' | head -1 || echo "WARN: cache bust 192 not in live dashboard"
curl -sS -m 12 -k "https://www.theimis.com/js/imis-exam-workflow-pipeline.js?v=192-teacher-auth-batch" 2>/dev/null | grep -o 'rev713-teacher-auth-batch-v192' | head -1 || echo "WARN: REV v192 not in live JS"

curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 health OK]" || echo "[WARN] PM2 health failed"
echo "[IMIS] v192 deploy complete — hard refresh Ctrl+Shift+R"
