#!/bin/bash
# Diagnosis only - binlog, audit, backups
set +e
DB=imis_db
ROOT_PASS=oIChnkrCDcsMgko2qyrQwxd8

echo "=== BINLOG CONFIG ==="
docker exec $DB mysql -uroot -p"$ROOT_PASS" -e "SHOW VARIABLES LIKE 'log_bin%'; SHOW BINARY LOGS;" 2>/dev/null

echo ""
echo "=== BINLOG FILES ==="
docker exec $DB ls -la /var/lib/mysql/mysql-bin.* 2>/dev/null | tail -10

echo ""
echo "=== BINLOG GREP (Jul 24+) ==="
docker exec $DB sh -c '
  for f in /var/lib/mysql/mysql-bin.[0-9]*; do
    [ -f "$f" ] || continue
    mysqlbinlog --start-datetime="2026-07-24 00:00:00" "$f" 2>/dev/null
  done
' 2>/dev/null | grep -B3 -A12 -iE "DELETE FROM users|DELETE FROM exam_marks|DELETE FROM academic_marks|TRUNCATE|institution_id|043/CS|Wanyama|purge|demo" | head -150

echo ""
echo "=== AUDIT_LOGS SCHEMA ==="
docker exec $DB mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "DESCRIBE audit_logs;" 2>/dev/null

echo ""
echo "=== AUDIT LOGS (purge/demo/delete) ==="
docker exec $DB mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT id, action, institution_id, user_id, created_at, LEFT(details,200) AS details_snip
FROM audit_logs
WHERE action LIKE '%DEMO%' OR action LIKE '%PURGE%' OR action LIKE '%DELETE%'
   OR details LIKE '%purge%' OR details LIKE '%demo%'
ORDER BY created_at DESC LIMIT 30;" 2>/dev/null

echo ""
echo "=== AUDIT LOGS (institution 4) ==="
docker exec $DB mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT id, action, institution_id, user_id, created_at, LEFT(details,200) AS details_snip
FROM audit_logs WHERE institution_id = 4 ORDER BY created_at DESC LIMIT 20;" 2>/dev/null

echo ""
echo "=== BACKUPS ==="
find /var/backups /root /var/www/imis -maxdepth 4 \( -name '*.sql' -o -name '*.sql.gz' -o -name '*backup*' \) 2>/dev/null | head -30
ls -lt /var/backups/ 2>/dev/null | head -10

echo ""
echo "=== PM2 LOGS (purge/demo) ==="
pm2 logs imis --lines 300 --nostream 2>/dev/null | grep -iE "purge|demo|043/CS|Wanyama|DELETE" | tail -40

echo ""
echo "=== DOCKER APP LOGS ==="
docker logs imis_app --since 2026-07-24T00:00:00 2>&1 | grep -iE "purge|demo|043/CS|Wanyama|DELETE|exam_marks" | tail -40
