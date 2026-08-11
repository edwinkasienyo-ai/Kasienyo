#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v285] Joel zonal fast panel + contacts + PP audit"
docker cp public/js/imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp public/js/imis-merit-list-report.js imis_app:/app/public/js/imis-merit-list-report.js
docker cp public/js/imis-institution-letterhead.js imis_app:/app/public/js/imis-institution-letterhead.js
docker cp public/dashboard.html imis_app:/app/public/dashboard.html
docker cp scripts/audit-g9-zonal-pp-gaps-batch56.js imis_app:/app/scripts/audit-g9-zonal-pp-gaps-batch56.js
docker cp scripts/fix-g9-composite-from-photo-batch56.js imis_app:/app/scripts/fix-g9-composite-from-photo-batch56.js
docker cp scripts/audit-joel-composite-full.js imis_app:/app/scripts/audit-joel-composite-full.js
docker exec imis_app pm2 reload imis --update-env 2>/dev/null || docker restart imis_app
echo "[v285] deploy complete — grep contacts:"
docker exec imis_app grep -o '0748-747-167' /app/public/js/imis-merit-list-report.js | head -1 || true
docker exec imis_app grep -o 'rev720' /app/public/js/imis-merit-list-report.js | head -1 || true
