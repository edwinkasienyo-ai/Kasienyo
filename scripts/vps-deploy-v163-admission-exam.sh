#!/usr/bin/env bash
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v163-admission-exam.tgz}"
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
  "public/js/imis-admission-documents.js"
  "public/js/imis-institution-letterhead.js"
  "public/js/imis-exam-workflow-pipeline.js"
  "routes/admission-ext.js"
  "routes/exam-workflow-pipeline.js"
  "src/services/examWorkflowPipelineService.js"
  "src/services/meritDocumentSerialService.js"
  "src/app.js"
)
for f in "${FILES[@]}"; do copy_into_app "$f" || true; done
docker restart "$CONTAINER"
sleep 20
docker exec "$CONTAINER" grep -q "listInstitutionMarksEntryBroadcastEmails" /app/src/services/examWorkflowPipelineService.js && echo "[PASS] entry email recipients" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "/api/admission/documents/qr-dataurl" /app/routes/admission-ext.js && echo "[PASS] admission QR API" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "resolveAdmissionQrSources" /app/public/js/imis-admission-documents.js && echo "[PASS] QR embed client" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "notify_window" /app/public/js/imis-exam-workflow-pipeline.js && echo "[PASS] notify on window open" || echo "[FAIL]"
echo "[IMIS v163] Done."
