#!/bin/bash
set +e
DB=imis_db

echo "=== AUDIT LOGS (correct schema) ==="
docker exec $DB mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT id, action, institution_id, actor_user_id, created_at, LEFT(JSON_UNQUOTE(JSON_EXTRACT(details_json,'$.summary')),120) AS summary
FROM audit_logs
WHERE action LIKE '%DEMO%' OR action LIKE '%PURGE%' OR action LIKE '%DELETE%'
   OR JSON_EXTRACT(details_json,'\$') LIKE '%purge%'
ORDER BY created_at DESC LIMIT 30;" 2>/dev/null

echo ""
echo "=== ALL AUDIT LOGS since Jul 24 ==="
docker exec $DB mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT id, action, institution_id, actor_user_id, created_at
FROM audit_logs WHERE created_at >= '2026-07-24' ORDER BY created_at DESC LIMIT 40;" 2>/dev/null

echo ""
echo "=== BINLOG from Jul 20 (Wanyama creation date) ==="
docker exec $DB sh -c '
  for f in /var/lib/mysql/binlog.032 /var/lib/mysql/binlog.033 /var/lib/mysql/binlog.034; do
    [ -f "/var/lib/mysql/$f" ] || [ -f "$f" ] && true
    fp="/var/lib/mysql/$(basename $f 2>/dev/null || echo $f)"
    for ff in /var/lib/mysql/binlog.000032 /var/lib/mysql/binlog.000033 /var/lib/mysql/binlog.000034; do
      [ -f "$ff" ] || continue
      mysqlbinlog --start-datetime="2026-07-20 00:00:00" --stop-datetime="2026-07-27 23:59:59" "$ff" 2>/dev/null | \
        grep -B2 -A8 -iE "exam_marks_records|academic_marks|institution_id=.?4|DELETE FROM" | head -80
    done
  done
' 2>/dev/null | head -120

echo ""
echo "=== WANYAMA learner sample + any marks tables ==="
docker exec $DB mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT id, full_name, admission_number, status, created_at FROM learners WHERE institution_id=4 LIMIT 5;
SHOW TABLES LIKE '%mark%';" 2>/dev/null

echo ""
echo "=== Check if marks ever existed: max(id) patterns ==="
docker exec $DB mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT institution_id, COUNT(*) cnt, MIN(created_at) first_mark, MAX(created_at) last_mark
FROM exam_marks_records GROUP BY institution_id;
SELECT institution_id, COUNT(*) cnt FROM academic_marks GROUP BY institution_id;" 2>/dev/null

echo ""
echo "=== Users with institution_id NULL or wrong ==="
docker exec $DB mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT COUNT(*) AS null_inst_users FROM users WHERE institution_id IS NULL;
SELECT id, username, institution_id, is_deleted FROM users WHERE username LIKE '%wanyama%' OR full_name LIKE '%WANYAMA%';" 2>/dev/null

echo ""
echo "=== Deploy scripts modified Jul 24-27 ==="
find /var/www/imis/scripts -name '*.sh' -newermt '2026-07-24' -ls 2>/dev/null | head -20
