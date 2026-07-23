#!/usr/bin/env bash
# Fix merit-list cells showing -/X/Y when marks exist in entry/moderation; rebuild merit list.
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ACTION="${1:-dry-run}"
GRADES="${2:-1,2,3,4,5,6,7,8,9}"
cd "$IMIS_ROOT"

sed -i 's/\r$//' "$0" scripts/vps-fix-merit-missing.sh 2>/dev/null || true

FILES=( scripts/fix-merit-missing-marks-joel.js src/services/joelOminoLearningAreaGroups.js src/services/institutionMeritReportService.js )
if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "ERROR: $CONTAINER not running."; exit 1
fi
for f in "${FILES[@]}"; do
  [[ -f "$f" ]] || { echo "ERROR: missing $f"; exit 1; }
  docker cp "$f" "$CONTAINER:/app/$f"
done
docker exec -u root "$CONTAINER" chown -R imis:imis /app/scripts /app/src/services 2>/dev/null || true
echo "Sync OK."

ARGS=( --batch 26-27-02-MT-ALL-001 --grades "$GRADES" )
[[ "$ACTION" == "dry-run" ]] && ARGS+=( --dry-run )

docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" -e IMIS_SYSTEM_USER_ID="${IMIS_SYSTEM_USER_ID:-1}" \
  "$CONTAINER" node scripts/fix-merit-missing-marks-joel.js "${ARGS[@]}"

if [[ "$ACTION" != "dry-run" ]]; then
  echo "[IMIS] Restarting app so LA alias module loads…"
  docker restart "$CONTAINER" >/dev/null || true
  echo "[IMIS] imis_app restarted."
fi
