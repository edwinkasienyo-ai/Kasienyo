#!/bin/sh
set -eu
APP=imis_app
WEB=/var/www/imis/public
PDF="/tmp/whole-school-marks.pdf"
CSV="/app/scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv"
BATCH="26-27-02-ET-SEL-001"

echo "=== v273 deploy ==="
for f in imis-exam-workflow-pipeline.js imis-marks-entry-wizard.js imis-merit-list-report.js dashboard.html; do
  docker cp "/tmp/$f" "$APP:/app/public/js/$f" 2>/dev/null || true
  case "$f" in
    dashboard.html) docker cp "/tmp/$f" "$APP:/app/public/$f"; cp "/tmp/$f" "$WEB/$f" ;;
    *) docker cp "/tmp/$f" "$APP:/app/public/js/$f"; cp "/tmp/$f" "$WEB/js/$f" ;;
  esac
done

echo "=== 1. Handwritten photo imports (all waves) ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
  node scripts/import-joel-handwritten-marks-batch83.js 2>&1 | tail -25

if test -f "$PDF"; then
  echo "=== 2. G9 PDF import ==="
  docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
    node scripts/import-g9-from-whole-school-pdf.js --pdf="$PDF" 2>&1 | tail -20
fi

if test -f "$CSV"; then
  echo "=== 3. Whole-school CSV reconcile -> ET-SEL only ==="
  docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
    node scripts/reconcile-csv-marks-joel.js --batch "$BATCH" --csv "$CSV" 2>&1 | tail -25
fi

echo "=== 4. PP composite fix ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/audit-joel-composite-full.js --apply --batch-id=56 2>&1 | tail -15

echo "=== 5. Rebuild moderation + merit ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/vps-g9-process-moderation-batch56.js 2>&1 | tail -15

echo "=== 6. Final counts ==="
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) g,
  COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56
GROUP BY g ORDER BY g DESC;
SELECT COUNT(DISTINCT learner_id) g9_learners, COUNT(*) g9_rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND (l.form_name LIKE '%9%' OR l.grade LIKE '%9%');
"

docker restart "$APP"
sleep 8
echo "=== DONE v273 ==="
