#!/usr/bin/env bash
# v178 — per-paper Done/Not Done/Cancelled + stacked composite marks layout
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] v178 composite per-paper status deploy"

if [ -f scripts/sync-public-into-docker-on-vps.sh ]; then
  sed -i 's/\r$//' scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

if command -v pm2 >/dev/null 2>&1; then
  echo "=== PM2 restart ==="
  pm2 restart imis --update-env || pm2 restart all --update-env || true
  pm2 save || true
  pm2 status imis 2>/dev/null | head -8 || pm2 list | head -12
else
  echo "[WARN] pm2 not found"
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "=== Docker restart ==="
  docker restart "$CONTAINER" || true
  sleep 10
fi

curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 health OK]" || echo "[WARN] PM2 health failed"
echo "[IMIS] v178 deploy complete."
