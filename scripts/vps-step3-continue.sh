#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis
DBPASS="wli6xhlF1hDiUA5rzK1wXjoQ"

echo "=== redis port conflict check ==="
ss -tlnp | grep 6379 || netstat -tlnp 2>/dev/null | grep 6379 || true
docker ps -a --filter name=imis_redis --format '{{.Names}} {{.Status}}'
docker port imis_db
docker port imis_redis 2>&1 || true

echo ""
echo "=== fix redis: remove host port bind if 6379 taken, use docker network alias via host gateway ==="
# If imis_redis is exited, start without port publish (internal only)
if grep -q '127.0.0.1:6379:6379' docker-compose.prod.yml; then
  sed -i '/127.0.0.1:6379:6379/d' docker-compose.prod.yml
  sed -i '/container_name: imis_redis/{n;/ports:/d;}' docker-compose.prod.yml 2>/dev/null || true
fi
docker compose -f docker-compose.prod.yml up -d redis
sleep 3
docker ps --filter name=imis_redis --format '{{.Names}} {{.Status}}'

# Use host's existing redis if listening, else docker IP
REDIS_IP=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' imis_redis 2>/dev/null || echo "")
echo "imis_redis container IP: ${REDIS_IP}"
if ss -tlnp | grep -q '127.0.0.1:6379'; then
  REDIS_URL="redis://127.0.0.1:6379"
  echo "Using host redis on 127.0.0.1:6379"
elif [ -n "$REDIS_IP" ]; then
  REDIS_URL="redis://${REDIS_IP}:6379"
  echo "Using docker redis IP: $REDIS_URL"
else
  REDIS_URL="redis://127.0.0.1:6379"
fi

echo ""
echo "========== 3b: update .env =========="
cp -a .env .env.pre-pm2-migration.bak 2>/dev/null || true
for kv in "DB_HOST=127.0.0.1" "DB_PORT=3306" "DB_NAME=iims_school_system" "DB_USER=imis_app" "DB_PASS=${DBPASS}"; do
  key="${kv%%=*}"
  grep -q "^${key}=" .env && sed -i "s|^${key}=.*|${kv}|" .env || echo "$kv" >> .env
done
grep -q '^REDIS_URL=' .env && sed -i "s|^REDIS_URL=.*|REDIS_URL=${REDIS_URL}|" .env || echo "REDIS_URL=${REDIS_URL}" >> .env
grep -E '^DB_|^REDIS_URL=' .env | sed 's/DB_PASS=.*/DB_PASS=***REDACTED***/'

echo ""
echo "========== 3c: verify counts =========="
COUNTS=$(mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -N -e \
  "SELECT COUNT(*) FROM institutions; SELECT COUNT(*) FROM users; SELECT COUNT(*) FROM exam_marks_records;")
echo "$COUNTS"
INST=$(echo "$COUNTS" | sed -n '1p')
USERS=$(echo "$COUNTS" | sed -n '2p')
MARKS=$(echo "$COUNTS" | sed -n '3p')
if [ "$INST" != "4" ] || [ "$USERS" != "54" ] || [ "$MARKS" != "56926" ]; then
  echo "STOP: counts mismatch institutions=$INST users=$USERS marks=$MARKS"
  exit 1
fi
echo "Counts OK"

mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -N -e \
  "SELECT id, username, password_hash, updated_at FROM users WHERE id IN (47,1,42,48,49,50);" > /tmp/pw-baseline-pre-pm2.txt

echo ""
echo "========== 3d: stop imis_app, start PM2 =========="
docker stop imis_app 2>/dev/null || true
pm2 delete imis 2>/dev/null || true
pm2 start ecosystem.config.js --env production
pm2 save
sleep 20
echo "health:"
curl -s -m 15 http://127.0.0.1:5002/api/health; echo

echo ""
echo "========== 3e =========="
mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -N -e \
  "SELECT id, username, password_hash, updated_at FROM users WHERE id IN (47,1,42,48,49,50);" | tee /tmp/pw-after-pm2.txt
diff /tmp/pw-baseline-pre-pm2.txt /tmp/pw-after-pm2.txt && echo "NO PASSWORD CHANGES" || { echo "PASSWORD CHANGE DETECTED"; exit 1; }

echo ""
echo "========== 3f =========="
mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -N -e \
  "SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=3;"
mysql -h 127.0.0.1 -P 3306 -uimis_app -p"${DBPASS}" iims_school_system -e \
  "SELECT id, username, full_name, role FROM users WHERE institution_id=4 ORDER BY id;"

echo ""
echo "========== 3g PM2 timing =========="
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
"

echo ""
echo "========== 3h =========="
docker update --restart=no imis_app
docker ps -a --filter name=imis_app --format '{{.Names}} {{.Status}}'
pm2 list
