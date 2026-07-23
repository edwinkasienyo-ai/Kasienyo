#!/usr/bin/env bash
# Full merit spec v2 deploy on VPS — sync host + docker, migrate DB, restart.
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
DB_CONTAINER="${DB_CONTAINER:-imis_db}"

cd "$IMIS_ROOT"

copy() {
  local src="$1"
  if [ ! -f "$src" ]; then
    echo "  FAIL missing: $src"
    exit 1
  fi
  local dest="/app/$src"
  docker exec "$CONTAINER" mkdir -p "$(dirname "$dest")"
  docker cp "$src" "$CONTAINER:$dest"
  echo "  OK $src"
}

echo "[deploy] Sync public host -> docker ..."
bash scripts/sync-public-into-docker-on-vps.sh

echo "[deploy] Copy backend merit spec v2 files ..."
copy src/app.js
copy src/services/meritListCalculationService.js
copy src/services/meritListService.js
copy src/services/meritReportTitleService.js
copy src/services/meritDocumentSerialService.js
copy src/services/meritAnalysisEnhancementsService.js
copy src/services/institutionMeritReportService.js
copy src/services/meritReportHtmlRenderer.js
copy src/services/joelOminoLearningAreaGroups.js
copy src/services/examWorkflowPipelineService.js
copy routes/merit-verify.js
copy routes/exam-workflow-pipeline.js
copy routes/exam-result-database.js
copy public/verify-merit.html
copy sql/migrations/024_merit_document_serials.sql
copy scripts/archive-sstre-marks-recovery.js
copy scripts/fix-joel-batch-names-sstre.js
copy scripts/refresh-joel-merit-cache.js

echo "[deploy] Copy maintenance scripts to host scripts/ ..."
mkdir -p scripts data/archives
for s in archive-sstre-marks-recovery.js fix-joel-batch-names-sstre.js refresh-joel-merit-cache.js; do
  [ -f "scripts/$s" ] && docker cp "scripts/$s" "$CONTAINER:/app/scripts/$s" && echo "  OK scripts/$s" || true
done
docker exec "$CONTAINER" sh -c 'cd /app && (node -e "require(\"qrcode\")" 2>/dev/null || npm install qrcode@1.5.4 --no-save --omit=dev 2>/dev/null || true)'

echo "[deploy] Run merit_document_serials migration ..."
if [ -f sql/migrations/024_merit_document_serials.sql ]; then
  docker exec -i "$DB_CONTAINER" sh -c 'mysql -uimis_app -p"$MYSQL_PASSWORD" iims_school_system' \
    < sql/migrations/024_merit_document_serials.sql 2>/dev/null || \
  docker exec "$CONTAINER" node -e "
    const fs=require('fs');
    const {query}=require('./src/db');
    const sql=fs.readFileSync('/app/sql/migrations/024_merit_document_serials.sql','utf8');
    query(sql).then(()=>console.log('migration via node ok')).catch(e=>console.log('migration skip:',e.message));
  " 2>/dev/null || echo "  migration: table created on first serial write"
fi

docker exec -u root "$CONTAINER" chown -R imis:imis /app/public /app/src /app/routes /app/scripts 2>/dev/null || true

echo "[deploy] Restart $CONTAINER ..."
docker restart "$CONTAINER"
sleep 16

echo "[deploy] Verify ..."
docker exec "$CONTAINER" grep -q mountMeritVerifyRoutes /app/src/app.js && echo "  OK app.js mounts verify" || echo "  FAIL verify mount"
docker exec "$CONTAINER" grep -q 'rev683-analytics-v46-merit-enrollment-serial-audit' /app/public/js/imis-merit-list-report.js && echo "  OK v46 JS" || echo "  WARN v46 JS"
docker exec "$CONTAINER" node -e 'try{require("qrcode");console.log("  OK qrcode")}catch(e){console.log("  WARN qrcode missing")}'

echo "[deploy] Test verify routes (inside container) ..."
docker exec "$CONTAINER" wget -qO- http://127.0.0.1:5002/api/verify/IML-NOTFOUND 2>/dev/null | head -c 120 || echo "  api verify unreachable"
docker exec "$CONTAINER" wget -qO- --server-response http://127.0.0.1:5002/verify/IML-TEST 2>&1 | grep -E 'HTTP|200|404' | head -2 || true

echo "[deploy] Reload host nginx if present ..."
nginx -t 2>/dev/null && systemctl reload nginx 2>/dev/null || echo "  host nginx reload skipped"

echo "[deploy] Ensure qrcode on HOST (PM2 serves www.theimis.com on :5002) ..."
cd "$IMIS_ROOT"
if [ -f package.json ]; then
  node -e 'try{require("qrcode");process.exit(0)}catch(e){process.exit(1)}' 2>/dev/null || \
    npm install qrcode@1.5.4 --no-save --omit=dev 2>/dev/null || echo "  WARN npm install qrcode failed"
fi

echo "[deploy] Restart PM2 imis (live traffic) ..."
if command -v pm2 >/dev/null 2>&1; then
  pm2 restart imis --update-env
  sleep 8
  pm2 list | head -6
  echo "[deploy] PM2 verify route check on host :5002 ..."
  curl -sk https://127.0.0.1:5002/api/verify/IML-NOTFOUND 2>/dev/null | head -c 150 || \
  curl -s http://127.0.0.1:5002/api/verify/IML-NOTFOUND 2>/dev/null | head -c 150 || \
  echo "  verify curl skipped"
else
  echo "  WARN pm2 not found — restart Node manually"
fi

echo "[deploy] DONE — hard refresh www.theimis.com (Ctrl+Shift+R)"
