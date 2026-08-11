#!/bin/bash
set -e
cd /var/www/imis
get_env() {
  grep -E "^$1=" .env | head -1 | cut -d= -f2- | sed 's/^"\(.*\)"$/\1/' | tr -d '\r'
}
H=$(get_env DB_HOST)
U=$(get_env DB_USER)
P=$(get_env DB_PASSWORD)
if [ -z "$P" ]; then P=$(get_env DB_PASS); fi
N=$(get_env DB_NAME)
H=${H:-localhost}
echo "=== Migration 035 on db $N @ $H ==="
MYSQL_PWD="$P" mysql -h "$H" -u "$U" "$N" < sql/migrations/035_public_resource_library.sql
echo MIGRATION_OK
MYSQL_PWD="$P" mysql -h "$H" -u "$U" "$N" -e "SHOW TABLES LIKE 'public_resource_library';"
mkdir -p storage/public-resources
chmod 775 storage/public-resources
ls -la storage/public-resources
echo "=== PM2 restart ==="
pm2 restart imis
sleep 3
pm2 status imis
echo "=== Curl tests ==="
curl -s -o /dev/null -w "resources.html HTTP %{http_code}\n" http://127.0.0.1:5002/resources.html
curl -s -w "\nAPI HTTP %{http_code}\n" http://127.0.0.1:5002/api/public/resource-library | head -c 600
echo