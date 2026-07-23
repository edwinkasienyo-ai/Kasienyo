#!/usr/bin/env bash
# Force-fix Joel Omino merit display (moderation snapshot names + Grade 5 SSTRE).
if grep -q $'\r' "$0" 2>/dev/null; then
  sed -i 's/\r$//' "$0"
  exec bash "$0" "$@"
fi
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ACTION="${1:-apply}"
cd "$IMIS_ROOT"

SYNC_FILES=(
  scripts/refresh-joel-merit-cache.js
  src/services/joelOminoLearningAreaGroups.js
  src/services/institutionMeritReportService.js
)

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

case "$ACTION" in
  dry-run)
    docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
      "$CONTAINER" node scripts/refresh-joel-merit-cache.js --dry-run
    ;;
  apply)
    docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
      "$CONTAINER" node scripts/refresh-joel-merit-cache.js
    echo "[IMIS] Restarting app so new code loads..."
    docker restart "$CONTAINER" >/dev/null && echo "[IMIS] $CONTAINER restarted."
    ;;
  *)
    echo "Usage: $0 {dry-run|apply}"
    exit 1
    ;;
esac
