#!/bin/bash
# Final clean re-import: stop app, wipe DB, import, set IMIS_LIVE_ONLY_INSTITUTIONS=1, restart.
set -euo pipefail
IMPORT="${1:-/root/local-export-20260809-fixed.sql}"
APP_DIR="${APP_DIR:-/var/www/imis}"
DB=iims_school_system
ROOT=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')

docker stop imis_app
docker exec imis_db mysql -uroot -p"$ROOT" -e "DROP DATABASE IF EXISTS \`${DB}\`; CREATE DATABASE \`${DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
docker exec -i imis_db mysql -uroot -p"$ROOT" "$DB" < "$IMPORT"

grep -q '^IMIS_LIVE_ONLY_INSTITUTIONS=' "$APP_DIR/.env" && sed -i 's/^IMIS_LIVE_ONLY_INSTITUTIONS=.*/IMIS_LIVE_ONLY_INSTITUTIONS=1/' "$APP_DIR/.env" || echo 'IMIS_LIVE_ONLY_INSTITUTIONS=1' >> "$APP_DIR/.env"
grep -q '^CREATE_DEFAULT_LEGACY_ADMIN_USER=' "$APP_DIR/.env" && sed -i 's/^CREATE_DEFAULT_LEGACY_ADMIN_USER=.*/CREATE_DEFAULT_LEGACY_ADMIN_USER=0/' "$APP_DIR/.env" || echo 'CREATE_DEFAULT_LEGACY_ADMIN_USER=0' >> "$APP_DIR/.env"

cd "$APP_DIR"
docker compose -f docker-compose.prod.yml up -d app
sleep 20

echo "=== EXACT COUNTS AFTER CLEAN RE-IMPORT ==="
docker exec imis_db mysql -uroot -p"$ROOT" -N -e "
SELECT 'users', COUNT(*) FROM ${DB}.users
UNION ALL SELECT 'institutions', COUNT(*) FROM ${DB}.institutions
UNION ALL SELECT 'learners', COUNT(*) FROM ${DB}.learners
UNION ALL SELECT 'exam_marks_records', COUNT(*) FROM ${DB}.exam_marks_records;"
docker exec imis_db mysql -uroot -p"$ROOT" -e "SELECT id, institution_name, institution_code FROM ${DB}.institutions ORDER BY id;"
docker exec imis_app wget -q -O- http://127.0.0.1:5002/api/health/live && echo " HEALTH_OK"
