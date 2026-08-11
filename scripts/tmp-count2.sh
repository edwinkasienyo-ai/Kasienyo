#!/bin/sh
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -N -e "SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=3 AND batch_id=56;"
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) g, COUNT(DISTINCT m.learner_id) l, COUNT(*) r FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id WHERE m.institution_id=3 AND m.batch_id=56 GROUP BY g ORDER BY g DESC LIMIT 12;"
