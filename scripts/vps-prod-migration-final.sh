#!/bin/bash
# Import local DB, keep only live institutions, patch startup seeds, restart app.
set -euo pipefail
IMPORT="${1:-/root/local-export-20260809-fixed.sql}"
APP_DIR="${APP_DIR:-/var/www/imis}"
DB=iims_school_system
ROOT=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')

echo "=== STOP APP ==="
docker stop imis_app 2>/dev/null || true

echo "=== WIPE + IMPORT ==="
docker exec imis_db mysql -uroot -p"$ROOT" -e "DROP DATABASE IF EXISTS \`${DB}\`; CREATE DATABASE \`${DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
docker exec -i imis_db mysql -uroot -p"$ROOT" "$DB" < "$IMPORT"

echo "=== PRE-START COUNTS (must be 4 institutions) ==="
docker exec imis_db mysql -uroot -p"$ROOT" -N -e "
SELECT 'users', COUNT(*) FROM ${DB}.users
UNION ALL SELECT 'institutions', COUNT(*) FROM ${DB}.institutions
UNION ALL SELECT 'learners', COUNT(*) FROM ${DB}.learners;"
docker exec imis_db mysql -uroot -p"$ROOT" -e "SELECT id, institution_name, institution_code FROM ${DB}.institutions ORDER BY id;"

echo "=== ENV HARDEN (match local SSD institution, block legacy admin seed) ==="
ENV_FILE="$APP_DIR/.env"
touch "$ENV_FILE"
grep -q '^IMIS_LIVE_ONLY_INSTITUTIONS=' "$ENV_FILE" && sed -i 's/^IMIS_LIVE_ONLY_INSTITUTIONS=.*/IMIS_LIVE_ONLY_INSTITUTIONS=1/' "$ENV_FILE" || echo 'IMIS_LIVE_ONLY_INSTITUTIONS=1' >> "$ENV_FILE"
grep -q '^CREATE_DEFAULT_LEGACY_ADMIN_USER=' "$ENV_FILE" && sed -i 's/^CREATE_DEFAULT_LEGACY_ADMIN_USER=.*/CREATE_DEFAULT_LEGACY_ADMIN_USER=0/' "$ENV_FILE" || echo 'CREATE_DEFAULT_LEGACY_ADMIN_USER=0' >> "$ENV_FILE"
grep -q '^SYSTEM_DEVELOPER_INSTITUTION_CODE=' "$ENV_FILE" && sed -i 's|^SYSTEM_DEVELOPER_INSTITUTION_CODE=.*|SYSTEM_DEVELOPER_INSTITUTION_CODE=254/SSD/001|' "$ENV_FILE" || echo 'SYSTEM_DEVELOPER_INSTITUTION_CODE=254/SSD/001' >> "$ENV_FILE"
grep -q '^SYSTEM_DEVELOPER_INSTITUTION_NAME=' "$ENV_FILE" && sed -i 's|^SYSTEM_DEVELOPER_INSTITUTION_NAME=.*|SYSTEM_DEVELOPER_INSTITUTION_NAME=Barrister Digital Solutions Limited|' "$ENV_FILE" || echo 'SYSTEM_DEVELOPER_INSTITUTION_NAME=Barrister Digital Solutions Limited' >> "$ENV_FILE"

echo "=== PATCH server.js startup seeds if guard missing ==="
SERVER_JS="$APP_DIR/src/server.js"
if ! grep -q 'IMIS_LIVE_ONLY_INSTITUTIONS' "$SERVER_JS"; then
  python3 - <<'PY'
from pathlib import Path
p = Path("/var/www/imis/src/server.js")
text = p.read_text(encoding="utf-8")
needle = "async function ensureDefaultInstitutionAndAdmin() {"
insert = """async function ensureDefaultInstitutionAndAdmin() {
  if (String(process.env.IMIS_LIVE_ONLY_INSTITUTIONS || "").trim() === "1") {
    const liveRows = await query(
      "SELECT id FROM institutions WHERE id IN (3, 4) AND is_active = 1 ORDER BY id ASC LIMIT 1"
    );
    return liveRows[0]?.id || null;
  }"""
if needle in text and insert not in text:
    text = text.replace(needle, insert, 1)
    p.write_text(text, encoding="utf-8")
    print("PATCHED ensureDefaultInstitutionAndAdmin")
else:
    print("ensureDefaultInstitutionAndAdmin already guarded or not found")
PY
fi

echo "=== REBUILD + START APP ==="
cd "$APP_DIR"
docker compose -f docker-compose.prod.yml up -d --build app
sleep 25

echo "=== POST-START VERIFICATION ==="
docker exec imis_db mysql -uroot -p"$ROOT" -N -e "
SELECT 'users', COUNT(*) FROM ${DB}.users
UNION ALL SELECT 'institutions', COUNT(*) FROM ${DB}.institutions
UNION ALL SELECT 'learners', COUNT(*) FROM ${DB}.learners
UNION ALL SELECT 'exam_marks_records', COUNT(*) FROM ${DB}.exam_marks_records;"
docker exec imis_db mysql -uroot -p"$ROOT" -e "SELECT id, institution_name, institution_code FROM ${DB}.institutions ORDER BY id;"
docker exec imis_db mysql -uroot -p"$ROOT" -N -e "SELECT id, username, full_name, role FROM ${DB}.users WHERE username='952252';"
docker exec imis_app wget -q -O- http://127.0.0.1:5002/api/health/live && echo " HEALTH_OK"
