#!/usr/bin/env bash
# IMIS v160 — admission grid, submodule tabs, LA highlight, accurate entry alert
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v160-admission-exam.tgz}"

cd "$IMIS_ROOT"
[ -f "$ARCHIVE" ] && tar xzf "$ARCHIVE"

copy_into_app() {
  local rel="$1"
  [ ! -f "$rel" ] && echo "SKIP $rel" && return 1
  docker exec "$CONTAINER" mkdir -p "$(dirname "/app/$rel")"
  docker cp "$rel" "${CONTAINER}:/app/$rel"
  echo "OK $rel"
}

FILES=(
  "routes/dashboard-api.js"
  "routes/exam-workflow-pipeline.js"
  "src/services/examWorkflowPipelineService.js"
  "public/dashboard.js"
  "public/dashboard.html"
  "public/js/imis-admission-documents.js"
  "public/js/imis-admission-ext.js"
  "public/js/dashboard-data.js"
  "public/js/dashboard-institution.js"
  "public/js/dashboard-v2-shared.js"
  "public/js/dashboard-teacher.js"
  "public/js/imis-exam-workflow-pipeline.js"
  "public/css/imis-compact-toolbar-rev159.css"
)

echo "[IMIS v160] Copying files..."
for f in "${FILES[@]}"; do copy_into_app "$f" || true; done

echo "[IMIS v160] Restarting $CONTAINER..."
docker restart "$CONTAINER"
sleep 18

echo "[IMIS v160] Verification..."
docker exec "$CONTAINER" grep -q "submodule-tab-bar--admission-all-visible" /app/public/dashboard.js && echo "[PASS] admission submodule tabs" || echo "[FAIL] admission submodule tabs"
docker exec "$CONTAINER" grep -q "is-active-la" /app/public/js/imis-exam-workflow-pipeline.js && echo "[PASS] progress LA highlight" || echo "[FAIL] progress LA highlight"
docker exec "$CONTAINER" grep -q "isEntryWindowCurrentlyOpen" /app/public/js/dashboard-data.js && echo "[PASS] entry window helpers" || echo "[FAIL] entry window helpers"
docker exec "$CONTAINER" grep -q "window_open" /app/src/services/examWorkflowPipelineService.js && echo "[PASS] active banner window_open" || echo "[FAIL] active banner window_open"
docker exec "$CONTAINER" grep -q "repeat(8" /app/public/css/imis-compact-toolbar-rev159.css && echo "[PASS] admission 8-col grid" || echo "[FAIL] admission 8-col grid"
docker exec "$CONTAINER" grep -q "shouldShowAdmissionFeeStructure" /app/public/js/imis-admission-documents.js && echo "[PASS] SS-only fees" || echo "[FAIL] SS-only fees"
echo "[IMIS v160] Done."
