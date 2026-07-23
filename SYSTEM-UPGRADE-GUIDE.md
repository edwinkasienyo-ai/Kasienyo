# IMIS System Upgrade Guide — rev134

**For:** Institution owners, Super System Developers, and deploy operators  
**Domain:** https://www.theimis.com  
**Bundle:** `rev134-profile-hosting-100`

This is your main reference for changing the live system safely — with or without code deploys.

---

## Quick decision tree

```
Need to change something?
│
├─ Email, SMS, branding, module on/off, templates?
│   └─ Use System Configuration (no restart) → Section A
│
├─ Bug fix or new feature in code?
│   └─ Git + VPS deploy → Section B
│
├─ Database structure change?
│   └─ Backup first, deploy, verify indexes → Section C
│
├─ Something broke after deploy?
│   └─ Rollback → Section D
│
└─ Planned downtime?
    └─ Maintenance mode → Section E
```

---

## A. Live changes WITHOUT code deploy

These apply on the **next HTTP request** — no PM2 restart required.

### A1. System Configuration (Governance tab)

**Who:** Super System Developer (SSD) only  
**Path:** Dashboard → Governance → **System Configuration**

| Category | What you can change |
|----------|---------------------|
| **email** | SMTP host, port, SendGrid API key, from address |
| **sms** | Africa's Talking, Twilio credentials |
| **branding** | Site name, support email, letterhead references |
| **urls** | Public URLs (`https://www.theimis.com`) |
| **feature_flags** | OTP required, CSRF, backups, per-module toggles |

**Steps:**

1. Log in as SSD.
2. Open Governance → System Configuration → **Live Settings**.
3. Edit values → **Save**.
4. Test immediately (e.g. send test SMS from System Diagnostics).

### A2. Module Registry (enable/disable modules)

**Path:** System Configuration → **Module Diagnostics** or **Upgrade Center**

1. Run **Module Health Check**.
2. Toggle modules on/off.
3. **Save Feature Flags** — writes to `system_config` table.
4. Disabled modules show as `disabled` on next health scan.

No code deploy needed.

### A3. Template Management

**Path:** Governance → Template Management (or Examinations → Template Studio)

1. **Upload** template (HTML, DOCX, or PDF — max 10 MB).
2. **Certify** / review placeholders.
3. **Activate** — live immediately for that module.
4. **Rollback** to previous version in UI if needed.

See **TEMPLATE-MANAGEMENT.md** and **TEMPLATE-USER-GUIDE.md**.

### A4. Feature flags (Upgrade Center)

**Path:** System Configuration → **Upgrade Center**

| Flag | Purpose |
|------|---------|
| `maintenance_mode` | Show maintenance page to non-SSD users |
| `feature_ai_copilot` | Enable/disable AI Copilot |
| `feature_sms_otp` | Enable/disable SMS OTP channel |

Save from UI — instant effect.

### A5. Profile password (all users)

**Path:** Dashboard → **Profile**

1. Fill **Change Password** section.
2. Click **Request OTP** (email/SMS/both).
3. Enter OTP + current password + new password + confirm.
4. Click **Save Profile Updates**.

Works for SSD, ICT Manager, HoI, teachers, and all staff roles. Audit log entry: `PROFILE_UPDATED`.

---

## B. Code updates WITH deploy

Use when you change files in `src/`, `public/`, or `deploy/`.

### B1. Standard workflow (Cursor → Git → VPS)

**On your PC (Cursor):**

1. Edit code locally.
2. Test: `npm run restart` → http://localhost:5002
3. Commit and push to Git (main branch or your deploy branch).

**On VPS (first time — fresh server):**

```bash
ssh root@46.202.135.220
cd /var/www/imis
cp .env.production.example .env.production   # fill secrets on server only
nano .env.production
cp .env.production .env
chmod +x deploy/*.sh
sudo bash deploy/vps-first-boot.sh
sudo certbot --nginx -d www.theimis.com -d themis.com
```

**On VPS (subsequent updates):**

```bash
ssh root@46.202.135.220
cd /var/www/imis
git pull origin main
cp .env.production .env   # only if .env.production changed
chmod +x deploy/*.sh
./deploy/hostinger-production-deploy.sh
```

**Verify:**

```bash
curl -sf http://127.0.0.1:5002/api/build-info
pm2 logs imis --lines 30
```

Browser: https://www.theimis.com/dashboard.html?v=134 (hard refresh `Ctrl+F5`).

### B2. Quick restart (no git pull)

If you only changed `.env` on disk:

```bash
cd /var/www/imis
cp .env.production .env
pm2 restart imis
```

Or from Windows dev machine:

```powershell
npm run restart
```

### B3. Remote update hook (audit trail)

