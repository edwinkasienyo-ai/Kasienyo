#!/bin/bash
set -euo pipefail
cd /var/www/imis
echo "=== V282 ensure-sel + circuit fix deploy ==="
bash scripts/sync-public-into-docker-on-vps.sh 2>/dev/null || true
for f in routes/exam-workflow-pipeline.js scripts/ensure-sel-batch-and-timetable.js scripts/audit-system-state.js scripts/fix-wanyama-staff-login.js; do
  [ -f "$f" ] && docker cp "$f" "imis_app:/app/$f" && echo "  synced $f"
done
docker exec imis_app node /app/scripts/audit-system-state.js 2>&1 || true
pm2 reload imis --update-env 2>/dev/null || docker restart imis_app
echo "=== V282 done ==="
