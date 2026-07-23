#!/usr/bin/env bash
# Ensure nominal roll + full moderation rebuild for Mid Term ALL batch.
set -euo pipefail
if grep -q $'\r' "$0" 2>/dev/null; then sed -i 's/\r$//' "$0"; exec bash "$0" "$@"; fi

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
BATCH="${IMIS_BATCH:-26-27-02-MT-ALL-001}"
cd "$IMIS_ROOT"

for f in scripts/rebuild-batch-moderation-joel.js scripts/survey-all-joel-batches.js scripts/survey-batch-grades-joel.js; do
  [[ -f "$f" ]] || { echo "ERROR: missing $f"; exit 1; }
  docker cp "$f" "$CONTAINER:/app/$f"
done

echo "[IMIS] All batches survey…"
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
  "$CONTAINER" node scripts/survey-all-joel-batches.js

echo "[IMIS] Rebuild moderation for $BATCH…"
docker exec -w /app \
  -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
  -e IMIS_SYSTEM_USER_ID="${IMIS_SYSTEM_USER_ID:-1}" \
  "$CONTAINER" node scripts/rebuild-batch-moderation-joel.js --batch "$BATCH"

docker restart "$CONTAINER" >/dev/null && echo "[IMIS] $CONTAINER restarted."
