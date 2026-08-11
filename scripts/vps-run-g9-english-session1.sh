#!/bin/bash
set -euo pipefail
cd /var/www/imis
for f in scripts/import-g9-composite-session.js scripts/fix-frank-violet-english-batch56.js scripts/data/g9-english-session1-voy.json scripts/data/g9-english-*-from-wave11.json; do
  [ -f "$f" ] && docker cp "$f" "imis_app:/app/$f" && echo "synced $f"
done
docker exec imis_app node /app/scripts/fix-frank-violet-english-batch56.js 2>&1
docker exec imis_app node /app/scripts/import-g9-composite-session.js --data=/app/scripts/data/g9-english-session1-voy.json --rebuild-moderation 2>&1 | tee /tmp/g9-english-session1-rerun.log
echo "=== done ==="
