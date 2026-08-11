#!/bin/bash
set -e
echo "=== Prune old backups ==="
ls -t /var/www/imis/backups/*.sql 2>/dev/null | tail -n +4 | xargs -r rm -f || true
du -sh /var/www/imis/backups 2>/dev/null || true
sync
echo 3 > /proc/sys/vm/drop_caches 2>/dev/null || true
free -h
SWAP_USED=$(free -m | awk '/Swap:/ {print $3}')
SWAP_TOTAL=$(free -m | awk '/Swap:/ {print $2}')
echo "Swap: $((SWAP_USED * 100 / SWAP_TOTAL))%"

docker exec imis_app node scripts/vps-load-test-health.js http://127.0.0.1:5002

if [ -f /tmp/whole-school-g9.pdf ]; then
  docker cp /tmp/whole-school-g9.pdf imis_app:/tmp/whole-school-g9.pdf
  docker exec imis_app node scripts/import-g9-blue-sst-cre-force.js --pdf=/tmp/whole-school-g9.pdf 2>&1 | tail -30
else
  echo "No PDF at /tmp/whole-school-g9.pdf"
fi

docker exec imis_app node node_modules/pm2/bin/pm2 list
docker exec imis_app grep 264-pm2 /app/public/dashboard.html || true
