#!/bin/bash
set -euo pipefail
# DIAGNOSIS ONLY — no fixes, restores, or purges
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"
OUT="/tmp/imis-incident-diagnosis-$(date +%Y%m%d-%H%M%S).txt"
DB="imis_db"
DBU="imis_app"
DBP="${IMIS_DB_PASS:-wli6xhlF1hDiUA5rzK1wXjoQ}"
DBN="iims_school_system"

exec > >(tee "$OUT") 2>&1
echo "=== IMIS INCIDENT DIAGNOSIS $(date -Is) ==="
echo "Output: $OUT"

run_sql() {
  docker exec -i "$DB" mysql -u"$DBU" -p"$DBP" "$DBN" 2>/dev/null
}

echo ""
echo "========== STEP 0 + STEP 1 + STEP 2 (SQL) =========="
run_sql < scripts/incident-diagnosis-step0.sql
run_sql < scripts/incident-diagnosis-step2.sql

echo ""
echo "========== STEP 3: Binary log search (2026-07-24+) =========="
BINLOG_DIR=$(docker exec "$DB" sh -c 'ls -d /var/lib/mysql/mysql-bin.* 2>/dev/null | head -1 | xargs dirname' 2>/dev/null || echo "/var/lib/mysql")
docker exec "$DB" sh -c "ls -la /var/lib/mysql/mysql-bin.* 2>/dev/null || ls -la /var/log/mysql/mysql-bin.* 2>/dev/null || echo 'NO_BINLOG_FILES_LISTED'"

docker exec "$DB" sh -c "
  for f in /var/lib/mysql/mysql-bin.*; do
    [ -f \"\$f\" ] || continue
    mysqlbinlog --start-datetime='2026-07-24 00:00:00' \"\$f\" 2>/dev/null
  done
" 2>/dev/null | grep -B5 -A15 -iE "DELETE FROM users|DELETE FROM exam_marks|DELETE FROM academic_marks|TRUNCATE|institution_id.*IN|043/CS/001|Wanyama|demo" | head -200 || echo "BINLOG_GREP_EMPTY_OR_UNAVAILABLE"

echo ""
echo "========== STEP 4: PM2 / app logs (Jul 24-27) =========="
if command -v pm2 >/dev/null 2>&1; then
  pm2 logs imis --lines 500 --nostream 2>/dev/null | grep -iE "purge|demo|delete|043/CS|Wanyama|cleanup|reset" | tail -80 || echo "PM2_GREP_EMPTY"
else
  echo "PM2_NOT_FOUND"
fi
docker logs imis_app --since 2026-07-24T00:00:00 2>&1 | grep -iE "purge|demo|delete|043/CS|Wanyama|cleanup|reset" | tail -80 || echo "DOCKER_LOG_GREP_EMPTY"

echo ""
echo "========== STEP 5: Recent deploy scripts on VPS =========="
ls -lt "$IMIS_ROOT"/scripts/vps-deploy*.sh 2>/dev/null | head -20 || true
grep -l -i "purge\|demo\|cleanup" "$IMIS_ROOT"/scripts/*.sh 2>/dev/null | head -15 || true

echo ""
echo "========== STEP 6: Backup files =========="
ls -lt /var/backups/imis* /root/backups/* /var/www/imis/backups/* 2>/dev/null | head -20 || echo "NO_BACKUP_DIR_FOUND"
find /var/backups /root -maxdepth 3 -name '*iims*' -o -name '*imis*' 2>/dev/null | head -20 || true

echo ""
echo "=== DIAGNOSIS COMPLETE — no changes made ==="
echo "Full log: $OUT"
