#!/usr/bin/env bash
# Fast UI deploy — Progress Centre CSS + dashboard cache bust (no DB backup, no app restart).
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-v150-ui.tgz}"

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

echo "[IMIS] v150 Progress Centre UI — copying into $CONTAINER ..."
copy_into_app "public/css/imis-amendments-rev489.css"
copy_into_app "public/dashboard.html"
copy_into_app "public/js/imis-exam-workflow-pipeline.js"
copy_into_app "routes/exam-workflow-pipeline.js"
copy_into_app "src/services/examWorkflowPipelineService.js"

if [ -x "scripts/sync-public-into-docker-on-vps.sh" ]; then
  bash scripts/sync-public-into-docker-on-vps.sh || echo "  SYNC_WARN (non-fatal)"
fi

if docker exec "$CONTAINER" grep -q "compact gold, horizontal" /app/public/css/imis-amendments-rev489.css 2>/dev/null; then
  echo "[IMIS] CSS verify: gold Progress Centre styles present"
else
  echo "[IMIS] CSS_VERIFY_FAIL — styles not found in container"
  exit 1
fi

echo ""
echo "DEPLOY_COMPLETE v150-progress-centre-ui"
echo "Browser: Ctrl+Shift+R on https://www.theimis.com/"
