#!/bin/bash
set -e
cd /var/www/imis

echo "=== Sync src into container ==="
mkdir -p /tmp/imis-src-sync
tar -xzf /tmp/imis-src-v264.tar.gz -C /tmp/imis-src-sync
docker cp /tmp/imis-src-sync/src/. imis_app:/app/src/
docker cp /tmp/imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js 2>/dev/null || docker cp /tmp/v264-imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp /tmp/dashboard.html imis_app:/app/public/dashboard.html 2>/dev/null || docker cp /tmp/v264-dashboard.html imis_app:/app/public/dashboard.html
docker cp /tmp/v264-vps-g9-process-moderation-batch56.js imis_app:/app/scripts/vps-g9-process-moderation-batch56.js
docker cp /tmp/v264-vps-load-test-health.js imis_app:/app/scripts/vps-load-test-health.js
docker cp /tmp/v264-import-g9-blue-sst-cre-force.js imis_app:/app/scripts/import-g9-blue-sst-cre-force.js
docker cp /tmp/v264-ecosystem.config.js imis_app:/app/ecosystem.config.js

docker compose -f docker-compose.prod.yml restart app
sleep 20

echo "=== Health ==="
docker exec imis_app wget -q -O- http://127.0.0.1:5002/api/health/live
echo ""

echo "=== Load test ==="
docker exec imis_app node scripts/vps-load-test-health.js http://127.0.0.1:5002

echo "=== Moderation batch 56 ==="
docker exec imis_app node scripts/vps-g9-process-moderation-batch56.js 2>&1 | tail -20

echo "=== Update /var/www/imis for rebuild ==="
cp /tmp/v264-Dockerfile ./Dockerfile
cp /tmp/v264-docker-compose.prod.yml ./docker-compose.prod.yml
cp /tmp/v264-package.json ./package.json
cp /tmp/v264-package-lock.json ./package-lock.json 2>/dev/null || true
cp /tmp/v264-ecosystem.config.js ./ecosystem.config.js
cp -r /tmp/imis-src-sync/src ./src/

python3 << 'PY'
path = "/var/www/imis/docker-compose.prod.yml"
text = open(path).read()
if "pm2-runtime" not in text:
    text = text.replace(
        "    container_name: imis_app\n",
        '    container_name: imis_app\n    command: ["node", "node_modules/pm2/bin/pm2-runtime", "ecosystem.config.js", "--env", "production"]\n',
        1
    )
    open(path, "w").write(text)
PY

export MYSQL_INNODB_BUFFER_POOL=384M
echo "=== Docker build with PM2 ==="
docker compose -f docker-compose.prod.yml build app 2>&1 | tail -15
docker compose -f docker-compose.prod.yml up -d app 2>&1 | tail -6
sleep 35

echo "=== PM2 status ==="
docker exec imis_app node node_modules/pm2/bin/pm2 list 2>/dev/null || docker exec imis_app ps aux | head -12

docker exec imis_app node scripts/vps-load-test-health.js http://127.0.0.1:5002 || true

echo "=== Memory ==="
free -h
SWAP_USED=$(free -m | awk '/Swap:/ {print $3}')
SWAP_TOTAL=$(free -m | awk '/Swap:/ {print $2}')
echo "Swap: $((SWAP_USED * 100 / SWAP_TOTAL))%"

docker exec imis_app grep 264-pm2 /app/public/dashboard.html || true
