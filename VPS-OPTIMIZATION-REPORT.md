# VPS Optimization Report — 8GB / 2 vCPU (rev121)

**Target:** 150–200 concurrent dashboard users on Hostinger VPS (Ubuntu 24.04, 8GB RAM, 2 CPU).

---

## Recommended stack

| Layer | Setting |
|-------|---------|
| PM2 | `cluster`, `instances: 2`, `max_memory_restart: 1500M` |
| Node | 20 LTS |
| MySQL | InnoDB buffer pool ~2G (25% RAM) |
| Redis | 256MB maxmemory, allkeys-lru (optional) |
| Nginx | gzip, keepalive 64, rate limits |

## Memory budget (8GB)

| Component | Allocation |
|-----------|------------|
| OS + Nginx | ~512 MB |
| MySQL | ~2 GB |
| Redis | ~256 MB |
| Node ×2 | ~1.5 GB each (restart at limit) |
| Headroom | ~1.5 GB |

## Throughput estimates

| Endpoint | Expected p95 (tuned) |
|----------|----------------------|
| `/api/health` | < 50 ms |
| `/api/build-info` | < 30 ms |
| `/dashboard.html` | < 200 ms (gzip) |
| `/api/templates` | < 400 ms (indexed + cache) |
| Login + OTP | < 800 ms (SMS provider dependent) |

Run `node scripts/stress-test.js --users 50` after deploy for measured numbers.

## Indexes (rev121)

- `document_templates (id, version, updated_at)`
- `otp_verifications (expiry, verified)`
- `activity_logs (created_at)`
- `sms_log (status, created_at)`

## Caching

- Template preview: `cacheService` TTL 120s (Redis or memory)
- System config: 30s in-memory overlay

## When to scale up

- Sustained CPU > 70% on both cores
- PM2 restarts > 3/hour per instance
- MySQL slow query log > 2s on template/list queries

See `SCALING-STRATEGY.md` for horizontal path.
