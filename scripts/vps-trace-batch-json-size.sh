#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system"

echo "=== Batches without batch_json ==="
$MYSQL -e "SELECT id, batch_number, status, created_at FROM exam_batch_numbers WHERE institution_id=3 ORDER BY id DESC;"

echo ""
echo "=== batch_json length per id (no ORDER BY json) ==="
for id in 56 51 57 55 32; do
  len=$($MYSQL -N -e "SELECT LENGTH(batch_json) FROM exam_batch_numbers WHERE id=$id;" 2>/dev/null || echo ERR)
  echo "batch $id: ${len} bytes"
done

echo ""
echo "=== Node listBatches simulation ==="
docker exec imis_app node -e "
require('dotenv').config();
const { query } = require('./src/config/db');
(async () => {
  const t0 = Date.now();
  try {
    const rows = await query(\`
      SELECT b.*, u.full_name AS created_by_name
      FROM exam_batch_numbers b
      LEFT JOIN users u ON u.id = b.created_by
      WHERE b.institution_id=3 AND b.status IN ('active','inactive')
      ORDER BY b.created_at DESC LIMIT 500\`);
    console.log('b.* rows', rows.length, 'ms', Date.now()-t0);
  } catch (e) {
    console.log('b.* FAILED', e.message, 'ms', Date.now()-t0);
  }
  const t1 = Date.now();
  const slim = await query(\`
    SELECT b.id, b.batch_number, b.grade, b.term, b.exam_session, b.status, b.academic_year,
           b.created_at, b.updated_at, b.created_by, b.institution_id,
           u.full_name AS created_by_name
    FROM exam_batch_numbers b
    LEFT JOIN users u ON u.id = b.created_by
    WHERE b.institution_id=3 AND b.status IN ('active','inactive')
    ORDER BY b.id DESC LIMIT 500\`);
  console.log('slim rows', slim.length, 'ms', Date.now()-t1);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
" 2>&1
