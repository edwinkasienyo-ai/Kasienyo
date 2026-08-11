#!/usr/bin/env bash
# Read-only: parse binlog for users table changes Jul 25-27
set -euo pipefail

BINLOG_DIR="/var/lib/docker/volumes/imis_imis_db_data/_data"
OUT="/tmp/binlog-users-parse.txt"
: > "$OUT"

echo "=== binlog settings ===" >> "$OUT"
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -N -e \
  "SHOW VARIABLES LIKE 'binlog_format'; SHOW VARIABLES LIKE 'log_bin';" >> "$OUT" 2>&1

echo "" >> "$OUT"
echo "=== users updated Jul 25-27 (all) ===" >> "$OUT"
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, institution_id, username, role, updated_at FROM users WHERE updated_at >= '2026-07-25 00:00:00' ORDER BY updated_at DESC;" >> "$OUT" 2>&1

echo "" >> "$OUT"
echo "=== user id=47 (ssd) and id=1 (29645654) details ===" >> "$OUT"
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e \
  "SELECT id, institution_id, username, role, LEFT(password_hash,30) ph, password_last_changed_at, updated_at FROM users WHERE id IN (1,47);" >> "$OUT" 2>&1

for f in "$BINLOG_DIR"/binlog.000033 "$BINLOG_DIR"/binlog.000034; do
  [ -f "$f" ] || continue
  echo "" >> "$OUT"
  echo "=== DECODED ROW EVENTS: $(basename "$f") Jul 26 08:55-09:20 ===" >> "$OUT"
  mysqlbinlog --base64-output=DECODE-ROWS -v \
    --start-datetime="2026-07-26 08:55:00" \
    --stop-datetime="2026-07-26 09:20:00" \
    "$f" 2>/dev/null >> "$OUT" || true
done

echo "" >> "$OUT"
echo "=== FILTER users table from decoded output ===" >> "$OUT"
grep -n -E "Table_map:.*\`users\`|Table_map:.* users|### UPDATE \`iims_school_system\`\.\`users\`|###   @|WHERE|SET" "$OUT" | head -200 >> "$OUT" 2>/dev/null || true

echo "" >> "$OUT"
echo "=== imis_app logs Jul 26 around 09:05 (account refreshed / wanyama) ===" >> "$OUT"
docker logs imis_app --since "2026-07-26T08:50:00" --until "2026-07-26T09:30:00" 2>&1 | grep -iE "account refreshed|account created|wanyama|Legacy|Administrator|ssd_|29645654|fix-wanyama" | head -50 >> "$OUT" || true

echo "" >> "$OUT"
echo "=== imis_app logs Jul 27 (ssd refresh) ===" >> "$OUT"
docker logs imis_app --since "2026-07-26T15:00:00" --until "2026-07-27T16:00:00" 2>&1 | grep -iE "account refreshed|account created|SUPER_SYSTEM" | head -30 >> "$OUT" || true

cat "$OUT"
