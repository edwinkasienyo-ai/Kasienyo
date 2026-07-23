# Multi-Server Readiness (Phase 8 — Config Only)

**Status:** Prepared, **disabled in production**. No second VPS or load balancer is active.

## Current single-VPS architecture

- **App:** Docker `imis_app` (Node on port 5002)
- **DB:** Docker `imis_db` (MySQL 8.4)
- **Cache:** Docker `imis_redis` (AOF persistence)
- **Edge:** Docker `imis_nginx` (+ optional host nginx for SSL)

## Environment variables (already supported)

| Variable | Purpose | Production today |
|----------|---------|------------------|
| `DB_HOST` | Database hostname | `db` (Docker network) |
| `DB_PORT` | Database port | `3306` |
| `REDIS_URL` | Redis connection | `redis://redis:6379` |
| `STORAGE_DRIVER` | File storage backend | `local` |
| `MYSQL_INNODB_BUFFER_POOL` | MySQL memory tuning | `768M` default |

## To enable horizontal scaling later (do not run now)

1. Move MySQL to dedicated host → set `DB_HOST=db.internal.theimis.com`
2. Move Redis to dedicated host → set `REDIS_URL=redis://redis.internal:6379`
3. Ensure sessions use Redis (`src/services/redisService.js` + session store)
4. Deploy second app server with same env (minus DB container)
5. Add Nginx load balancer upstream:

```nginx
upstream imis_app_pool {
    least_conn;
    server app1:5002;
    server app2:5002;
    keepalive 64;
}
```

6. Shared uploads: switch `STORAGE_DRIVER=s3` (or NFS mount) — see `src/storage/adapter.js`

## Session requirement

Sessions must not rely on in-process memory before adding a second app instance. Redis-backed sessions with DB fallback are required (Phase 3).

## Rollback

If multi-server experiment fails, revert env to single-VPS Docker defaults and run:

```bash
docker compose -f docker-compose.prod.yml up -d
```
