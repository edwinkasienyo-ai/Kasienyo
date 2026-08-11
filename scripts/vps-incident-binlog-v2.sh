#!/bin/bash
# Diagnosis only - correct binlog path + backup grep
set +e
DB=imis_db

echo "=== BINLOG DELETE SEARCH (correct path: /var/lib/mysql/binlog.*) ==="
docker exec $DB sh -c '
  for f in /var/lib/mysql/binlog.0*; do
    [ -f "$f" ] || continue
    echo "--- FILE: $f ---"
    mysqlbinlog --start-datetime="2026-07-24 00:00:00" "$f" 2>/dev/null
  done
' 2>/dev/null | grep -B5 -A15 -iE "DELETE FROM \`users\`|DELETE FROM \`exam_marks_records\`|DELETE FROM \`academic_marks\`|TRUNCATE|institution_id.*=.*4|043/CS|Wanyama|purge|demo_data" | head -200

echo ""
echo "=== BACKUP: institutions in latest backup ==="
LATEST=$(ls -t /var/backups/imis/iims_school_system_*.sql 2>/dev/null | head -1)
echo "Latest: $LATEST ($(stat -c %y "$LATEST" 2>/dev/null || stat -f %Sm "$LATEST" 2>/dev/null))"
grep -c "043/CS/001" "$LATEST" 2>/dev/null || echo "043/CS/001 not in backup"
grep -c "WANYAMA" "$LATEST" 2>/dev/null || echo "WANYAMA not in backup"
grep "043/CS/001" "$LATEST" 2>/dev/null | head -3

echo ""
echo "=== BACKUP: exam_marks for institution_id=4 ==="
grep -c "institution_id.*4" "$LATEST" 2>/dev/null | head -1
grep "exam_marks_records" "$LATEST" 2>/dev/null | grep ",4," | head -5

echo ""
echo "=== DEMO DATA REGISTRY ==="
docker exec $DB mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT entity_type, COUNT(*) AS cnt FROM demo_data_registry GROUP BY entity_type;
SELECT * FROM demo_data_registry WHERE entity_id IN (SELECT id FROM users WHERE institution_id=4) LIMIT 10;
SELECT * FROM demo_data_registry WHERE entity_id IN (SELECT id FROM learners WHERE institution_id=4) LIMIT 5;" 2>/dev/null

echo ""
echo "=== ALL INSTITUTIONS EVER (confirm only 4) ==="
docker exec $DB mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT COUNT(*) AS total FROM institutions;
SELECT id, institution_code, institution_name, created_at, updated_at FROM institutions ORDER BY id;" 2>/dev/null

echo ""
echo "=== WANYAMA: candidate registrations / exam batches ==="
docker exec $DB mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -e "
SELECT COUNT(*) AS exam_candidate_registrations FROM exam_candidate_registrations WHERE institution_id=4;
SELECT COUNT(*) AS exam_batch_numbers FROM exam_batch_numbers WHERE institution_id=4;
SELECT COUNT(*) AS academic_exams FROM academic_exams WHERE institution_id=4;
SELECT COUNT(*) AS exam_merit_lists FROM exam_merit_lists WHERE institution_id=4;" 2>/dev/null
