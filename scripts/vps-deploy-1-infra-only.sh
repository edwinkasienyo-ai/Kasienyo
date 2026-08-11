#!/bin/bash
# DEPLOY 1 — VPS/DB optimization ONLY (no AA feature code). Run from /var/www/imis.
# Usage: cd /var/www/imis && bash scripts/vps-deploy-1-infra-only.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
PORT="${PORT:-5002}"
cd "$APP_DIR"

log() { echo "[deploy-1-infra] $(date -Iseconds) $*"; }

if [[ ! -f ecosystem.config.js ]]; then
  log "ERROR: Run from $APP_DIR — ecosystem.config.js not found."
  log "You were likely in /root. Fix: cd /var/www/imis"
  exit 1
fi

USE_DOCKER=0
if docker ps --format '{{.Names}}' 2>/dev/null | grep -qE '^imis_app$|^imis_db$'; then
  USE_DOCKER=1
  log "Detected Docker stack (imis_app / imis_db)"
else
  log "Detected host PM2 path"
fi

log "=== 1a Disk audit ==="
DF_BEFORE=$(df -h / | awk 'NR==2 {print $4}')
log "Disk free before: $DF_BEFORE"
if [[ -x scripts/vps-disk-audit.sh ]]; then
  bash scripts/vps-disk-audit.sh "/tmp/imis-disk-audit-$(date +%Y%m%d-%H%M%S).txt" || true
else
  du -sh "$APP_DIR"/* 2>/dev/null | sort -rh | head -15 || true
fi
log "Archive old backups/*.sql* older than 14d to object storage, then re-check:"
log "  find $APP_DIR/backups -name '*.sql*' -mtime +14 -ls"
DF_AFTER=$(df -h / | awk 'NR==2 {print $4}')
log "Disk free after audit (manual archive may increase): $DF_AFTER"

log "=== 1b Migration 034 (indexes only) ==="
MIG="sql/migrations/034_vps_tenant_query_indexes.sql"
if [[ ! -f "$MIG" ]]; then
  log "ERROR: $MIG missing — upload code first (RUN-DEPLOY-V590-deploy1-infra.ps1)"
  exit 1
fi
DB_NAME="${DB_NAME:-iims_school_system}"
if [[ -f .env ]]; then
  DB_NAME=$(grep -E '^DB_NAME=' .env | tail -1 | cut -d= -f2- | tr -d '\r"' || echo "$DB_NAME")
fi
if [[ "$USE_DOCKER" == "1" ]]; then
  docker exec -i imis_db mysql -u root -p"${MYSQL_ROOT_PASSWORD:-$(grep MYSQL_ROOT_PASSWORD .env | cut -d= -f2-)}" "$DB_NAME" < "$MIG"
else
  mysql "$DB_NAME" < "$MIG"
fi
log "Migration 034 applied OK"

log "=== 1c Config deploy (buffer pool / connections / Redis) ==="
# Merge .env keys without wiping secrets
touch .env
grep -q '^REDIS_URL=' .env && sed -i 's|^REDIS_URL=.*|REDIS_URL=redis://127.0.0.1:6379|' .env || echo 'REDIS_URL=redis://127.0.0.1:6379' >> .env
grep -q '^IIMS_REDIS_ENABLED=' .env && sed -i 's|^IIMS_REDIS_ENABLED=.*|IIMS_REDIS_ENABLED=1|' .env || echo 'IIMS_REDIS_ENABLED=1' >> .env
grep -q '^MYSQL_MAX_CONNECTIONS=' .env && sed -i 's|^MYSQL_MAX_CONNECTIONS=.*|MYSQL_MAX_CONNECTIONS=100|' .env || echo 'MYSQL_MAX_CONNECTIONS=100' >> .env
grep -q '^MYSQL_INNODB_BUFFER_POOL=' .env && sed -i 's|^MYSQL_INNODB_BUFFER_POOL=.*|MYSQL_INNODB_BUFFER_POOL=3G|' .env || echo 'MYSQL_INNODB_BUFFER_POOL=3G' >> .env
grep -q '^AA_CATALOG_CACHE_TTL_SECONDS=' .env || echo 'AA_CATALOG_CACHE_TTL_SECONDS=600' >> .env

if [[ "$USE_DOCKER" == "1" ]]; then
  export MYSQL_INNODB_BUFFER_POOL=3G
  docker compose -f docker-compose.prod.yml up -d --no-recreate db redis
  sleep 8
  docker compose -f docker-compose.prod.yml up -d --no-recreate app nginx
else
  # Host MySQL tuning (if mysql on host, not only in docker)
  if [[ -d /etc/mysql/mysql.conf.d ]]; then
    cat > /etc/mysql/mysql.conf.d/99-imis-capacity.cnf <<'CNF'
[mysqld]
innodb_buffer_pool_size = 3G
innodb_buffer_pool_instances = 2
max_connections = 100
innodb_log_file_size = 512M
slow_query_log = 1
long_query_time = 1
CNF
    systemctl restart mysql || true
  fi
  systemctl start redis-server 2>/dev/null || true
  npm ci --omit=dev 2>/dev/null || npm install --omit=dev
  pm2 delete imis 2>/dev/null || true
  pm2 start ecosystem.config.js --env production
  pm2 save
fi

log "Waiting 15s for boot..."
sleep 15

log "=== 1d Verification ==="
if [[ "$USE_DOCKER" == "1" ]]; then
  docker compose -f docker-compose.prod.yml ps
  docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' 2>/dev/null | head -5 || true
  docker exec imis_app wget -qO- "http://127.0.0.1:5002/api/build-info" | head -c 400 || true
  echo ""
  docker logs imis_app 2>&1 | tail -30 | grep -E 'redis|DB|ERROR|ReferenceError' || true
  docker exec imis_app node scripts/vps-index-explain-audit.js --institution_id=3 --batch_id=56 || true
else
  pm2 list
  free -h | head -2
  curl -sf "http://127.0.0.1:${PORT}/api/build-info" | head -c 400 || { log "FAIL build-info"; exit 1; }
  echo ""
  tail -40 logs/imis.out.log 2>/dev/null | grep -E '\[redis\]|Connection pool|ERROR' || tail -20 logs/imis.out.log
  node scripts/vps-index-explain-audit.js --institution_id=3 --batch_id=56 || true
fi

log "=== DEPLOY 1 COMPLETE ==="
log "Wait 30-60 min real usage before Deploy 2 (AA features)."
log "Correct health URL: http://127.0.0.1:${PORT}/api/build-info  (NOT 5080 on VPS)"
