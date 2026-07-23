#!/usr/bin/env bash
# Survey + restore grades 1-9 from academic_marks when batch only has Grade 6 in emr/moderation.
set -euo pipefail
if grep -q $'\r' "$0" 2>/dev/null; then sed -i 's/\r$//' "$0"; exec bash "$0" "$@"; fi

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ACTION="${1:-apply}"
cd "$IMIS_ROOT"

for f in scripts/survey-batch-grades-joel.js scripts/restore-batch-marks-from-academic-joel.js; do
  [[ -f "$f" ]] || { echo "ERROR: missing $f"; exit 1; }
  docker cp "$f" "$CONTAINER:/app/$f"
done

run_survey() {
  docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
    "$CONTAINER" node scripts/survey-batch-grades-joel.js --batch 26-27-02-MT-ALL-001
}

run_restore() {
  local extra=("$@")
  docker exec -w /app \
    -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
    -e IMIS_SYSTEM_USER_ID="${IMIS_SYSTEM_USER_ID:-1}" \
    "$CONTAINER" node scripts/restore-batch-marks-from-academic-joel.js --batch 26-27-02-MT-ALL-001 "${extra[@]}"
}

case "$ACTION" in
  survey) run_survey ;;
  dry-run)
    run_survey
    run_restore --dry-run
    ;;
  apply)
    run_survey
    run_restore
    docker restart "$CONTAINER" >/dev/null && echo "[IMIS] $CONTAINER restarted."
    ;;
  *) echo "Usage: $0 {survey|dry-run|apply}"; exit 1 ;;
esac
