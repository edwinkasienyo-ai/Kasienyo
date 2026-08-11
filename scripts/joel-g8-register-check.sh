#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT COUNT(*) AS g8_in_register FROM learners
WHERE institution_id=3 AND (form_name LIKE '%Grade 8%' OR grade LIKE '%Grade 8%' OR grade='8');

SELECT COALESCE(l.form_name,l.grade) AS reg_grade, l.stream, COUNT(DISTINCT l.id) AS learners
FROM learners l
WHERE l.institution_id=3 AND (l.form_name LIKE '%Grade 8%' OR l.grade LIKE '%8%')
GROUP BY COALESCE(l.form_name,l.grade), l.stream
ORDER BY l.stream;

SELECT COUNT(DISTINCT nr.learner_id) AS g8_on_batch56_roll
FROM exam_nominal_roll nr
JOIN learners l ON l.id=nr.learner_id AND l.institution_id=3
WHERE nr.batch_id=56 AND (l.form_name LIKE '%8%' OR l.grade LIKE '%8%');
"
