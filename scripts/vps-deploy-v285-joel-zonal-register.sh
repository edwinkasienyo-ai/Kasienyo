#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v285] Joel zonal register reconcile + fast panel"
docker cp public/js/imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp public/js/imis-merit-list-report.js imis_app:/app/public/js/imis-merit-list-report.js
docker cp public/js/imis-institution-letterhead.js imis_app:/app/public/js/imis-institution-letterhead.js
docker cp public/dashboard.html imis_app:/app/public/dashboard.html
docker cp public/data/g9-master-register-authority.json imis_app:/app/public/data/g9-master-register-authority.json
docker cp scripts/data/g9-master-register-authority.json imis_app:/app/scripts/data/g9-master-register-authority.json
docker cp scripts/reconcile-g9-master-register-batch56.js imis_app:/app/scripts/reconcile-g9-master-register-batch56.js
docker cp scripts/audit-g9-zonal-pp-gaps-batch56.js imis_app:/app/scripts/audit-g9-zonal-pp-gaps-batch56.js
docker cp scripts/fix-g9-composite-from-photo-batch56.js imis_app:/app/scripts/fix-g9-composite-from-photo-batch56.js
docker cp scripts/build-g9-master-register-json.js imis_app:/app/scripts/build-g9-master-register-json.js
docker exec imis_app pm2 reload imis --update-env 2>/dev/null || docker restart imis_app
echo "[v285] contacts check:"
docker exec imis_app grep -o '0748-747-167' /app/public/js/imis-merit-list-report.js | head -1 || true
echo "[v285] register reconcile dry-run:"
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 imis_app node scripts/reconcile-g9-master-register-batch56.js --dry-run 2>&1 | tail -40
