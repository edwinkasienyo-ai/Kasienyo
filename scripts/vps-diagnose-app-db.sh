#!/bin/bash
set -euo pipefail
echo "========== 1a. imis_app DB env (live container) =========="
docker exec imis_app env | grep -iE 'DB_|DATABASE|MYSQL' | sort

echo ""
echo "========== 1c. All databases on imis_db =========="
ROOT=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD | tr -d '\r')
docker exec imis_db mysql -uroot -p"$ROOT" -e "SHOW DATABASES;"

echo ""
echo "========== 1d. Docker network (imis_app + imis_db) =========="
NET=$(docker inspect imis_app --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}')
echo "Network: $NET"
docker network inspect "$NET" --format '{{range .Containers}}{{.Name}} -> {{.IPv4Address}}{{"\n"}}{{end}}' | grep -E 'imis_app|imis_db|imis_redis' || true

echo ""
echo "DB_HOST from app env:"
DB_HOST=$(docker exec imis_app printenv DB_HOST 2>/dev/null || echo db)
echo "DB_HOST=$DB_HOST"
docker exec imis_app getent hosts "$DB_HOST" 2>/dev/null || docker exec imis_app nslookup "$DB_HOST" 2>/dev/null | head -6 || true

echo ""
echo "========== App-side DB probe (same pool as server.js) =========="
docker exec imis_app node -e "
require('dotenv').config();
const mysql=require('mysql2/promise');
(async()=>{
  const cfg={
    host: process.env.DB_HOST||'db',
    port: Number(process.env.DB_PORT||3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME
  };
  console.log('Node connects with:', {host:cfg.host, port:cfg.port, user:cfg.user, database:cfg.database});
  const c=await mysql.createConnection(cfg);
  const [[u]]=await c.query('SELECT COUNT(*) n FROM users');
  const [[l]]=await c.query('SELECT COUNT(*) n FROM learners');
  const [[i]]=await c.query('SELECT COUNT(*) n FROM institutions');
  const [ssd]=await c.query(\"SELECT id,username,full_name FROM users WHERE username='952252' LIMIT 1\");
  const [inst]=await c.query('SELECT id,institution_name,institution_code FROM institutions ORDER BY id');
  console.log('Counts via app env:', {users:u.n, learners:l.n, institutions:i.n});
  console.log('SSD:', ssd[0]||null);
  console.log('Institutions:', inst);
  await c.end();
})().catch(e=>{console.error('APP DB ERROR:', e.message); process.exit(1);});
"

echo ""
echo "========== 2a. API cache headers =========="
curl -sI "https://www.theimis.com/api/health/live" | grep -iE 'HTTP/|cache|x-cache|age|cdn|cloudflare' || true
curl -sI "https://www.theimis.com/api/dashboard/learners/stats" | grep -iE 'HTTP/|cache|x-cache|age|cdn|cloudflare' || true

echo ""
echo "========== 2b. Redis =========="
docker exec imis_redis redis-cli DBSIZE 2>/dev/null || echo "no redis"
docker exec imis_redis redis-cli INFO memory 2>/dev/null | grep used_memory_human || true

echo ""
echo "========== 3a. All imis containers + nginx upstream =========="
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}' | grep -E 'imis|NAMES'
grep -r "proxy_pass" /etc/nginx/ 2>/dev/null | head -10 || docker exec imis_nginx cat /etc/nginx/conf.d/default.conf 2>/dev/null | grep -A2 proxy_pass || true

echo ""
echo "========== 3b. DNS =========="
dig +short www.theimis.com 2>/dev/null || nslookup www.theimis.com 2>/dev/null | tail -3

echo ""
echo "========== App build stamp (what code is running) =========="
curl -s "https://www.theimis.com/api/build-info" 2>/dev/null | head -c 500 || true
echo ""
docker exec imis_app printenv IIMS_BUILD_STAMP 2>/dev/null || true
docker exec imis_app wget -qO- http://127.0.0.1:5002/api/build-info 2>/dev/null | head -c 500 || true
echo ""
