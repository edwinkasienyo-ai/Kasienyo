# Performance Bottleneck Report — 2026-05-24T18:44:00.083Z

## Summary
- Health p95: **564 ms**
- Dashboard p95: **46 ms**
- Templates p95: **skipped ms**

## Observations
- `/api/health` slow — check DB pool and PM2 cluster load.

- Dashboard static delivery acceptable.

- Templates API skipped (no auth token).


## Recommendations
1. Run PM2 cluster (2 instances) on 8GB VPS with `max_memory_restart: 1500M`.
2. Set `REDIS_URL` for rate-limit + template preview cache.
3. Enable Nginx `gzip` and `limit_req` (see deploy/nginx-themis-production.conf).
