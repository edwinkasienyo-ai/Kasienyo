#!/bin/bash
set -euo pipefail
APP=imis_app
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"

echo "=== G9 v295: Rutherford Imani marks only ==="

docker cp scripts/fix-g9-rutherford-imani-batch56.js "$APP:/app/scripts/"
docker cp public/data/g9-zonal-pdf-authority.json "$APP:/app/public/data/"
docker cp public/js/imis-merit-list-report.js "$APP:/app/public/js/"
docker cp public/dashboard.html "$APP:/app/public/"

docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/fix-g9-rutherford-imani-batch56.js --apply 2>&1 | tail -30

bash scripts/sync-public-into-docker-on-vps.sh

docker exec "$APP" grep -o 'rev729[^"]*' /app/public/js/imis-merit-list-report.js | head -1
docker exec "$APP" grep -o '295-joel-zonal-marks' /app/public/dashboard.html | head -1
echo "=== Done v295 ==="
