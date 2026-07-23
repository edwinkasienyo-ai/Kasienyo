# IMIS — Post-Hosting Live Updates (rev134)

**Default public site:** [https://www.theimis.com](https://www.theimis.com)

This guide explains how to amend a **hosted** deployment **without redeploying** application code for runtime operations.

**Main upgrade reference:** **SYSTEM-UPGRADE-GUIDE.md**

---

## 1. Live System Configuration (no restart)

Runtime settings live in `system_config`. Edited values apply on the **next HTTP request**.

### Access

- **Role:** Super System Developer (SSD) only
- **UI:** Governance → **System Configuration**
- **Tabs:** Live Settings · **Module Diagnostics** · **System Diagnostics** · **Upgrade Center**

### Categories

| Category | Examples |
|----------|----------|
| **email** | SMTP, SendGrid |
| **sms** | Africa's Talking, Twilio |
| **branding** | Site name, support email |
| **urls** | `https://www.theimis.com` |
| **feature_flags** | OTP, CSRF, backups, **per-module toggles** |

---

## 2. Module Diagnostics

**Path:** System Configuration → **Module Diagnostics**

| Feature | Description |
|---------|-------------|
| Module list | All major modules with status: working / partial / error / disabled |
| Health Check | `GET /api/system/module-health` — scans UI loaders + DB probes |
| Runtime feature flags | Enable/disable modules via `feature.module.{key}` in `system_config` |
| Template link | Jump to Template Management for document amendments |

### Toggle a module without redeploy

1. Run **Module Health Check**
2. Uncheck modules to disable
3. **Save Feature Flags** → `PATCH /api/system/module-flags`

Disabled modules show status `disabled` on next health scan.

---

## 3. System Diagnostics — SSD only

**Path:** System Configuration → **System Diagnostics**

1. Describe the issue (e.g. *"button not responding in registry"*)
2. Optional: module hint, browser console error
3. **Run Diagnostics** → `POST /api/system/diagnostics`

Collects inferred module, recent audit errors, module health, SMS health.

**Important:** The API **cannot edit production source code**. Apply code fixes via **Cursor/agent → git → deploy**. Live Config handles runtime only.

---

## 4. Dynamic Template Management (no restart)

See **TEMPLATE-MANAGEMENT.md**. Upload/activate templates instantly — no Node restart.

---

## 5. Profile password (all roles — rev134)

**Path:** Dashboard → **Profile**

All users (SSD, ICT Manager, HoI, teachers, staff) can change password anytime:

1. Request OTP (email/SMS/both)
2. Enter OTP + current password + new password + confirm
3. Save — audit log `PROFILE_UPDATED`

No redeploy needed — already in rev134 bundle.

---

## 6. Remote Update Hook — Cursor integration

Log deployment payloads from CI/Cursor; **no auto git pull or code edit**.

```http
POST /api/system/remote-update-hook
Authorization: Bearer <ssd-token>
Content-Type: application/json

{
  "source": "cursor",
  "action": "post_fix_deploy",
  "payload": { "branch": "main", "commit": "abc123", "notes": "rev134 deploy" }
}
```

**Workflow:**

1. Cursor/agent fixes code locally
2. Git commit + push
3. VPS: `./deploy/hostinger-production-deploy.sh`
4. Optional: POST remote-update-hook to audit the deploy event
5. Runtime config (SMTP, flags) still via Live Configuration — not the hook

---

## 7. Threat Intelligence Monitor

**Path:** Security & Audit → Incident Response → **Threat Intelligence Monitor**

- Background scan every **5 minutes** (`THREAT_MONITOR_ENABLED=true`)
- Detects: brute force, mass deletes, privilege escalation, cross-tenant access, SMS volume, off-hours logins
- APIs: `GET /api/security/threats`, `PATCH /api/security/threats/:id`, `POST /api/security/threats/scan`
- SSD notified via email + SMS + dashboard blink alert

---

## 8. When you *do* need a restart

| Change | Restart? |
|--------|----------|
| Live config / module flags | **No** |
| Template upload / activate | **No** |
| Profile password | **No** |
| `.env` on disk (not mirrored to DB) | **Yes** — or copy into Live Configuration |
| `npm install` / code deploy | **Yes** |

```powershell
npm run restart
```

Verify:

```http
GET /api/build-info
```

Expect: `rev134-profile-hosting-100`

---

## 9. Security notes (rev134)

- All config/diagnostics/threat APIs are **SSD-only**
- Secret fields masked in UI
- Template uploads: HTML/DOCX/PDF only, 10 MB max
- General uploads: MIME whitelist (PDF, DOCX, XLSX, images, CSV, TXT)
- Direct `/uploads` browsing disabled
- Auth rate limits: Redis-backed with in-memory fallback
- JWT rotation: `POST /api/auth/rotate-token`

---

## 10. Support

| Document | Purpose |
|----------|---------|
| **SYSTEM-UPGRADE-GUIDE.md** | Full upgrade briefing |
| **HOST-NOW-STEP-BY-STEP.md** | First-time VPS hosting |
| **DEPLOY-STATUS.md** | Current deploy state |
| **HOSTINGER-DEPLOYMENT-GUIDE.md** | Hostinger VPS details |
