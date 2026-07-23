#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis

echo "=== v223 dashboard data fix deploy ==="
node scripts/test-v223-dashboard-data-static.js

pm2 reload imis --update-env || pm2 restart imis --update-env

sleep 2
curl -sf http://127.0.0.1:3000/health | head -c 200 || curl -sf http://127.0.0.1/health | head -c 200
echo ""
echo "=== verify static assets ==="
grep -q "prepareDashboardLoad" public/js/dashboard-data.js
grep -q "rev743-dashboard-saveall-v223" public/js/imis-exam-workflow-pipeline.js
grep -q "223-dashboard-data-fix" public/dashboard.html
echo "v223 deploy OK"
