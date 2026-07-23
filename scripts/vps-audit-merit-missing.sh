#!/usr/bin/env bash
# Run the merit missing-marks audit (read-only) inside the imis_app container.
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
GRADES="${1:-1,2,3,4,5,6,7,8,9}"
cd "$IMIS_ROOT"

sed -i 's/\r$//' "$0" scripts/vps-audit-merit-missing.sh 2>/dev/null || true

FILES=( scripts/audit-merit-missing-marks-joel.js src/services/joelOminoLearningAreaGroups.js src/services/institutionMeritReportService.js )
if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "ERROR: $CONTAINER not running."; exit 1
fi
for f in "${FILES[@]}"; do
  [[ -f "$f" ]] || { echo "ERROR: missing $f"; exit 1; }
  docker cp "$f" "$CONTAINER:/app/$f"
done
docker exec -u root "$CONTAINER" chown -R imis:imis /app/scripts /app/src/services 2>/dev/null || true
echo "Sync OK."

docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
  "$CONTAINER" node scripts/audit-merit-missing-marks-joel.js --batch 26-27-02-MT-ALL-001 --grades "$GRADES"
