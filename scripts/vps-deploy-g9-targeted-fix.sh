#!/bin/bash
set -euo pipefail
APP=imis_app
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"

echo "=== G9 targeted fix v293 (marks + PDF authority + docker sync) ==="

# Patch PDF authority on host (writes public/data + scripts/data)
node scripts/patch-g9-zonal-pdf-authority-targeted.js

docker cp scripts/fix-g9-targeted-learners-batch56.js "$APP:/app/scripts/"
docker cp scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv "$APP:/app/scripts/data/" 2>/dev/null || true
docker cp scripts/data/g9-zonal-pdf-authority.json "$APP:/app/scripts/data/" 2>/dev/null || true
docker cp public/data/g9-zonal-pdf-authority.json "$APP:/app/public/data/" 2>/dev/null || true

docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/fix-g9-targeted-learners-batch56.js --apply --rebuild-moderation 2>&1 | tail -50

echo "=== Sync host public → docker ==="
bash scripts/sync-public-into-docker-on-vps.sh

echo "=== Verify v293 in container ==="
docker exec "$APP" grep -o 'rev728[^"]*' /app/public/js/imis-merit-list-report.js | head -1 || echo "WARN: REV missing"
docker exec "$APP" grep -o '293-joel-zonal-marks' /app/public/dashboard.html | head -1 || echo "WARN: dashboard cache missing"
docker exec "$APP" test -f /app/public/data/g9-zonal-pdf-authority.json && echo "OK: g9-zonal-pdf-authority.json in container"

echo "=== Done v293 ==="
