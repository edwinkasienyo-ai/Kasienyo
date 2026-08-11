#!/usr/bin/env bash
# Part C Step 1 — read-only credential investigation
set -euo pipefail

echo "========== 1a hint: see src/server.js ensureDefaultInstitutionAndAdmin + ensureSystemDeveloperAccount =========="

echo ""
echo "========== ENV FLAGS (host .env + container) =========="
grep -E 'CREATE_DEFAULT|SUPER_SYSTEM|SYSTEM_DEVELOPER|DEFAULT_ADMIN' /var/www/imis/.env 2>/dev/null \
  | sed -E 's/(PASSWORD|PASS)=.*/\1=***REDACTED***/i' || true
docker exec imis_app env 2>/dev/null | grep -iE 'CREATE_DEFAULT|SUPER_SYSTEM|SYSTEM_DEVELOPER|DEFAULT_ADMIN' \
  | sed -E 's/(PASSWORD|PASS)=.*/\1=***REDACTED***/i' || true

echo ""
echo "========== 1b: users for institutions 3 and 4 =========="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, institution_id, username, role, updated_at, created_at FROM users WHERE institution_id IN (3,4) ORDER BY updated_at DESC;"

echo ""
echo "========== 1b: updated_at date histogram (all users) =========="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -N -e \
  "SELECT DATE(updated_at) d, COUNT(*) c FROM users GROUP BY DATE(updated_at) ORDER BY d DESC LIMIT 20;"

echo ""
echo "========== 1b: users updated 2026-07-25 to 2026-07-27 =========="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, institution_id, username, role, updated_at FROM users WHERE updated_at >= '2026-07-25 00:00:00' ORDER BY updated_at DESC;"

echo ""
echo "========== 1c: binlog search for users UPDATE (host mysqlbinlog) =========="
BINLOG_DIR="/var/lib/docker/volumes/imis_imis_db_data/_data"
if [ -d "$BINLOG_DIR" ]; then
  ls -la "$BINLOG_DIR"/binlog.* 2>/dev/null | tail -5 || ls -la "$BINLOG_DIR"/*.000* 2>/dev/null | tail -5 || echo "no binlog files visible on host mount"
fi

if command -v mysqlbinlog >/dev/null 2>&1; then
  # Try reading binlogs from docker volume mount
  for f in "$BINLOG_DIR"/binlog.* "$BINLOG_DIR"/*.000*; do
    [ -f "$f" ] || continue
    echo "--- scanning $(basename "$f") ---"
    mysqlbinlog --start-datetime="2026-07-25 00:00:00" --stop-datetime="2026-07-27 23:59:59" "$f" 2>/dev/null \
      | grep -B5 -A15 -iE "UPDATE \`users\`|UPDATE users|username.*admin|password_hash" | head -80 || true
  done
  # Also try docker exec mysqlbinlog inside container
  docker exec imis_db sh -c 'command -v mysqlbinlog' 2>/dev/null && \
    docker exec imis_db mysqlbinlog --start-datetime="2026-07-25 00:00:00" /var/lib/mysql/binlog.* 2>/dev/null | head -20 || echo "mysqlbinlog not in db container or no binlogs"
else
  echo "mysqlbinlog not on host PATH"
fi

echo ""
echo "========== DONE (read-only) =========="
