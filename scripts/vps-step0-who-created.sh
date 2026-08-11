#!/usr/bin/env bash
set -euo pipefail
echo "=== Who created ids 55-57 ==="
docker logs imis_app --since "2026-07-26T10:07:00" --until "2026-07-26T10:10:00" 2>&1 | grep -iE "restore-wanyama|fix-wanyama|829660|1042804|edwin trial|WANYAMA STAFF|node /app/scripts" || echo "(no matching app log lines)"

echo ""
echo "=== restore-wanyama script on VPS ==="
head -20 /var/www/imis/scripts/restore-wanyama-users-and-marks.js 2>/dev/null || echo "missing"
grep -n "829660\|1042804\|edwin trial" /var/www/imis/scripts/restore-wanyama-users-and-marks.js 2>/dev/null || true

echo ""
echo "=== bash history / cron hints ==="
grep -r "restore-wanyama\|fix-wanyama" /var/www/imis/scripts/*.sh /var/log 2>/dev/null | head -15 || true
