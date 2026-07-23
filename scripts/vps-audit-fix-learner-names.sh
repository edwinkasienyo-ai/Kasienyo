#!/usr/bin/env bash
if grep -q $'\r' "$0" 2>/dev/null; then
  sed -i 's/\r$//' "$0"
  exec bash "$0" "$@"
fi
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ACTION="${1:-dry-run}"
GRADE_FLAG="${2:-}"
cd "$IMIS_ROOT"

SYNC_FILES=(
  scripts/audit-fix-learner-names-g1-8-joel.js
  src/services/joelOminoPdfParser.js
  src/services/joelOminoLearnerMatch.js
  src/services/institutionMeritReportService.js
  src/services/examWorkflowPipelineService.js
)

sync_into_container() {
  if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
    echo "ERROR: $CONTAINER not running."
    exit 1
  fi
  for f in "${SYNC_FILES[@]}"; do
    [[ -f "$f" ]] || { echo "Missing $f"; exit 1; }
    docker cp "$f" "$CONTAINER:/app/$f"
  done
  docker exec -u root "$CONTAINER" mkdir -p /app/uploads/joel-pdf 2>/dev/null || true
  if [[ -d "$IMIS_ROOT/uploads/joel-pdf" ]]; then
    docker cp "$IMIS_ROOT/uploads/joel-pdf/." "$CONTAINER:/app/uploads/joel-pdf/" 2>/dev/null || true
  fi
  docker exec -u root "$CONTAINER" chown -R imis:imis /app/scripts /app/src/services /app/uploads/joel-pdf 2>/dev/null || true
  echo "Sync OK."
}

run_node() {
  local extra=("$@")
  docker exec -w /app \
    -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
    -e JOEL_OMINO_PDF_DIR="${JOEL_OMINO_PDF_DIR:-/app/uploads/joel-pdf}" \
    -e IMIS_SCRIPT_USER_ID="${IMIS_SCRIPT_USER_ID:-1}" \
    "$CONTAINER" node scripts/audit-fix-learner-names-g1-8-joel.js "${extra[@]}"
}

sync_into_container

case "$ACTION" in
  dry-run)
    if [[ -n "$GRADE_FLAG" ]]; then run_node --dry-run "$GRADE_FLAG"; else run_node --dry-run; fi
    ;;
  apply)
    if [[ -n "$GRADE_FLAG" ]]; then run_node --apply "$GRADE_FLAG"; else run_node --apply; fi
    ;;
  apply-no-mod)
    if [[ -n "$GRADE_FLAG" ]]; then run_node --apply --skip-moderation "$GRADE_FLAG"; else run_node --apply --skip-moderation; fi
    ;;
  *)
    echo "Usage: $0 {dry-run|apply|apply-no-mod}"
    exit 1
    ;;
esac
