#!/bin/sh
# v269 deploy + stop duplicate host PM2 + Joel marks count
set -eu
IMIS=/var/www/imis
docker cp /tmp/dashboard.html imis_app:/app/public/dashboard.html
docker cp /tmp/imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp /tmp/imis-marks-entry-wizard.js imis_app:/app/public/js/imis-marks-entry-wizard.js
docker cp /tmp/imis-exam-ocr-upload.css imis_app:/app/public/css/imis-exam-ocr-upload.css
cp /tmp/dashboard.html "$IMIS/public/dashboard.html"
cp /tmp/imis-exam-workflow-pipeline.js "$IMIS/public/js/imis-exam-workflow-pipeline.js"
cp /tmp/imis-marks-entry-wizard.js "$IMIS/public/js/imis-marks-entry-wizard.js"
cp /tmp/imis-exam-ocr-upload.css "$IMIS/public/css/imis-exam-ocr-upload.css"
systemctl stop pm2-root 2>/dev/null || pm2 stop all 2>/dev/null || true
pm2 kill 2>/dev/null || true
docker restart imis_app
sleep 14
echo "=== REV ==="
docker exec imis_app grep -o '269-wizard-perf-fix' /app/public/dashboard.html | head -1
echo "=== MARKS COUNT ==="
sh /tmp/joel-batch-marks-count.sh 2>/dev/null || true
echo "=== PM2 HOST ==="
pm2 list 2>/dev/null | head -3 || echo host_pm2_stopped
echo "=== DOCKER ==="
docker ps --filter name=imis --format '{{.Names}} {{.Status}}'
