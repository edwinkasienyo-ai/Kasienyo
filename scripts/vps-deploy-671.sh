#!/usr/bin/env bash
# Run ON the VPS after files are uploaded to /var/www/imis (copy into Docker + restart + rebuild moderation).
set -euo pipefail
if grep -q $'\r' "$0" 2>/dev/null; then sed -i 's/\r$//' "$0"; exec bash "$0" "$@"; fi

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
BATCH="${IMIS_BATCH:-26-27-02-MT-ALL-001}"
cd "$IMIS_ROOT"

echo "[IMIS] Copy rev671 into Docker container…"
docker cp src/services/examWorkflowPipelineService.js "$CONTAINER:/app/src/services/"
docker cp src/services/institutionMeritReportService.js "$CONTAINER:/app/src/services/"
docker cp routes/exam-workflow-pipeline.js "$CONTAINER:/app/routes/"
docker cp routes/dashboard-api.js "$CONTAINER:/app/routes/"
docker cp public/js/dashboard-institution.js "$CONTAINER:/app/public/js/"
docker cp public/js/dashboard-data.js "$CONTAINER:/app/public/js/"
docker cp public/js/imis-exam-workflow-pipeline.js "$CONTAINER:/app/public/js/"
docker cp public/dashboard.html "$CONTAINER:/app/public/"
docker cp public/css/imis-amendments-rev489.css "$CONTAINER:/app/public/css/"
docker cp public/css/dashboard-widgets.css "$CONTAINER:/app/public/css/"

for f in scripts/rebuild-batch-moderation-joel.js scripts/survey-batch-grades-joel.js; do
  [[ -f "$f" ]] && docker cp "$f" "$CONTAINER:/app/$f"
done

echo "[IMIS] Restart app…"
docker restart "$CONTAINER"
sleep 8

echo "[IMIS] Rebuild moderation for $BATCH…"
docker exec -w /app \
  -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
  -e IMIS_SYSTEM_USER_ID="${IMIS_SYSTEM_USER_ID:-1}" \
  "$CONTAINER" node scripts/rebuild-batch-moderation-joel.js --batch "$BATCH"

echo "[IMIS] Survey batch grades…"
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$CONTAINER" \
  node scripts/survey-batch-grades-joel.js --batch "$BATCH" || true

echo "[IMIS] DONE. Hard-refresh browser: Ctrl+Shift+R"
