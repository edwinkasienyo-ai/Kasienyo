#!/bin/bash
set -e
DB=$(grep -E '^DB_NAME=|^MYSQL_DATABASE=' /var/www/imis/.env 2>/dev/null | head -1 | cut -d= -f2-)
DB=${DB:-basic_education}
echo "DB=$DB"
mysql "$DB" < /var/www/imis/sql/migrations/022_merit_report_performance_indexes.sql
echo "--- indexes ---"
mysql "$DB" -N -e "SHOW INDEX FROM exam_marks_records WHERE Key_name LIKE 'idx_inst%';"
echo "--- batch marks ---"
mysql "$DB" -N -e "SELECT b.batch_number, COUNT(m.id) FROM exam_batch_numbers b LEFT JOIN exam_marks_records m ON m.batch_id=b.id AND m.institution_id=b.institution_id WHERE b.institution_id=3 GROUP BY b.id, b.batch_number ORDER BY b.batch_number;"
