#!/usr/bin/env bash
# Import Grade 6 End-Term (Southern Zone cluster) marks into the Mid Term 2 batch,
# inside the imis_app container. Copies the script + data file, then runs it.
if grep -q $'\r' "$0" 2>/dev/null; then
  sed -i 's/\r$//' "$0"
  exec bash "$0" "$@"
fi
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ACTION="${1:-dry-run}"
cd "$IMIS_ROOT"

FILES=( scripts/import-grade6-endterm-joel.js scripts/data/grade6-endterm-marks.json src/services/joelOminoLearningAreaGroups.js src/services/institutionMeritReportService.js )
if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "ERROR: $CONTAINER not running."; exit 1
fi
docker exec "$CONTAINER" mkdir -p /app/scripts/data 2>/dev/null || true
for f in "${FILES[@]}"; do
  [[ -f "$f" ]] || { echo "ERROR: missing $f"; exit 1; }
  docker cp "$f" "$CONTAINER:/app/$f"
done
docker exec -u root "$CONTAINER" chown -R imis:imis /app/scripts /app/src/services 2>/dev/null || true
echo "Sync OK."

run() { docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" -e IMIS_SYSTEM_USER_ID="${IMIS_SYSTEM_USER_ID:-1}" "$CONTAINER" node scripts/import-grade6-endterm-joel.js "$@"; }

case "$ACTION" in
  dry-run) run --dry-run ;;
  apply)
    run
    echo "[IMIS] Restarting app so LA alias module loads…"
    docker restart "$CONTAINER" >/dev/null || true
    echo "[IMIS] imis_app restarted."
    ;;
  *) echo "Usage: $0 {dry-run|apply}"; exit 1 ;;
esac
