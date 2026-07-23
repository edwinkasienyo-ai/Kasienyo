# Hosting Readiness Audit

**Date:** 2026-05-24  
**Target:** Production deployment at `https://www.theimis.com`  
**Verdict:** **NOT READY** — see blockers below

---

## Syntax & Build Checks

| Check | Result |
|-------|--------|
| `node --check src/app.js` | **PASS** |
| `node --check public/dashboard.js` | **PASS** |
| `npm run check` (server + app + fingerprint) | Recommended before deploy |

---

## Deployment Checklist

### Infrastructure

- [ ] Linux/Windows server with Node.js 18+ and MySQL 8+
- [ ] Reverse proxy (nginx/IIS) terminating TLS for `www.theimis.com`
- [ ] Process manager (PM2, systemd, or Windows Service) running `node src/server.js`
- [ ] MySQL database `iims_school_system` created with app user (least privilege)
- [ ] Redis instance for AI queue (`IIMS_AI_QUEUE_BACKEND=redis`) if using BullMQ workers
- [ ] Writable `uploads/` and `backups/` directories
- [ ] Scheduled backup task (`scripts/backup-db.ps1` or cron equivalent)

### Application

- [ ] Copy `.env.production` → `.env` on server (never commit real secrets)
- [ ] Replace all `CHANGE_ME_*` placeholders (see blockers)
- [ ] Set `NODE_ENV=production`
- [ ] Set `FRONTEND_ORIGIN=https://www.theimis.com`
- [ ] Set `ADMISSION_PUBLIC_BASE_URL=https://www.theimis.com`
- [ ] Run `npm ci --omit=dev` on server
- [ ] Run database migrations / first boot (server auto-seeds institution on start)
- [ ] Verify `/api/health` returns OK
- [ ] Verify login + OTP flow end-to-end
- [ ] Verify PWA service worker registers (`/sw.js`, `/offline.html`)
- [ ] Hard-refresh dashboard after deploy (Ctrl+F5) to load latest bundle

### DNS & TLS

- [ ] A/AAAA record for `www.theimis.com` → server IP
- [ ] Valid TLS certificate installed on reverse proxy
- [ ] `FORCE_HTTPS=true` in production `.env`
- [ ] `ENABLE_CSP=true` in production `.env`

---

## Required Environment Variables

### Critical (server will not start or is insecure without these)

| Variable | Purpose | Status in `.env.production` |
|----------|---------|----------------------------|
| `NODE_ENV` | Production mode | ✅ `production` |
| `JWT_SECRET` | Token signing (≥16 chars) | ⚠️ Placeholder `CHANGE_ME_LONG_RANDOM_64_PLUS_CHARS` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME` | Database | ⚠️ `DB_PASS=CHANGE_ME_DB_PASSWORD` |
| `FRONTEND_ORIGIN` | CORS origin | ✅ `https://www.theimis.com` |
| `PORT` | Listen port | ✅ `5002` |

### OTP & Authentication

| Variable | Purpose | Status |
|----------|---------|--------|
| `IMIS_LOGIN_REQUIRE_OTP` | Mandatory OTP | ✅ `true` |
| `OTP_CHANNEL` | Delivery channel | ✅ `sms_email` |
| `AT_API_KEY`, `AT_USERNAME`, `AT_FROM` | Africa's Talking SMS | ⚠️ Placeholders |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Email OTP | ⚠️ Placeholders |
| `SUPER_SYSTEM_DEVELOPER_PASSWORD` | Bootstrap account | ⚠️ Placeholder |
| `SYSTEM_DEVELOPER_PASSWORD` | Bootstrap account | ⚠️ Placeholder |

### Security Hardening

| Variable | Purpose | Status |
|----------|---------|--------|
| `IIMS_CSRF_ENABLED` | CSRF double-submit cookie | ✅ `true` |
| `FORCE_HTTPS` | Redirect HTTP → HTTPS | ❌ **Missing from `.env.production`** |
| `ENABLE_CSP` | Content-Security-Policy | ❌ **Missing from `.env.production`** |
| `IIMS_APPROVAL_GATE` | Institution approval gate | ❌ **Missing** (recommended `true`) |
| `CREATE_DEFAULT_LEGACY_ADMIN_USER` | Insecure bootstrap | ✅ `0` (disabled) |

### Backup & Monitoring

| Variable | Purpose | Status |
|----------|---------|--------|
| `BACKUP_ENABLED` | Scheduled backups | ❌ **Missing** (add `true`) |
| `BACKUP_DIR` | Backup storage path | ❌ **Missing** |
| `SECURITY_ALERTS_ENABLED` | Brute-force alerts | ❌ **Missing** |
| `SECURITY_ALERT_EMAIL` | Alert recipient | ❌ **Missing** |

### AI / Examination Features

