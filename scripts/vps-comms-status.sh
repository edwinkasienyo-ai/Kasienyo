#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
ROOT="$(grep '^MYSQL_ROOT_PASSWORD=' .env | cut -d= -f2- | tr -d '\r')"
echo "--- all comms tables ---"
docker exec imis_db mysql -uroot -p"$ROOT" iims_school_system -N -e "SHOW TABLES LIKE 'comms%';" || echo no_comms_tables
echo "--- comms_messages institution 3 ---"
docker exec imis_db mysql -uroot -p"$ROOT" iims_school_system -e "SELECT id,status,recipient_phone,LEFT(last_error,60) err,attempt_count FROM comms_messages WHERE institution_id=3 ORDER BY id DESC LIMIT 15;" || echo messages_fail
echo "--- provider status ---"
docker exec imis_db mysql -uroot -p"$ROOT" iims_school_system -e "SELECT id,status,last_seen_at FROM comms_providers WHERE institution_id=3;" || echo provider_fail
