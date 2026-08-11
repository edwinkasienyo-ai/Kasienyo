#!/bin/bash
set -euo pipefail
ROOT=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')
echo "Removing bootstrap Default Institution if present..."
docker exec imis_db mysql -uroot -p"$ROOT" -e "
DELETE FROM iims_school_system.institutions WHERE institution_code='DEFAULT' OR institution_name='Default Institution';
SELECT COUNT(*) AS institutions FROM iims_school_system.institutions;
SELECT id, institution_name, institution_code FROM iims_school_system.institutions ORDER BY id;"
