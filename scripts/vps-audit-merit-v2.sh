#!/usr/bin/env bash
set -euo pipefail
CONTAINER="${IMIS_CONTAINER:-imis_app}"
echo "=== IMIS Merit Spec v2 VPS audit ==="
docker ps --format 'table {{.Names}}\t{{.Status}}' | head -6
echo ""
echo "--- app.js merit verify mount ---"
docker exec "$CONTAINER" grep -n "mountMeritVerifyRoutes" /app/src/app.js || echo "MISSING mountMeritVerifyRoutes"
echo ""
echo "--- routes files ---"
docker exec "$CONTAINER" ls -la /app/routes/merit-verify.js 2>&1 || true
echo ""
echo "--- REV tags ---"
docker exec "$CONTAINER" grep -m1 'const REV' /app/public/js/imis-merit-list-report.js || true
docker exec "$CONTAINER" grep -m1 '683-analytics-v40-merit-instant-fix' /app/public/dashboard.html || true
echo ""
echo "--- qrcode module ---"
docker exec "$CONTAINER" node -e 'try{require("qrcode");console.log("qrcode=ok")}catch(err){console.log("qrcode=missing:"+err.message)}'
echo ""
echo "--- merit table ---"
docker exec imis_db mysql -uimis_app -p"${IMIS_DB_PASS:-change-me}" iims_school_system -e "SHOW TABLES LIKE 'merit_document_serials';" 2>/dev/null || \
docker exec imis_db sh -c 'mysql -uimis_app -p"$MYSQL_PASSWORD" iims_school_system -e "SHOW TABLES LIKE '\''merit_document_serials'\'';"' 2>/dev/null || \
echo "db-check-skipped"
echo ""
echo "--- internal verify routes ---"
docker exec "$CONTAINER" wget -qO- --server-response http://127.0.0.1:5002/api/verify/IML-TEST 2>&1 | head -5 || true
docker exec "$CONTAINER" wget -qO- --server-response http://127.0.0.1:5002/verify/IML-TEST 2>&1 | head -5 || true
echo ""
echo "--- host static REV ---"
grep -m1 '683-analytics-v40-merit-instant-fix' /var/www/imis/public/dashboard.html 2>/dev/null || echo "host dashboard missing v38"
grep -m1 'const REV' /var/www/imis/public/js/imis-merit-list-report.js 2>/dev/null || true
echo ""
echo "--- PM2 host verify ---"
curl -sk https://127.0.0.1:5002/api/verify/IML-NOTFOUND 2>/dev/null | head -c 120 || \
curl -s http://127.0.0.1:5002/api/verify/IML-NOTFOUND 2>/dev/null | head -c 120 || echo "host verify skipped"
echo ""
echo "=== audit done ==="
