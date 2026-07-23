#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
node scripts/test-v226-dashboard-fast-static.js
pm2 reload imis --update-env
sleep 2
curl -sf http://127.0.0.1:3000/health | head -c 200 || true
echo ""
grep -q "226-dashboard-fast" public/dashboard.html
echo "v226 deploy OK"
