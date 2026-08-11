#!/bin/bash
set -euo pipefail
ROOT=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')
DB=iims_school_system
echo "=== PROD VERIFICATION ==="
docker exec imis_db mysql -uroot -p"$ROOT" -N -e "
SELECT 'users', COUNT(*) FROM ${DB}.users
UNION ALL SELECT 'institutions', COUNT(*) FROM ${DB}.institutions
UNION ALL SELECT 'learners', COUNT(*) FROM ${DB}.learners
UNION ALL SELECT 'exam_marks_records', COUNT(*) FROM ${DB}.exam_marks_records
UNION ALL SELECT 'teacher_profiles', COUNT(*) FROM ${DB}.teacher_profiles
UNION ALL SELECT 'tables', COUNT(*) FROM information_schema.tables WHERE table_schema='${DB}';"
echo "--- ALL USERS ---"
docker exec imis_db mysql -uroot -p"$ROOT" -e "SELECT id, username, full_name, role FROM ${DB}.users ORDER BY id;"
echo "--- SSD CHECK ---"
docker exec imis_db mysql -uroot -p"$ROOT" -N -e "SELECT id, username, full_name, role FROM ${DB}.users WHERE username='952252' OR full_name LIKE '%Sheeza%';"
