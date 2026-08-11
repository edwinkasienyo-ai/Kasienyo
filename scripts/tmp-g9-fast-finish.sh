#!/bin/sh
set -eu
APP=imis_app
echo "=== G9 photo marks import (Grade 9 only) ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
  node scripts/import-joel-handwritten-marks-batch83.js "--grade=Grade 9" --skip-moderation --skip-audit 2>&1 | tail -30

echo "=== Purge G9 learners not in PDF roster ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node -e "
require('dotenv').config();
const {query}=require('./src/config/db');
(async()=>{
  const JOEL=3,BATCH=56;
  const pdfRows=await query(\`SELECT DISTINCT m.learner_id FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND JSON_UNQUOTE(JSON_EXTRACT(m.metadata_json,'$.source'))='import-g9-whole-school-pdf'\`,[JOEL,BATCH]);
  const allowed=new Set(pdfRows.map(r=>Number(r.learner_id)));
  const allG9=await query(\`SELECT DISTINCT m.learner_id,l.full_name FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'\`,[JOEL,BATCH]);
  const extra=allG9.filter(r=>!allowed.has(Number(r.learner_id)));
  console.log('Extra G9 learners outside PDF:',extra.length);
  if(extra.length){
    const ids=extra.map(r=>Number(r.learner_id));
    await query(\`DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id IN (\${ids.map(()=>'?').join(',')})\`,[JOEL,BATCH,...ids]);
    console.log('Deleted marks for',ids.length,'learners');
  }
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
"

echo "=== Moderation rebuild ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" node scripts/vps-g9-process-moderation-batch56.js 2>&1

sh /tmp/tmp-g9-status.sh
