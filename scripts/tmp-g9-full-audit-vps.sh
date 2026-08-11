#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "=== G9 batch56 full audit + fix ==="
docker exec imis_app node /app/scripts/audit-g9-batch56-complete.js 2>&1 | tail -40
echo "--- photo verify --fix ---"
docker exec imis_app node /app/scripts/verify-g9-photo-marks-vs-db.js --fix 2>&1 | tail -25
echo "--- handwritten import (photos authoritative) ---"
docker exec imis_app node /app/scripts/import-joel-handwritten-marks-batch83.js --skip-audit --skip-moderation 2>&1 | tail -20
echo "--- audit after fix ---"
docker exec imis_app node /app/scripts/audit-g9-batch56-complete.js --fix 2>&1 | tail -30
echo "--- moderation + merit ---"
docker exec imis_app node /app/scripts/vps-g9-process-moderation-batch56.js 2>&1 | tail -15
echo "--- final counts ---"
docker exec imis_app node /app/scripts/query-g9-stream-counts.js 2>&1 | tail -20
