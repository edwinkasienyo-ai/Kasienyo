#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
echo "=== Batch 56 ET-SEL grade breakdown ==="
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT COALESCE(l.form_name, l.grade, '?') AS grade,
       COUNT(DISTINCT m.learner_id) AS learners,
       COUNT(*) AS mark_rows
FROM exam_marks_records m
JOIN learners l ON l.id = m.learner_id AND l.institution_id = 3
WHERE m.batch_id = 56 AND m.institution_id = 3
GROUP BY grade
ORDER BY grade;
"
