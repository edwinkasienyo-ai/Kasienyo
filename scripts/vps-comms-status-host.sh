#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
source /dev/null
DB_USER="$(grep '^DB_USER=' .env | cut -d= -f2- | tr -d '\r')"
DB_PASS="$(grep '^DB_PASS=' .env | cut -d= -f2- | tr -d '\r')"
DB_NAME="$(grep '^DB_NAME=' .env | cut -d= -f2- | tr -d '\r')"
echo "--- host mysql comms tables ---"
mysql -h127.0.0.1 -u"$DB_USER" -p"$DB_PASS" "$DB_NAME" -N -e "SHOW TABLES LIKE 'comms%';" || echo host_tables_fail
echo "--- comms_messages institution 3 ---"
mysql -h127.0.0.1 -u"$DB_USER" -p"$DB_PASS" "$DB_NAME" -e "SELECT id,status,recipient_phone,LEFT(last_error,80) err,attempt_count FROM comms_messages WHERE institution_id=3 ORDER BY id DESC LIMIT 15;" || echo host_messages_fail
echo "--- provider ---"
mysql -h127.0.0.1 -u"$DB_USER" -p"$DB_PASS" "$DB_NAME" -e "SELECT id,status,last_seen_at,LEFT(config_json,200) cfg FROM comms_providers WHERE institution_id=3;" || echo host_provider_fail
