#!/usr/bin/env bash
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v164-admission-exam.tgz}"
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
  "public/dashboard.html"
  "public/dashboard.js"
  "public/js/dashboard-data.js"
  "public/js/imis-admission-documents.js"
  "public/js/imis-exam-workflow-pipeline.js"
  "public/js/imis-marks-entry-window-comms.js"
  "public/css/imis-compact-toolbar-rev159.css"
  "routes/admission-ext.js"
  "routes/dashboard-api.js"
  "routes/exam-workflow-pipeline.js"
  "src/services/emailTemplateService.js"
  "src/services/examWorkflowPipelineService.js"
  "src/utils/gradeLabels.js"
  "src/app.js"
)
for f in "${FILES[@]}"; do copy_into_app "$f" || true; done
docker restart "$CONTAINER"
sleep 22
docker exec "$CONTAINER" grep -q "buildMarksEntryWindowToolbarHtml" /app/public/js/imis-exam-workflow-pipeline.js && echo "[PASS] marks entry window toolbar" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "window_active" /app/src/services/examWorkflowPipelineService.js && echo "[PASS] window active flag" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "ensureQrEmbeddedDataUrl" /app/public/js/imis-admission-documents.js && echo "[PASS] QR embed fix" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "IMIS_MARKS_ENTRY_WINDOW_COMMS" /app/public/js/imis-marks-entry-window-comms.js && echo "[PASS] comms submodule" || echo "[FAIL]"
echo "[IMIS v164] Done."
