#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
node scripts/test-v227-marks-entry-static.js
pm2 reload imis --update-env
sleep 2
grep -q "227-marks-entry-fix" public/dashboard.html
echo "v227 deploy OK"
