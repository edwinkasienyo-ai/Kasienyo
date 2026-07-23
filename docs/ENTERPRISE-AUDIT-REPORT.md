# THE-IMIS Enterprise Audit Report (Phases 3–13)

**Location:** `Desktop/BASIC EDUCATION` (localhost before VPS deploy)  
**Stack:** Node.js 20 + Express (`src/app.js`), vanilla JS dashboard (`public/dashboard.js`)  
**Audited:** June 2026

---

## Executive summary

THE-IMIS is a monolithic Node/Express app with a large vanilla JS dashboard. Enterprise layout folders (`config/`, `services/`, `api/`, `storage/`, `modules/`, `queues/`) were added **without breaking** existing routes or uploads.

**Primary CPU cause (fixed this pass):** dashboard polling bypassed client cache and hit `/api/dashboard/summary` (30+ parallel SQL queries) every 60s, plus a duplicate admission ribbon poll.

---

## Phase 3 — Production optimization (applied)

| Issue | Fix |
|--------|-----|
| Silent refresh passed `silent` as `bypassCache` | `loadDashboard` always uses cache unless user changes filters |
| Client cache TTL 1.5s | Raised to **55s** (configurable via `window.__DASHBOARD_SUMMARY_CACHE_MS`) |
| Admission ribbon polled full summary every 60s | Uses cached summary + lightweight **`GET /api/dashboard/pending-alerts`** (45s server cache) |
| Server summary cache default 60s | Default **120s** (`DASHBOARD_SUMMARY_CACHE_TTL_SEC`) |
| `/api/health` ran threat scans | Threat scan **off** on health by default (`HEALTH_INCLUDE_THREAT_SCAN=false`) |
| `enterpriseAuditService` broken API | Uses `runModuleHealthScan()` |

**Production-only on VPS:** `npm start` (not `npm run dev`). PM2: `ecosystem.config.js` cluster mode.

---

## Phase 4 — Architecture (in place / configure on VPS)

| Component | Status |
|-----------|--------|
| NGINX reverse proxy | `deploy/nginx-themis-production.conf` (gzip, HTTP/2, rate limits, dual upload paths) |
| Redis cache / rate limits | `REDIS_URL` in `.env.production.example` |
| PM2 cluster | `ecosystem.config.js` |
| Compression | `compression` middleware in Express |
| Queue workers | BullMQ in `aiQueueService.js`; SMS queue in `smsService.js` |
| Enterprise paths | `config/paths.js`, `scripts/enterprise-init-layout.js` |

**VPS checklist:** Redis running, PM2 `imis` app, NGINX SSL, `NODE_ENV=production`.

---

## Phase 5 — Multi-tenant

| Requirement | Implementation |
|-------------|----------------|
| Institution isolation | `institution_id` on core tables; upload prefixes `inst-{id}-` |
| Super System Developer | Cross-tenant queries when role allows |
| Tenant uploads | `services/storage/uploadService.js`, `storage/institutions/` |
| Tenant scope API | `api/middleware/tenantScope.js`, `config/tenancy.js` |

Full row-level middleware on every route is **incremental** — audit sensitive endpoints before cutover.

---

## Phase 6 — Storage

- Files on disk under `/storage` (not in DB).
- DB stores paths/metadata only.
- Layout: `storage/institutions`, `students`, `staff`, `questionbanks`, `certificates`, `temp`, `archives`, `backups`.
- Legacy `uploads/` still read for backward compatibility.

---

## Phase 7 — High availability

- PM2 autorestart, backup scheduler (`backupService.js`).
- Health: `/api/health`, `/api/health/db`, `/api/health/messaging`.
- Deploy rollback: `deploy/enterprise-full-backup.sh`, `THE-IMIS-FULL-REPLACEMENT-DEPLOY.md`.

---

## Phase 8 — Mobile responsiveness

- Enterprise shell: `public/enterprise-shell.css`.
- Validate on phone/tablet before VPS cutover (sidebar, tables, charts, forms).

---

## Phase 9 — Dynamic CMS

- `systemConfigService` + `/api/system/registry` for live config.
- Feature flags: `moduleHealthService.patchModuleFlags`.
- Full no-redeploy CMS for all content types is **partial** — homepage/branding via system config; question banks via API/DB.

---

## Phase 10 — Security

| Control | Status |
|---------|--------|
| CSRF | `IIMS_CSRF_ENABLED` |
| CSP / Helmet | `ENABLE_CSP`, `helmet` |
| Rate limiting | Redis-backed `rateLimitRedis.js` |
| RBAC | Roles + `enforceModuleAccess` + permissions |
| OTP/MFA | `otpAuthService`, login OTP |
| Audit logs | `/api/system/audit-logs` |
| Upload validation | Multer + `canAccessUploadFile` |

---

## Phase 11–12 — Deploy (when ready)

1. Full backup on VPS.
2. Stop PM2 safely.
3. Upload from `Desktop/BASIC EDUCATION`.
4. `npm ci --omit=dev`, `npm run enterprise:init`, `npm start` via PM2.
5. Migrations via app startup (`src/server.js`).

**Do not remove old production until rollback tested.**

---

## Phase 13 — Validation endpoints

```text
GET /api/health
GET /api/system/module-health
GET /api/system/enterprise-audit   (SSD / System Developer / System Admin)
GET /api/dashboard/pending-alerts  (lightweight admission count)
GET /api/dashboard/summary?scope=enterprise|institution
```

Local audit script:

```bash
npm run enterprise:audit
```

---

## Modules & dashboards (reference)

See `MODULE-REGISTRY.md`, `docs/MODULE-MAP.md`, `docs/API-MAP.md`.

---

## Remaining recommendations

1. Configure **Redis** on VPS for shared cache across PM2 instances.
2. Set **`DASHBOARD_SUMMARY_CACHE_TTL_SEC=120`** (or higher under heavy load).
3. Never run **`npm run dev`** / nodemon on production.
4. Walk all sidebar modules once on localhost after this build.
5. Run load test on `/api/dashboard/summary` with cache warm vs cold.

---

*Generated as part of enterprise optimization pass. Re-run `npm run enterprise:audit` after env changes.*
