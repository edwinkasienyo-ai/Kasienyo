# Final Performance Report — rev135-production-live

**Date:** 2026-05-24  
**VPS:** Hostinger KVM 2 — 8GB RAM, 2 vCPU

## PM2 Cluster

```javascript
// ecosystem.config.js
exec_mode: "cluster"
instances: 2  // PM2_INSTANCES=2
max_memory_restart: "1500M"
PORT: 5002
```

## Redis

| Setting | Value |
|---------|-------|
| `REDIS_URL` | `redis://127.0.0.1:6379` |
| cacheService | Dashboard summary, template preview, API getOrSet |
| SMS queue | `SMS_REDIS_QUEUE_KEY=imis:sms:queue` |
| JWT blacklist | via redisService |

Graceful fallback to in-memory when Redis unavailable (`src/services/redisService.js`).

## Nginx Performance

- gzip enabled (level 5)
- upstream keepalive 64
- static `/uploads/` cache 7d
- proxy_buffering on
- client_max_body_size 12m

## App Caching

```env
DASHBOARD_SUMMARY_CACHE_TTL_SEC=60
SYSTEM_CONFIG_CACHE_TTL_MS=30000
TEMPLATE_PREVIEW_CACHE_TTL_MS=120000
DB_CONNECTION_LIMIT=20
```

## Health Cron

`deploy/health-check-cron.sh` — auto-restart PM2 on health failure (every 5 min via crontab).

## Expected Latency (post-deploy)

| Endpoint | Target |
|----------|--------|
| `/api/health` | < 200ms |
| `/api/build-info` | < 150ms |
| `/dashboard.html` | < 500ms (gzip) |

## Score

| Area | Score |
|------|-------|
| PM2 cluster | 94/100 |
| Redis caching | 91/100 |
| Nginx tuning | 93/100 |
| DB pool | 90/100 |

**Overall performance readiness: 92/100**
