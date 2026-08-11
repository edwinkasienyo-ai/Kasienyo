#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system -e"

echo "=== Active batches ==="
$MYSQL "
SELECT id, batch_number, status, exam_session, term, updated_at
FROM exam_batch_numbers WHERE institution_id=3 AND status='active'
ORDER BY id DESC;
"

echo ""
echo "=== Marks by batch (all with marks) ==="
$MYSQL "
SELECT b.id, b.batch_number, COUNT(DISTINCT m.learner_id) AS learners, COUNT(*) AS mark_rows
FROM exam_marks_records m
JOIN exam_batch_numbers b ON b.id=m.batch_id
WHERE m.institution_id=3
GROUP BY b.id, b.batch_number
ORDER BY b.id DESC;
"

echo ""
echo "=== ET-SEL all batch ids for same batch_number ==="
$MYSQL "
SELECT id, batch_number, status, COUNT(m.id) AS marks
FROM exam_batch_numbers b
LEFT JOIN exam_marks_records m ON m.batch_id=b.id AND m.institution_id=3
WHERE b.institution_id=3 AND b.batch_number LIKE '%ET-SEL%'
GROUP BY b.id, b.batch_number, b.status
ORDER BY b.id;
"

echo ""
echo "=== Batch 83 marks by grade ==="
$MYSQL "
SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) AS g,
       COUNT(DISTINCT m.learner_id) learners, COUNT(*) rows
FROM exam_marks_records m
JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=83
GROUP BY COALESCE(NULLIF(TRIM(l.form_name),''), l.grade)
ORDER BY g DESC;
"

echo ""
echo "=== Batch 56 marks by grade ==="
$MYSQL "
SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) AS g,
       COUNT(DISTINCT m.learner_id) learners, COUNT(*) rows
FROM exam_marks_records m
JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56
GROUP BY COALESCE(NULLIF(TRIM(l.form_name),''), l.grade)
ORDER BY g DESC;
"

echo ""
echo "=== Daniel Philips PP1/PP2 marks (all batches) ==="
$MYSQL "
SELECT b.batch_number, m.learning_area, m.marks, m.updated_at
FROM exam_marks_records m
JOIN learners l ON l.id=m.learner_id
JOIN exam_batch_numbers b ON b.id=m.batch_id
WHERE m.institution_id=3 AND l.full_name LIKE '%Daniel%Philip%'
  AND (m.learning_area LIKE '%Grammar%' OR m.learning_area LIKE '%Composition%'
    OR m.learning_area LIKE '%Lugha%' OR m.learning_area LIKE '%Insha%'
    OR m.learning_area LIKE '%Paper 1%' OR m.learning_area LIKE '%Paper 2%'
    OR m.learning_area LIKE '%Literature%' OR m.learning_area LIKE '%Integrated%')
ORDER BY b.id DESC, m.learning_area;
"
