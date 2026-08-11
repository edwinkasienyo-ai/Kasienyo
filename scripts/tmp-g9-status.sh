#!/bin/sh
docker exec imis_app ps aux | grep -E 'import-|reconcile|node scripts' | grep -v grep || true
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9';
SELECT l.full_name, m.learning_area, m.marks
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9'
  AND m.learning_area='Mathematics'
  AND l.full_name IN ('EUPHEMIA ACHIENG','AGOROT ATEM','FRANK ODHIAMBO','ALISON ADHIAMBO')
ORDER BY l.full_name;
"
