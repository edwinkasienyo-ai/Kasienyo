#!/usr/bin/env bash
# Hotfix: npm install inside running imis_app (fixes MODULE_NOT_FOUND after deploy)
set -euo pipefail
CONTAINER="${IMIS_CONTAINER:-imis_app}"
APP_DIR="${APP_DIR:-/var/www/imis}"
cd "$APP_DIR"
echo "[hotfix-npm] Copy package manifests into container"
docker cp package.json "${CONTAINER}:/app/package.json"
[[ -f package-lock.json ]] && docker cp package-lock.json "${CONTAINER}:/app/package-lock.json"
echo "[hotfix-npm] npm ci inside ${CONTAINER}"
docker exec -u root "$CONTAINER" sh -c "npm ci --omit=dev --no-audit --no-fund 2>/dev/null || npm install --omit=dev --no-audit --no-fund"
docker exec -u root "$CONTAINER" chown -R imis:imis /app/node_modules
docker restart "$CONTAINER"
sleep 25
docker exec "$CONTAINER" wget -qO- http://127.0.0.1:5002/api/health/live
echo ""
echo "[hotfix-npm] OK"
