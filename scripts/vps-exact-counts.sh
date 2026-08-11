#!/bin/bash
ROOT=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')
docker exec imis_db mysql -uroot -p"$ROOT" -N -e "
SELECT 'users', COUNT(*) FROM iims_school_system.users
UNION ALL SELECT 'institutions', COUNT(*) FROM iims_school_system.institutions
UNION ALL SELECT 'learners', COUNT(*) FROM iims_school_system.learners
UNION ALL SELECT 'exam_marks_records', COUNT(*) FROM iims_school_system.exam_marks_records;"
