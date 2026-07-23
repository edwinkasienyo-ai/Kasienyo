#!/usr/bin/env bash
# Backend deploy — learner delete FK cleanup (purge academic_marks before delete).
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v153-learner-delete.tgz}"

cd "$IMIS_ROOT"

if [ -f "$ARCHIVE" ]; then
  echo "[IMIS] Extracting $ARCHIVE ..."
  tar xzf "$ARCHIVE"
fi

copy_into_app() {
  local rel="$1"
  if [ ! -f "$rel" ]; then
    echo "  SKIP $rel (missing)"
    return 0
  fi
  local dest="/app/$rel"
  docker exec "$CONTAINER" mkdir -p "$(dirname "$dest")"
  docker cp "$rel" "${CONTAINER}:${dest}"
  echo "  OK $rel -> container"
}

echo "[IMIS] v153 learner delete fix — copying into $CONTAINER ..."
copy_into_app "src/app.js"
copy_into_app "src/services/institutionLearnerIdentitySyncService.js"

echo "[IMIS] Restarting $CONTAINER ..."
docker restart "$CONTAINER"

sleep 4
if docker exec "$CONTAINER" grep -q "deleteLearnerDependentRows" /app/src/app.js 2>/dev/null \
  && docker exec "$CONTAINER" grep -q "DELETE FROM academic_marks WHERE learner_id" /app/src/app.js 2>/dev/null; then
  echo "[IMIS] Verify: deleteLearnerDependentRows present in container"
else
  echo "[IMIS] VERIFY_FAIL — learner delete helper not found in container"
  exit 1
fi

echo ""
echo "DEPLOY_COMPLETE v154-learner-delete-fix"
echo "Test: delete a learner with marks from Admission Register"
