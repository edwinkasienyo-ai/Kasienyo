#!/bin/bash
# Hot-sync rev619 perf stabilisation into running Docker app (no image rebuild).
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
STAMP="${1:-rev619-perf-stabilize}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$APP_DIR"

log() { echo "[hot-sync-v619] $(date -Iseconds) $*"; }

health_ok() {
  docker exec "$CONTAINER" wget -q -O- http://127.0.0.1:5002/api/health/live >/dev/null 2>&1
}

log "=== residue cleanup (pre-sync) ==="
bash scripts/vps-cleanup-residue.sh || true

log "=== Hot-sync code into $CONTAINER (no rebuild) ==="
touch .env
if grep -q '^IIMS_BUILD_STAMP=' .env; then
  sed -i "s|^IIMS_BUILD_STAMP=.*|IIMS_BUILD_STAMP=${STAMP}|" .env
else
  echo "IIMS_BUILD_STAMP=${STAMP}" >> .env
fi

log "recreate app container (same image, reload .env)"
export MYSQL_INNODB_BUFFER_POOL="${MYSQL_INNODB_BUFFER_POOL:-3G}"
docker compose -f docker-compose.prod.yml up -d --no-deps --force-recreate app
docker compose -f docker-compose.prod.yml up -d nginx db redis
sleep 8

for dir in src routes jobs modules config services sql scripts; do
  if [[ -d "$dir" ]]; then
    log "copy $dir -> container"
    docker cp "$dir/." "${CONTAINER}:/app/${dir}/"
  fi
done

if [[ -f package.json ]]; then
  docker cp package.json "${CONTAINER}:/app/package.json"
fi

log "sync public/"
bash scripts/sync-public-into-docker-on-vps.sh

log "fix ownership & restart node"
docker exec -u root "$CONTAINER" chown -R imis:imis /app/src /app/routes /app/public /app/jobs /app/modules 2>/dev/null || true
docker restart "$CONTAINER"

log "waiting 25s..."
sleep 25

health_ok || { log "FAIL health"; docker logs "$CONTAINER" 2>&1 | tail -30; exit 1; }
log "health OK"
BI="$(docker exec "$CONTAINER" wget -qO- http://127.0.0.1:5002/api/build-info 2>/dev/null || echo unknown)"
log "build-info: $BI"
docker stats --no-stream --format '{{.Name}} CPU={{.CPUPerc}} MEM={{.MemUsage}}' imis_app imis_db 2>/dev/null || true
log "=== HOT-SYNC COMPLETE ($STAMP) ==="
