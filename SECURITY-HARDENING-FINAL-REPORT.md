# THE-IMIS Security Hardening & Intelligence — Final Report (rev306)

Generated: 2026-06-14  
Build cache: **v306** (`dashboard.html` script/CSS query strings)

---

## Executive summary

rev306 delivers the **Self-Healing & System Intelligence Center**, full **Security & Audit** submodule hubs (10 centers), centralized **security hardening middleware**, API-driven **portal staff roles (59)**, and **inline admission workflow** (no workflow modal). Safe auto-repair is limited to cache rebuild, permission sync, queue recovery stub, and connection retry — **no schema changes or bulk data mutations without admin approval**.

---

## Where to find modules in the dashboard

### Self-Healing & System Intelligence

| Navigation path | Submodule |
|-----------------|-----------|
| **Control Center** → **Self-Healing & System Intelligence Center** | Error Intelligence Dashboard, health monitors, rules engine, recovery log |
| **Control Center** → **Error Resolution Center** | Paste error → analyze → simulate → safe repair → report |
| **Security & Audit** → **Self-Healing & Error Intelligence** | Same intelligence dashboard (shortcut) |

Parent sidebar: **Control Center** (`enterprise-control`) or **Security & Audit** (`enterprise-security`).

### Security & Audit (10 submodules)

Under **Security & Audit** (`enterprise-security`):

1. Security Operations Center (SOC)
2. Threat Intelligence Center
3. Emergency Response Center
4. System Lockdown Center
5. Database Freeze Center
6. Backup & Recovery Center
7. Disaster Recovery Center
8. Audit & Forensics Center
9. Security Compliance Center
10. Business Continuity Center

Each submodule renders a real hub via `imis-security-operations-hub.js` with horizontal KPI cards and compact icon actions. **Security Configuration** panel (green/yellow/red KPI strip) appears at the top of each security hub.

---

## Self-Healing module inventory

| Component | Purpose |
|-----------|---------|
| **Error Intelligence Dashboard** | KPI strip: API, DB, module health, open errors; last scan timestamp |
| **Automated Error Detection** | Background scheduler every 30s (`SELF_HEALING_SCAN_MS`, default 30000) in `server.js` |
| **Error Resolution Center** | Module dropdown context, paste error, analyze against logs + rule/AI diagnostics |
| **API Health Monitor** | Redis, cache stats, health endpoint posture |
| **Database Health Monitor** | `SELECT 1` latency probe |
| **Module Health Monitor** | `moduleHealthService.runModuleHealthScan()` |
| **Self-Healing Rules Engine** | Documented triggers → safe actions (auto only for DB reconnect) |
| **Recovery Actions Log** | In-memory log of executed safe repairs |
| **Repair History** | Persisted in service memory + API `/api/self-healing/repair-history` |

### Safe auto-repair actions (only)

- `cache_rebuild` — clear dashboard/module cache namespaces  
- `permission_sync` — clear permission cache namespaces  
- `queue_recovery` — non-destructive queue guidance stub  
- `connection_retry` — DB ping + Redis availability check  

**Never auto-run:** schema migrations, bulk DELETE/UPDATE, institution data purge.

### How to use Error Resolution Center

1. Open **Control Center → Error Resolution Center**.
2. Optionally set module key (e.g. `admission`).
3. Paste console error, API JSON error, or stack trace.
4. Click **Analyze** — view diagnosis, log matches, suggested steps.
5. Click **Simulate** — preview safe actions without applying.
6. Click safe-repair icon (🩹) on suggested actions to execute approved fixes.
7. Click **Generate report** — JSON report for audit/ticket attachment.

---

## Security controls status

| Control | Implementation | Env / notes |
|---------|----------------|-------------|
| **HTTPS redirect** | `securityHardening.applyForceHttpsRedirect` | `FORCE_HTTPS=true` in production when Node serves TLS |
| **TLS 1.3** | Host/nginx/CDN | See nginx snippet below — not enforced inside Node |
| **Secure cookies** | CSRF + session cookies use `secure` when HTTPS / `FORCE_HTTPS` | `secureCookieOptions()` in middleware |
| **CSRF** | Double-submit cookie `imis_csrf` + `X-CSRF-Token` | `IIMS_CSRF_ENABLED=true` |
| **CSP** | Helmet CSP with nonce + strict-dynamic | `ENABLE_CSP=true` (default on in production) |
| **XSS headers** | X-Content-Type-Options, X-Frame-Options, Referrer-Policy | Supplemental + Helmet |
| **SQL injection** | Parameterized `?` placeholders via `db.query` | Audit: avoid string-concat SQL in new routes |
| **Rate limiting** | `apiGeneralRateLimit` on `/api` + auth/OTP/public limiters | `RATE_LIMIT_API_MAX` (default 600 / 15 min) |
| **WAF stub** | Pattern scan on URL, query, body, User-Agent | `WAF_ENABLED=true`; logs to in-memory block log |
| **JWT** | Required in production | `JWT_SECRET` |

