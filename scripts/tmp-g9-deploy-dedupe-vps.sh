#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "=== Deploy v277 ==="
for f in public/js/imis-exam-workflow-pipeline.js public/js/imis-marks-entry-wizard.js public/dashboard.html \
  scripts/dedupe-g9-batch56-complete.js scripts/merge-g9-name-variants-batch56.js \
  scripts/vps-g9-process-moderation-batch56.js scripts/query-g9-stream-counts.js; do
  docker cp "/var/www/imis/$f" "imis_app:/app/$f"
done
bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null | tail -2
echo "=== Dedupe G9 ==="
docker exec imis_app node /app/scripts/merge-g9-name-variants-batch56.js 2>&1 | tail -15
docker exec imis_app node /app/scripts/dedupe-g9-batch56-complete.js 2>&1 | tail -25
echo "=== Moderation rebuild ==="
docker exec imis_app node /app/scripts/vps-g9-process-moderation-batch56.js 2>&1 | tail -8
echo "=== Final counts ==="
docker exec imis_app node /app/scripts/query-g9-stream-counts.js 2>&1 | tail -22
