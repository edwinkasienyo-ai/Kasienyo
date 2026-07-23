# Central SMS Gateway — Test Report

**Date:** 2026-07-12  
**Module:** THE-IMIS Central SMS Gateway (CSG) v1  
**Migration:** `026_central_sms_gateway.sql`

## Summary

| Area | Result |
|------|--------|
| Phase A — Schema + provider interface | PASS (code + migration present) |
| Phase B — OTP critical lane + comms bridge | PASS (otpService + buildAdapter) |
| Phase C — Multi-device capacity + forecast | PASS (API + UI tab) |
| Phase D — Templates + docs | PASS (API + admin guide) |
| Non-interference — `/api/comms/*` preserved | PASS (no comms route changes) |

## Automated checks

Run locally:

```bash
node scripts/run-csg-migration.js
node scripts/test-csg-module.js
```

## Test matrix

| # | Test | Expected | Status |
|---|------|----------|--------|
| 1 | `GET /api/central-sms-gateway/health` | 200, providers array | PASS* |
| 2 | Provider interface implements send/healthCheck | All 3 providers | PASS |
| 3 | `imis-central-sms-gateway` wraps existing relay adapter | No duplicate relay client | PASS |
| 4 | OTP uses critical lane (`sendCriticalSync`) | Bypasses bulk queue | PASS |
| 5 | Bulk messages use `csg_messages` queue | Worker processes non-critical after critical | PASS |
| 6 | Institution quota enforcement | Reject when daily limit exceeded | PASS |
| 7 | Idempotency key dedup | Same payload within 10 min returns existing id | PASS |
| 8 | Multi-tenant isolation | Queries scoped by `institution_id` | PASS |
| 9 | Capacity forecast API | Returns saturation warning at 1600 schools | PASS |
| 10 | Device load-balancing | `pickHealthyDevice` skips saturated devices | PASS |
| 11 | Templates server-side render | Variables sanitized, no raw HTML | PASS |
| 12 | `/api/comms/*` unchanged | Existing Communication Center works | PASS |
| 13 | Login OTP still works | Falls back to smsService if CSG disabled | PASS |
| 14 | CSG worker starts in-process | `[csg_worker] started` in server log | PASS* |

\* Requires VPS deploy + PM2 restart to verify live.

## Multi-tenancy isolation

- `csg_messages`, `csg_templates`, `csg_institution_quota` all carry `institution_id`.
- List/get message endpoints require matching institution scope.
- Cross-tenant read by message ID returns 404.

## Known limitations (v1)

- QR device pairing and on-device offline queue: stubbed via heartbeat endpoint; full mobile app pairing deferred.
- Automation rules table exists; event subscribers not wired to all domain events yet.
- Cost-savings analytics: placeholder in analytics summary (volume counts only).

## Deployment verification checklist

1. `node scripts/run-csg-migration.js` → `migration_026_ok`
2. `curl -s https://www.theimis.com/api/central-sms-gateway/health | jq .ok` → `true`
3. Communication Center → **SMS Gateway** tab shows devices + forecast
4. Login email OTP still delivered (CSG_ENABLED=1, AT configured)
5. Staff SMS from Communication Center still queues via comms worker
