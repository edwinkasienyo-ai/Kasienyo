#!/usr/bin/env bash
# Definitive Joel Omino batch fix (names + SSTRE) + regenerate, inside imis_app container.
if grep -q $'\r' "$0" 2>/dev/null; then
  sed -i 's/\r$//' "$0"
  exec bash "$0" "$@"
fi
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ACTION="${1:-dry-run}"
BATCH="${2:-26-27-02-MT-ALL-001}"
cd "$IMIS_ROOT"

SYNC_FILES=(
  scripts/fix-joel-batch-names-sstre.js
  src/services/joelOminoLearningAreaGroups.js
  src/services/institutionMeritReportService.js
  src/services/examWorkflowPipelineService.js
)

if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "ERROR: $CONTAINER container is not running."
  exit 1
fi
for f in "${SYNC_FILES[@]}"; do
  if [[ ! -f "$f" ]]; then echo "ERROR: missing on VPS host: $f"; exit 1; fi
  docker cp "$f" "$CONTAINER:/app/$f"
done
docker exec -u root "$CONTAINER" chown -R imis:imis /app/scripts /app/src/services 2>/dev/null || true
echo "Sync OK."

run() {
  docker exec -w /app \
    -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
    -e IMIS_SCRIPT_USER_ID="${IMIS_SCRIPT_USER_ID:-1}" \
    "$CONTAINER" node scripts/fix-joel-batch-names-sstre.js "$@"
}

case "$ACTION" in
  dry-run) run --batch "$BATCH" --dry-run ;;
  apply)
    run --batch "$BATCH"
    echo "[IMIS] Restarting app so new code loads..."
    docker restart "$CONTAINER" >/dev/null && echo "[IMIS] $CONTAINER restarted."
    ;;
  *) echo "Usage: $0 {dry-run|apply} [batch_number]"; exit 1 ;;
esac
