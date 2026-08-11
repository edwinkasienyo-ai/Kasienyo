-- STEP 0: Institution inventory + baseline counts
SELECT 'BASELINE' AS section;
SELECT COUNT(*) AS institutions_total FROM institutions;
SELECT COUNT(*) AS users_total FROM users;
SELECT COUNT(*) AS exam_marks_records_total FROM exam_marks_records;
SELECT COUNT(*) AS academic_marks_total FROM academic_marks;

SELECT 'INSTITUTION_INVENTORY' AS section;
SELECT i.id, i.institution_code, i.institution_name, i.created_at,
       (SELECT COUNT(*) FROM users u WHERE u.institution_id = i.id) AS user_count,
       (SELECT COUNT(*) FROM exam_marks_records m WHERE m.institution_id = i.id) AS exam_marks_count,
       (SELECT COUNT(*) FROM academic_marks am WHERE am.institution_id = i.id) AS academic_marks_count,
       (SELECT COUNT(*) FROM learners l WHERE l.institution_id = i.id) AS learner_count
FROM institutions i
ORDER BY i.id;

SELECT 'ZERO_USER_OR_MARKS' AS section;
SELECT i.id, i.institution_code, i.institution_name,
       (SELECT COUNT(*) FROM users u WHERE u.institution_id = i.id) AS user_count,
       (SELECT COUNT(*) FROM exam_marks_records m WHERE m.institution_id = i.id) AS exam_marks_count
FROM institutions i
WHERE (SELECT COUNT(*) FROM users u WHERE u.institution_id = i.id) = 0
   OR (SELECT COUNT(*) FROM exam_marks_records m WHERE m.institution_id = i.id) = 0
ORDER BY i.id;

SELECT 'STEP1_WANYAMA' AS section;
SELECT * FROM institutions WHERE institution_code = '043/CS/001' OR institution_code LIKE '%043%';

SELECT 'STEP1_DEMO' AS section;
SELECT * FROM institutions
WHERE institution_name LIKE '%demo%' OR institution_code LIKE '%demo%'
   OR institution_code IN ('0001','DEFAULT')
ORDER BY id;
