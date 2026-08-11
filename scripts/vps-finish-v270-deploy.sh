#!/bin/sh
set -eu
APP=imis_app
WEB=/var/www/imis/public
TMP=/tmp/imis-v270

mkdir -p "$TMP"
cp "$WEB/js/imis-exam-workflow-pipeline.js" "$TMP/" 2>/dev/null || true
cp "$WEB/js/imis-marks-entry-wizard.js" "$TMP/" 2>/dev/null || true
cp "$WEB/dashboard.html" "$TMP/" 2>/dev/null || true

for f in imis-exam-workflow-pipeline.js imis-marks-entry-wizard.js; do
  test -f "/tmp/$f" || { echo "Missing /tmp/$f — scp first"; exit 1; }
  docker cp "/tmp/$f" "$APP:/app/public/js/$f"
  cp "/tmp/$f" "$WEB/js/$f"
done
test -f /tmp/dashboard.html || { echo "Missing /tmp/dashboard.html"; exit 1; }
docker cp /tmp/dashboard.html "$APP:/app/public/dashboard.html"
cp /tmp/dashboard.html "$WEB/dashboard.html"

# nginx inside docker
if test -f /var/www/imis/deploy/nginx-docker.conf; then
  docker cp /var/www/imis/deploy/nginx-docker.conf imis_nginx:/etc/nginx/conf.d/default.conf 2>/dev/null || true
  docker exec imis_nginx nginx -t && docker exec imis_nginx nginx -s reload || true
fi

# host nginx
if test -f /var/www/imis/deploy/nginx-host-ssl-proxy.conf; then
  cp /var/www/imis/deploy/nginx-host-ssl-proxy.conf /etc/nginx/sites-available/imis 2>/dev/null || true
  nginx -t && systemctl reload nginx || true
fi

docker restart "$APP"
sleep 8
docker exec "$APP" grep -o '270-wizard-batch-fix' /app/public/dashboard.html | head -1
docker exec "$APP" grep -o 'imis_me_wizard_v270' /app/public/js/imis-marks-entry-wizard.js | head -1
echo "v270 deploy complete"
