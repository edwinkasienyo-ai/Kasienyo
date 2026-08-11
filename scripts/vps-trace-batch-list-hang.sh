#!/bin/sh
# Step 1 evidence: time batch-list queries for Joel Omino (institution_id=3)
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system"

echo "=== Index on exam_marks_records (institution_id, batch_id) ==="
$MYSQL -e "SHOW INDEX FROM exam_marks_records WHERE Key_name LIKE '%inst%' OR Key_name LIKE '%batch%';" 2>/dev/null | head -15

echo ""
echo "=== Batch count for institution 3 ==="
$MYSQL -e "SELECT COUNT(*) AS active_batches FROM exam_batch_numbers WHERE institution_id=3 AND status='active';"

echo ""
echo "=== TIME: list batches base query ==="
$MYSQL -e "
SET profiling=1;
SELECT b.*, u.full_name AS created_by_name
FROM exam_batch_numbers b
LEFT JOIN users u ON u.id = b.created_by
WHERE b.institution_id=3 AND b.status IN ('active','inactive')
ORDER BY b.created_at DESC LIMIT 500;
SHOW PROFILES;
"

echo ""
echo "=== TIME: workflow marks count bulk (loadBatchWorkflowStatusBulk pattern) ==="
$MYSQL -e "
SET profiling=1;
SELECT batch_id, COUNT(*) AS c FROM exam_marks_records
WHERE institution_id=3 AND batch_id IN (SELECT id FROM exam_batch_numbers WHERE institution_id=3 AND status IN ('active','inactive'))
  AND marks IS NOT NULL AND marks <> ''
GROUP BY batch_id;
SHOW PROFILES;
"

echo ""
echo "=== Mark rows per batch (top 5) ==="
$MYSQL -e "
SELECT batch_id, COUNT(*) mark_rows FROM exam_marks_records
WHERE institution_id=3 GROUP BY batch_id ORDER BY mark_rows DESC LIMIT 8;
"

echo ""
echo "=== TIME API from inside container (no auth - expect 401) ==="
docker exec imis_app node -e "
const http=require('http');
const t0=Date.now();
const req=http.get('http://127.0.0.1:5002/api/exam-engine/workflow/batches?institution_id=3&include_inactive=1&include_workflow=0', res=>{
  let d=''; res.on('data',c=>d+=c);
  res.on('end',()=>console.log('status',res.statusCode,'ms',Date.now()-t0,'len',d.length,'preview',d.slice(0,120)));
});
req.on('error',e=>console.error('err',e.message,'ms',Date.now()-t0));
req.setTimeout(15000,()=>{console.log('TIMEOUT 15s'); req.destroy();});
" 2>&1

echo ""
echo "=== TIME API with workflow=1 (full listBatches path) ==="
docker exec imis_app node -e "
const http=require('http');
const t0=Date.now();
const req=http.get('http://127.0.0.1:5002/api/exam-engine/workflow/batches?institution_id=3&include_inactive=1', res=>{
  let d=''; res.on('data',c=>d+=c);
  res.on('end',()=>console.log('status',res.statusCode,'ms',Date.now()-t0,'len',d.length));
});
req.on('error',e=>console.error('err',e.message));
req.setTimeout(30000,()=>{console.log('TIMEOUT 30s'); req.destroy();});
" 2>&1

echo ""
echo "=== Recent PM2 logs mentioning batches ==="
docker exec imis_app pm2 logs --nostream --lines 30 2>/dev/null | grep -i batch | tail -10 || true
