# Enterprise Dashboard Audit — rev132

**Date:** 2026-05-24

## Spec compliance (rev130/131)

| Requirement | Status |
|-------------|--------|
| 2×2 chart grid + KPI row | ✅ Institution & enterprise scopes |
| Level population chips (rev131) | ✅ `population_by_level` |
| Security alerts blink | ✅ Deferred 1s, `blink: true` on critical alerts |
| SMS/OTP in System Health (not main dash) | ✅ System Config → Health tab |
| Single summary API on load | ✅ Fixed rev132 — no registrar-options on init |
| Autorefresh ≥30s, idle 60s | ✅ Fixed rev132 |

## Performance

- Skeleton first paint: `renderDashboardAnalyticsSkeleton()` on load
- Client cache: 60s (`DASHBOARD_SUMMARY_CACHE_MS`)
- Server Redis cache: 30s
- Deferred: alerts, institution picker, admission ribbon uses cache

## Issues fixed rev132

- Aggressive 5s autorefresh → 30s + idle gate
- Extra `/api/users/registrar-options` on SSD institution dash → batched in summary
- Duplicate admission ribbon `/api/dashboard/summary` poll → uses summary cache
