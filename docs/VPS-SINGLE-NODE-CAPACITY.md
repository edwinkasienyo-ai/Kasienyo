# VPS single-node capacity (KVM 2: 2 vCPU, 8 GB RAM, 100 GB disk)

After Steps 1–6 (disk cleanup, MySQL/Node memory split, indexes, pool sizing, Redis cache, slow-query logging):

## Realistic capacity (honest)

| Scenario | Schools @ ~4,000 learners |
|----------|---------------------------|
| **Comfortable** | **6–8** with staggered exam windows |
| **Peak concurrent exam (same week)** | **4–5** before noticeable slowdown |
| **Hard ceiling on this VPS** | **~10** — beyond this, add dedicated DB VPS |
| **300 schools** | **Not supported** on this hardware |

## Memory split target (after deploy)

| Component | Target RAM |
|-----------|------------|
| MySQL (`innodb_buffer_pool`) | 3 GB |
| Node (Docker single process OR PM2 ×2 @ 1.5 GB) | ~3 GB |
| Redis | 256–384 MB |
| OS + nginx + headroom | ~1.5 GB |

## Deploy checklist (VPS)

```bash
# 1. Disk audit
bash scripts/vps-disk-audit.sh

# 2. Apply indexes (via migration runner or mysql client)
mysql ... < sql/migrations/034_vps_tenant_query_indexes.sql

# 3. EXPLAIN audit
node scripts/vps-index-explain-audit.js --institution_id=3 --batch_id=56

# 4. Docker stack with new limits
export MYSQL_INNODB_BUFFER_POOL=3G
docker compose -f docker-compose.prod.yml up -d --no-recreate

# 5. Confirm Redis (not in-memory fallback)
docker exec imis_app wget -qO- http://127.0.0.1:5002/api/health/live
grep '\[redis\] connected' logs/imis.out.log

# 6. Review slow queries weekly
tail -f logs/slow-queries-by-institution.log
```

## Connection math

- MySQL `max_connections=100`
- App pool: ~46 per PM2 worker × 2 = 92 (auto from `src/config/db.js`)
- ~8 connections reserved for admin, migrations, monitoring
