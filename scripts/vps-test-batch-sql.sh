#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT b.id, b.batch_number, b.status
FROM exam_batch_numbers b
INNER JOIN (
  SELECT id FROM exam_batch_numbers
  WHERE institution_id=3 AND status IN ('active','inactive')
  ORDER BY id DESC LIMIT 500
) pick ON pick.id = b.id
ORDER BY b.id DESC;
"

docker exec imis_app node -e "
require('dotenv').config();
const { query } = require('./src/config/db');
(async () => {
  try {
    const sql = \`SELECT b.id, b.batch_number, b.status
      FROM exam_batch_numbers b
      INNER JOIN (
        SELECT id FROM exam_batch_numbers
        WHERE institution_id=? AND status IN ('active','inactive')
        ORDER BY id DESC LIMIT 500
      ) pick ON pick.id = b.id
      ORDER BY b.id DESC\`;
    const r = await query(sql, [3]);
    console.log('direct sql rows', r.length);
  } catch(e) { console.error('SQL ERR', e.message); }
  process.exit(0);
})();
" 2>&1
