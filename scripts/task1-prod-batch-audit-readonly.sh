#!/bin/bash
# TASK 1 Step 1a — READ-ONLY production batch audit (SELECT only via docker exec).
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/imis}"
cd "$APP_DIR"
ROOT_PASS="$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD 2>/dev/null | tr -d '\r')"
DB="${DB_NAME:-iims_school_system}"

run_sql() {
  docker exec imis_db mysql -uroot -p"$ROOT_PASS" -N -B "$DB" -e "$1"
}

echo "=== PRODUCTION READ-ONLY BATCH AUDIT $(date -Iseconds) ==="
echo "Production database was not modified — only read via SELECT."

for INST in 3 4; do
  NAME="$(run_sql "SELECT institution_name FROM institutions WHERE id=$INST LIMIT 1")"
  echo ""
  echo "--- Institution $INST: $NAME ---"
  run_sql "
SELECT CONCAT(
  b.id,'\t',IFNULL(b.batch_number,''),'\t',IFNULL(b.grade,''),'\t',IFNULL(b.exam_session,''),'\t',
  IFNULL(b.academic_year,''),'\t',IFNULL(b.term,''),'\t',IFNULL(b.status,''),'\t',
  (SELECT COUNT(*) FROM exam_marks_records m WHERE m.batch_id=b.id AND m.institution_id=b.institution_id),'\t',
  (SELECT COUNT(*) FROM exam_candidate_registrations r WHERE r.batch_id=b.id AND r.institution_id=b.institution_id),'\t',
  (SELECT COUNT(DISTINCT m.learner_id) FROM exam_marks_records m WHERE m.batch_id=b.id AND m.institution_id=b.institution_id)
)
FROM exam_batch_numbers b
WHERE b.institution_id=$INST
ORDER BY b.batch_number, b.id;
" | awk -F'\t' 'BEGIN{print "id\tbatch_number\tgrade\tsession\tyear\tterm\tstatus\tmarks\tregs\tlearners_marks"} {print}'
done

echo ""
echo "--- Production row counts (read-only) ---"
for T in users learners exam_marks_records institutions exam_batch_numbers; do
  C="$(run_sql "SELECT COUNT(*) FROM \`$T\`")"
  echo "$T=$C"
done
