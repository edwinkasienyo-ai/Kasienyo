#!/usr/bin/env bash
# Recover imis_app after MODULE_NOT_FOUND — rebuild image (npm ci in Dockerfile) then sync code.
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
STAMP="${1:-rev639-dash-cache-unblock}"
ARCHIVE="${2:-}"

log() { echo "[recover-rev639] $(date -Iseconds) $*"; }
cd "$APP_DIR"

if [[ -n "$ARCHIVE" && -f "$ARCHIVE" ]]; then
  log "Extract $ARCHIVE"
  for dir in src public routes scripts modules config services jobs sql deploy system-recovery docs; do
    [[ -d "$dir" ]] && rm -rf "$dir"
  done
  tar -xzf "$ARCHIVE" -C "$APP_DIR"
fi

log "Set IIMS_BUILD_STAMP=$STAMP"
touch .env
if grep -q '^IIMS_BUILD_STAMP=' .env; then
  sed -i "s|^IIMS_BUILD_STAMP=.*|IIMS_BUILD_STAMP=${STAMP}|" .env
else
  echo "IIMS_BUILD_STAMP=${STAMP}" >> .env
fi

log "Stop crash-looping app"
docker stop "$CONTAINER" 2>/dev/null || true

log "Rebuild Docker image (installs file-type and all deps)"
export MYSQL_INNODB_BUFFER_POOL="${MYSQL_INNODB_BUFFER_POOL:-3G}"
docker compose -f docker-compose.prod.yml build --no-cache app

log "Start stack"
docker compose -f docker-compose.prod.yml up -d app
sleep 15

for dir in src routes jobs modules config services sql; do
  if [[ -d "$dir" ]]; then
    log "docker cp $dir"
    docker cp "$dir/." "${CONTAINER}:/app/${dir}/"
  fi
done

log "Sync public/"
bash scripts/sync-public-into-docker-on-vps.sh

docker exec -u root "$CONTAINER" chown -R imis:imis /app/src /app/routes /app/public /app/modules /app/jobs 2>/dev/null || true
docker restart "$CONTAINER"
sleep 30

docker exec "$CONTAINER" wget -qO- http://127.0.0.1:5002/api/health/live >/dev/null \
  || { log "FAIL health"; docker logs "$CONTAINER" 2>&1 | tail -40; exit 1; }

docker exec imis_redis redis-cli FLUSHALL >/dev/null 2>&1 || true
log "=== RECOVER REV639 OK ($STAMP) ==="
