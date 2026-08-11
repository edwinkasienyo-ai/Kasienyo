#!/bin/bash
ROOT=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')
docker exec imis_db mysql -uroot -p"$ROOT" -e "SELECT id, institution_name, institution_code FROM iims_school_system.institutions ORDER BY id;"
