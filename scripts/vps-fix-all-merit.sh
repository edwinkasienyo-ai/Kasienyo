#!/usr/bin/env bash
# Full merit fix: sync entry+moderation marks, fix gaps, re-import G6, rebuild merit.
# On VPS after scp from Windows, CRLF is stripped automatically before any bash runs.
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ACTION="${1:-apply}"
cd "$IMIS_ROOT"

# Strip Windows CRLF from all merit scripts BEFORE bash parses them (self-heal in $0 alone is too late).
for f in scripts/vps-fix-all-merit.sh scripts/vps-fix-merit-missing.sh scripts/vps-audit-merit-missing.sh \
         scripts/vps-import-grade6-endterm.sh scripts/vps-refresh-joel-merit.sh; do
  [[ -f "$f" ]] && sed -i 's/\r$//' "$f" 2>/dev/null || true
done

SYNC_FILES=(
  scripts/fix-merit-missing-marks-joel.js
  scripts/audit-merit-missing-marks-joel.js
  scripts/import-grade6-endterm-joel.js
  scripts/data/grade6-endterm-marks.json
  scripts/refresh-joel-merit-cache.js
  src/services/joelOminoLearningAreaGroups.js
  src/services/institutionMeritReportService.js
  src/services/examWorkflowPipelineService.js
)

PUBLIC_FILES=(
  public/js/imis-exam-workflow-pipeline.js
  public/js/imis-merit-list-report.js
  public/dashboard.html
)

if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "ERROR: $CONTAINER not running."; exit 1
fi

docker exec "$CONTAINER" mkdir -p /app/scripts/data 2>/dev/null || true
for f in "${SYNC_FILES[@]}"; do
  [[ -f "$f" ]] || { echo "ERROR: missing $f"; exit 1; }
  docker cp "$f" "$CONTAINER:/app/$f"
done
docker exec -u root "$CONTAINER" chown -R imis:imis /app/scripts /app/src/services 2>/dev/null || true
for f in "${PUBLIC_FILES[@]}"; do
  [[ -f "$f" ]] || { echo "WARN: missing public file $f"; continue; }
  docker cp "$f" "$CONTAINER:/app/$f"
done
docker exec -u root "$CONTAINER" chown -R imis:imis /app/public 2>/dev/null || true
echo "[IMIS] Sync OK (${#SYNC_FILES[@]} backend + ${#PUBLIC_FILES[@]} public files)."

run_audit() {
  docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
    "$CONTAINER" node scripts/audit-merit-missing-marks-joel.js --batch 26-27-02-MT-ALL-001 "$@"
}

run_fix() {
  local extra=("$@")
  docker exec -w /app \
    -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
    -e IMIS_SYSTEM_USER_ID="${IMIS_SYSTEM_USER_ID:-1}" \
    "$CONTAINER" node scripts/fix-merit-missing-marks-joel.js --batch 26-27-02-MT-ALL-001 "${extra[@]}"
}

case "$ACTION" in
  audit)
    run_audit
    ;;
  dry-run)
    echo "[IMIS] === BEFORE: gaps per grade/stream/learner ==="
    run_audit
    echo "[IMIS] === PLANNED FIXES ==="
    run_fix --dry-run --grades 1,2,3,4,5,6,7,8,9
    ;;
  apply)
    echo "[IMIS] Step 1/5 — Audit gaps (before)…"
    run_audit || true
    echo "[IMIS] Step 2/5 — Apply fixes (sync mod→entry, remove X/Y blocks, split totals)…"
    run_fix --grades 1,2,3,4,5,6,7,8,9
    echo "[IMIS] Step 3/5 — Verify gaps (after)…"
    run_audit || true
    if [[ -f scripts/data/grade6-endterm-marks.json ]]; then
      echo "[IMIS] Step 4/5 — Re-apply Grade 6 import…"
      bash scripts/vps-import-grade6-endterm.sh apply
    fi
    echo "[IMIS] Step 5/5 — Refresh merit cache + restart…"
    bash scripts/vps-refresh-joel-merit.sh apply
    echo "[IMIS] DONE. Hard-refresh browser (Ctrl+Shift+R)."
    ;;
  *)
    echo "Usage: $0 {audit|dry-run|apply}"
    exit 1
    ;;
esac