| Variable | Purpose | Status |
|----------|---------|--------|
| `OPENAI_API_KEY` | CBC exam AI generation | ⚠️ Placeholder |
| `IIMS_AI_QUEUE_BACKEND` | Queue backend | ✅ `redis` (requires Redis running) |
| `REDIS_URL` | Redis connection | ✅ `redis://127.0.0.1:6379` |

---

## Email Deliverability (SPF / DKIM / DMARC)

Production inbox delivery for registration, welcome, and OTP emails requires DNS authentication on your sending domain (e.g. `theimis.com`):

| Record | Purpose | Action |
|--------|---------|--------|
| **SPF** | Authorizes SMTP/SendGrid servers to send mail for your domain | Add TXT: `v=spf1 include:_spf.google.com include:sendgrid.net ~all` (adjust for your SMTP provider) |
| **DKIM** | Cryptographic signature proving message integrity | Enable DKIM in SendGrid/Gmail admin; publish the provided CNAME/TXT records |
| **DMARC** | Policy for failed SPF/DKIM alignment | Add TXT `_dmarc`: `v=DMARC1; p=quarantine; rua=mailto:dmarc@yourdomain.com` |
| **From name** | Reduces spam scoring | App sends as **IMIS Basic Education** via `SMTP_FROM_NAME` / `SENDGRID_FROM_NAME` |
| **Multipart** | HTML + plain text | Enabled in `otpService.js` for all transactional mail |
| **List-Unsubscribe** | Optional bulk/compliance header | Set `LIST_UNSUBSCRIBE_MAILTO=unsubscribe@yourdomain.com` if required |

Without SPF/DKIM/DMARC, welcome and OTP messages may land in spam or be rejected by Gmail/Outlook.

---

## Security Items (from rev101 audit)

Reference: `SECURITY-FINAL-AUDIT.md`

| Item | Status |
|------|--------|
| Tenant-scoped uploads (`/api/secure-uploads/:fileName`) | ✅ Implemented |
| JWT re-validation per request | ✅ Implemented |
| OTP mandatory (except Super System Developer) | ✅ Configured |
| Rate limiting on auth/public endpoints | ✅ Configured |
| CSRF protection | ✅ Enabled in template |
| Public `/uploads` static mount removed | ✅ Fixed rev101 |
| `.env.production` in git | ⚠️ Untracked — keep out of repository |
| Default passwords in `.env.example` | ⚠️ Dev-only — never use in production |

---

## Blockers (must resolve before go-live)

1. **Secrets are placeholders** — `.env.production` contains `CHANGE_ME_*` for JWT, DB password, OTP providers, OpenAI, and developer accounts. Server enforces JWT length in production; real secrets required.

2. **OTP delivery not configured** — `OTP_CHANNEL=sms_email` but Africa's Talking and SMTP credentials are placeholders. Users cannot complete login without working OTP dispatch.

3. **Missing production security env vars** — `FORCE_HTTPS`, `ENABLE_CSP`, `BACKUP_ENABLED`, and `SECURITY_ALERTS_ENABLED` are absent from `.env.production`.

4. **Redis dependency** — Production template sets `IIMS_AI_QUEUE_BACKEND=redis`. Redis must be installed and reachable, or switch to `memory` for single-node pilot (not recommended for multi-instance).

5. **TLS termination** — Application expects HTTPS at the edge; configure reverse proxy before enabling `FORCE_HTTPS`.

6. **Database provisioning** — MySQL user `imis_app` and schema must exist; run first boot against staging before production cutover.

---

## Non-Blocking / Post-Launch

- Enterprise examination modular scripts (`public/modules/examinations/*.js`) are stubs; legacy dashboard renderers are production-ready (see `EXAM-MODULE-AUDIT.md`).
- Some sidebar tiles (Encryption, Fraud Detection, M-Pesa) are roadmap placeholders.
- SendGrid/Twilio are optional fallbacks if Africa's Talking + Zoho SMTP are primary.

---

## Quick Pre-Flight Commands

```bash
# Syntax validation
node --check src/app.js
node --check public/dashboard.js

# Health check (after server start)
curl -s http://127.0.0.1:5002/api/health

# Build info
curl -s http://127.0.0.1:5002/api/build-info
```

**Do not kill/restart the server if port 5002 is busy** — another process or agent may be using it. Check with `netstat` or your process manager before restarting.

---

## Summary

| Area | Ready? |
|------|--------|
| Application code syntax | ✅ Yes |
| Examination module tabs | ✅ Yes (legacy renderers) |
| API routes | ✅ Yes |
| Production secrets | ❌ No |
| OTP providers | ❌ No |
| Security env (HTTPS/CSP/backup/alerts) | ❌ Incomplete |
| Redis for AI queue | ⚠️ Required but not verified |

**Overall: NOT READY for production hosting until blockers 1–6 are resolved.**
