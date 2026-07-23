#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v243] Apply migration 030 marks_entry_suspended + reload"
node scripts/apply-migration-030.js
pm2 reload imis --update-env
curl -sS https://www.theimis.com/api/health | head -c 200
echo
echo "[v243] deploy complete — rev 243-auth-me-fix-v1"
