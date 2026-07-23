#!/bin/bash
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
echo "=== TIME ==="
date
echo "=== PM2 ==="
/usr/bin/pm2 list 2>/dev/null || pm2 list
echo "=== CPU/MEM ==="
ps aux | grep 'node /var/www/imis' | grep -v grep
free -h | head -2
uptime
echo "=== CURL LOCAL ==="
curl -s -o /dev/null -w "5002 health: %{http_code} %{time_total}s\n" --max-time 8 http://127.0.0.1:5002/health || echo "5002 health FAIL"
curl -s -o /dev/null -w "5002 root: %{http_code} %{time_total}s\n" --max-time 8 http://127.0.0.1:5002/ || echo "5002 root FAIL"
curl -s -o /dev/null -w "nginx443: %{http_code} %{time_total}s\n" --max-time 8 -k https://127.0.0.1/ -H "Host: theimis.com" || echo "nginx443 FAIL"
curl -s -o /dev/null -w "ext ipv4: %{http_code} %{time_total}s\n" --max-time 10 -4 https://theimis.com/ || echo "ext FAIL"
echo "=== EXAM API PROBE ==="
curl -s -o /dev/null -w "batches: %{http_code} %{time_total}s\n" --max-time 15 "http://127.0.0.1:5002/api/exam-engine/workflow/batches?institution_id=3" || echo "batches FAIL"
curl -s -o /dev/null -w "exam perf: %{http_code} %{time_total}s\n" --max-time 15 "http://127.0.0.1:5002/api/dashboard/exam/performance" || echo "perf FAIL"
curl -s -o /dev/null -w "marks progress: %{http_code} %{time_total}s\n" --max-time 15 "http://127.0.0.1:5002/api/dashboard/exam/marks-entry-progress" || echo "marks FAIL"
curl -s -o /dev/null -w "build-info: %{http_code} %{time_total}s\n" --max-time 8 "http://127.0.0.1:5002/api/build-info" || echo "build-info FAIL"
echo "=== NGINX ERR (last 15) ==="
tail -n 15 /var/log/nginx/error.log 2>/dev/null
echo "=== PM2 ERR (last 20) ==="
tail -n 20 /var/www/imis/logs/imis.err.log 2>/dev/null
echo "=== MYSQL ==="
mysql -N -e "SHOW STATUS LIKE 'Threads_connected'; SHOW STATUS LIKE 'Max_used_connections';" 2>/dev/null || echo "mysql skip"
