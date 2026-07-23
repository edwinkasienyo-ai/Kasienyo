#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
node scripts/test-v224-csp-pdf-static.js
pm2 reload imis --update-env
sleep 2
curl -sf http://127.0.0.1:3000/health | head -c 200 || true
echo ""
grep -q "unsafe-inline" src/app.js
grep -q "224-csp-pdf-fix" public/dashboard.html
echo "v224 deploy OK"
