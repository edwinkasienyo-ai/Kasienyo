#!/usr/bin/env bash
# Run ON VPS: bash /var/www/imis/scripts/vps-deploy-rev683.sh
# Or from Windows after upload: ssh root@46.202.135.220 "cd /var/www/imis && tar xzf /tmp/imis-deploy-production.tgz && bash scripts/vps-deploy-rev683.sh"
grep -q $'\r' "$0" 2>/dev/null && sed -i 's/\r$//' "$0" && exec bash "$0" "$@"
set -eu

IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
CONTAINER="${IMIS_CONTAINER:-imis_app}"
BATCH="${IMIS_BATCH:-26-27-02-MT-ALL-001}"
ARCHIVE="${IMIS_DEPLOY_ARCHIVE:-/tmp/imis-deploy-production.tgz}"

cd "$IMIS_ROOT"

if [ -f "$ARCHIVE" ]; then
  echo "[IMIS] Extracting $ARCHIVE ..."
  tar xzf "$ARCHIVE"
fi

copy() {
  if [ -f "$1" ]; then
    dest="/app/$1"
    dest_dir=$(dirname "$dest")
    docker exec "$CONTAINER" mkdir -p "$dest_dir"
    if ! docker cp "$1" "$CONTAINER:$dest"; then
      echo "  RETRY $1 (ensure parent dir)"
      docker exec "$CONTAINER" mkdir -p "$dest_dir"
      docker cp "$1" "$CONTAINER:$dest"
    fi
    echo "  OK $1"
  else
    echo "  SKIP $1 (missing on host)"
  fi
}

echo "[IMIS] Copying files into Docker ($CONTAINER) ..."
docker exec "$CONTAINER" mkdir -p /app/public/js/vendor /app/scripts/data
copy routes/dashboard-api.js
copy routes/exam-workflow-pipeline.js
copy src/services/examWorkflowPipelineService.js
copy src/services/institutionMeritReportService.js
copy src/services/meritReportPdfService.js
copy src/utils/gradeLabels.js
copy public/js/dashboard-institution.js
copy public/js/dashboard-data.js
copy public/js/imis-exam-workflow-pipeline.js
copy public/js/imis-merit-list-report.js
copy public/js/imis-merit-grade-analytics.js
copy public/dashboard.html
copy public/css/dashboard-widgets.css
copy public/css/imis-amendments-rev489.css
copy src/services/meritReportHtmlRenderer.js
copy public/css/imis-exam-workflow-gold-rev340.css
copy public/css/imis-merit-list-report.css
copy public/css/imis-merit-grade-analytics.css
copy public/js/imis-offline-sync.js
if [ -f public/js/vendor/html2pdf.bundle.min.js ]; then
  docker exec "$CONTAINER" mkdir -p /app/public/js/vendor
  docker cp public/js/vendor/html2pdf.bundle.min.js "$CONTAINER:/app/public/js/vendor/html2pdf.bundle.min.js"
  echo "  OK public/js/vendor/html2pdf.bundle.min.js"
else
  echo "  SKIP public/js/vendor/html2pdf.bundle.min.js (missing on host)"
fi
copy src/app.js
copy src/config/institutionModulePolicy.js
copy scripts/flush-moderation-cache.js
copy scripts/audit-exam-batch-data.js
copy scripts/sync-active-batch-roster.js
copy scripts/restore-marks-from-moderation.js
copy scripts/verify-moderation-batch.js
copy scripts/fix-grade6-midterm-batch.js
copy scripts/rebuild-batch-moderation-joel.js
copy scripts/fix-merit-missing-marks-joel.js
copy scripts/reconcile-csv-marks-joel.js
copy src/services/joelOminoLearningAreaGroups.js
copy scripts/import-grade6-endterm-joel.js

if [ -f scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv ]; then
  docker exec "$CONTAINER" mkdir -p /app/scripts/data
  docker cp scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv "$CONTAINER:/app/scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv"
  echo "  OK scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv"
fi

if [ -f scripts/data/grade6-endterm-marks.json ]; then
  docker exec "$CONTAINER" mkdir -p /app/scripts/data
  docker cp scripts/data/grade6-endterm-marks.json "$CONTAINER:/app/scripts/data/grade6-endterm-marks.json"
  echo "  OK scripts/data/grade6-endterm-marks.json"
fi

echo "[IMIS] Restarting container ..."
docker restart "$CONTAINER"
sleep 16

echo "[IMIS] Post-deploy scripts ..."
docker exec -w /app "$CONTAINER" node scripts/flush-moderation-cache.js
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$CONTAINER" node scripts/audit-exam-batch-data.js || echo "AUDIT_WARN"
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$CONTAINER" node scripts/sync-active-batch-roster.js
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$CONTAINER" node scripts/restore-marks-from-moderation.js --batch "$BATCH" || echo "RESTORE_WARN"
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$CONTAINER" node scripts/reconcile-csv-marks-joel.js --batch "$BATCH" --csv scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv && echo "RECONCILE_OK" || echo "RECONCILE_WARN"
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$CONTAINER" node scripts/fix-merit-missing-marks-joel.js --batch "$BATCH" --grades 1,2,3,4,5,7,8,9 || echo "MERIT_FIX_WARN"
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$CONTAINER" node scripts/fix-grade6-midterm-batch.js --batch "$BATCH" || echo "FIX_BATCH_WARN"


echo ""
echo "DEPLOY_COMPLETE rev683"
echo "Browser: Ctrl+Shift+R then sessionStorage.clear(); location.reload();"
