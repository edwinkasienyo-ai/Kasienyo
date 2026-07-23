#!/usr/bin/env bash
# Grade 5 SST/SSTRE merge for Joel Omino (inside imis_app container).
if grep -q $'\r' "$0" 2>/dev/null; then
  sed -i 's/\r$//' "$0"
  exec bash "$0" "$@"
fi
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ACTION="${1:-dry-run}"
cd "$IMIS_ROOT"

SYNC_FILES=(
  scripts/audit-merge-grade5-sst-sstre-joel.js
  src/services/joelOminoLearningAreaGroups.js
  src/services/institutionMeritReportService.js
  src/services/examWorkflowPipelineService.js
)

sync_into_container() {
  if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
    echo "ERROR: $CONTAINER container is not running."
    exit 1
  fi
  for f in "${SYNC_FILES[@]}"; do
    if [[ ! -f "$f" ]]; then
      echo "ERROR: missing on VPS host: $f"
      exit 1
    fi
    docker cp "$f" "$CONTAINER:/app/$f"
  done
  docker exec -u root "$CONTAINER" chown -R imis:imis /app/scripts /app/src/services 2>/dev/null || true
  echo "Sync OK."
}

run_node() {
  docker exec -w /app \
    -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
    -e IMIS_SCRIPT_USER_ID="${IMIS_SCRIPT_USER_ID:-1}" \
    "$CONTAINER" node scripts/audit-merge-grade5-sst-sstre-joel.js "$@"
}

sync_into_container

case "$ACTION" in
  dry-run) run_node --dry-run ;;
  apply) run_node --apply ;;
  apply-no-mod) run_node --apply --skip-moderation ;;
  *)
    echo "Usage: $0 {dry-run|apply|apply-no-mod}"
    exit 1
    ;;
esac
