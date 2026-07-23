#!/usr/bin/env bash
# Phase 2 — Performance tuning (safe, Docker stack)
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
cd "${APP_DIR}"

echo "[phase2] Enabling MySQL slow query log (0.5s)..."
docker exec imis_db mysql -uroot -p"$(grep MYSQL_ROOT_PASSWORD .env | cut -d= -f2- | tr -d '"')" \
  -e "SET GLOBAL slow_query_log='ON'; SET GLOBAL long_query_time=0.5;" 2>/dev/null || echo "slow log skipped"

echo "[phase2] Applying performance indexes migration if present..."
if [[ -f sql/migrations/023_learners_exam_workflow_indexes.sql ]]; then
  bash scripts/vps-run-learners-migration.sh || true
fi
if [[ -f sql/migrations/022_merit_report_performance_indexes.sql ]]; then
  bash scripts/vps-run-merit-migration.sh 2>/dev/null || true
fi

echo "[phase2] Sync public assets + reload nginx..."
bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true
docker exec imis_nginx nginx -s reload 2>/dev/null || docker restart imis_nginx

echo "[phase2] Benchmark merit health endpoint..."
/usr/bin/time -f "health_ms=%e" curl -sf http://127.0.0.1/api/health >/dev/null
echo "[phase2] Done — review logs/enterprise-audit for baseline comparison"
