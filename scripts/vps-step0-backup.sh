#!/bin/bash
set -euo pipefail
STAMP=$(date +%Y%m%d-%H%M%S)
BACKUP="/root/pre-migration-backup-${STAMP}.sql"
ROOT=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')
echo "Creating backup $BACKUP ..."
docker exec imis_db mysqldump -uroot -p"$ROOT" --single-transaction --routines --triggers iims_school_system > "$BACKUP"
gzip "$BACKUP"
ls -lh "/root/pre-migration-backup-${STAMP}.sql.gz"
echo "BACKUP_FILE=/root/pre-migration-backup-${STAMP}.sql.gz"
