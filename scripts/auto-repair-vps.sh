#!/usr/bin/env bash
# Auto-repair stack — MySQL, Redis, disk, PM2, nginx. Run every 10 min via cron.
# Log: /var/log/imis_auto_repair.log
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
LOG="/var/log/imis_auto_repair.log"
STAMP="$(date '+%Y-%m-%d %H:%M:%S %Z')"
DISK_WARN_PCT="${DISK_WARN_PCT:-85}"
DISK_CRIT_PCT="${DISK_CRIT_PCT:-92}"

log() { echo "[$STAMP] $*" | tee -a "$LOG"; }

repair_mysql() {
  if systemctl is-active mysql >/dev/null 2>&1 || systemctl is-active mariadb >/dev/null 2>&1; then
    if mysqladmin ping -h 127.0.0.1 --silent 2>/dev/null; then return 0; fi
  fi
  log "REPAIR MySQL not responding — restarting"
  systemctl restart mysql 2>/dev/null || systemctl restart mariadb 2>/dev/null || true
  sleep 5
  mysqladmin ping -h 127.0.0.1 --silent 2>/dev/null && log "REPAIR MySQL OK" || log "REPAIR MySQL still down — manual check needed"
}

repair_redis() {
  if redis-cli ping 2>/dev/null | grep -q PONG; then return 0; fi
  log "REPAIR Redis not responding — restarting"
  systemctl restart redis-server 2>/dev/null || true
  sleep 2
  redis-cli ping 2>/dev/null | grep -q PONG && log "REPAIR Redis OK" || log "REPAIR Redis still down"
}

repair_disk() {
  local use_pct
  use_pct="$(df -P / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')"
  if [[ "$use_pct" -lt "$DISK_WARN_PCT" ]]; then return 0; fi
  log "REPAIR Disk at ${use_pct}% — cleaning logs and old backups"
  journalctl --vacuum-time=7d 2>/dev/null || true
  find /var/log -name '*.gz' -mtime +14 -delete 2>/dev/null || true
  find "$APP_DIR/logs" -name '*.log' -size +100M -exec truncate -s 50M {} \; 2>/dev/null || true
  find "$APP_DIR/backups" -name '*.sql' -mtime +30 -delete 2>/dev/null || true
  pm2 flush 2>/dev/null || true
  local after
  after="$(df -P / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')"
  log "REPAIR Disk after cleanup: ${after}%"
  if [[ "$after" -ge "$DISK_CRIT_PCT" ]]; then
    log "CRITICAL Disk still ${after}% — expand VPS disk or remove files manually"
  fi
}

repair_pm2() {
  cd "$APP_DIR"
  if ! pm2 pid imis >/dev/null 2>&1; then
    log "REPAIR PM2 imis down — starting"
    pm2 start ecosystem.config.js --env production --update-env 2>/dev/null || pm2 restart imis --update-env
    pm2 save 2>/dev/null || true
    return 0
  fi
  if ! curl -sf --max-time 15 -H "X-Forwarded-Proto: https" "http://127.0.0.1:5002/api/health" >/dev/null 2>&1; then
    log "REPAIR /api/health failed — pm2 reload imis"
    pm2 reload imis --update-env 2>/dev/null || pm2 restart imis --update-env
    pm2 save 2>/dev/null || true
  fi
}

repair_nginx() {
  if nginx -t >/dev/null 2>&1 && systemctl is-active nginx >/dev/null 2>&1; then return 0; fi
  log "REPAIR nginx issue — restarting"
  nginx -t 2>/dev/null && systemctl restart nginx 2>/dev/null || true
}

repair_uptime_kuma() {
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -q '^uptime-kuma$'; then return 0; fi
  log "REPAIR uptime-kuma container down — starting"
  docker start uptime-kuma 2>/dev/null || docker run -d --restart=always --network host \
    -v uptime-kuma:/app/data --name uptime-kuma louislam/uptime-kuma:1 2>/dev/null || true
}

repair_mysql
repair_redis
repair_disk
repair_pm2
repair_nginx
repair_uptime_kuma
