#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system"

echo "=== STEP0: listBatches query timing ==="
docker exec -w /app imis_app node scripts/test-list-batches-timing.js 2>&1 || echo "timing script missing"

echo "=== G9 marks batch 56 ==="
$MYSQL -e "
SELECT COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows,
  MIN(m.created_at) first_at, MAX(m.updated_at) last_at
FROM exam_marks_records m
JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56
  AND (l.form_name LIKE '%9%' OR l.grade LIKE '%Grade 9%' OR l.grade='9');
"

echo "=== G9 by source metadata ==="
$MYSQL -e "
SELECT COALESCE(JSON_UNQUOTE(JSON_EXTRACT(m.metadata_json,'$.source')),'manual/entry') src,
  COUNT(*) mark_rows, MIN(m.created_at) first_at
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND (l.form_name LIKE '%9%' OR l.grade LIKE '%9%')
GROUP BY src ORDER BY mark_rows DESC;
"

echo "=== Moderation batch 56 ==="
$MYSQL -e "SELECT id, grade, status, JSON_LENGTH(marks_json,'$.entries') entries FROM exam_moderation_batches WHERE institution_id=3 AND batch_id=56;"

echo "=== Recent app errors ==="
docker logs imis_app --since 30m 2>&1 | grep -iE '1038|listBatches|batch|error|OOM|memory' | tail -20 || true
