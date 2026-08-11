#!/bin/bash
set -e
IMIS_DIR=""
for d in /root/imis /root/BASIC-EDUCATION /opt/imis /var/www/imis /root; do
  if [ -f "$d/docker-compose.prod.yml" ]; then IMIS_DIR="$d"; break; fi
done
echo "IMIS_DIR=$IMIS_DIR"

bash /tmp/v264-vps-memory-remediation.sh 2>/dev/null || true

docker cp /tmp/v264-examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js
docker cp /tmp/v264-imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp /tmp/v264-dashboard.html imis_app:/app/public/dashboard.html
docker cp /tmp/v264-ecosystem.config.js imis_app:/app/ecosystem.config.js
docker cp /tmp/v264-package.json imis_app:/app/package.json
docker cp /tmp/v264-vps-exam-health-audit.js imis_app:/app/scripts/vps-exam-health-audit.js 2>/dev/null || true
docker cp /tmp/v264-vps-exam-safe-cleanup.js imis_app:/app/scripts/vps-exam-safe-cleanup.js 2>/dev/null || true
docker cp /tmp/v264-vps-full-stabilize.sh imis_app:/app/scripts/vps-full-stabilize.sh 2>/dev/null || true
docker cp /tmp/v264-vps-load-test-health.js imis_app:/app/scripts/vps-load-test-health.js 2>/dev/null || true
docker cp /tmp/v264-vps-g9-process-moderation-batch56.js imis_app:/app/scripts/vps-g9-process-moderation-batch56.js 2>/dev/null || true
docker cp /tmp/v264-import-g9-blue-sst-cre-force.js imis_app:/app/scripts/import-g9-blue-sst-cre-force.js 2>/dev/null || true

echo "Installing pm2 in container..."
docker exec imis_app npm install pm2@5.4.3 --omit=dev --no-audit --no-fund 2>&1 | tail -5

if [ -f "$IMIS_DIR/docker-compose.prod.yml" ] && [ -f /tmp/v264-docker-compose.prod.yml ]; then
  cp /tmp/v264-docker-compose.prod.yml "$IMIS_DIR/docker-compose.prod.yml"
  cd "$IMIS_DIR"
  export MYSQL_INNODB_BUFFER_POOL=384M
  docker compose -f docker-compose.prod.yml up -d --force-recreate app db 2>&1 | tail -8
else
  echo "Recreating app container with pm2-runtime..."
  docker stop imis_app
  docker rm imis_app 2>/dev/null || true
  echo "WARN: manual container recreate needed if compose not found"
fi

sleep 20
echo "=== PM2 status ==="
docker exec imis_app node node_modules/pm2/bin/pm2 list 2>/dev/null || docker exec imis_app ps aux | head -10

echo "=== Load test ==="
docker exec imis_app node scripts/vps-load-test-health.js http://127.0.0.1:5002 || true

echo "=== Full stabilize ==="
docker exec imis_app bash scripts/vps-full-stabilize.sh 2>&1 | tail -50 || true

echo "=== Memory ==="
free -h
