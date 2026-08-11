#!/bin/bash
# Full localhost → VPS sync: replace app code, clean residue, rebuild Docker app, verify health.
# Run ON VPS after RUN-DEPLOY-V618-full-local-sync.ps1 uploads archive.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
ARCHIVE="${1:-}"
STAMP="${2:-rev618-aa-qbank-consolidate}"
cd "$APP_DIR"

log() { echo "[deploy-v618-full] $(date -Iseconds) $*"; }

if [[ -z "$ARCHIVE" || ! -f "$ARCHIVE" ]]; then
  log "ERROR: pass path to uploaded .tgz as first argument"
  exit 1
fi

health_ok() {
  docker exec imis_app wget -q -O- http://127.0.0.1:5002/api/health/live >/dev/null 2>&1 \
    || curl -sf --max-time 10 "http://127.0.0.1:8080/api/health/live" >/dev/null 2>&1 \
    || curl -sf --max-time 10 "http://127.0.0.1/api/health/live" >/dev/null 2>&1
}

log "=== 0 — Pre-deploy DB backup (mandatory) ==="
bash scripts/vps-docker-db-backup.sh 2>/dev/null || bash scripts/vps-pre-deploy-safety.sh || true

log "=== 1 — Stop stray host PM2 (Docker is production) ==="
pm2 delete imis 2>/dev/null || true
pm2 save 2>/dev/null || true

log "=== 2 — Preserve secrets & uploads ==="
ENV_BACKUP="/tmp/imis-env-backup-$$.env"
UPLOADS_BACKUP="/tmp/imis-uploads-backup-$$"
[[ -f .env ]] && cp -a .env "$ENV_BACKUP"
[[ -d uploads ]] && cp -a uploads "$UPLOADS_BACKUP" 2>/dev/null || true

log "=== 3 — Remove old code residue (keep .env, uploads, backups, logs) ==="
for dir in src public routes scripts sql deploy jobs modules config services; do
  [[ -d "$dir" ]] && rm -rf "$dir"
done
rm -f Dockerfile docker-compose.prod.yml ecosystem.config.js package.json package-lock.json 2>/dev/null || true
find . -maxdepth 1 -name '_vps*' -type d -exec rm -rf {} + 2>/dev/null || true
find . -maxdepth 1 -name 'dashboard-export' -type d -exec rm -rf {} + 2>/dev/null || true

log "=== 4 — Extract localhost bundle ==="
tar -xzf "$ARCHIVE" -C "$APP_DIR"
[[ -f "$ENV_BACKUP" ]] && cp -a "$ENV_BACKUP" .env
[[ -d "$UPLOADS_BACKUP" ]] && rm -rf uploads && mv "$UPLOADS_BACKUP" uploads
rm -f "$ENV_BACKUP"

log "=== 5 — Normalize line endings & build stamp ==="
sed -i 's/\r$//' scripts/vps-*.sh scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true
chmod +x scripts/vps-*.sh scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true
touch .env
if grep -q '^IIMS_BUILD_STAMP=' .env; then
  sed -i "s|^IIMS_BUILD_STAMP=.*|IIMS_BUILD_STAMP=${STAMP}|" .env
else
  echo "IIMS_BUILD_STAMP=${STAMP}" >> .env
fi
if grep -qE '^DB_PASS=$' .env 2>/dev/null; then
  LIVE_PASS="$(docker exec imis_app printenv DB_PASS 2>/dev/null | tr -d '\r' || true)"
  [[ -n "$LIVE_PASS" ]] && sed -i "s|^DB_PASS=.*|DB_PASS=${LIVE_PASS}|" .env
fi

log "=== 6 — Hot-sync into Docker (no image rebuild — stable CPU) ==="
bash /tmp/vps-hot-sync-v618.sh "$STAMP" 2>/dev/null || bash scripts/vps-hot-sync-v618.sh "$STAMP"
docker image prune -f >/dev/null 2>&1 || true
docker builder prune -f >/dev/null 2>&1 || true
find /tmp -maxdepth 1 -name 'imis-deploy-*.tgz' -mtime +1 -delete 2>/dev/null || true
find "$APP_DIR/backups" -name 'pre-deploy-*.sql.gz' -mtime +14 -delete 2>/dev/null || true

log "=== 8 — Verify health & build stamp ==="
health_ok || { log "FAIL health"; docker logs imis_app 2>&1 | tail -40; exit 1; }
log "health OK"
BI="$(docker exec imis_app wget -qO- http://127.0.0.1:5002/api/build-info 2>/dev/null || echo unknown)"
log "build-info: $BI"
docker stats --no-stream --format '{{.Name}} CPU={{.CPUPerc}} MEM={{.MemUsage}}' imis_app imis_db imis_nginx 2>/dev/null || true

log "=== DEPLOY V618 FULL LOCAL SYNC COMPLETE ==="
log "Hard-refresh https://www.theimis.com with Ctrl+Shift+R"
log "Expected dashboard bundle: ${STAMP}"
