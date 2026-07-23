#!/usr/bin/env bash
# Presentation demo — upload service, seed DB, restart API
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] Presentation demo deploy"

node scripts/seed-presentation-demo-full.js

echo "[IMIS] HOI module audit (presentation demo institutions)..."
node scripts/audit-hoi-module-clickthrough.js || true

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env || true
  pm2 save || true
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  docker restart "$CONTAINER" || true
  sleep 6
fi

echo "[IMIS] Credentials:"
if [ -f reports/presentation-demo-credentials.json ]; then
  cat reports/presentation-demo-credentials.json | head -80
fi
curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 OK]"
echo "[IMIS] Presentation demo complete"
