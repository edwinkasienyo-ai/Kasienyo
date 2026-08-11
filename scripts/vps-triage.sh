#!/bin/bash
echo "=== UPTIME/MEM/DISK ==="
uptime
free -h
df -h / /var
echo "=== PM2 ==="
pm2 list
pm2 describe imis 2>/dev/null | grep -E "status|restarts|uptime|memory|cpu" | head -20
echo "=== PM2 LOGS (last 30 err) ==="
pm2 logs imis --lines 30 --nostream --err 2>/dev/null | tail -30
echo "=== MYSQL ==="
mysql -N -e "SHOW STATUS LIKE 'Threads_connected'; SHOW STATUS LIKE 'Threads_running'; SHOW STATUS LIKE 'Slow_queries';" 2>/dev/null
mysql -N -e "SELECT COUNT(*) AS proc FROM information_schema.processlist WHERE command!='Sleep';" 2>/dev/null
echo "=== NGINX ERRORS ==="
tail -20 /var/log/nginx/error.log 2>/dev/null
