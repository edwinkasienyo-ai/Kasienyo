#!/usr/bin/env bash
# Step 3a-3h PM2 migration — run on VPS
set -euo pipefail
cd /var/www/imis
DBPASS="wli6xhlF1hDiUA5rzK1wXjoQ"

echo "========== 3a: docker port imis_db =========="
docker port imis_db 2>&1 || true
if ! docker port imis_db 2>/dev/null | grep -q 3306; then
  echo "Adding 127.0.0.1:3306:3306 to imis_db in docker-compose.prod.yml"
  if ! grep -q '127.0.0.1:3306:3306' docker-compose.prod.yml; then
    sed -i '/container_name: imis_db/a\    ports:\n      - "127.0.0.1:3306:3306"' docker-compose.prod.yml
  fi
  docker compose -f docker-compose.prod.yml up -d db
  sleep 5
  docker port imis_db
fi

echo ""
echo "========== 3a-redis: check redis reachability for host PM2 =========="
docker port imis_redis 2>&1 || true
if ! docker port imis_redis 2>/dev/null | grep -q 6379; then
  echo "Publishing redis for host PM2..."
  if ! grep -q '127.0.0.1:6379:6379' docker-compose.prod.yml; then
    sed -i '/container_name: imis_redis/a\    ports:\n      - "127.0.0.1:6379:6379"' docker-compose.prod.yml
  fi
  docker compose -f docker-compose.prod.yml up -d redis
  sleep 3
  docker port imis_redis
fi

echo ""
echo "========== 3b: update PM2 .env DB + REDIS =========="
cp -a .env .env.pre-pm2-migration.bak
grep -q '^DB_HOST=' .env && sed -i 's/^DB_HOST=.*/DB_HOST=127.0.0.1/' .env || echo 'DB_HOST=127.0.0.1' >> .env
grep -q '^DB_PORT=' .env && sed -i 's/^DB_PORT=.*/DB_PORT=3306/' .env || echo 'DB_PORT=3306' >> .env
grep -q '^DB_NAME=' .env && sed -i 's/^DB_NAME=.*/DB_NAME=iims_school_system/' .env || echo 'DB_NAME=iims_school_system' >> .env
grep -q '^DB_USER=' .env && sed -i 's/^DB_USER=.*/DB_USER=imis_app/' .env || echo 'DB_USER=imis_app' >> .env
grep -q '^DB_PASS=' .env && sed -i "s/^DB_PASS=.*/DB_PASS=${DBPASS}/" .env || echo "DB_PASS=${DBPASS}" >> .env
grep -q '^REDIS_URL=' .env && sed -i 's|^REDIS_URL=.*|REDIS_URL=redis://127.0.0.1:6379|' .env || echo 'REDIS_URL=redis://127.0.0.1:6379' >> .env
echo "DB keys now:" 
grep -E '^DB_|^REDIS_URL=' .env | sed 's/DB_PASS=.*/DB_PASS=***REDACTED***/'

echo ""
echo "========== 3c: verify counts BEFORE stop =========="
mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -N -e \
  "SELECT 'institutions', COUNT(*) FROM institutions; SELECT 'users', COUNT(*) FROM users; SELECT 'marks', COUNT(*) FROM exam_marks_records;"

echo ""
echo "========== save password baselines for 3e =========="
mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -N -e \
  "SELECT id, username, password_hash, updated_at FROM users WHERE id IN (47,1,42,48,49,50);" > /tmp/pw-baseline-pre-pm2.txt
cat /tmp/pw-baseline-pre-pm2.txt

echo ""
echo "========== 3d: stop imis_app, start PM2 =========="
docker stop imis_app
pm2 delete imis 2>/dev/null || true
cd /var/www/imis
pm2 start ecosystem.config.js --env production
pm2 save
sleep 15
curl -s -m 15 http://127.0.0.1:5002/api/health || curl -s -m 15 -H 'X-Forwarded-Proto: https' http://127.0.0.1:5002/api/health
echo ""

echo ""
echo "========== 3e: password hash check after restart =========="
mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -N -e \
  "SELECT id, username, password_hash, updated_at FROM users WHERE id IN (47,1,42,48,49,50);"
echo "--- diff vs baseline ---"
mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -N -e \
  "SELECT id, username, password_hash, updated_at FROM users WHERE id IN (47,1,42,48,49,50);" > /tmp/pw-after-pm2.txt
diff /tmp/pw-baseline-pre-pm2.txt /tmp/pw-after-pm2.txt && echo "NO PASSWORD CHANGES" || echo "PASSWORD CHANGE DETECTED"

echo ""
echo "========== 3f: Joel marks + Wanyama users =========="
mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -N -e \
  "SELECT COUNT(*) AS joel_marks FROM exam_marks_records WHERE institution_id=3;"
mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -e \
  "SELECT id, username, full_name, role FROM users WHERE institution_id=4 ORDER BY id;"

echo ""
echo "========== 3g: PM2 timing (host Node mysql2) =========="
cd /var/www/imis
node -e "
require('dotenv').config();
const t0=Date.now();
const mysql=require('mysql2/promise');
(async()=>{
  const c=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,password:process.env.DB_PASS,database:process.env.DB_NAME});
  const [r]=await c.query('SELECT COUNT(*) AS c FROM exam_marks_records WHERE institution_id = 3');
  await c.end();
  console.log('count=',r[0].c,'elapsed_ms=',Date.now()-t0);
})().catch(e=>{console.error(e.message);process.exit(1);});
" 2>&1

echo ""
echo "========== 3h: disable imis_app auto-restart =========="
docker update --restart=no imis_app
docker ps -a --filter name=imis_app --format '{{.Names}} {{.Status}} {{.State}}'
pm2 list
