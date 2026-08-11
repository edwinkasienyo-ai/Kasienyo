#!/bin/bash
docker exec imis_db mysql -uimis_app -pwli6xhlF1hDiUA5rzK1wXjoQ iims_school_system -N -e "
SELECT grade, stream, COUNT(id) cnt
FROM learners
WHERE institution_id=3 AND grade IN ('Grade 1','Grade 2','Grade 3')
GROUP BY grade, stream
ORDER BY grade, stream;
"
