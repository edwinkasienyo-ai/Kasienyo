#!/usr/bin/env bash
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v162-admission-exam.tgz}"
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
  "public/js/imis-admission-ext.js"
  "public/js/imis-exam-workflow-pipeline.js"
  "public/css/imis-compact-toolbar-rev159.css"
)
for f in "${FILES[@]}"; do copy_into_app "$f" || true; done
docker restart "$CONTAINER"
sleep 18
docker exec "$CONTAINER" grep -q "ex-wf-me-la-field--active" /app/public/js/imis-exam-workflow-pipeline.js && echo "[PASS] LA red highlight" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "resolveScannableQrDataUrl" /app/public/js/imis-admission-documents.js && echo "[PASS] QR embed" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "adm-toolbar-grid imis-progression-toolbar" /app/public/js/imis-admission-ext.js && echo "[PASS] progression compact" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "buildAdmissionSignatureStampHtml" /app/public/js/imis-admission-documents.js && echo "[PASS] signature stamp" || echo "[FAIL]"
echo "[IMIS v162] Done."
