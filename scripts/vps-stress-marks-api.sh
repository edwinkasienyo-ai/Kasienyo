#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
node scripts/test-marks-api-timing.js
echo "--- health stress ---"
for i in 1 2 3 4 5; do
  curl -s -m 30 -o /dev/null -w "health:%{http_code} time:%{time_total}s\n" http://127.0.0.1:5002/api/health
done
echo "--- concurrent nominal-roll simulation ---"
node -e "
require('dotenv').config();
const {query}=require('./src/config/db');
const wf=require('./src/services/examWorkflowPipelineService');
(async()=>{
  const t0=Date.now();
  await Promise.all([1,2,3,4].map(()=>wf.listNominalRoll(query,3,56,{fresh:1})));
  console.log('4x nominal-roll parallel ms',Date.now()-t0);
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
"