Live status API: `GET /api/security/configuration-status` (SSD/System Developer/Admin).

### Recommended nginx TLS snippet (host layer)

```nginx
ssl_protocols TLSv1.2 TLSv1.3;
ssl_prefer_server_ciphers on;
ssl_session_cache shared:SSL:10m;
add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
```

---

## Portal roles (59)

`/api/admission/portal-staff-roles` returns all catalog entries:

- Teaching staff (16)
- Support staff (35)
- BoM / PA (2)
- Community (3): Parent, Learner, Service Provider
- Platform (3): Super System Developer, TSC, MOD

Biometric **Staff type** select (`imis-admission-ext.js`) loads grouped optgroups from this API.

---

## Admission workflow (inline)

**Admission → Admission Processing Hub** and **Admission Processing Centre** use inline flex row per row:

`Approved | Rejected | Wait list` + comment + 💾 save — **no workflow modal**.

Workflow backdrop CSS: `display: none !important` in rev306 security/self-healing CSS.

---

## SEO / Google discoverability (external)

Searching **"theimis"** on Google requires **hosting actions outside application code**:

1. **DNS A record** for apex `theimis.com` (and `www`) pointing to production IP/load balancer.
2. **Search Console** property verification for `theimis.com` and `www.theimis.com`.
3. Submit `https://www.theimis.com/sitemap.xml`.
4. Ensure public pages (`index.html`, support, about) are crawlable — dashboard remains `noindex`.

Use **Control Center → SEO & Discoverability** for DNS/SSL/sitemap audits.

---

## Files changed (rev306)

### New

- `src/middleware/securityHardening.js`
- `src/services/selfHealingService.js`
- `src/services/errorIntelligenceService.js`
- `routes/self-healing.js`
- `public/js/imis-self-healing-hub.js`
- `public/css/imis-self-healing-rev306.css`
- `public/js/imis-security-operations-hub.js`
- `public/css/imis-security-rev306.css`
- `SECURITY-HARDENING-FINAL-REPORT.md`

### Modified

- `src/app.js` — early security hardening, mount self-healing routes
- `src/server.js` — start self-healing scheduler
- `routes/security-emergency.js` — portal roles (59), SOC, threat intel, lockdown, freeze, forensics APIs
- `public/dashboard.js` — module map, submodules, render handlers, inline APC workflow
- `public/dashboard.html` — v306 assets
- `public/js/imis-admission-ext.js` — full portal role select
- `public/js/imis-security-emergency-hub.js` — delegate to operations hub

---

## API endpoints added

| Method | Path |
|--------|------|
| GET | `/api/self-healing/dashboard` |
| POST | `/api/self-healing/scan` |
| POST | `/api/self-healing/analyze` |
| POST | `/api/self-healing/simulate` |
| POST | `/api/self-healing/report` |
| POST | `/api/self-healing/auto-repair` |
| GET | `/api/self-healing/repair-history` |
| GET | `/api/security/configuration-status` |
| GET | `/api/security/soc/dashboard` |
| GET | `/api/security/threat-intel/dashboard` |
| POST | `/api/security/lockdown/action` |
| POST | `/api/security/freeze/action` |
| GET | `/api/security/forensics/timeline` |

---

## Environment variables reference

| Variable | Purpose |
|----------|---------|
| `FORCE_HTTPS` | Production HTTP→HTTPS redirect at Node |
| `ENABLE_CSP` | Helmet Content-Security-Policy |
| `IIMS_CSRF_ENABLED` | Enforce CSRF on mutating API routes |
| `WAF_ENABLED` | Application WAF pattern stub |
| `RATE_LIMIT_API_MAX` | General API rate limit |
| `SELF_HEALING_SCAN_MS` | Background scan interval (default 30000) |

---

## Verification

```bash
node -c src/middleware/securityHardening.js
node -c src/services/selfHealingService.js
node -c src/services/errorIntelligenceService.js
node -c routes/self-healing.js
node -c routes/security-emergency.js
node -c public/js/imis-self-healing-hub.js
node -c public/js/imis-security-operations-hub.js
```

After deploy: hard-refresh dashboard (`Ctrl+F5`) and confirm `dashboard.js?v=306` in Network tab.
