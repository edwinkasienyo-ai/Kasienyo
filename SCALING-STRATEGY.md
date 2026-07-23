# Scaling Strategy — IMIS Basic Education

## Phase 1 — Single VPS (current, rev134)

- **8GB / 2 vCPU** Hostinger Ubuntu 24.04
- PM2 cluster ×2 (`PM2_INSTANCES=2`)
- MySQL pool 20 connections + Redis (rate limits, JWT blacklist, SMS queue, 60s dashboard cache)
- **Capacity:** ~**150–250 concurrent dashboard users** (light/medium use; examinations PDF generation reduces headroom)

## Phase 2 — Vertical + Redis

- Upgrade to 16GB VPS
- Dedicated Redis (or Upstash)
- Read replica for reporting queries (optional)
- **Capacity:** ~400 concurrent users

## Phase 3 — Horizontal

```
                    ┌─────────────┐
   Users ─────────► │   Nginx LB  │
                    └──────┬──────┘
              ┌────────────┼────────────┐
              ▼            ▼            ▼
         Node :5002   Node :5003   Node :5004
              └────────────┼────────────┘
                           ▼
                    MySQL primary
                    Redis (sessions, rate limit, SMS queue)
```

Requirements:

- Sticky sessions **or** JWT-only (current) + Redis blacklist
- Shared `uploads/` (NFS or object storage)
- Single writer MySQL; read replicas for analytics

## Phase 4 — Managed services

- RDS / PlanetScale for MySQL
- S3-compatible storage for uploads/templates
- Managed Redis (Upstash/ElastiCache)
- CDN for static assets (`public/`)

## Module-specific notes

| Module | Bottleneck | Scale lever |
|--------|------------|-------------|
| Templates | Disk I/O + preview render | Preview cache, CDN |
| Examinations / PDF | CPU | Queue workers (BullMQ + Redis) |
| SMS / OTP | External API | Redis queue + dead-letter retry |
| Dashboard | Static assets | Nginx gzip + long cache headers |

## Monitoring

- `pm2 monit`, `scripts/pm2-health-watch.sh`
- `/api/health`, `/api/health/db`, `/api/health/messaging`
- Stress: `node scripts/stress-test.js`
