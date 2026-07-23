# THE-IMIS Enterprise Master Plan (Parts 1–17)

**Safety first:** No modules, routes, or dashboards are removed. Changes are **incremental** and **reversible**.

## Before every major change

```powershell
.\scripts\enterprise-safety-backup.ps1
```

```bash
# Linux VPS
bash deploy/enterprise-full-backup.sh
```

Then:

```bash
npm run enterprise:preflight
npm run enterprise:audit:full
npm run enterprise:reports   # writes docs/reports/
```

---

## Current stack (preserved)

| Layer | Location |
|-------|----------|
| Runtime | Node.js 20 + Express (`src/app.js`, `src/server.js`) |
| Frontend | `public/` (vanilla JS + `dashboard.js`) |
| Database | MySQL (`src/config/db.js`) |
| Cache / queues | Redis optional (`ioredis`, `bullmq`, SMS worker) |
| Uploads | Disk — **paths only in DB** |
| Auth | JWT + OTP/MFA (`otpAuthService`) |

---

## Part status

| Part | Title | Status | Notes |
|------|-------|--------|-------|
| 1 | Complete audit | **Ready** | `GET /api/system/enterprise-audit?full=1`, `npm run enterprise:audit:full` |
| 2 | File separation | **Ready** | `config/`, `services/`, `api/`, `storage/`, `modules/` |
| 3 | Modular architecture | **Partial** | Scaffolds under `modules/*/`; extract routes per module |
| 4 | Multi-tenant | **Partial** | `tenantScope`, `tenantQuery`, upload prefixes, `institution_id` |
| 5 | Database | **Ready** | utf8mb4, indexes, pool; partition/archive = roadmap |
| 6 | Storage | **Ready** | `storage/` tree; chunk + malware placeholders |
| 7 | Performance | **Ready** | Dashboard cache, polling limits; VPS = production only |
| 8 | Redis & queues | **Partial** | Redis cache/rate limit/SMS; not Laravel queues |
| 9 | Security | **Ready** | Helmet, CSP, RBAC, rate limits, audit logs |
| 10 | SMS / email | **Partial** | AT + SMTP; validate on VPS with real keys |
| 11 | Live templates | **Partial** | `POST /api/system/templates/refresh-cache` |
| 12 | Live CMS | **Partial** | `systemConfigService`; expand SSD UI |
| 13 | Mobile | **Ready** | `enterprise-shell.css`; device test each release |
| 14 | Failover / backup | **Partial** | `backupService`, `POST /api/system/enterprise-backup` |
| 15 | Cloud / CDN | **Planned** | S3/R2 driver stub; NGINX sample in `deploy/` |
| 16 | PWA / offline | **Ready** | `sw.js`, `pwa-register.js`, `offline.html` |
| 17 | Deployment validation | **Partial** | `npm run enterprise:preflight` before go-live |

---

## Commands reference

| Command | Purpose |
|---------|---------|
| `npm run enterprise:init` | Create folders + module scaffolds |
| `npm run enterprise:preflight` | DB + audit smoke test |
| `npm run enterprise:audit:full` | JSON audit (17 parts) |
| `npm run enterprise:reports` | Markdown reports in `docs/reports/` |
| `npm start` | **Production path** (never `npm run dev` on VPS) |

## SSD APIs (live control)

| Method | Path |
|--------|------|
| GET | `/api/system/enterprise-audit?full=1` |
| GET | `/api/system/module-health` |
| POST | `/api/system/enterprise-backup` |
| POST | `/api/system/enterprise-cleanup` |
| POST | `/api/system/templates/refresh-cache` |

---

## Incremental extraction order (safe)

1. `api/private/routes/admission.routes.js`
2. `api/private/routes/examinations.routes.js`
3. `services/notifications/`
4. Per-module `modules/<name>/routes/` mounting beside existing handlers

Each step: backup → preflight → test module → deploy.

---

## Production VPS checklist

- [ ] `NODE_ENV=production`
- [ ] `REDIS_URL` configured
- [ ] `DASHBOARD_SUMMARY_CACHE_TTL_SEC=120`
- [ ] `HEALTH_INCLUDE_THREAT_SCAN=false`
- [ ] PM2 `ecosystem.config.js` cluster
- [ ] NGINX SSL + gzip
- [ ] No nodemon / `npm run dev`
- [ ] Full backup + rollback tested

---

*This plan aligns with ENTERPRISE-LAYOUT.md and docs/ENTERPRISE-AUDIT-REPORT.md.*
