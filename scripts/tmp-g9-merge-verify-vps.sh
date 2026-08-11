#!/bin/sh
set -eu
APP=imis_app
echo "=== Deploy scripts ==="
docker cp /tmp/merge-g9-name-variants-batch56.js "$APP:/app/scripts/"
docker cp /tmp/verify-g9-photo-marks-vs-db.js "$APP:/app/scripts/"
docker cp /tmp/import-g9-from-whole-school-pdf.js "$APP:/app/scripts/"
docker cp /tmp/joel-handwritten-marks-batch83-wave9-images.json "$APP:/app/scripts/data/" 2>/dev/null || true

echo "=== Merge name variants (hard delete dupes) ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/merge-g9-name-variants-batch56.js --hard-delete 2>&1 | tail -20

echo "=== Merge JOC/G9 auto-created dupes ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/merge-g9-duplicate-learners-batch56.js 2>&1 | tail -15

echo "=== Verify photo marks vs DB ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/verify-g9-photo-marks-vs-db.js 2>&1 | tail -30

echo "=== Fix mismatches ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/verify-g9-photo-marks-vs-db.js --fix 2>&1 | tail -15

echo "=== Rebuild moderation ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/vps-g9-process-moderation-batch56.js 2>&1 | tail -5

sh /tmp/tmp-g9-status.sh
