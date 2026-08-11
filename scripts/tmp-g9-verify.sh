#!/bin/sh
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT 'G9 marks on batch 56' lbl, COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9';
SELECT 'Active G9 register' lbl, COUNT(*) c FROM learners WHERE institution_id=3 AND grade='Grade 9' AND status='Active';
SELECT 'PDF-sourced G9' lbl, COUNT(DISTINCT m.learner_id) c
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9'
  AND JSON_UNQUOTE(JSON_EXTRACT(m.metadata_json,'$.source'))='import-g9-whole-school-pdf';
SELECT 'Photo-sourced G9 maths' lbl, l.full_name, m.marks
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9' AND m.learning_area='Mathematics'
  AND JSON_UNQUOTE(JSON_EXTRACT(m.metadata_json,'$.source')) LIKE '%handwritten%'
  AND l.full_name IN ('EUPHEMIA ACHIENG','AGOROT ATEM','RUTHERFORD IMANI')
ORDER BY l.full_name;
SELECT 'Sample CRE Yellow' lbl, l.full_name, m.marks
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND l.stream='Yellow' AND l.grade='Grade 9'
  AND m.learning_area LIKE '%Religious%'
  AND l.full_name IN ('JOHANES OTIENO','HOPE GLORIA')
ORDER BY l.full_name;
"
