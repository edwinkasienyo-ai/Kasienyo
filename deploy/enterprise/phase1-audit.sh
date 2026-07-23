#!/usr/bin/env bash
# Phase 1 — Full system audit baseline (non-destructive)
# Run on VPS: bash deploy/enterprise/phase1-audit.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
REPORT_DIR="${APP_DIR}/logs/enterprise-audit"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
REPORT="${REPORT_DIR}/phase1-audit-${STAMP}.txt"

mkdir -p "${REPORT_DIR}"
cd "${APP_DIR}"

{
  echo "=== THE-IMIS ENTERPRISE AUDIT Phase 1 ==="
  echo "Generated: $(date -u -Iseconds)"
  echo "Host: $(hostname)"
  echo

  echo "--- System resources ---"
  free -h || true
  df -h || true
  uptime || true
  nproc || true
  echo

  echo "--- Docker stack ---"
  docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' 2>/dev/null || true
  echo

  echo "--- API health ---"
  curl -sf --connect-timeout 10 http://127.0.0.1/api/health | head -c 500 || echo "health FAIL"
  echo
  echo

  echo "--- MySQL (docker) ---"
  docker exec imis_db mysql -uroot -p"${MYSQL_ROOT_PASSWORD:-$(grep MYSQL_ROOT_PASSWORD .env 2>/dev/null | cut -d= -f2-)}" \
    -e "SHOW STATUS LIKE 'Threads_connected'; SHOW VARIABLES LIKE 'max_connections'; SHOW VARIABLES LIKE 'innodb_buffer_pool_size';" 2>/dev/null || echo "MySQL check skipped"
  echo

  echo "--- Redis ---"
  docker exec imis_redis redis-cli ping 2>/dev/null || echo "Redis ping failed"
  echo

  echo "--- SSL certificates ---"
  certbot certificates 2>/dev/null || echo "certbot not available"
  echo

  echo "--- Firewall ---"
  ufw status verbose 2>/dev/null || echo "ufw not configured"
  echo

  echo "--- Cron ---"
  crontab -l 2>/dev/null || echo "no root crontab"
  echo

  echo "--- Uploads disk ---"
  du -sh uploads 2>/dev/null || true
  ls -la uploads 2>/dev/null | head -20 || true
  echo

  echo "--- Backups ---"
  ls -lah backups 2>/dev/null | tail -10 || echo "no backups dir"
  echo

  echo "--- npm audit (app container) ---"
  docker exec imis_app npm audit --omit=dev 2>/dev/null | tail -20 || echo "npm audit skipped"
  echo

  echo "=== END Phase 1 audit ==="
} | tee "${REPORT}"

echo "Report saved: ${REPORT}"
