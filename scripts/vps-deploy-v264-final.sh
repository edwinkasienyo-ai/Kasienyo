#!/bin/bash
set -e
cd /var/www/imis

echo "=== Stop host PM2 duplicate (Docker is primary) ==="
pm2 stop imis 2>/dev/null || true
pm2 delete imis 2>/dev/null || true

echo "=== Hotfix into running container ==="
docker cp /tmp/v264-examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js
docker cp /tmp/v264-imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp /tmp/v264-dashboard.html imis_app:/app/public/dashboard.html
docker cp /tmp/v264-ecosystem.config.js imis_app:/app/ecosystem.config.js
docker cp /tmp/v264-vps-load-test-health.js imis_app:/app/scripts/vps-load-test-health.js
docker cp /tmp/v264-vps-g9-process-moderation-batch56.js imis_app:/app/scripts/vps-g9-process-moderation-batch56.js
docker cp /tmp/v264-import-g9-blue-sst-cre-force.js imis_app:/app/scripts/import-g9-blue-sst-cre-force.js

docker compose -f docker-compose.prod.yml restart app
sleep 18
curl -sf http://127.0.0.1:8080/api/health/live >/dev/null 2>&1 || curl -sf http://127.0.0.1/api/health/live >/dev/null 2>&1 || docker exec imis_app wget -q -O- http://127.0.0.1:5002/api/health/live >/dev/null
echo "Health OK"

docker exec imis_app node scripts/vps-load-test-health.js http://127.0.0.1:5002

echo "=== Batch #56 moderation + merit ==="
docker exec imis_app node scripts/vps-g9-process-moderation-batch56.js

if [ -f /tmp/whole-school-g9.pdf ]; then
  docker cp /tmp/whole-school-g9.pdf imis_app:/tmp/whole-school-g9.pdf
  docker exec imis_app node scripts/import-g9-blue-sst-cre-force.js --pdf=/tmp/whole-school-g9.pdf || true
else
  echo "Blue G9 PDF not at /tmp/whole-school-g9.pdf — upload if needed"
fi

echo "=== Rebuild image with PM2 ==="
cp /tmp/v264-Dockerfile ./Dockerfile
cp /tmp/v264-docker-compose.prod.yml ./docker-compose.prod.yml
cp /tmp/v264-ecosystem.config.js ./ecosystem.config.js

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
    print("Added pm2 command")
PY

export MYSQL_INNODB_BUFFER_POOL=384M
docker compose -f docker-compose.prod.yml build app 2>&1 | tail -12
docker compose -f docker-compose.prod.yml up -d app 2>&1 | tail -6
sleep 30

echo "=== PM2 cluster ==="
docker exec imis_app node node_modules/pm2/bin/pm2 list 2>/dev/null || docker exec imis_app ps aux | head -10

docker exec imis_app node scripts/vps-load-test-health.js http://127.0.0.1:5002 || true

echo "=== Final memory ==="
free -h
SWAP_USED=$(free -m | awk '/Swap:/ {print $3}')
SWAP_TOTAL=$(free -m | awk '/Swap:/ {print $2}')
echo "Swap usage: $((SWAP_USED * 100 / SWAP_TOTAL))%"

docker exec imis_app grep 264-pm2 /app/public/dashboard.html || true
