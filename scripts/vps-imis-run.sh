#!/bin/bash
# Run any IMIS script inside the Docker app container.
# Usage (on VPS as root):
#   bash /var/www/imis/scripts/vps-imis-run.sh scripts/report-g9-comprehensive-merit.js --rebuild
#   bash /var/www/imis/scripts/vps-imis-run.sh scripts/round-batch-marks-whole.js
#
# Do NOT run node directly from /root — scripts live in the container at /app/scripts/

set -euo pipefail
CONTAINER="${IMIS_CONTAINER:-imis_app}"
APP="/app"
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"

if [ $# -lt 1 ]; then
  echo "Usage: $0 <script-path-under-imis> [args...]"
  echo ""
  echo "Examples:"
  echo "  $0 scripts/report-g9-comprehensive-merit.js --rebuild"
  echo "  $0 scripts/report-g9-comprehensive-merit-table.js --rebuild"
  echo "  $0 scripts/round-batch-marks-whole.js"
  echo "  $0 scripts/vps-g9-comprehensive-final.sh"
  exit 1
fi

SCRIPT="$1"
shift

# Allow bare script name
if [[ "$SCRIPT" != */* ]]; then
  SCRIPT="scripts/$SCRIPT"
fi

HOST_PATH="$IMIS_ROOT/$SCRIPT"
if [ ! -f "$HOST_PATH" ]; then
  echo "ERROR: File not found: $HOST_PATH"
  echo "Scripts must be under /var/www/imis/ and copied into the container."
  exit 1
fi

# Shell scripts run on host; JS runs in container
if [[ "$SCRIPT" == *.sh ]]; then
  cd "$IMIS_ROOT" || exit 1
  bash "$SCRIPT" "$@"
  exit $?
fi

docker cp "$HOST_PATH" "${CONTAINER}:${APP}/${SCRIPT}"
# Copy utils deps if running scripts that need them
for dep in src/utils/markRounding.js src/utils/batchNumberFormat.js src/config/db.js; do
  if [ -f "$IMIS_ROOT/$dep" ]; then
    docker cp "$IMIS_ROOT/$dep" "${CONTAINER}:${APP}/${dep}" 2>/dev/null || true
  fi
done

echo "[vps-imis-run] docker exec $CONTAINER node $APP/$SCRIPT $*"
docker exec "$CONTAINER" node "$APP/$SCRIPT" "$@"
