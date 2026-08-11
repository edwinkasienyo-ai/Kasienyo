#!/bin/bash
set -e

echo "=== Disk cleanup ==="
df -h /
du -sh /var/www/imis/backups 2>/dev/null || true
find /var/www/imis/backups -name "*.sql" -mtime +7 -delete 2>/dev/null || true
find /app/backups -name "*.sql" -mtime +3 -delete 2>/dev/null || true
docker system prune -f 2>/dev/null || true
df -h /

echo "=== PM2 in live container (no rebuild) ==="
docker exec imis_app npm install pm2@5.4.3 --omit=dev --no-audit --no-fund 2>&1 | tail -3
docker commit imis_app imis-basic-learning:rev57-pm2
echo "Committed imis-basic-learning:rev57-pm2"

cd /var/www/imis
python3 << 'PY'
import re
path = "/var/www/imis/docker-compose.prod.yml"
text = open(path).read()
text = re.sub(r'image: imis-basic-learning:[^\n]+', 'image: imis-basic-learning:rev57-pm2', text)
if "pm2-runtime" not in text:
    text = text.replace(
        "    container_name: imis_app\n",
        '    container_name: imis_app\n    command: ["node", "node_modules/pm2/bin/pm2-runtime", "ecosystem.config.js", "--env", "production"]\n',
        1
    )
open(path, "w").write(text)
print("compose updated")
PY

docker compose -f docker-compose.prod.yml up -d --force-recreate app 2>&1 | tail -6
sleep 30

echo "=== PM2 ==="
docker exec imis_app node node_modules/pm2/bin/pm2 list 2>/dev/null || docker exec imis_app ps aux | head -10

docker exec imis_app node scripts/vps-load-test-health.js http://127.0.0.1:5002 2>/dev/null || true

echo "=== Memory ==="
free -h
SWAP_USED=$(free -m | awk '/Swap:/ {print $3}')
SWAP_TOTAL=$(free -m | awk '/Swap:/ {print $2}')
echo "Swap: $((SWAP_USED * 100 / SWAP_TOTAL))%"
