#!/bin/bash
set -e
echo "========== BOOT / REBOOT =========="
uptime -s
who -b
uptime
echo ""
echo "========== LAST EVENTS =========="
last -x | head -20
echo ""
echo "========== BOOT LIST =========="
journalctl --list-boots 2>/dev/null | tail -10
echo ""
echo "========== SWAP =========="
free -h
swapon --show || true
cat /proc/sys/vm/swappiness 2>/dev/null || true
echo ""
echo "========== PREV BOOT TAIL =========="
journalctl -b -1 -n 100 --no-pager 2>/dev/null || echo "no prev boot log"
echo ""
echo "========== PREV BOOT OOM =========="
journalctl -b -1 --no-pager 2>/dev/null | grep -iE "oom|out of memory|killed process" | tail -40 || echo "none found"
echo ""
echo "========== PREV BOOT PANIC/SEGFAULT =========="
journalctl -b -1 --no-pager 2>/dev/null | grep -iE "segfault|panic|watchdog|kernel.*bug" | tail -20 || echo "none found"
echo ""
echo "========== PREV BOOT SHUTDOWN/REBOOT =========="
journalctl -b -1 --no-pager 2>/dev/null | grep -iE "shutdown|reboot|power|systemd-logind|Stopped target" | tail -30 || echo "none"
echo ""
echo "========== PM2 =========="
pm2 list
pm2 show imis 2>/dev/null | grep -iE "exec mode|instances|max memory|restarts|uptime|status|node.js version" || true
grep -E "max_memory_restart|instances|PM2_INSTANCES" /var/www/imis/ecosystem.config.js 2>/dev/null | head -8
echo ""
echo "========== NGINX =========="
grep -E "worker_connections|keepalive" /etc/nginx/nginx.conf 2>/dev/null | head -8 || true
systemctl is-active nginx mysql 2>/dev/null || true
echo ""
echo "========== MYSQL VARS =========="
mysql -N -e 'SHOW VARIABLES LIKE "innodb_buffer_pool_size";' 2>/dev/null || echo "mysql failed"
mysql -N -e 'SHOW VARIABLES LIKE "max_connections";' 2>/dev/null || true
echo ""
echo "========== CRON =========="
crontab -l 2>/dev/null || echo "no root crontab"
grep -v '^#' /etc/crontab 2>/dev/null | grep -v '^$' || true
ls -la /etc/cron.d/ 2>/dev/null || true
echo ""
echo "========== PREV BOOT NODE/PM2 LOGS =========="
journalctl -b -1 --no-pager 2>/dev/null | grep -iE "node|pm2|imis" | tail -30 || echo "none"
echo ""
echo "========== HEALTHCHECK CRON =========="
grep -r imis_health /etc/cron* /var/spool/cron 2>/dev/null || echo "no healthcheck cron yet"
echo ""
echo "========== DISK/MEM NOW =========="
df -h / | tail -1
free -h