After deploy, optionally log the event:

```http
POST /api/system/remote-update-hook
Authorization: Bearer <ssd-token>
Content-Type: application/json

{
  "source": "cursor",
  "action": "post_fix_deploy",
  "payload": {
    "branch": "main",
    "commit": "abc123",
    "notes": "rev134 profile + hosting"
  }
}
```

This **does not** pull code — it only records the deploy in audit logs.

---

## C. Database migrations

IMIS uses **startup migrations** — no separate migration CLI.

### How it works

On every start, `src/server.js` runs:

- `ensure*Indexes()` functions
- Column/table creation for new features
- Seed routines for default data

### Safe upgrade procedure

1. **Backup first:**

   ```bash
   cd /var/www/imis
   ./deploy/backup.sh
   ```

2. Deploy new code (Section B).

3. Watch startup logs:

   ```bash
   pm2 logs imis --lines 100
   ```

4. Confirm health:

   ```bash
   curl http://127.0.0.1:5002/api/health
   curl http://127.0.0.1:5002/api/health/db
   ```

### Scheduled backups (production)

Add to VPS crontab:

```
0 2 * * * /var/www/imis/deploy/backup-cron.sh >> /var/www/imis/logs/backup-cron.log 2>&1
```

Backups saved to `/var/www/imis/backups/`.

---

## D. Rollback

### D1. Application rollback (code)

```bash
cd /var/www/imis
./deploy/rollback.sh
pm2 restart imis
```

Or manually:

```bash
git log --oneline -5          # find previous good commit
git checkout PREVIOUS_COMMIT
npm ci --omit=dev
pm2 restart imis
```

### D2. Database restore

```bash
cd /var/www/imis
./deploy/restore.sh           # follow prompts
```

Or manual MySQL restore from `backups/imis-db-*.sql`.

### D3. Template rollback (no server restart)

Template Management UI → select template → **Restore previous version**.

---

## E. Maintenance mode

**Before** a risky upgrade:

1. SSD → System Configuration → **Upgrade Center**.
2. Set **Maintenance mode** → ON → Save.
3. Non-SSD users see maintenance message.
4. Perform deploy (Section B).
5. Verify health and key flows.
6. Set maintenance mode → OFF.

---

## F. Post-upgrade verification checklist

Run after every production deploy:

| # | Check | How |
|---|-------|-----|
| 1 | API health | `GET /api/health` → `"status":"ok"` |
| 2 | Build stamp | `GET /api/build-info` → `rev134-profile-hosting-100` |
| 3 | Login + OTP | Index page login for institution user |
| 4 | First-login password | New user with temp password → forced change modal |
| 5 | Profile password | Profile → OTP → change password (teacher + SSD) |
| 6 | Dashboard load | Summary paints < 2s |
| 7 | Module health | System Configuration → Module Diagnostics |
| 8 | SMS/email | System Diagnostics → test SMS if configured |
| 9 | Redis | `/api/health` → `checks.redis.ok` |
| 10 | SSL | Browser padlock on https://www.theimis.com |

---

## G. Capacity reference (8GB VPS)

| Resource | Setting |
|----------|---------|
| PM2 instances | 2 (cluster mode) |
| MySQL pool | 20 connections |
| Dashboard cache | 60s server + 60s client |
| Estimated concurrent users | **150–250** active dashboard sessions |
| Redis | Required for production rate limits + JWT blacklist at scale |

See **SCALING-STRATEGY.md** for growth beyond single VPS.

---

## H. Security operations

| Action | Endpoint / location |
|--------|---------------------|
| Rotate session JWT | `POST /api/auth/rotate-token` (authenticated) |
| Logout (blacklist token) | `POST /api/auth/logout` |
| Threat monitor | Security & Audit → Threat Intelligence |
| CSP policy | Production: nonce-based, no `unsafe-inline` (see **CSP-MIGRATION.md**) |

---

## I. Related documents

| Document | Purpose |
|----------|---------|
| **HOST-NOW-STEP-BY-STEP.md** | First-time hosting |
| **DEPLOY-STATUS.md** | Current deploy state |
| **HOSTING-LIVE-UPDATES.md** | Runtime config without redeploy |
| **LIVE-UPGRADE-CENTER.md** | Upgrade Center tab |
| **ENTERPRISE-FINAL-READINESS.md** | 100/100 readiness scores |
| **HOSTINGER-DEPLOYMENT-GUIDE.md** | Hostinger-specific details |

---

## J. Support contacts

Configure in `.env.production` or System Configuration:

- `SYSTEM_DEVELOPER_EMAIL`
- `SYSTEM_DEVELOPER_PHONE`

Suspended users see these in error messages.
