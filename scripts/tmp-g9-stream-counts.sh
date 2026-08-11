#!/bin/sh
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT 'Active register' lbl, stream, COUNT(*) c FROM learners
WHERE institution_id=3 AND grade='Grade 9' AND status='Active'
GROUP BY stream ORDER BY stream;
SELECT 'With marks batch56' lbl, l.stream, COUNT(DISTINCT l.id) c
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9' AND l.status='Active'
GROUP BY l.stream ORDER BY l.stream;
SELECT 'Total active' lbl, COUNT(*) c FROM learners WHERE institution_id=3 AND grade='Grade 9' AND status='Active';
SELECT 'Total with marks' lbl, COUNT(DISTINCT l.id) c FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9';
SELECT 'Duplicate names same stream' lbl, stream, full_name, COUNT(*) c FROM learners
WHERE institution_id=3 AND grade='Grade 9' AND status='Active'
GROUP BY stream, full_name HAVING c > 1 ORDER BY c DESC LIMIT 20;
"
