#!/bin/sh
# Re-import Joel Omino ET-SEL marks (G9→G1), fix PP1/PP2 composites, deploy dashboard fix.
set -eu
APP=imis_app
ROOT=/var/www/imis
cd "$ROOT"

echo "=== 1. Deploy dashboard-api + institution JS ==="
for f in routes/dashboard-api.js public/js/dashboard-institution.js; do
  test -f "/tmp/$(basename $f)" || { echo "Missing /tmp/$(basename $f)"; exit 1; }
  docker cp "/tmp/$(basename $f)" "$APP:/app/$f"
  cp "/tmp/$(basename $f)" "$ROOT/$f"
done

echo "=== 2. Deploy import + audit scripts ==="
for f in scripts/import-joel-handwritten-marks-batch83.js scripts/audit-joel-composite-full.js scripts/import-g9-from-whole-school-pdf.js; do
  test -f "/tmp/$(basename $f)" && docker cp "/tmp/$(basename $f)" "$APP:/app/$f" && cp "/tmp/$(basename $f)" "$ROOT/$f" || true
done
for f in scripts/data/joel-handwritten-marks-batch83*.json; do
  test -f "$f" && docker cp "$f" "$APP:/app/$f" && true
done
if ls /tmp/joel-handwritten*.json 1>/dev/null 2>&1; then
  for f in /tmp/joel-handwritten*.json; do
    bn=$(basename "$f")
    docker cp "$f" "$APP:/app/scripts/data/$bn"
    cp "$f" "$ROOT/scripts/data/$bn"
  done
fi

echo "=== 3. Handwritten marks import (all waves) → ET-SEL batch ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
  node scripts/import-joel-handwritten-marks-batch83.js 2>&1 | tail -40

if test -f /tmp/whole-school-marks.pdf; then
  echo "=== 4. PDF G9 import ==="
  docker cp /tmp/whole-school-marks.pdf "$APP:/tmp/whole-school-marks.pdf"
  docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
    node scripts/import-g9-from-whole-school-pdf.js --pdf=/tmp/whole-school-marks.pdf 2>&1 | tail -20
fi

echo "=== 5. PP1/PP2 composite audit + fix (batch 56 ET-SEL) ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
  node scripts/audit-joel-composite-full.js --dry-run --batch-id=56 2>&1 | tail -25
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
  node scripts/audit-joel-composite-full.js --apply --batch-id=56 2>&1 | tail -30

echo "=== 6. Marks count after import ==="
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT b.id, b.batch_number,
       COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m
JOIN exam_batch_numbers b ON b.id=m.batch_id
WHERE m.institution_id=3 AND b.batch_number='26-27-02-ET-SEL-001'
GROUP BY b.id, b.batch_number;
SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) g,
       COUNT(DISTINCT m.learner_id) learners, COUNT(*) rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56
GROUP BY COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) ORDER BY g DESC;
"

docker restart "$APP"
sleep 8
echo "=== DONE ==="
