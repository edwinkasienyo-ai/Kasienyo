-- Wanyama deep dive
SELECT 'WANYAMA_ID' AS section, id FROM institutions WHERE institution_code = '043/CS/001';

SELECT 'USER_COUNT_BY_INST' AS section, institution_id, COUNT(*) AS cnt,
       SUM(is_deleted) AS deleted_cnt,
       SUM(CASE WHEN is_deleted=0 THEN 1 ELSE 0 END) AS active_cnt
FROM users GROUP BY institution_id;

SELECT 'WANYAMA_USERS_RAW' AS section;
SELECT id, username, full_name, role, institution_id, is_deleted, deleted_at, created_at, updated_at
FROM users WHERE institution_id = 4;

SELECT 'WANYAMA_USERS_SOFT_DELETED' AS section;
SELECT id, username, full_name, is_deleted, deleted_at FROM users WHERE institution_id = 4 AND is_deleted = 1;

SELECT 'WANYAMA_LEARNERS' AS section, COUNT(*) AS cnt FROM learners WHERE institution_id = 4;
SELECT 'WANYAMA_EXAM_MARKS' AS section, COUNT(*) AS cnt FROM exam_marks_records WHERE institution_id = 4;
SELECT 'WANYAMA_ACADEMIC_MARKS' AS section, COUNT(*) AS cnt FROM academic_marks WHERE institution_id = 4;

SELECT 'WANYAMA_EXAM_BATCHES' AS section;
SELECT id, batch_number, status, created_at FROM exam_batch_numbers WHERE institution_id = 4 LIMIT 10;

SELECT 'AUDIT_LOG_DEMO_PURGE' AS section;
SELECT id, action, entity_type, created_at, metadata_json
FROM audit_logs
WHERE action LIKE '%DEMO%' OR action LIKE '%PURGE%' OR metadata_json LIKE '%purge%'
ORDER BY created_at DESC LIMIT 20;

SELECT 'AUDIT_LOG_WANYAMA' AS section;
SELECT id, action, entity_type, institution_id, created_at, metadata_json
FROM audit_logs
WHERE institution_id = 4 OR metadata_json LIKE '%043/CS%' OR metadata_json LIKE '%Wanyama%'
ORDER BY created_at DESC LIMIT 20;
