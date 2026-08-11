#!/bin/sh
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -N -e "SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=3 AND batch_id=56;"
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -N -e "SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=3 AND batch_id=56 AND JSON_UNQUOTE(JSON_EXTRACT(metadata_json,'$.source'))='reconcile-csv-marks-joel';"
