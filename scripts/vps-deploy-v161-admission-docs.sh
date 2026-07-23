#!/usr/bin/env bash
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v161-admission-docs.tgz}"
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
  "public/dashboard.js"
  "public/dashboard.html"
  "public/js/imis-admission-documents.js"
  "public/js/imis-admission-ext.js"
  "public/css/imis-compact-toolbar-rev159.css"
  "public/css/imis-admission-amendments-rev449.css"
)
echo "[IMIS v161] Copying..."
for f in "${FILES[@]}"; do copy_into_app "$f" || true; done
docker restart "$CONTAINER"
sleep 18
docker exec "$CONTAINER" grep -q "adm-toolbar-grid" /app/public/dashboard.js && echo "[PASS] compact toolbar" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "adm-doc-icon-btn" /app/public/dashboard.js && echo "[PASS] doc icon toolbar" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "buildDocQrFooterHtml" /app/public/js/imis-admission-documents.js && echo "[PASS] QR footer" || echo "[FAIL]"
docker exec "$CONTAINER" grep -q "adm-grid-btn" /app/public/css/imis-compact-toolbar-rev159.css && echo "[PASS] grid btn css" || echo "[FAIL]"
echo "[IMIS v161] Done."
