#!/bin/sh
# Deploy v271 batch-list fix and verify timing
set -eu
APP=imis_app
for f in examWorkflowPipelineService.js imis-exam-workflow-pipeline.js imis-marks-entry-wizard.js dashboard.html; do
  test -f "/tmp/$f" || { echo "Missing /tmp/$f"; exit 1; }
done
docker cp /tmp/examWorkflowPipelineService.js "$APP:/app/src/services/examWorkflowPipelineService.js"
docker cp /tmp/imis-exam-workflow-pipeline.js "$APP:/app/public/js/imis-exam-workflow-pipeline.js"
docker cp /tmp/imis-marks-entry-wizard.js "$APP:/app/public/js/imis-marks-entry-wizard.js"
docker cp /tmp/dashboard.html "$APP:/app/public/dashboard.html"
cp /tmp/examWorkflowPipelineService.js /var/www/imis/src/services/
cp /tmp/imis-exam-workflow-pipeline.js /var/www/imis/public/js/
cp /tmp/imis-marks-entry-wizard.js /var/www/imis/public/js/
cp /tmp/dashboard.html /var/www/imis/public/

echo "=== listBatches timing after fix ==="
docker exec imis_app node /app/scripts/test-list-batches-timing.js 2>&1 || docker exec imis_app node -e "
require('dotenv').config();
const { query } = require('./src/config/db');
const wf = require('./src/services/examWorkflowPipelineService');
(async () => {
  const t0 = Date.now();
  const items = await wf.listBatches(query, 3, { include_inactive: '1', include_workflow: '0' });
  console.log('listBatches rows', items.length, 'ms', Date.now() - t0);
  items.slice(0, 5).forEach((b) => console.log(' ', b.batch_number));
  process.exit(items.length ? 0 : 1);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
" 2>&1

docker restart "$APP"
sleep 8
docker exec "$APP" grep -o '271-batch-list-fix' /app/public/dashboard.html | head -1
echo "deploy v271 done"
