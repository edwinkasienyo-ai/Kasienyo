#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
ROOT="$(grep '^MYSQL_ROOT_PASSWORD=' .env | cut -d= -f2- | tr -d '\r')"
echo "--- users ---"
docker exec imis_db mysql -uroot -p"$ROOT" sms_gateway -e "SELECT id, created_at FROM users LIMIT 20;" 2>/dev/null || echo users_fail
echo "--- devices ---"
docker exec imis_db mysql -uroot -p"$ROOT" sms_gateway -e "SELECT id, name, last_seen FROM devices LIMIT 10;" 2>/dev/null || echo devices_fail
echo "--- messages pending on relay ---"
docker exec imis_db mysql -uroot -p"$ROOT" sms_gateway -e "SELECT id, state, recipient FROM messages ORDER BY id DESC LIMIT 5;" 2>/dev/null || echo relay_messages_fail
