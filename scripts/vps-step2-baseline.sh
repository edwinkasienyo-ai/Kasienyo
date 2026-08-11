#!/usr/bin/env bash
set -euo pipefail
DBPASS="wli6xhlF1hDiUA5rzK1wXjoQ"
Q="SELECT COUNT(*) AS c FROM exam_marks_records WHERE institution_id = 3"

echo "=== 2a FROM imis_app container (Node/mysql2, DB_HOST=db) ==="
docker exec imis_app sh -c 'node -e "
const t0=Date.now();
const mysql=require(\"mysql2/promise\");
(async()=>{
  const c=await mysql.createConnection({host:process.env.DB_HOST||\"db\",port:3306,user:process.env.DB_USER||\"imis_app\",password:process.env.DB_PASS,database:process.env.DB_NAME||\"iims_school_system\"});
  const [r]=await c.query(\"SELECT COUNT(*) AS c FROM exam_marks_records WHERE institution_id = 3\");
  await c.end();
  console.log(\"count=\",r[0].c,\"elapsed_ms=\",Date.now()-t0);
})().catch(e=>{console.error(e.message);process.exit(1);});
"' 2>&1

echo ""
echo "=== 2a FROM imis_db container (same Docker network as app) ==="
docker exec imis_db sh -c "time mysql -uimis_app -p${DBPASS} iims_school_system -e '${Q};'" 2>&1

echo ""
echo "=== 2a FROM host via 127.0.0.1:3306 ==="
if command -v mysql >/dev/null && mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -e "${Q};" 2>/dev/null; then
  time mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -e "${Q};" 2>&1
else
  echo "HOST MYSQL UNREACHABLE on 127.0.0.1:3306 (port not published yet — will add in Step 3a)"
fi

echo ""
echo "=== 2b resource limits ==="
echo -n "imis_app: memory_bytes nano_cpus = "
docker inspect imis_app --format '{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}}'
echo -n "imis_db: memory_bytes nano_cpus = "
docker inspect imis_db --format '{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}}'

echo ""
echo "=== 2c network mode ==="
docker inspect imis_app --format 'NetworkMode={{.HostConfig.NetworkMode}}'
