#!/bin/bash
set -e

echo "=== 1. ADD 2GB SWAP (if missing) ==="
if ! swapon --show | grep -q swapfile; then
  if [ ! -f /swapfile ]; then
    fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
    chmod 600 /swapfile
    mkswap /swapfile
  fi
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  sysctl vm.swappiness=10
  grep -q 'vm.swappiness' /etc/sysctl.conf || echo 'vm.swappiness=10' >> /etc/sysctl.conf
  echo "Swap enabled."
else
  echo "Swap already active."
fi
swapon --show
free -h

echo ""
echo "=== 2. PM2 HARDEN (2 instances, 600M ceiling) ==="
cd /var/www/imis
export PM2_INSTANCES=2
pm2 delete imis 2>/dev/null || true
pm2 start ecosystem.config.js --env production --only imis --update-env
# Apply memory ceiling via ecosystem (768M in file) — patch if needed
pm2 save
sleep 3
pm2 list
pm2 show imis | grep -iE "exec mode|instances|max memory|restarts" || true

echo ""
echo "=== 3. HEALTHCHECK CRON (every 2 min) ==="
HC='/usr/local/bin/imis-healthcheck.sh'
cat > "$HC" << 'HEOF'
#!/bin/bash
LOG=/var/log/imis_health.log
CODE=$(curl -sf -o /dev/null -w '%{http_code}' http://127.0.0.1:5002/api/health 2>/dev/null || echo "000")
if [ "$CODE" != "200" ] && [ "$CODE" != "301" ]; then
  echo "$(date -Is) HEALTHCHECK FAILED code=$CODE — attempting pm2 restart imis" >> "$LOG"
  pm2 restart imis >> "$LOG" 2>&1 || true
else
  echo "$(date -Is) ok code=$CODE mem=$(free -m | awk '/Mem:/ {print $3}')MB" >> "$LOG"
fi
# rotate log if > 1MB
[ -f "$LOG" ] && [ "$(stat -c%s "$LOG" 2>/dev/null || echo 0)" -gt 1048576 ] && tail -500 "$LOG" > "${LOG}.tmp" && mv "${LOG}.tmp" "$LOG"
HEOF
chmod +x "$HC"
CRON_LINE='*/2 * * * * /usr/local/bin/imis-healthcheck.sh'
(crontab -l 2>/dev/null | grep -v imis-healthcheck; echo "$CRON_LINE") | crontab -
echo "Cron installed:"
crontab -l | grep imis-healthcheck

echo ""
echo "=== 4. VERIFY SERVICES ==="
systemctl is-active nginx mysql
curl -sL -o /dev/null -w "health:%{http_code}\n" http://127.0.0.1:5002/api/health || true
curl -sk -o /dev/null -w "nginx_api:%{http_code}\n" https://127.0.0.1/api/health -H 'Host: www.theimis.com'
echo "DONE."
