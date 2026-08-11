#!/bin/bash
# Run REV-EC migrations only (MySQL in Docker). Paste on VPS after SSH.
set -e
cd /var/www/imis

for f in sql/migrations/031_enterprise_communications.sql sql/migrations/032_formative_assessments.sql; do
  echo "=== $f ==="
  PW="$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')"
  docker exec -i imis_db mysql -uroot -p"$PW" iims_school_system < "$f"
done

docker exec imis_db mysql -uroot -p"$PW" iims_school_system -N -e \
  "SELECT table_name FROM information_schema.tables WHERE table_schema='iims_school_system' AND table_name IN ('enterprise_communications','enterprise_communication_inbox','formative_assessments') ORDER BY 1;"

echo MIGRATIONS_OK
