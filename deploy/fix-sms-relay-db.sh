#!/usr/bin/env bash
set -euo pipefail
ROOT="$(grep '^MYSQL_ROOT_PASSWORD=' /var/www/imis/.env | tail -1 | cut -d= -f2- | tr -d '\r')"
IMIS_PASS="$(grep '^IMIS_DB_PASS=' /var/www/imis/.env | tail -1 | cut -d= -f2- | tr -d '\r')"
TOKEN="$(cat /opt/sms-relay/private_token 2>/dev/null || echo imis-token-missing)"
docker exec imis_db mysql -uroot -p"${ROOT}" -e "CREATE DATABASE IF NOT EXISTS sms_gateway CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL PRIVILEGES ON sms_gateway.* TO 'imis_app'@'%'; FLUSH PRIVILEGES;"
cat > /opt/sms-relay/config.yml <<EOF
gateway:
  mode: private
  private_token: "${TOKEN}"
  upstream_url: https://api.sms-gate.app/upstream/v1
database:
  host: imis_db
  port: 3306
  user: imis_app
  password: "${IMIS_PASS}"
  database: sms_gateway
  timezone: UTC
http:
  listen: 0.0.0.0:3000
  proxies:
    - "127.0.0.1"
    - "172.16.0.0/12"
  api:
    host: www.theimis.com
    path: /api
cache:
  url: memory://
pubsub:
  url: memory://
EOF
chmod 644 /opt/sms-relay/config.yml
docker rm -f sms-gateway 2>/dev/null || true
docker run -d --name sms-gateway --restart unless-stopped --network imis_imis_network -p 127.0.0.1:8081:3000 -v /opt/sms-relay/config.yml:/app/config.yml:ro ghcr.io/android-sms-gateway/server:latest
for i in $(seq 1 25); do
  if curl -sf http://127.0.0.1:8081/health >/dev/null 2>&1; then
    echo relay_ok
    curl -sf http://127.0.0.1:8081/health
    echo
    curl -sfk https://www.theimis.com/sms-relay/health && echo && echo https_ok
    exit 0
  fi
  sleep 3
done
echo relay_fail
docker logs sms-gateway --tail 8
exit 1
