#!/usr/bin/env bash
# Phase 3 — Verify Redis fallback (stop Redis briefly, confirm app still responds)
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
cd "${APP_DIR}"

echo "[phase3] Health before Redis stop..."
curl -sf http://127.0.0.1/api/health | head -c 200
echo

echo "[phase3] Stopping Redis for 15s..."
docker stop imis_redis
sleep 3
echo "[phase3] Health with Redis down (must still return 200)..."
HTTP=$(curl -sf -o /dev/null -w "%{http_code}" http://127.0.0.1/api/health || echo "000")
if [[ "${HTTP}" != "200" ]]; then
  echo "FAIL: API returned ${HTTP} with Redis stopped"
  docker start imis_redis
  exit 1
fi
echo "OK: API healthy without Redis"

docker start imis_redis
sleep 5
docker exec imis_redis redis-cli ping
echo "[phase3] Redis restored — fallback test passed"
