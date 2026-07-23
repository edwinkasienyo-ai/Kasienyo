#!/usr/bin/env bash
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v167-admission-exam.tgz}"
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
  "public/js/imis-exam-workflow-pipeline.js"
  "public/js/imis-marks-entry-window-comms.js"
  "public/css/imis-compact-toolbar-rev159.css"
  "routes/exam-workflow-pipeline.js"
  "src/services/examWorkflowPipelineService.js"
)
for f in "${FILES[@]}"; do copy_into_app "$f" || true; done
docker restart "$CONTAINER"
sleep 22
docker exec "$CONTAINER" grep -q "canManageMarksEntryWindow" /app/public/js/imis-exam-workflow-pipeline.js && echo "[PASS] admin window controls" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "data-mew-recipient" /app/public/js/imis-marks-entry-window-comms.js && echo "[PASS] recipient pickers" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "recipient_emails" /app/src/services/examWorkflowPipelineService.js && echo "[PASS] selective send" || echo "[FAIL]"
echo "[IMIS v167] Done."
