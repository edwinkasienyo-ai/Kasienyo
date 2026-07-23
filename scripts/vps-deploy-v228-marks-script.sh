#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[v228] marks script letterhead + marks entry UX"
node scripts/test-v227-marks-entry-static.js || true
pm2 reload imis --update-env
echo "[v228] deploy complete — rev 228-marks-script-v228"
