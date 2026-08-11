#!/bin/bash
set -e
cd /var/www/imis

echo "=== Restore app: rebuild with pm2 in image ==="
cp /tmp/v264-package.json ./package.json 2>/dev/null || true
cp /tmp/v264-Dockerfile ./Dockerfile 2>/dev/null || true
cp /tmp/v264-docker-compose.prod.yml ./docker-compose.prod.yml 2>/dev/null || true
cp /tmp/v264-ecosystem.config.js ./ecosystem.config.js 2>/dev/null || true

# Ensure pm2 command in compose
if ! grep -q pm2-runtime docker-compose.prod.yml; then
  sed -i '/container_name: imis_app/a\    command: ["node", "node_modules/pm2/bin/pm2-runtime", "ecosystem.config.js", "--env", "production"]' docker-compose.prod.yml
fi

export MYSQL_INNODB_BUFFER_POOL=384M
docker compose -f docker-compose.prod.yml build app 2>&1 | tail -15
docker compose -f docker-compose.prod.yml up -d app 2>&1 | tail -8

sleep 25
echo "=== Container status ==="
docker ps --filter name=imis_app --format "{{.Status}}"
docker logs imis_app --tail 8 2>&1

echo "=== PM2 ==="
docker exec imis_app node node_modules/pm2/bin/pm2 list 2>/dev/null || docker exec imis_app ps aux | head -8

echo "=== Hotfix JS ==="
docker cp /tmp/v264-examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js
docker cp /tmp/v264-imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp /tmp/v264-dashboard.html imis_app:/app/public/dashboard.html
docker cp /tmp/v264-vps-load-test-health.js imis_app:/app/scripts/vps-load-test-health.js
docker cp /tmp/v264-vps-g9-process-moderation-batch56.js imis_app:/app/scripts/vps-g9-process-moderation-batch56.js
docker cp /tmp/v264-import-g9-blue-sst-cre-force.js imis_app:/app/scripts/import-g9-blue-sst-cre-force.js

docker exec imis_app node node_modules/pm2/bin/pm2 reload all 2>/dev/null || docker compose -f docker-compose.prod.yml restart app

sleep 15
docker exec imis_app node scripts/vps-load-test-health.js http://127.0.0.1:5002 || true
docker exec imis_app node scripts/vps-g9-process-moderation-batch56.js 2>&1 | tail -12

echo "=== Memory ==="
free -h
SWAP_USED=$(free -m | awk '/Swap:/ {print $3}')
SWAP_TOTAL=$(free -m | awk '/Swap:/ {print $2}')
echo "Swap: $((SWAP_USED * 100 / SWAP_TOTAL))%"
