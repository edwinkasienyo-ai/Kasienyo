#!/usr/bin/env bash
# RESTORE www.theimis.com — run in Hostinger VPS web console as root.
# Fixes: nginx duplicate upstream, services, ufw, confirms data intact.
set -euo pipefail

APP_DIR="/var/www/imis"
cd "${APP_DIR}"

log() { echo "[RESTORE] $*"; }

log "========== 1. SERVICES =========="
systemctl start mysql nginx 2>/dev/null || true
pm2 resurrect 2>/dev/null || pm2 start ecosystem.config.js --env production
pm2 save
sleep 15

log "========== 2. NGINX (fix duplicate upstream) =========="
rm -f /etc/nginx/sites-enabled/*
cp "${APP_DIR}/deploy/nginx-themis-production.conf" /etc/nginx/sites-available/themis
ln -sf /etc/nginx/sites-available/themis /etc/nginx/sites-enabled/themis
nginx -t
systemctl enable nginx
systemctl restart nginx

log "========== 3. FIREWALL (OS level) =========="
ufw --force enable 2>/dev/null || true
ufw allow 22/tcp 2>/dev/null || true
ufw allow 80/tcp 2>/dev/null || true
ufw allow 443/tcp 2>/dev/null || true
ufw allow 'Nginx Full' 2>/dev/null || true
ufw status verbose 2>/dev/null || true

log "========== 4. LISTENING PORTS =========="
ss -ltnp | grep -E ':22|:80|:443|:5002' || true

log "========== 5. LOCAL SITE TEST =========="
curl -s -o /dev/null -w 'local_health:%{http_code}\n' -H 'X-Forwarded-Proto: https' http://127.0.0.1:5002/api/health
curl -s -o /dev/null -w 'nginx_https:%{http_code}\n' https://www.theimis.com/api/health
curl -s -o /dev/null -w 'homepage:%{http_code}\n' https://www.theimis.com/

log "========== 6. DATA INTEGRITY (marks NOT lost) =========="
DB_USER=$(grep '^DB_USER=' .env | cut -d= -f2 | tr -d ' \r')
DB_PASS=$(grep '^DB_PASS=' .env | cut -d= -f2 | tr -d ' \r')
DB_NAME=$(grep '^DB_NAME=' .env | cut -d= -f2 | tr -d ' \r')
mysql -u"${DB_USER}" -p"${DB_PASS}" -e "
SELECT 'institutions' AS tbl, COUNT(*) AS cnt FROM institutions
UNION ALL SELECT 'learners_inst3', COUNT(*) FROM learners WHERE institution_id=3
UNION ALL SELECT 'marks_inst3', COUNT(*) FROM exam_marks_records WHERE institution_id=3
UNION ALL SELECT 'marks_batch81', COUNT(*) FROM exam_marks_records WHERE institution_id=3 AND batch_id=81;
" "${DB_NAME}" 2>/dev/null || log "DB query skipped"

log "========== 7. AUTO-RECOVERY CRON =========="
cat > "${APP_DIR}/deploy/health-check-cron.sh" << 'CRONEOF'
#!/usr/bin/env bash
STAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
R="$(curl -sf --max-time 30 -H 'X-Forwarded-Proto: https' http://127.0.0.1:5002/api/health 2>/dev/null || echo '')"
if [[ -z "$R" ]]; then
  echo "[$STAMP] FAIL restart" >> /var/log/imis_health.log
  pm2 reload imis --update-env 2>/dev/null || pm2 restart imis --update-env
  systemctl restart nginx
else
  echo "[$STAMP] OK" >> /var/log/imis_health.log
fi
CRONEOF
chmod +x "${APP_DIR}/deploy/health-check-cron.sh"
(crontab -l 2>/dev/null | grep -v health-check-cron; echo '*/5 * * * * /var/www/imis/deploy/health-check-cron.sh >> /var/www/imis/logs/health-cron.log 2>&1') | crontab -

log "========== DONE =========="
log "If local tests show 200 but browser still times out:"
log "  → Open Hostinger hPanel → VPS → Security → Firewall"
log "  → Add ACCEPT rules: TCP 22, 80, 443 from Anywhere (0.0.0.0/0)"
log "  → Activate firewall group. Wait 5 minutes."
log "  → This is the #1 cause of ERR_CONNECTION_TIMED_OUT when console works."
