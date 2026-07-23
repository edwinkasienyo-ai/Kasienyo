#!/bin/bash
set -e
echo "=== CURL LOCAL ==="
curl -s -o /dev/null -w "5002 /health: %{http_code} in %{time_total}s\n" --connect-timeout 3 --max-time 10 http://127.0.0.1:5002/health || echo "5002 health FAILED"
curl -s -o /dev/null -w "nginx443: %{http_code} in %{time_total}s\n" --connect-timeout 3 --max-time 10 -k https://127.0.0.1/ -H "Host: theimis.com" || echo "nginx443 FAILED"
curl -s -o /dev/null -w "nginx80: %{http_code} in %{time_total}s\n" --connect-timeout 3 --max-time 10 http://127.0.0.1/ -H "Host: theimis.com" || echo "nginx80 FAILED"
echo "=== PM2 ==="
pm2 list
echo "=== NGINX ERR ==="
tail -n 35 /var/log/nginx/error.log
echo "=== NGINX ACCESS ==="
tail -n 100 /var/log/nginx/access.log | grep -E "theimis|46\.202" | tail -10
echo "=== PM2 ERR ==="
pm2 logs imis --err --lines 80 --nostream 2>&1 | tail -80
echo "=== MYSQL ==="
mysql -N -e "SHOW STATUS LIKE 'Threads_connected'; SHOW STATUS LIKE 'Max_used_connections'; SHOW VARIABLES LIKE 'max_connections';" 2>&1 || echo "mysql cmd failed"
mysql -e "SHOW PROCESSLIST;" 2>&1 | head -20
echo "=== OOM ==="
dmesg 2>/dev/null | grep -iE "out of memory|oom" | tail -5 || true
echo "=== SSL ==="
echo | openssl s_client -connect 127.0.0.1:443 -servername theimis.com 2>/dev/null | openssl x509 -noout -dates 2>&1 || true
echo "=== NGINX UPSTREAM CONFIG ==="
grep -r "proxy_pass\|upstream\|5002" /etc/nginx/sites-enabled/ 2>/dev/null | head -20
