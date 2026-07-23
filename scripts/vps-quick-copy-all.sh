#!/usr/bin/env bash
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
# Quick copy all UI + API fixes into Docker (run on VPS after files are in /var/www/imis)
set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
BATCH="${IMIS_BATCH:-26-27-02-MT-ALL-001}"

cd "$IMIS_ROOT"

copy() {
  if [ -f "$1" ]; then
    docker cp "$1" "$CONTAINER:/app/$1"
    echo "  copied $1"
  else
    echo "  SKIP $1"
  fi
}

echo "[IMIS] Copying rev677 files into Docker..."
copy routes/dashboard-api.js
copy routes/exam-workflow-pipeline.js
copy src/services/examWorkflowPipelineService.js
copy src/services/institutionMeritReportService.js
copy src/utils/gradeLabels.js
copy public/js/dashboard-institution.js
copy public/js/dashboard-data.js
copy public/js/imis-exam-workflow-pipeline.js
copy public/js/imis-merit-list-report.js
copy public/js/imis-merit-grade-analytics.js
copy public/dashboard.html
copy public/css/dashboard-widgets.css
copy public/css/imis-amendments-rev489.css
copy public/css/imis-merit-grade-analytics.css
copy scripts/flush-moderation-cache.js
copy scripts/fix-grade6-midterm-batch.js

docker restart "$CONTAINER"
sleep 14

docker exec -w /app "$CONTAINER" node scripts/flush-moderation-cache.js

docker exec -w /app \
  -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
  -e IMIS_SYSTEM_USER_ID="${IMIS_SYSTEM_USER_ID:-1}" \
  "$CONTAINER" node scripts/fix-grade6-midterm-batch.js --batch "$BATCH"

echo "[IMIS] Done — hard refresh browser (Ctrl+Shift+R)"
