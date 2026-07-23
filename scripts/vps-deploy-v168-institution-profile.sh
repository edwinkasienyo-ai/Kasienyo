#!/usr/bin/env bash

grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"

set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"

CONTAINER="${IMIS_CONTAINER:-imis_app}"

ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v168-institution-profile.tgz}"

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

  "public/js/imis-institution-profile.js"

  "public/images/wanyama-school-logo.png"

  "routes/institution-profile.js"

  "src/services/institutionProfileService.js"

  "src/services/wanyamaLearnersSeed.js"

  "src/config/moduleKeys.js"

  "src/app.js"

  "scripts/seed-wanyama-profile-and-learners.js"

  "scripts/ensure-wanyama-institution.js"

  "scripts/export-institution-json.js"

  "scripts/sync-institution-from-production.js"

  "src/services/institutionSyncService.js"

  "scripts/find-wanyama-institution.js"

)

for f in "${FILES[@]}"; do copy_into_app "$f" || true; done

docker restart "$CONTAINER"

sleep 24

docker exec "$CONTAINER" grep -q "mountInstitutionProfileRoutes" /app/src/app.js && echo "[PASS] profile routes mounted" || echo "[FAIL] routes"

docker exec "$CONTAINER" grep -q "renderInstitutionProfileModule" /app/public/js/imis-institution-profile.js && echo "[PASS] profile UI" || echo "[FAIL] UI"

docker exec "$CONTAINER" node /app/scripts/find-wanyama-institution.js || true
docker exec "$CONTAINER" node /app/scripts/ensure-wanyama-institution.js && echo "[PASS] wanyama ensure+seed" || echo "[WARN] wanyama — run ensure-wanyama-institution.js on server"

echo "[IMIS v168] Done."

