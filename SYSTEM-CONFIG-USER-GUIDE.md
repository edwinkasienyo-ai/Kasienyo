# System Configuration — User Guide (rev128)

Governance → **Live System Configuration** (Super System Developer)

## Control Center tabs

The rev128 control center has five tabs:

1. **Live Settings**
2. **System Health**
3. **Diagnostics & Repair**
4. **Module Registry**
5. **Amendments Log**

---

## Tab 1: Live Settings

**Purpose:** Edit runtime email, SMS, branding, URLs, and feature flags without redeploy.

### Steps

1. Open **Governance → Live Configuration**.
2. Review the SMS banner (sandbox / not ready warnings).
3. Edit values in the form grid — each row shows category and source (DB vs env).
4. Click **Save** — changes apply on the next request.
5. Click **Refresh** to reload from server.
6. Click **Test SMS** to send a test message (enter Kenyan phone `+2547…`).

### Tips

- Secret fields show placeholders — leave blank to keep existing values.
- DB values override `.env` after save.

---

## Tab 2: System Health

**Purpose:** Real-time status of core services (no queue backlog drill-down).

### Cards shown

| Card | Source | Meaning |
|------|--------|---------|
| Database | `/api/health` | MySQL latency |
| Redis | `/api/health/monitor` | Cache/queue backend |
| SMS Channel | `/api/health` | Provider ready |
| API | `/api/health` | Overall status |
| OpenAI | `/api/health/monitor` | AI key present |
| Uptime | `/api/health` | Process uptime |

### Steps

1. Open **System Health** tab.
2. Click **Refresh** to poll latest health.
3. Click **Module Scan** for a quick module summary (working / partial / error counts).

---

## Tab 3: Diagnostics & Repair

**Purpose:** Describe an issue → AI/rule diagnosis → suggested fixes + one-click repairs.

### Diagnose an issue

1. Enter a plain-language description (e.g. "SMS not sending to parents").
2. Optionally add a module hint (`document-templates`, `system-config`).
3. Click **Run** — review severity, diagnosis, and numbered steps.

### One-click repairs

| Button | Action | API |
|--------|--------|-----|
| Clear Cache | Flushes system config + template caches | `POST /api/system/repair` `{ action: "clear_cache" }` |
| SMS Queue | Nudges SMS queue processor | `{ action: "restart_sms_queue" }` |
| Reseed Templates | Seeds missing sample templates | `{ action: "reseed_templates" }` |

> Code fixes still require git deploy — repairs handle runtime/cache/queue only.

---

## Tab 4: Module Registry

**Purpose:** View, enable, or disable modules and sub-modules via `system_config` feature flags.

### Steps

1. Click **Health Check / Scan** — loads module list with UI loader + API probe status.
2. Toggle **Enabled** checkboxes for modules to disable without code deploy.
3. Click **Save Flags** — writes to `system_config`.
4. Click **Templates** shortcut to open Template Management.

### Status colors

- **Working** — UI loader and API OK
- **Partial** — one probe failed
- **Error** — module broken or missing
- **Disabled** — feature flag off

---

## Tab 5: Amendments Log

**Purpose:** Audit trail of configuration and template changes.

### Logged actions

- `SYSTEM_CONFIG_PATCH` — Live Settings saves
- `MODULE_FLAGS_PATCH` — Module toggles
- `DOCUMENT_TEMPLATE_UPLOAD` / `ACTIVATE` / `DRAFT` — Template changes
- `SYSTEM_DIAGNOSTICS_RUN` — Diagnostic runs
- `SYSTEM_REPAIR` — Repair actions

### Steps

1. Open **Amendments Log**.
2. Review timestamp, action, entity, and actor role.
3. Click **Refresh** to reload.

API: `GET /api/system/config/amendments?limit=80`

---

## Quick navigation map

| Task | Tab |
|------|-----|
| Change SMTP / SMS credentials | Live Settings |
| Check if DB is slow | System Health |
| Fix stale templates after upload | Diagnostics → Clear Cache |
| SMS stuck / not processing | Diagnostics → SMS Queue |
| Missing sample templates | Diagnostics → Reseed Templates |
| Disable a module for one school | Module Registry |
| Who changed SMS settings? | Amendments Log |

---

## After hosting

1. Hard refresh dashboard (**Ctrl+F5**) — confirm `dashboard.js?v=128`.
2. Live Settings → verify branding URLs point to production domain.
3. System Health → confirm Database + SMS green.
4. Send Test SMS from Live Settings.

See also: `HOSTING-LIVE-UPDATES.md`, `TEMPLATE-USER-GUIDE.md`.
