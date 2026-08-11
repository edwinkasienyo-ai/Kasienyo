#!/bin/bash
# Import-only retry when DB already dropped/empty and app stopped.
set -euo pipefail
IMPORT_SQL="${1:-/root/local-export-20260809-fixed.sql}"
DB_NAME="${DB_NAME:-iims_school_system}"
APP_DIR="${APP_DIR:-/var/www/imis}"
ROOT=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')
echo "Importing $IMPORT_SQL ..."
docker exec -i imis_db mysql -uroot -p"$ROOT" "$DB_NAME" < "$IMPORT_SQL"
echo "Users count:" $(docker exec imis_db mysql -uroot -p"$ROOT" -N -e "SELECT COUNT(*) FROM ${DB_NAME}.users")
echo "Learners count:" $(docker exec imis_db mysql -uroot -p"$ROOT" -N -e "SELECT COUNT(*) FROM ${DB_NAME}.learners")
docker exec imis_db mysql -uroot -p"$ROOT" -e "SELECT id, username, full_name, role FROM ${DB_NAME}.users ORDER BY id LIMIT 15;"
cd "$APP_DIR"
docker compose -f docker-compose.prod.yml up -d app 2>/dev/null || docker start imis_app
sleep 20
docker exec imis_app wget -q -O- http://127.0.0.1:5002/api/health/live && echo " HEALTH_OK" || echo " HEALTH_WARN"
docker ps --format '{{.Names}} {{.Status}}' | grep imis_
