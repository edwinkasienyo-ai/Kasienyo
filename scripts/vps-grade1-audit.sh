#!/usr/bin/env bash
# Run Grade 1 audit/restore on VPS (inside imis_app container).
# Host files live under /var/www/imis; only uploads/logs are mounted — sync into container first.
#
# Usage on VPS:
#   cd /var/www/imis
#   bash scripts/vps-grade1-audit.sh audit-all
#   bash scripts/vps-grade1-audit.sh restore-all
#   bash scripts/vps-grade1-audit.sh audit BATCH_ID
#   bash scripts/vps-grade1-audit.sh restore BATCH_ID
#   bash scripts/vps-grade1-audit.sh regenerate-merit BATCH_ID
#   bash scripts/vps-grade1-audit.sh sync-only
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

# Strip CRLF if uploaded from Windows
if grep -q $'\r' "$0" 2>/dev/null; then
  sed -i 's/\r$//' "$0"
fi

ACTION="${1:-audit-all}"
BATCH_ID="${2:-}"

SYNC_FILES=(
  scripts/audit-reconcile-grade1-joel-omino.js
  scripts/audit-grade1-marks-joel-omino.js
  scripts/regenerate-merit-from-moderation.js
  src/services/examWorkflowPipelineService.js
  src/utils/gradeLabels.js
)

sync_into_container() {
  if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
    echo "ERROR: $CONTAINER container is not running."
    echo "Run: cd $IMIS_ROOT && docker compose -f docker-compose.prod.yml up -d app"
    exit 1
  fi

  local missing=0
  for f in "${SYNC_FILES[@]}"; do
    if [[ ! -f "$f" ]]; then
      echo "ERROR: missing on VPS host: $f"
      missing=1
    fi
  done
  if [[ "$missing" -ne 0 ]]; then
    echo ""
    echo "Upload from Windows first: double-click RUN-SCP-GRADE1-AUDIT-ONLY.bat"
    exit 1
  fi

  echo "Syncing Grade 1 audit files into $CONTAINER:/app ..."
  for f in "${SYNC_FILES[@]}"; do
    docker cp "$f" "$CONTAINER:/app/$f"
  done
  docker exec -u root "$CONTAINER" chown -R imis:imis /app/scripts /app/src/services /app/src/utils 2>/dev/null || true

  if ! docker exec -w /app "$CONTAINER" test -f scripts/audit-reconcile-grade1-joel-omino.js; then
    echo "ERROR: audit script not visible inside $CONTAINER after sync."
    exit 1
  fi
  echo "Sync OK."
}

run_audit() {
  local cmd=(node scripts/audit-reconcile-grade1-joel-omino.js "$ACTION")
  if [[ -n "$BATCH_ID" ]]; then
    cmd+=("$BATCH_ID")
  fi
  echo "Running in $CONTAINER (cwd /app): ${cmd[*]}"
  docker exec -w /app "$CONTAINER" "${cmd[@]}"
}

run_regenerate_merit() {
  if [[ -z "$BATCH_ID" ]]; then
    echo "Usage: $0 regenerate-merit BATCH_ID"
    exit 1
  fi
  echo "Running in $CONTAINER (cwd /app): node scripts/regenerate-merit-from-moderation.js $BATCH_ID"
  docker exec -w /app "$CONTAINER" node scripts/regenerate-merit-from-moderation.js "$BATCH_ID"
}

case "$ACTION" in
  sync-only)
    sync_into_container
    ;;
  regenerate-merit)
    sync_into_container
    run_regenerate_merit
    ;;
  audit-all|restore-all|audit|restore|fix)
    sync_into_container
    run_audit
    ;;
  *)
    echo "Usage: $0 {audit-all|restore-all|audit|restore|regenerate-merit|sync-only} [BATCH_ID]"
    exit 1
    ;;
esac
