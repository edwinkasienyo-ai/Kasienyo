#!/usr/bin/env bash
# IMIS v158 — flat toolbars, stream sort, admission preview
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v158-ui-toolbar.tgz}"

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
  "public/dashboard.js"
  "public/dashboard.html"
  "public/js/imis-admission-ext.js"
  "public/css/imis-compact-toolbar-rev159.css"
  "public/css/imis-phase-next-rev295.css"
  "public/css/imis-admission-amendments-rev449.css"
)

echo "[IMIS v158] Copying files..."
for f in "${FILES[@]}"; do copy_into_app "$f" || true; done

echo "[IMIS v158] Restarting $CONTAINER..."
docker restart "$CONTAINER"
sleep 18

echo "[IMIS v158] Verification..."
docker exec "$CONTAINER" grep -q "imis-flat-toolbar" /app/public/css/imis-compact-toolbar-rev159.css && echo "[PASS] flat toolbar CSS" || echo "[FAIL] flat toolbar CSS"
docker exec "$CONTAINER" grep -q "sortLearnersForStream" /app/public/js/imis-admission-ext.js && echo "[PASS] stream sort" || echo "[FAIL] stream sort"
docker exec "$CONTAINER" grep -q "admission-doc-output-panel" /app/public/dashboard.js && echo "[PASS] admission preview panel" || echo "[FAIL] admission preview panel"
docker exec "$CONTAINER" grep -q "COALESCE(NULLIF(TRIM(stream)" /app/routes/learners-progression.js && echo "[PASS] API stream order" || echo "[FAIL] API stream order"
echo "[IMIS v158] Done."
