-- STEP 2: Soft delete columns + user/mark counts without filters
SELECT 'USERS_COLUMNS' AS section;
SHOW COLUMNS FROM users LIKE '%delete%';
SHOW COLUMNS FROM users LIKE '%status%';
SHOW COLUMNS FROM users LIKE '%archiv%';

SELECT 'MARKS_COLUMNS' AS section;
SHOW COLUMNS FROM exam_marks_records LIKE '%delete%';
SHOW COLUMNS FROM exam_marks_records LIKE '%status%';

SELECT 'INSTITUTIONS_COLUMNS' AS section;
SHOW COLUMNS FROM institutions LIKE '%delete%';
SHOW COLUMNS FROM institutions LIKE '%demo%';
SHOW COLUMNS FROM institutions LIKE '%status%';

SELECT 'WANYAMA_USERS_ALL' AS section;
SELECT u.id, u.username, u.full_name, u.role, u.status, u.institution_id, u.created_at, u.updated_at
FROM users u
WHERE u.institution_id = (SELECT id FROM institutions WHERE institution_code = '043/CS/001' LIMIT 1);

SELECT 'WANYAMA_MARKS_ALL' AS section;
SELECT COUNT(*) AS cnt FROM exam_marks_records
WHERE institution_id = (SELECT id FROM institutions WHERE institution_code = '043/CS/001' LIMIT 1);

SELECT 'DEMO_INST_USERS' AS section;
SELECT i.id, i.institution_code, i.institution_name, COUNT(u.id) AS users_all_statuses
FROM institutions i
LEFT JOIN users u ON u.institution_id = i.id
WHERE i.institution_name LIKE '%demo%' OR i.institution_code LIKE '%demo%' OR i.institution_code IN ('0001','DEFAULT')
GROUP BY i.id, i.institution_code, i.institution_name;
