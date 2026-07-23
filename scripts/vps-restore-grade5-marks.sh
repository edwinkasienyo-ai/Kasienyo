#!/usr/bin/env bash
# Restore Grade 5 marks missing from academic_marks (from moderation snapshot), inside imis_app.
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

FILES=( scripts/restore-grade5-missing-marks-joel.js )
if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "ERROR: $CONTAINER not running."; exit 1
fi
for f in "${FILES[@]}"; do
  [[ -f "$f" ]] || { echo "ERROR: missing $f"; exit 1; }
  docker cp "$f" "$CONTAINER:/app/$f"
done
docker exec -u root "$CONTAINER" chown -R imis:imis /app/scripts 2>/dev/null || true
echo "Sync OK."

run() { docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" -e IMIS_SCRIPT_USER_ID="${IMIS_SCRIPT_USER_ID:-1}" "$CONTAINER" node scripts/restore-grade5-missing-marks-joel.js "$@"; }

case "$ACTION" in
  dry-run) run --batch "$BATCH" --dry-run ;;
  apply)   run --batch "$BATCH" ;;
  *) echo "Usage: $0 {dry-run|apply} [batch_number]"; exit 1 ;;
esac
