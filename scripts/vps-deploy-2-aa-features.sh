#!/bin/bash
# DEPLOY 2 — Assessment & Academic feature code + build stamp (after Deploy 1 stable 30+ min).
# Run ON VPS after uploading files from Windows: RUN-DEPLOY-V590-deploy2-aa.ps1
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
cd "$APP_DIR"
log() { echo "[deploy-2-aa] $(date -Iseconds) $*"; }

health_ok() {
  docker exec imis_app wget -q -O- http://127.0.0.1:5002/api/health/live >/dev/null 2>&1 \
    || curl -sf --max-time 8 "http://127.0.0.1:8080/api/health/live" >/dev/null 2>&1 \
    || curl -sf --max-time 8 "http://127.0.0.1/api/health/live" >/dev/null 2>&1
}

build_info() {
  docker exec imis_app wget -qO- http://127.0.0.1:5002/api/build-info 2>/dev/null \
    || curl -sf --max-time 8 "http://127.0.0.1:8080/api/build-info" 2>/dev/null \
    || curl -sf --max-time 8 "http://127.0.0.1/api/build-info" 2>/dev/null \
    || echo "unknown"
}

log "=== Pre-check: Docker app healthy ==="
docker compose -f docker-compose.prod.yml ps
health_ok || { log "FAIL health (docker/nginx)"; exit 1; }
log "health OK"

log "=== Ensure build stamp on host .env (do not rely on Windows .env upload) ==="
if grep -q '^IIMS_BUILD_STAMP=' .env 2>/dev/null; then
  sed -i 's/^IIMS_BUILD_STAMP=.*/IIMS_BUILD_STAMP=rev589-exam-dedupe/' .env
else
  echo 'IIMS_BUILD_STAMP=rev589-exam-dedupe' >> .env
fi

log "=== Restore DB_PASS in .env from running app if blank (Windows .env upload can wipe this) ==="
if [[ -f .env ]] && grep -qE '^DB_PASS=$' .env; then
  LIVE_PASS="$(docker exec imis_app printenv DB_PASS 2>/dev/null | tr -d '\r' || true)"
  if [[ -n "$LIVE_PASS" ]]; then
    sed -i "s|^DB_PASS=.*|DB_PASS=${LIVE_PASS}|" .env
    log "Restored DB_PASS from imis_app container"
  fi
fi

log "=== Stop stray host PM2 (Docker is production; host :5002 may be stale) ==="
if pm2 list 2>/dev/null | grep -q online; then
  pm2 delete imis 2>/dev/null || true
  pm2 save 2>/dev/null || true
fi

log "=== Sync public/ into running container (fast — no 3GB rebuild) ==="
bash scripts/sync-public-into-docker-on-vps.sh

log "=== Ensure nginx proxies to Docker app (not host PM2 gateway) ==="
if grep -qE '172\.19\.0\.[0-9]+:5002' deploy/nginx-docker.conf 2>/dev/null; then
  sed -i 's|server 172\.19\.0\.[0-9]*:5002;|server app:5002;|' deploy/nginx-docker.conf
  docker exec imis_nginx nginx -t && docker exec imis_nginx nginx -s reload
  log "nginx upstream reset to app:5002"
fi

log "=== Recreate app container only (never recreate db — .env upload can break auth) ==="
export MYSQL_INNODB_BUFFER_POOL="${MYSQL_INNODB_BUFFER_POOL:-3G}"
docker compose -f docker-compose.prod.yml up -d --no-deps --force-recreate app
docker compose -f docker-compose.prod.yml up -d nginx

log "Waiting 25s..."
sleep 25

log "=== Verify ==="
health_ok || { log "FAIL health after recreate"; docker logs imis_app 2>&1 | tail -30; exit 1; }
STAMP=$(build_info | grep -o '"build_stamp":"[^"]*"' | head -1 || echo "unknown")
log "build-info: $STAMP"
docker logs imis_app 2>&1 | tail -40 | grep -E 'redis|ReferenceError|syncTimer|ERROR' || docker logs imis_app 2>&1 | tail -15

log "=== Concurrent responsiveness smoke ==="
docker exec imis_app wget -qO- http://127.0.0.1:5002/api/build-info >/dev/null &
docker exec imis_app wget -qO- http://127.0.0.1:5002/api/health/live >/dev/null &
wait

log "=== DEPLOY 2 COMPLETE — verify Assessment & Academic in browser (Ctrl+Shift+R) ==="
log "Expected build_stamp contains: rev589-exam-dedupe"
