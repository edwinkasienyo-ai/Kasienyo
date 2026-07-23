#!/usr/bin/env bash
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

echo "[IMIS] Wanyama deploy — PM2 + Docker"

run_host() {
  echo "[HOST/PM2] $*"
  node "$@"
}

if [ -f scripts/diagnose-wanyama-runtime.js ]; then
  echo "=== BEFORE (PM2 host DB) ==="
  run_host scripts/diagnose-wanyama-runtime.js || true
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "=== BEFORE (Docker DB) ==="
  docker exec "$CONTAINER" node /app/scripts/diagnose-wanyama-runtime.js 2>/dev/null || true
fi

echo "=== Seed + fix on PM2 host ==="
run_host scripts/fix-wanyama-user-link.js
run_host scripts/ensure-institution-profile-module-grants.js 4 || run_host scripts/ensure-institution-profile-module-grants.js || true

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "=== Seed + fix in Docker ==="
  docker cp scripts/fix-wanyama-user-link.js "${CONTAINER}:/app/scripts/fix-wanyama-user-link.js" 2>/dev/null || true
  docker cp src/services/wanyamaLearnersSeed.js "${CONTAINER}:/app/src/services/wanyamaLearnersSeed.js" 2>/dev/null || true
  docker cp src/services/institutionProfileService.js "${CONTAINER}:/app/src/services/institutionProfileService.js" 2>/dev/null || true
  docker cp src/services/institutionProvisioningService.js "${CONTAINER}:/app/src/services/institutionProvisioningService.js" 2>/dev/null || true
  docker cp scripts/ensure-wanyama-institution.js "${CONTAINER}:/app/scripts/ensure-wanyama-institution.js" 2>/dev/null || true
  docker exec "$CONTAINER" node /app/scripts/fix-wanyama-user-link.js || true
fi

if command -v pm2 >/dev/null 2>&1; then
  echo "=== PM2 restart ==="
  pm2 restart imis --update-env || pm2 restart all --update-env || true
  pm2 save || true
  pm2 status imis 2>/dev/null | head -8 || pm2 list | head -12
else
  echo "[WARN] pm2 not found on host"
fi

if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "=== Docker restart ==="
  docker restart "$CONTAINER" || true
  sleep 12
fi

if [ -x scripts/sync-public-into-docker-on-vps.sh ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || true
fi

echo "=== AFTER (PM2 host DB) ==="
run_host scripts/diagnose-wanyama-runtime.js || true

curl -fsS -m 10 http://127.0.0.1:5002/api/health && echo " [PM2 health OK]" || echo "[WARN] PM2 health check failed"
curl -fsS -m 10 http://127.0.0.1:8080/api/health 2>/dev/null && echo " [Docker :8080 health OK]" || echo "[INFO] Docker :8080 health N/A"

echo "[IMIS] Wanyama PM2 deploy done. Log out and hard refresh www.theimis.com"
