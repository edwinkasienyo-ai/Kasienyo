#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v261] Joel G9 zonal script panel + audit"
docker cp public/js/imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp public/js/imis-merit-list-report.js imis_app:/app/public/js/imis-merit-list-report.js
docker cp public/dashboard.html imis_app:/app/public/dashboard.html
docker cp scripts/audit-joel-g9-comprehensive.js imis_app:/app/scripts/audit-joel-g9-comprehensive.js
docker exec imis_app pm2 reload imis --update-env 2>/dev/null || docker restart imis_app
echo "[v261] complete"
