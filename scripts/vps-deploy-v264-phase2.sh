#!/bin/bash
set -e

echo "=== DUPLICATE SERVICES CHECK ==="
ps aux | grep -E "mysqld|node.*imis|node.*server" | grep -v grep || true
echo ""
systemctl is-active mysql 2>/dev/null || echo "mysql service: n/a"
systemctl is-active mariadb 2>/dev/null || echo "mariadb: n/a"
pm2 list 2>/dev/null || true

echo ""
echo "=== DOCKER COMPOSE APP COMMAND ==="
grep -A2 "container_name: imis_app" /var/www/imis/docker-compose.prod.yml || true

echo ""
echo "=== FIX: set pm2-runtime command in compose ==="
COMPOSE=/var/www/imis/docker-compose.prod.yml
if [ -f "$COMPOSE" ]; then
  if ! grep -q "pm2-runtime" "$COMPOSE"; then
    python3 << 'PY'
import re
path = "/var/www/imis/docker-compose.prod.yml"
text = open(path).read()
if "command:" not in text.split("container_name: imis_app")[1].split("db:")[0]:
    insert = '\n    command: ["node", "node_modules/pm2/bin/pm2-runtime", "ecosystem.config.js", "--env", "production"]\n'
    text = text.replace("    container_name: imis_app\n", "    container_name: imis_app\n" + insert, 1)
    open(path, "w").write(text)
    print("Added pm2 command to compose")
else:
    print("Command already present or manual edit needed")
PY
  fi
fi

echo ""
echo "=== Copy hotfix files into container ==="
docker cp /tmp/v264-examWorkflowPipelineService.js imis_app:/app/src/services/examWorkflowPipelineService.js
docker cp /tmp/v264-imis-exam-workflow-pipeline.js imis_app:/app/public/js/imis-exam-workflow-pipeline.js
docker cp /tmp/v264-dashboard.html imis_app:/app/public/dashboard.html
docker cp /tmp/v264-ecosystem.config.js imis_app:/app/ecosystem.config.js
docker cp /tmp/v264-vps-load-test-health.js imis_app:/app/scripts/vps-load-test-health.js
docker cp /tmp/v264-vps-g9-process-moderation-batch56.js imis_app:/app/scripts/vps-g9-process-moderation-batch56.js
docker cp /tmp/v264-import-g9-blue-sst-cre-force.js imis_app:/app/scripts/import-g9-blue-sst-cre-force.js

docker exec imis_app npm install pm2@5.4.3 --omit=dev --no-audit --no-fund 2>&1 | tail -2

cd /var/www/imis
export MYSQL_INNODB_BUFFER_POOL=384M
docker compose -f docker-compose.prod.yml up -d --force-recreate app 2>&1 | tail -5
sleep 18

echo ""
echo "=== PM2 after recreate ==="
docker exec imis_app ps aux | head -8
docker exec imis_app node node_modules/pm2/bin/pm2 list 2>/dev/null || true

echo ""
echo "=== Optional: stop host duplicate node if docker is primary ==="
HOST_IMIS_PID=$(pgrep -f "/var/www/imis/src/server.js" 2>/dev/null | head -1 || true)
if [ -n "$HOST_IMIS_PID" ]; then
  echo "Found host IMIS node PID $HOST_IMIS_PID — stopping (Docker is primary)"
  kill "$HOST_IMIS_PID" 2>/dev/null || true
  sleep 2
fi

echo ""
echo "=== Optional: reduce host mysql if docker db is primary ==="
if systemctl is-active mysql >/dev/null 2>&1; then
  echo "Host mysql active — checking if port 3306 is docker or host"
  ss -tlnp | grep 3306 || true
  if docker ps --format '{{.Names}}' | grep -q imis_db; then
    echo "Stopping host mysql (imis_db container is primary)"
    systemctl stop mysql 2>/dev/null || service mysql stop 2>/dev/null || true
    systemctl disable mysql 2>/dev/null || true
  fi
fi

sleep 3
echo ""
echo "=== MEMORY FINAL ==="
free -h
SWAP_USED=$(free -m | awk '/Swap:/ {print $3}')
SWAP_TOTAL=$(free -m | awk '/Swap:/ {print $2}')
PCT=$((SWAP_USED * 100 / SWAP_TOTAL))
echo "Swap: ${PCT}%"

echo ""
echo "=== Load test ==="
docker exec imis_app node scripts/vps-load-test-health.js http://127.0.0.1:5002 || true

echo ""
echo "=== Batch 56 moderation ==="
docker exec imis_app node scripts/vps-g9-process-moderation-batch56.js 2>&1 | tail -15

echo ""
echo "=== Blue G9 (if PDF) ==="
if [ -f /tmp/whole-school-g9.pdf ]; then
  docker cp /tmp/whole-school-g9.pdf imis_app:/tmp/whole-school-g9.pdf 2>/dev/null || true
  docker exec imis_app node scripts/import-g9-blue-sst-cre-force.js --pdf=/tmp/whole-school-g9.pdf 2>&1 | tail -20
else
  echo "PDF not on host at /tmp/whole-school-g9.pdf"
fi
