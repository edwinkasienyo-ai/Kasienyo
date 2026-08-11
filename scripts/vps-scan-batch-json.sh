#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system -N"

echo "=== Scan batch_json length per row ==="
for id in $($MYSQL -e "SELECT id FROM exam_batch_numbers WHERE institution_id=3 ORDER BY id;" 2>/dev/null); do
  len=$($MYSQL -e "SELECT LENGTH(batch_json) FROM exam_batch_numbers WHERE id=$id;" 2>&1 | tail -1)
  bn=$($MYSQL -e "SELECT batch_number FROM exam_batch_numbers WHERE id=$id;" 2>/dev/null)
  echo "id=$id $bn json_len=$len"
done
