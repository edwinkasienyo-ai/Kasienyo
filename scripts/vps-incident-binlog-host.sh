#!/bin/bash
set +e
echo "=== BINLOG DELETE SEARCH (host mysqlbinlog, Jul 20+) ==="
for ff in 032 033 034; do
  f="/var/lib/mysql/binlog.0000${ff}"
  docker cp "imis_db:${f}" "/tmp/binlog${ff}" 2>/dev/null
  echo "--- binlog.0000${ff} ($(stat -c%s /tmp/binlog${ff} 2>/dev/null) bytes) ---"
  mysqlbinlog --start-datetime="2026-07-20 00:00:00" "/tmp/binlog${ff}" 2>/dev/null | \
    grep -B3 -A15 -iE "DELETE FROM \`(users|exam_marks_records|academic_marks|learners|institutions)\`|TRUNCATE" | head -80
done

echo ""
echo "=== BINLOG: any exam_marks_records for institution 4 ==="
for ff in 032 033 034; do
  mysqlbinlog --start-datetime="2026-07-20 00:00:00" "/tmp/binlog${ff}" 2>/dev/null | \
    grep -B2 -A8 "exam_marks_records" | grep -iE "institution_id|043|Wanyama|,4," | head -20
done

echo ""
echo "=== BACKUP Jul 19: institution count ==="
grep -c "INSERT INTO \`institutions\`" /var/backups/imis/iims_school_system_20260719_105111.sql 2>/dev/null
grep "INSERT INTO \`institutions\`" /var/backups/imis/iims_school_system_20260719_105111.sql 2>/dev/null | head -5
