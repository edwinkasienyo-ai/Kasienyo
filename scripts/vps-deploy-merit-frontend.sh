#!/usr/bin/env bash
# Deploy the merit-list FRONTEND (client JS + dashboard.html) into imis_app.
# This is what actually renders the SSTRE column in the browser.
if grep -q $'\r' "$0" 2>/dev/null; then
  sed -i 's/\r$//' "$0"
  exec bash "$0" "$@"
fi
set -euo pipefail

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
cd "$IMIS_ROOT"

FILES=(
  public/js/imis-merit-list-report.js
  public/js/imis-exam-workflow-pipeline.js
  public/dashboard.html
  src/services/joelOminoLearningAreaGroups.js
  src/services/institutionMeritReportService.js
  src/services/examWorkflowPipelineService.js
)

if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "ERROR: $CONTAINER container is not running."
  exit 1
fi

for f in "${FILES[@]}"; do
  if [[ ! -f "$f" ]]; then echo "ERROR: missing on VPS host: $f"; exit 1; fi
  docker cp "$f" "$CONTAINER:/app/$f"
  echo "Copied $f"
done
docker exec -u root "$CONTAINER" chown -R imis:imis /app/public /app/src/services 2>/dev/null || true

echo "[IMIS] Verifying SSTRE exclusion is present in deployed JS:"
docker exec "$CONTAINER" grep -n "g.label !== \"SSTRE\"" /app/public/js/imis-merit-list-report.js || echo "  (WARNING: frontend exclusion line not found!)"
docker exec "$CONTAINER" grep -n "rev665-detailed-analytics" /app/public/js/imis-merit-list-report.js || echo "  (WARNING: REV marker not found!)"
echo "[IMIS] Verifying per-grade analysis + grade/stream filter are present:"
docker exec "$CONTAINER" grep -n "renderPerGradeSections" /app/public/js/imis-merit-list-report.js || echo "  (WARNING: per-grade layout not found!)"
docker exec "$CONTAINER" grep -n "filterByGradeStream" /app/public/js/imis-merit-list-report.js || echo "  (WARNING: grade/stream filter not found!)"
docker exec "$CONTAINER" grep -n "filterByGradeStream" /app/public/js/imis-exam-workflow-pipeline.js || echo "  (WARNING: pipeline filter wiring not found!)"
echo "[IMIS] Verifying SSTRE exclusion is present in deployed server module:"
docker exec "$CONTAINER" grep -n "g.key !== \"sstre\"" /app/src/services/joelOminoLearningAreaGroups.js || echo "  (WARNING: server exclusion line not found!)"

echo "[IMIS] Restarting app so server code loads..."
docker restart "$CONTAINER" >/dev/null && echo "[IMIS] $CONTAINER restarted."

echo "[IMIS] Done. In the browser do a HARD refresh (Ctrl+Shift+R) or clear cache."
echo "[IMIS] The script tags now use ?v=664 so browsers fetch the new files."
