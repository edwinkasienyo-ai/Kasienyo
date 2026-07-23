#!/usr/bin/env bash
# Import Grade 1 English + Kiswahili marks from PDFs on VPS (inside imis_app container).
if grep -q $'\r' "$0" 2>/dev/null; then
  sed -i 's/\r$//' "$0"
  exec bash "$0" "$@"
fi
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
ACTION="${1:-import}"
cd "$IMIS_ROOT"

SYNC_FILES=(
  scripts/import-grade1-en-kis-marks.js
  scripts/grade1-en-kis-import-helpers.js
  src/services/joelOminoLearningAreaGroups.js
  src/services/examWorkflowPipelineService.js
)

sync_into_container() {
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
  docker exec -u root "$CONTAINER" mkdir -p /app/scripts/data /app/uploads 2>/dev/null || true
  docker exec -u root "$CONTAINER" chown -R imis:imis /app/scripts /app/src/services 2>/dev/null || true
  echo "Sync OK."
}

ensure_pdfs() {
  local en_host="${IMIS_ROOT}/uploads/gramma-grade1.pdf"
  local kis_host="${IMIS_ROOT}/uploads/kiswahili-grade1.pdf"
  if [[ ! -f "$en_host" ]]; then
    echo "ERROR: missing English PDF on VPS host: $en_host"
    exit 1
  fi
  if [[ ! -f "$kis_host" ]]; then
    echo "ERROR: missing Kiswahili PDF on VPS host: $kis_host"
    exit 1
  fi
}

run_node() {
  local extra=("$@")
  docker exec -w /app \
    -e GRADE1_EN_PDF="${GRADE1_EN_PDF:-/app/uploads/gramma-grade1.pdf}" \
    -e GRADE1_KIS_PDF="${GRADE1_KIS_PDF:-/app/uploads/kiswahili-grade1.pdf}" \
    -e IMIS_IMPORT_BATCH="${IMIS_IMPORT_BATCH:-26-27-02-MT-ALL-001}" \
    -e JOEL_OMINO_INSTITUTION_ID="${JOEL_OMINO_INSTITUTION_ID:-3}" \
    "$CONTAINER" node scripts/import-grade1-en-kis-marks.js "${extra[@]}"
}

sync_into_container

case "$ACTION" in
  parse-only) ensure_pdfs; run_node --parse-only ;;
  dry-run) ensure_pdfs; run_node --dry-run ;;
  import) ensure_pdfs; run_node ;;
  import-no-mod) ensure_pdfs; run_node --skip-moderation ;;
  *) echo "Usage: $0 {parse-only|dry-run|import|import-no-mod}"; exit 1 ;;
esac
