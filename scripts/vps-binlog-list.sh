#!/usr/bin/env bash
set -euo pipefail
echo "=== Available binlogs ==="
ls -la /var/lib/docker/volumes/imis_imis_db_data/_data/binlog.* 2>/dev/null

echo ""
echo "=== Binlog retention ==="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -N -e \
  "SHOW VARIABLES LIKE 'binlog_expire_logs_seconds'; SHOW BINARY LOGS;" 2>/dev/null | head -20

echo ""
echo "=== Jul 20 institution creation audit (if table exists) ==="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SHOW TABLES LIKE 'audit_logs';" 2>/dev/null

docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, action, entity_type, entity_id, created_at FROM audit_logs WHERE created_at >= '2026-07-20 11:00:00' AND created_at <= '2026-07-20 18:00:00' ORDER BY created_at LIMIT 40;" 2>/dev/null || echo "(audit_logs query failed or empty)"
