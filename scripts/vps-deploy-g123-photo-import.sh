#!/bin/bash
set -euo pipefail
APP=imis_app
IMIS_ROOT="${IMIS_ROOT:-/var/www/imis}"
cd "$IMIS_ROOT"

echo "=== G1-3 photo marks import (ET batch 83) ==="

docker cp scripts/build-g123-photo-marks.js "$APP:/app/scripts/"
docker cp scripts/import-g123-photo-marks-batch83.js "$APP:/app/scripts/"
docker cp scripts/data/g123-photo-marks-et2026.json "$APP:/app/scripts/data/"

echo "--- Dry-run ---"
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/import-g123-photo-marks-batch83.js --dry-run 2>&1 | tail -40

echo "--- Apply ---"
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/import-g123-photo-marks-batch83.js 2>&1 | tail -50

docker cp "$APP:/app/reports/g123-photo-import-report.json" reports/g123-photo-import-report.json 2>/dev/null || true
echo "=== Done G123 photo import ==="
