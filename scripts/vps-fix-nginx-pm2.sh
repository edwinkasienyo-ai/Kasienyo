#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
GW=$(docker network inspect imis_imis_network -f '{{range .IPAM.Config}}{{.Gateway}}{{end}}')

# PM2 behind nginx: avoid HTTPS redirect loop on internal proxy
grep -q '^FORCE_HTTPS=' .env && sed -i 's/^FORCE_HTTPS=.*/FORCE_HTTPS=false/' .env || echo 'FORCE_HTTPS=false' >> .env
pm2 reload imis --update-env
sleep 10

sed -i "s|server app:5002;|server ${GW}:5002;|" deploy/nginx-docker.conf
docker exec imis_nginx nginx -t
docker exec imis_nginx nginx -s reload
sleep 2

echo "PM2 direct:"; curl -s -m 5 http://127.0.0.1:5002/api/health; echo
echo "Via docker nginx:"; curl -s -m 10 -H 'Host: www.theimis.com' http://127.0.0.1/api/health 2>/dev/null || curl -s -m 10 http://127.0.0.1/api/health; echo
