#!/usr/bin/env bash
# Import all Grade 9 handwritten marks into batch 26-27-02-ET-SEL-001 (#56)
set -euo pipefail
CONTAINER="${IMIS_CONTAINER:-imis_app}"
echo "=== G9 handwritten import -> batch 26-27-02-ET-SEL-001 ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$CONTAINER" \
  node scripts/import-joel-handwritten-marks-batch83.js --grade=Grade\ 9 --skip-moderation --no-create 2>&1 | tee /tmp/g9-import.log
echo "=== Post-import audit ==="
docker exec -w /app "$CONTAINER" node scripts/tmp-g9-batch56-full.js 2>&1 | tail -30
