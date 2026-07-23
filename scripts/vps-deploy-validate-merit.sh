#!/bin/bash
set -e

echo "=== Cache bust check ==="
grep 605-site-stable /var/www/imis/public/dashboard.html

echo ""
echo "=== DB + index migration ==="
sed -i 's/\r$//' /tmp/vps-run-merit-migration.sh
bash /tmp/vps-run-merit-migration.sh

echo ""
echo "=== PM2 restart - 1 worker stable ==="
cd /var/www/imis
pm2 delete imis 2>/dev/null || true
pkill -9 -f "/var/www/imis/src/server.js" 2>/dev/null || true
sleep 2
PM2_INSTANCES=1 pm2 start ecosystem.config.js --env production --only imis --update-env
pm2 save
sleep 4
pm2 status
pm2 show imis | grep -E "exec mode|max memory|restarts|uptime" || true

echo ""
echo "=== Service health ==="
curl -sk -o /dev/null -w "nginx_api:%{http_code} time:%{time_total}s\n" \
  https://127.0.0.1/api/health -H "Host: www.theimis.com"
systemctl is-active nginx mysql

echo ""
echo "=== Batch mark counts institution 3 ==="
DB=$(grep -E "^DB_NAME=|^MYSQL_DATABASE=" /var/www/imis/.env | head -1 | cut -d= -f2-)
DB=${DB:-iims_school_system}
mysql "$DB" -N -e "SELECT b.batch_number, COUNT(m.id) AS marks FROM exam_batch_numbers b LEFT JOIN exam_marks_records m ON m.batch_id=b.id AND m.institution_id=b.institution_id WHERE b.institution_id=3 AND b.batch_number LIKE '26-27%' GROUP BY b.id, b.batch_number ORDER BY b.batch_number;"

echo ""
echo "=== Recent merit log lines ==="
pm2 logs imis --lines 50 --nostream 2>&1 | grep -i merit | tail -15 || echo "none"

echo ""
echo "DONE - hard refresh browser Ctrl+Shift+R"
