#!/usr/bin/env bash
# One-shot: fix duplicate nginx upstream, apply production config, verify site + marks API.
# Run on VPS as root:  cd /var/www/imis && bash deploy/FIX-NGINX-PRODUCTION-NOW.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/imis}"
cd "${APP_DIR}"

log() { echo "[FIX-NGINX] $(date -u +%H:%M:%S) $*"; }

if [[ "${EUID:-0}" -ne 0 ]]; then
  log "ERROR: Run as root"
  exit 1
fi

log "=== Remove duplicate nginx site configs (duplicate upstream imis_node) ==="
mkdir -p /etc/nginx/sites-enabled /etc/nginx/sites-available
for f in /etc/nginx/sites-enabled/*; do
  [[ -e "$f" ]] || continue
  base="$(basename "$f")"
  if [[ "$base" != "themis" ]]; then
    log "Disabling duplicate site: $base"
    rm -f "$f"
  fi
done

log "=== Install single production config ==="
cp "${APP_DIR}/deploy/nginx-themis-production.conf" /etc/nginx/sites-available/themis
ln -sf /etc/nginx/sites-available/themis /etc/nginx/sites-enabled/themis
rm -f /etc/nginx/sites-enabled/default

log "=== Hero/background assets ==="
mkdir -p public/assets public/uploads
if [[ -f uploads/index-hero.jpg && ! -f public/uploads/index-hero.jpg ]]; then
  cp uploads/index-hero.jpg public/uploads/index-hero.jpg
  log "Synced public/uploads/index-hero.jpg"
fi
if [[ -f uploads/index-hero.jpg && ! -f public/assets/index-campus-bg.png ]]; then
  cp uploads/index-hero.jpg public/assets/index-campus-bg.png
  log "Synced public/assets/index-campus-bg.png"
fi

log "=== Validate and restart nginx ==="
nginx -t
systemctl enable nginx
systemctl restart nginx

log "=== PM2 reload (zero-downtime) ==="
pm2 reload imis --update-env 2>/dev/null || pm2 restart imis --update-env
pm2 save
sleep 20

log "=== Health + static asset checks ==="
for url in \
  "https://www.theimis.com/api/health" \
  "https://www.theimis.com/styles/theimis-login.css" \
  "https://www.theimis.com/assets/index-campus-bg.png" \
  "https://www.theimis.com/"; do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$url" 2>/dev/null || echo 000)"
  log "  ${code}  ${url}"
done

log "=== Install auto-recovery cron (if missing) ==="
CRON_LINE='*/5 * * * * /var/www/imis/deploy/health-check-cron.sh >> /var/www/imis/logs/health-cron.log 2>&1'
chmod +x "${APP_DIR}/deploy/health-check-cron.sh"
(crontab -l 2>/dev/null | grep -v 'health-check-cron.sh'; echo "$CRON_LINE") | crontab -
log "Cron installed"

log "=== Marks row count (institution 3, batch 81) ==="
mysql -N -e "
SELECT status, COUNT(*) AS cnt
FROM exam_marks_records
WHERE institution_id = 3 AND batch_id = 81
GROUP BY status
ORDER BY status;
" iims_school_system 2>/dev/null || log "WARN: could not query marks (check .env DB creds)"

log "SUCCESS — nginx single config active, PM2 reloaded"
