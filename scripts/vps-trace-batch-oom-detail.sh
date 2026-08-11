#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system"

echo "=== All batch_json lengths (by id, no sort on json) ==="
$MYSQL -e "
SELECT id, batch_number, LENGTH(batch_json) AS json_len, status
FROM exam_batch_numbers WHERE institution_id=3 ORDER BY id;
"

echo ""
echo "=== Table columns ==="
$MYSQL -e "SHOW COLUMNS FROM exam_batch_numbers;"

echo ""
echo "=== Row sizes ==="
$MYSQL -e "
SELECT id, batch_number,
  LENGTH(COALESCE(batch_json,'')) + LENGTH(COALESCE(grade,'')) + LENGTH(COALESCE(batch_number,'')) AS approx_row
FROM exam_batch_numbers WHERE institution_id=3 ORDER BY id;
"

echo ""
echo "=== ORDER BY created_at with slim select ==="
docker exec imis_app node -e "
require('dotenv').config();
const { query } = require('./src/config/db');
(async () => {
  const t0=Date.now();
  try {
    const r = await query(\`SELECT b.id, b.batch_number, b.created_at, b.batch_json
      FROM exam_batch_numbers b WHERE b.institution_id=3 AND b.status IN ('active','inactive')
      ORDER BY b.created_at DESC LIMIT 500\`);
    console.log('with batch_json in select, order created_at:', r.length, 'ms', Date.now()-t0);
  } catch(e) { console.log('FAIL', e.message, Date.now()-t0); }
  process.exit(0);
})();
" 2>&1
