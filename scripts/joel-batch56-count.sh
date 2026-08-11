#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
echo "=== Batch 56 marks by grade ==="
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) AS grade,
       COUNT(DISTINCT m.learner_id) AS learners, COUNT(*) AS mark_rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56
GROUP BY COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) ORDER BY grade DESC;
SELECT COUNT(DISTINCT learner_id) learners, COUNT(*) mark_rows FROM exam_marks_records WHERE institution_id=3 AND batch_id=56;
"
