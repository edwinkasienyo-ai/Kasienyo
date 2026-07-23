#!/usr/bin/env bash
# Run ON VPS after files are under /var/www/imis (host paths match repo layout).
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
BATCH="${IMIS_BATCH:-26-27-02-MT-ALL-001}"
RECONCILE_EXIT=0
FIX_EXIT=0
AUDIT_EXIT=0

cd "$IMIS_ROOT"

copy_in() {
  local rel="$1"
  if [ ! -f "$rel" ]; then
    echo "[IMIS] MISSING on host: $rel"
    return 1
  fi
  local dest="/app/$rel"
  local dest_dir
  dest_dir=$(dirname "$dest")
  docker exec "$CONTAINER" mkdir -p "$dest_dir"
  docker cp "$rel" "$CONTAINER:$dest"
  docker exec "$CONTAINER" test -f "$dest"
  echo "[IMIS] OK in container: $dest"
}

echo "[IMIS] Copy reconcile assets into Docker ($CONTAINER) ..."
docker exec "$CONTAINER" mkdir -p /app/scripts/data /app/src/services

copy_in "scripts/reconcile-csv-marks-joel.js"
copy_in "scripts/fix-merit-missing-marks-joel.js"
copy_in "scripts/cleanup-wrong-absent-x-joel.js"
copy_in "scripts/audit-grade-stream-marks-joel.js"
copy_in "scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv"
copy_in "src/services/joelOminoLearningAreaGroups.js"

echo "[IMIS] Cleanup wrongful absent-X marks (from prior run) ..."
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$CONTAINER" \
  node scripts/cleanup-wrong-absent-x-joel.js --batch "$BATCH" \
  || echo "[IMIS] CLEANUP_WARN"

echo "[IMIS] Running CSV reconcile — batch $BATCH ..."
set +e
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$CONTAINER" \
  node scripts/reconcile-csv-marks-joel.js --batch "$BATCH" \
  --csv scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv
RECONCILE_EXIT=$?
set -e
if [ "$RECONCILE_EXIT" -ne 0 ]; then
  echo "[IMIS] RECONCILE_WARN exit=$RECONCILE_EXIT (continuing pipeline)"
fi

echo "[IMIS] Merit gap repair (grades 1-5,7-9) — absent-X disabled ..."
set +e
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$CONTAINER" \
  node scripts/fix-merit-missing-marks-joel.js --batch "$BATCH" --grades 1,2,3,4,5,7,8,9
FIX_EXIT=$?
set -e
if [ "$FIX_EXIT" -ne 0 ]; then
  echo "[IMIS] MERIT_FIX_WARN exit=$FIX_EXIT"
fi

echo "[IMIS] Grade/stream audit vs CSV ..."
set +e
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$CONTAINER" \
  node scripts/audit-grade-stream-marks-joel.js --batch "$BATCH" \
  --csv scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv
AUDIT_EXIT=$?
set -e

echo "[IMIS] Batch audit ..."
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$CONTAINER" \
  node scripts/audit-exam-batch-data.js || true

echo ""
echo "[IMIS] RECONCILE_COMPLETE batch=$BATCH reconcile=$RECONCILE_EXIT fix=$FIX_EXIT audit=$AUDIT_EXIT"
echo "[IMIS] Reports:"
echo "  /app/scripts/data/reconcile-audit-${BATCH}.json"
echo "  /app/scripts/data/merit-missing-marks-fix-report.json"
echo "  /app/scripts/data/grade-stream-audit-${BATCH}.json"

if [ "$AUDIT_EXIT" -ne 0 ]; then
  echo "[IMIS] Some learners still have gaps — see grade-stream audit above."
  exit 1
fi

exit 0
