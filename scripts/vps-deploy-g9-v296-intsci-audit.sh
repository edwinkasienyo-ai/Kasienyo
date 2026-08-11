#!/bin/bash
set -euo pipefail
APP=imis_app
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"

echo "=== G9 v296: INT SCI photo audit Orange/Yellow/Violet ==="

docker cp scripts/fix-g9-intsci-photo-audit-batch56.js "$APP:/app/scripts/"
docker cp scripts/data/g9-integrated-science-session1-voy.json "$APP:/app/scripts/data/" 2>/dev/null || true
docker cp scripts/data/joel-handwritten-marks-batch83-wave11-batch1-intsci-kis.json "$APP:/app/scripts/data/" 2>/dev/null || true
docker cp public/data/g9-zonal-pdf-authority.json "$APP:/app/public/data/" 2>/dev/null || true
docker cp public/js/imis-merit-list-report.js "$APP:/app/public/js/"
docker cp public/dashboard.html "$APP:/app/public/"

echo "--- Dry-run preview ---"
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/fix-g9-intsci-photo-audit-batch56.js --dry-run 2>&1 | tail -25

echo "--- Apply ---"
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/fix-g9-intsci-photo-audit-batch56.js --apply 2>&1 | tail -30

docker cp "$APP:/app/scripts/data/g9-zonal-pdf-authority.json" public/data/g9-zonal-pdf-authority.json 2>/dev/null || true
docker cp "$APP:/app/scripts/data/g9-intsci-photo-audit-report.json" scripts/data/g9-intsci-photo-audit-report.json 2>/dev/null || true

bash scripts/sync-public-into-docker-on-vps.sh

docker exec "$APP" grep -o 'rev729[^"]*' /app/public/js/imis-merit-list-report.js | head -1
docker exec "$APP" grep -o '296-joel-zonal-marks' /app/public/dashboard.html | head -1
echo "=== Done v296 ==="
