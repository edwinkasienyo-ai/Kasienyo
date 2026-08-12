#!/usr/bin/env bash
# rev632 deploy: sync code + public into Docker, no full image rebuild.
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
STAMP="${1:-rev632-dash-gov-security}"
ARCHIVE="${2:-}"

log() { echo "[deploy-rev632] $(date -Iseconds) $*"; }

cd "$APP_DIR"

if [[ -n "$ARCHIVE" && -f "$ARCHIVE" ]]; then
  log "Extract bundle $ARCHIVE"
  for dir in src public routes scripts modules config services jobs sql deploy system-recovery; do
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

log "Recreate app container (reload .env)"
export MYSQL_INNODB_BUFFER_POOL="${MYSQL_INNODB_BUFFER_POOL:-3G}"
docker compose -f docker-compose.prod.yml up -d --no-deps --force-recreate app
sleep 6

if [[ -f package.json ]]; then
  log "Copy package.json + npm ci inside running container"
  docker cp package.json "${CONTAINER}:/app/package.json"
  [[ -f package-lock.json ]] && docker cp package-lock.json "${CONTAINER}:/app/package-lock.json"
  docker exec -u root "$CONTAINER" sh -c \
    "npm ci --omit=dev --no-audit --no-fund 2>/dev/null || npm install --omit=dev --no-audit --no-fund" \
    || log "WARN npm install in container failed"
  docker exec -u root "$CONTAINER" chown -R imis:imis /app/node_modules 2>/dev/null || true
fi

for dir in src routes jobs modules config services sql; do
  if [[ -d "$dir" ]]; then
    log "docker cp $dir"
    docker cp "$dir/." "${CONTAINER}:/app/${dir}/"
  fi
done

log "Sync public/"
bash scripts/sync-public-into-docker-on-vps.sh

log "Fix ownership + restart"
docker exec -u root "$CONTAINER" chown -R imis:imis /app/src /app/routes /app/public /app/modules /app/jobs 2>/dev/null || true
docker restart "$CONTAINER"
sleep 20

docker exec "$CONTAINER" wget -qO- http://127.0.0.1:5002/api/health/live >/dev/null \
  || { log "FAIL health"; docker logs "$CONTAINER" 2>&1 | tail -25; exit 1; }

log "Flush Redis dashboard cache"
docker exec imis_redis redis-cli FLUSHALL >/dev/null 2>&1 || true

log "Run audit"
bash /tmp/vps-audit-rev632.sh "$STAMP" 2>/dev/null || bash scripts/vps-audit-rev632.sh "$STAMP" 2>/dev/null || true

log "=== REV632 DEPLOY COMPLETE ($STAMP) ==="
