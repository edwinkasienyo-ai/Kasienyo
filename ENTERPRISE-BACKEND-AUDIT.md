# Enterprise Backend Audit — rev132

## Architecture

- Express monolith `src/app.js` + `src/server.js` bootstrap
- MySQL via mysql2 pool
- Redis optional (rate limit, JWT blacklist, cacheService)
- BullMQ/SMS async queue

## rev132 additions

- Dashboard summary Redis cache (30s)
- `curriculum_content` table + CMS routes
- `ensureRev132Indexes()` attendance/fee/admission indexes

## Critical paths verified

| Route | Auth | Module gate |
|-------|------|-------------|
| `/api/dashboard/summary` | ✅ | dashboard |
| `/api/content-management/*` | ✅ | curriculum-management |
| `/api/system/config` | ✅ | system-config |

## Recommendations

- Extract dashboard summary builder to service module (reduce app.js size)
- Add query timeout on heavy enterprise aggregations
- Wire `DASHBOARD_SUMMARY_CACHE_TTL_SEC` env to cache TTL
