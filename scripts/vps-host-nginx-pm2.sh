#!/usr/bin/env bash
set -euo pipefail
# Host nginx -> PM2 directly (docker bridge cannot reach host :5002)
CONF=/etc/nginx/sites-enabled/themis
cp -a "$CONF" "${CONF}.pre-pm2.bak"
sed -i 's|server 127.0.0.1:8080|server 127.0.0.1:5002|' "$CONF"
grep -A4 'upstream imis_node' "$CONF"
nginx -t
systemctl reload nginx
sleep 2
curl -s -m 10 -k https://127.0.0.1/api/health -H 'Host: www.theimis.com'
echo ""
