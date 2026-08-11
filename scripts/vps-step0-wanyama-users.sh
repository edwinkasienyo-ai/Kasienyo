#!/usr/bin/env bash
set -euo pipefail
echo "=== STEP 0: users 55, 56, 57 ==="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SHOW COLUMNS FROM users LIKE '%login%';"
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, username, full_name, role, institution_id, is_active, created_at, updated_at FROM users WHERE id IN (55, 56, 57);"

echo ""
echo "=== Password hash prefixes (for 3e baseline) ==="
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, username, LEFT(password_hash,30) ph FROM users WHERE id IN (47, 1, 42, 48, 49, 50, 55, 56, 57);"

echo ""
echo "=== imis_app logs around 2026-07-26 10:08 ==="
docker logs imis_app --since "2026-07-26T10:00:00" --until "2026-07-26T10:20:00" 2>&1 | head -80

echo ""
echo "=== grep restore-wanyama / fix-wanyama in deploy history ==="
grep -r "restore-wanyama\|fix-wanyama" /var/www/imis/scripts/*.sh 2>/dev/null | head -20 || true
ls -la /var/www/imis/scripts/restore-wanyama-users-and-marks.js /var/www/imis/scripts/fix-wanyama-staff-login.js 2>/dev/null || true
