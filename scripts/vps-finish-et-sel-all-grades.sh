#!/bin/sh
set -eu
APP=imis_app
ROOT=/var/www/imis
cd "$ROOT"

docker cp /tmp/reconcile-csv-marks-joel.js "$APP:/app/scripts/" 2>/dev/null || true
cp /tmp/reconcile-csv-marks-joel.js "$ROOT/scripts/" 2>/dev/null || true
mkdir -p "$ROOT/scripts/data"
docker cp /tmp/whole-school-marks-26-27-02-MT-ALL-001.csv "$APP:/app/scripts/data/" 2>/dev/null || true
cp /tmp/whole-school-marks-26-27-02-MT-ALL-001.csv "$ROOT/scripts/data/" 2>/dev/null || true

echo "=== Reconcile whole-school CSV → ET-SEL batch #56 ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
  node scripts/reconcile-csv-marks-joel.js --batch 26-27-02-ET-SEL-001 \
  --csv scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv 2>&1 | tail -40

echo "=== PP1/PP2 composite fix batch 56 ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
  node scripts/audit-joel-composite-full.js --apply --batch-id=56 2>&1 | tail -25

echo "=== Marks by grade batch 56 ==="
bash /tmp/joel-batch56-count.sh 2>/dev/null || true

echo "=== Deploy dashboard.html ==="
test -f /tmp/dashboard.html && docker cp /tmp/dashboard.html "$APP:/app/public/dashboard.html" && cp /tmp/dashboard.html "$ROOT/public/dashboard.html"

docker restart "$APP"
sleep 12
echo "=== Exam status API sample ==="
curl -s "http://127.0.0.1:8080/api/dashboard/institution/exam-status?institution_id=3" 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); es=d.get('examStatus') or d; ab=es.get('activeBatch'); ep=es.get('marksEntryProgress'); print('batch', ab); print('progress', ep); snaps=es.get('examStatusByBatch') or []; print('snaps', len(snaps), snaps[0] if snaps else None)" 2>/dev/null || curl -s "http://127.0.0.1:8080/api/dashboard/institution/exam-status?institution_id=3" | head -c 1500
echo ""
echo "DONE"
