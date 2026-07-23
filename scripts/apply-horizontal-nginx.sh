#!/bin/bash
# Apply horizontal-scale nginx config on IMIS VPS.
set -euo pipefail
CONF_SRC="/var/www/imis/deploy/nginx-themis-production.conf"
CONF_DST="/etc/nginx/sites-available/theimis.com"
if [ ! -f "$CONF_SRC" ]; then
  CONF_SRC="/var/www/imis/deploy/nginx-themis-production.conf"
fi
cp "$CONF_SRC" "$CONF_DST"
rm -f /etc/nginx/sites-enabled/themis /etc/nginx/sites-enabled/default 2>/dev/null || true
ln -sf "$CONF_DST" /etc/nginx/sites-enabled/theimis.com 2>/dev/null || true
nginx -t
systemctl reload nginx
echo "Nginx horizontal LB config applied."
