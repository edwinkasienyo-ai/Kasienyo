#!/bin/bash
set -e
DB=$(grep -E '^DB_NAME=|^MYSQL_DATABASE=' /var/www/imis/.env 2>/dev/null | head -1 | cut -d= -f2-)
DB=${DB:-basic_education}
echo "DB=$DB"
mysql "$DB" < /var/www/imis/sql/migrations/023_learners_exam_workflow_indexes.sql
echo "--- learner indexes ---"
mysql "$DB" -N -e "SHOW INDEX FROM learners WHERE Key_name LIKE 'idx_learners_inst%';"
echo "--- nominal roll indexes ---"
mysql "$DB" -N -e "SHOW INDEX FROM exam_candidate_registrations WHERE Key_name LIKE 'idx_nom_roll%';"
