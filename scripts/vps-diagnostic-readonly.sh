#!/usr/bin/env bash
# Read-only DB / Docker diagnostic — NO writes, NO restarts, NO migrations.
set -euo pipefail
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT" 2>/dev/null || cd /var/www/imis || true

echo "========== STEP 1: DB CONFIG (Docker app + compose + .env) =========="
echo "--- docker-compose.prod.yml DB section ---"
grep -E "DB_|MYSQL_|DATABASE|volumes:|imis_db" docker-compose.prod.yml 2>/dev/null | head -40 || echo "(no compose file)"

echo ""
echo "--- .env DB keys (passwords redacted) ---"
if [ -f .env ]; then
  grep -E "^DB_|^MYSQL_|^DATABASE_|^IMIS_DB" .env 2>/dev/null | sed -E 's/(PASS|PASSWORD)=.*/\1=***REDACTED***/i' || true
else
  echo "(no .env at $IMIS_ROOT)"
fi

echo ""
echo "--- PM2 legacy config (if any) ---"
for f in ecosystem.config.js ecosystem.config.cjs .env.pm2 .env.backup; do
  if [ -f "$f" ]; then
    echo ">> $f"
    grep -E "DB_|MYSQL_|DATABASE_" "$f" 2>/dev/null | sed -E 's/(PASS|PASSWORD)=.*/\1=***REDACTED***/i' || true
  fi
done
if [ -f /root/.pm2/dump.pm2 ]; then echo "(PM2 dump exists at /root/.pm2/dump.pm2)"; fi

echo ""
echo "--- Inside imis_app container env ---"
docker exec imis_app env 2>/dev/null | grep -iE "DB_|MYSQL_|DATABASE" | sed -E 's/(PASS|PASSWORD)=.*/\1=***REDACTED***/i' || echo "(container not running)"

echo ""
echo "========== STEP 2: ORIGINAL HOST MySQL (if installed) =========="
if command -v mysql >/dev/null 2>&1; then
  echo "(attempting host mysql — may fail if socket-only or no host mysql)"
  mysql -e "SELECT 1 AS host_mysql_ok;" 2>&1 | head -3 || echo "Host mysql not accessible without credentials"
else
  echo "mysql client not on host PATH"
fi

echo ""
echo "========== STEP 3: Docker MySQL container =========="
docker ps -a --format "table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null | head -20
echo ""
docker volume ls 2>/dev/null | grep -i imis || docker volume ls 2>/dev/null | head -10

echo ""
echo "--- init/seed scripts mounted ---"
docker inspect imis_db 2>/dev/null | grep -A2 "docker-entrypoint-initdb.d" | head -10 || true
if [ -f sql/schema.sql ]; then
  echo "sql/schema.sql exists ($(wc -l < sql/schema.sql) lines) — first 5 lines:"
  head -5 sql/schema.sql
fi
ls -la sql/ 2>/dev/null | head -10 || true

echo ""
echo "========== STEP 4: DATA COUNTS (Docker DB — SELECT ONLY) =========="
docker exec imis_db mysql -uimis_app -p"${IMIS_DB_PASS:-$(grep IMIS_DB_PASS .env 2>/dev/null | cut -d= -f2)}" iims_school_system -N -e "
SELECT 'institutions', COUNT(*) FROM institutions;
SELECT 'users', COUNT(*) FROM users;
SELECT 'exam_marks_records', COUNT(*) FROM exam_marks_records;
SELECT 'academic_marks', COUNT(*) FROM academic_marks;
" 2>/dev/null || docker exec imis_db mysql -uroot -p"${MYSQL_ROOT_PASSWORD:-change-me}" iims_school_system -N -e "
SELECT 'institutions', COUNT(*) FROM institutions;
SELECT 'users', COUNT(*) FROM users;
SELECT 'exam_marks_records', COUNT(*) FROM exam_marks_records;
" 2>&1 | head -10

echo ""
echo "--- institutions list ---"
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT id, institution_code, name, created_at FROM institutions ORDER BY id;
" 2>/dev/null || echo "(query failed — check credentials)"

echo ""
echo "--- per-institution users (active) ---"
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT i.institution_code, COUNT(u.id) AS users
FROM institutions i
LEFT JOIN users u ON u.institution_id = i.id AND IFNULL(u.is_deleted,0)=0
GROUP BY i.id, i.institution_code ORDER BY i.id;
" 2>/dev/null || true

echo ""
echo "--- per-institution marks ---"
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT i.institution_code, COUNT(m.id) AS marks
FROM institutions i
LEFT JOIN exam_marks_records m ON m.institution_id = i.id
GROUP BY i.id, i.institution_code ORDER BY i.id;
" 2>/dev/null || true

echo ""
echo "========== STEP 4b: TIMELINE =========="
echo "Docker imis_app created:"
docker inspect imis_app --format '{{.Created}}' 2>/dev/null || echo "n/a"
echo "Docker imis_db created:"
docker inspect imis_db --format '{{.Created}}' 2>/dev/null || echo "n/a"
echo "Volume imis_db_data:"
docker volume inspect imis_db_data --format '{{.CreatedAt}}' 2>/dev/null || docker volume inspect basic-education_imis_db_data --format '{{.CreatedAt}}' 2>/dev/null || echo "n/a"
if command -v pm2 >/dev/null 2>&1; then pm2 list 2>/dev/null | head -5 || echo "PM2 not running"; else echo "PM2 not installed"; fi

echo ""
echo "========== STEP 5: LIVE SITE JS CHECK (sidebar modules) =========="
curl -sS "http://127.0.0.1:8080/js/imis-exam-nav.js" 2>/dev/null | grep -o "emergency-marks-entry\|generate-zonal-script\|rev526-zonal-sidebar-v302" | head -5 || \
curl -sS "http://127.0.0.1/js/imis-exam-nav.js" 2>/dev/null | grep -o "emergency-marks-entry\|generate-zonal-script" | head -5 || echo "Could not curl exam-nav.js"

echo ""
echo "========== DIAGNOSTIC COMPLETE (read-only) =========="
