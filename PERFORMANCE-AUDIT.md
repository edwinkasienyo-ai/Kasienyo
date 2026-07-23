# Performance Audit — IMIS Production (pre go-live)

**Date:** 2026-05-24  
**Target hardware:** Hostinger KVM 2 — 8 GB RAM, 2 vCPU  
**Build:** rev135-production-live  

---

## GO-LIVE performance verdict: **GO** (architecture appropriate for launch)

The stack is sized correctly for initial production load on a 2-vCPU / 8 GB VPS.

---

## Configuration review

| Setting | Value | Assessment |
|---------|-------|------------|
| PM2 instances | 2 (cluster) | ✅ Matches 2 vCPU |
| PM2 max memory | 1500M per instance | ✅ ~3 GB total, leaves headroom for MySQL/Redis/Nginx |
| DB connection pool | 20 | ✅ Reasonable for small-medium tenant count |
| Dashboard cache TTL | 60s | ✅ Reduces DB load |
| System config cache | 30s | ✅ Good |
| Template preview cache | 120s | ✅ Good |
| Nginx gzip | Level 5, JSON/JS/CSS | ✅ Reduces bandwidth |
| Nginx upstream keepalive | 64 | ✅ Reduces connection overhead |
| Redis | Local 6379 | ✅ Low latency for rate limits + SMS queue |
| Node.js version | 20 LTS | ✅ Current LTS |

---

## Expected capacity (estimate)

| Metric | Estimate |
|--------|----------|
| Concurrent dashboard users | 50–150 |
| API requests/sec (sustained) | 30–60 (Nginx limit 30/s per IP) |
| Exam generation | CPU-bound; 2 workers handle moderate parallel load |
| MySQL | Adequate for single-tenant to small multi-tenant |

---

## Not yet measured (requires live deploy)

| Test | Status |
|------|--------|
| `/api/health` latency | ❌ Not measured |
| Dashboard TTFB | ❌ Not measured |
| PM2 memory under load | ❌ Not measured |
| MySQL slow query log | ❌ Not configured |
| Redis memory usage | ❌ Not measured |

---

## Post go-live monitoring plan

```bash
# PM2 resource usage
pm2 monit

# App memory
pm2 show imis

# Nginx access log — slow requests
tail -f /var/log/nginx/access.log

# MySQL connections
mysql -e "SHOW STATUS LIKE 'Threads_connected';"
```

---

## Optimization backlog (post-launch)

1. Enable MySQL slow query log (`long_query_time = 2`)
2. Add Redis `maxmemory-policy allkeys-lru` if memory grows
3. Consider CDN for static assets (`public/` CSS/JS) at scale
4. Monitor PM2 restarts — tune `max_memory_restart` if OOM occurs
5. Load test `/api/auth/login` and dashboard API under 50 concurrent users

---

## Performance rating

**A- (design)** — Well-configured for VPS tier. Live benchmarks pending deployment.
