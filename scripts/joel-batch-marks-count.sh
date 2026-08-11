#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT b.id AS batch_id, b.batch_number, b.status,
       COUNT(DISTINCT m.learner_id) AS learners,
       COUNT(*) AS mark_rows,
       GROUP_CONCAT(DISTINCT COALESCE(l.form_name, l.grade, '—') ORDER BY l.form_name SEPARATOR ', ') AS grades_seen
FROM exam_batch_numbers b
LEFT JOIN exam_marks_records m ON m.batch_id = b.id AND m.institution_id = 3
LEFT JOIN learners l ON l.id = m.learner_id AND l.institution_id = 3
WHERE b.institution_id = 3
GROUP BY b.id, b.batch_number, b.status
ORDER BY b.id DESC
LIMIT 12;
"
