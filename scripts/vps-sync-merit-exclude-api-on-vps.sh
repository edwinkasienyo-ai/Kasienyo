#!/usr/bin/env bash
# Copy merit exclude/include API + frontend into imis_app and restart Node.
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"

cd "$IMIS_ROOT"

if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "[merit-exclude-api] ERROR: $CONTAINER not running"
  exit 1
fi

copy() {
  if [ -f "$1" ]; then
    dest="/app/$1"
    dest_dir=$(dirname "$dest")
    docker exec "$CONTAINER" mkdir -p "$dest_dir"
    docker cp "$1" "$CONTAINER:$dest"
    echo "  OK $1"
  else
    echo "  SKIP $1 (missing on host)"
    exit 1
  fi
}

echo "[merit-exclude-api] Sync public assets ..."
bash scripts/sync-public-into-docker-on-vps.sh

echo "[merit-exclude-api] Copy API routes + service into Docker ..."
copy public/css/imis-exam-workflow-gold-rev340.css
copy src/app.js
copy routes/exam-workflow-pipeline.js
copy src/services/examWorkflowPipelineService.js

echo "[merit-exclude-api] Restarting $CONTAINER ..."
docker restart "$CONTAINER"
sleep 14

echo "[merit-exclude-api] Verify exclude-learner route in container:"
if docker exec "$CONTAINER" grep -q "exclude-learner" /app/src/app.js; then
  echo "  OK app.js has exclude-learner fallback"
else
  echo "  FAIL app.js missing exclude-learner — upload failed"
  exit 1
fi
if docker exec "$CONTAINER" grep -q "exclude-learner" /app/routes/exam-workflow-pipeline.js; then
  echo "  OK exam-workflow-pipeline.js has exclude-learner"
else
  echo "  FAIL routes missing exclude-learner"
  exit 1
fi
if docker exec "$CONTAINER" grep -q "excludeLearnerFromMeritList" /app/src/services/examWorkflowPipelineService.js; then
  echo "  OK examWorkflowPipelineService.js has excludeLearnerFromMeritList"
else
  echo "  FAIL service missing excludeLearnerFromMeritList"
  exit 1
fi

echo "[merit-exclude-api] Done — hard refresh dashboard (Ctrl+Shift+R)"
