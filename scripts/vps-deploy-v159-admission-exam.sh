#!/usr/bin/env bash
# IMIS v159 — admission documents, QR, entry email, live alerts, toolbars
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v159-admission-exam.tgz}"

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
  "routes/learners-progression.js"
  "routes/exam-workflow-pipeline.js"
  "src/services/emailTemplateService.js"
  "src/services/examWorkflowPipelineService.js"
  "public/dashboard.js"
  "public/dashboard.html"
  "public/js/imis-admission-documents.js"
  "public/js/imis-admission-ext.js"
  "public/js/dashboard-data.js"
  "public/js/dashboard-institution.js"
  "public/js/imis-exam-workflow-pipeline.js"
  "public/css/imis-compact-toolbar-rev159.css"
  "public/css/imis-phase-next-rev295.css"
  "public/css/imis-admission-amendments-rev449.css"
)

echo "[IMIS v159] Copying files..."
for f in "${FILES[@]}"; do copy_into_app "$f" || true; done

echo "[IMIS v159] Restarting $CONTAINER..."
docker restart "$CONTAINER"
sleep 18

echo "[IMIS v159] Verification..."
docker exec "$CONTAINER" grep -q "buildComprehensiveAdmissionFormHtml" /app/public/js/imis-admission-documents.js && echo "[PASS] admission documents" || echo "[FAIL] admission documents"
docker exec "$CONTAINER" grep -q "broadcast-window-open" /app/routes/exam-workflow-pipeline.js && echo "[PASS] entry broadcast API" || echo "[FAIL] entry broadcast API"
docker exec "$CONTAINER" grep -q "mergeLiveEntryWindow" /app/public/js/dashboard-data.js && echo "[PASS] live entry alert" || echo "[FAIL] live entry alert"
docker exec "$CONTAINER" grep -q "Load learners" /app/public/js/imis-admission-ext.js && echo "[PASS] labeled toolbar" || echo "[FAIL] labeled toolbar"
docker exec "$CONTAINER" grep -q "ex-wf-me-auth-la-banner" /app/public/js/imis-exam-workflow-pipeline.js && echo "[PASS] marks LA banner" || echo "[FAIL] marks LA banner"
echo "[IMIS v159] Done."
