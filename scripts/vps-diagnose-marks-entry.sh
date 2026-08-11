#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
echo "=== env ==="
grep -E '^(DB_|REDIS|FORCE_HTTPS|IIMS_CSRF|PORT|HOST)=' .env | sed 's/PASS=.*/PASS=***/'
echo "=== redis ==="
redis-cli ping 2>/dev/null || echo "redis-cli failed"
node -e "require('dotenv').config();require('./src/services/redisService').initRedis().then(()=>{console.log('redis init ok');process.exit(0);}).catch(e=>{console.error('redis init FAIL',e.message);process.exit(1);});"
echo "=== batches API (no auth) ==="
curl -s -m 20 -w "\nHTTP:%{http_code} time:%{time_total}s\n" "http://127.0.0.1:5002/api/exam-engine/workflow/batches?institution_id=3" | tail -5
echo "=== pm2 errors (non-csg) ==="
pm2 logs imis --err --lines 200 --nostream 2>&1 | grep -viE 'csg_worker|csg_device' | tail -30
echo "=== recent nginx errors ==="
tail -20 /var/log/nginx/error.log 2>/dev/null || true
echo "=== test marks count query ==="
time mysql -h 127.0.0.1 -P 3306 -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -N -e "SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=3 AND batch_id=56;"
