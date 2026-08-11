#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "[import-g9-wave9-10] Joel G9 Mathematics + Violet Creative Arts"
for f in scripts/import-joel-handwritten-marks-batch83.js scripts/audit-g9-stream-la-matrix.js \
  scripts/data/joel-handwritten-marks-batch83-wave9.json \
  scripts/data/joel-handwritten-marks-batch83-wave10.json; do
  docker cp "/var/www/imis/$f" "imis_app:/app/$f"
done
echo "--- DRY RUN wave 9 (Math Orange/Yellow/Blue) ---"
docker exec imis_app node /app/scripts/import-joel-handwritten-marks-batch83.js --dry-run --wave=9
echo "--- DRY RUN wave 10 (Creative Arts Violet) ---"
docker exec imis_app node /app/scripts/import-joel-handwritten-marks-batch83.js --dry-run --wave=10
echo "--- APPLY wave 9 ---"
docker exec imis_app node /app/scripts/import-joel-handwritten-marks-batch83.js --wave=9 --skip-moderation --no-create
echo "--- APPLY wave 10 ---"
docker exec imis_app node /app/scripts/import-joel-handwritten-marks-batch83.js --wave=10 --skip-moderation --no-create
echo "--- COVERAGE AUDIT ---"
docker exec imis_app node /app/scripts/audit-g9-stream-la-matrix.js
echo "[import-g9-wave9-10] complete"
