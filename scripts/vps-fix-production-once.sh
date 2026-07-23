#!/usr/bin/env bash
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
# Run ON the VPS: bash /var/www/imis/scripts/vps-fix-production-once.sh
set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
BATCH="${IMIS_BATCH:-26-27-02-MT-ALL-001}"

cd "$IMIS_ROOT"

echo "=============================================="
echo "[IMIS] Production fix - rev677"
echo "=============================================="

copy_into_container() {
  local rel="$1"
  if [ -f "$rel" ]; then
    docker cp "$rel" "$CONTAINER:/app/$rel"
    echo "  copied $rel"
  else
    echo "  SKIP missing $rel"
  fi
}

echo "[IMIS] Copy files into Docker..."
copy_into_container routes/dashboard-api.js
copy_into_container routes/exam-workflow-pipeline.js
copy_into_container src/services/examWorkflowPipelineService.js
copy_into_container src/services/institutionMeritReportService.js
copy_into_container src/utils/gradeLabels.js
copy_into_container public/js/dashboard-institution.js
copy_into_container public/js/dashboard-data.js
copy_into_container public/js/imis-exam-workflow-pipeline.js
copy_into_container public/dashboard.html
copy_into_container public/css/dashboard-widgets.css
copy_into_container public/css/imis-amendments-rev489.css
copy_into_container scripts/flush-moderation-cache.js
copy_into_container scripts/sync-active-batch-roster.js
copy_into_container scripts/fix-grade6-midterm-batch.js
copy_into_container scripts/rebuild-batch-moderation-joel.js
copy_into_container scripts/import-grade6-endterm-joel.js
if [ -f scripts/data/grade6-endterm-marks.json ]; then
  docker exec "$CONTAINER" mkdir -p /app/scripts/data
  copy_into_container scripts/data/grade6-endterm-marks.json
fi

echo "[IMIS] Restart app container..."
docker restart "$CONTAINER"
sleep 14

echo "[IMIS] Flush moderation cache..."
docker exec -w /app "$CONTAINER" node scripts/flush-moderation-cache.js

echo "[IMIS] Grade 6 + moderation repair for $BATCH..."
docker exec -w /app \
  -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
  -e IMIS_SYSTEM_USER_ID="${IMIS_SYSTEM_USER_ID:-1}" \
  "$CONTAINER" node scripts/sync-active-batch-roster.js 2>/dev/null || true

docker exec -w /app \
  -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
  -e IMIS_SYSTEM_USER_ID="${IMIS_SYSTEM_USER_ID:-1}" \
  "$CONTAINER" node scripts/fix-grade6-midterm-batch.js --batch "$BATCH"

echo "[IMIS] Done. Hard-refresh browser: Ctrl+Shift+R"
echo "=============================================="
