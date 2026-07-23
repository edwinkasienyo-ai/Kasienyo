# IMIS Final Security & Architecture Audit (rev101)

**Date:** 2026-05-23  
**Build:** `ui-deploy-rev101-security-final` / `dash-bundle-rev101-security-final`

---

## 1. What Was Established (Audit Findings)

### Multi-tenant isolation — strengths
- Institution users **cannot override** `institution_id` in API bodies/queries (`resolveTenantInstitutionId`).
- JWT `institution_id` is **re-validated against the database** on every request for institution accounts.
- Generic CRUD (`moduleConfigs`) enforces `requireInstitutionScopeForRequest` + `WHERE institution_id = ?`.
- Global search blocks cross-tenant institution/user targets for non–Super System Developer roles.

### Critical leaks found & fixed in rev101
| Issue | Fix |
|-------|-----|
| Public `/uploads` static mount exposed all tenant files | Removed public static; hero images via `/uploads/public/:fileName`; all other files via `/api/secure-uploads/:fileName` with institution scope |
| Force password reset without tenant check | Added `assertInstitutionScopeAccess` before reset |
| Institution documents API without scope on read/write/delete | Scope assert on GET/POST; DELETE uses `id AND institution_id` |
| Social Studies maps `OR 1` returned all tenants to devs | Scoped queries; super-only global list when no filter |
| Developer tokens skipped live account validation | Dev accounts now checked for `is_active` / `is_suspended` on each request |
| Routes missing module gates (fee-status, registers, letters, AI settings) | Added `enforceModuleAccess` + permissions |

### Remaining platform design (intentional)
- **Super System Developer** retains enterprise-wide visibility and OTP bypass — by design for platform operations.
- Bounded **System Developer** assignment table exists; full split of `SYSTEM_DEVELOPER` vs `SUPER_SYSTEM_DEVELOPER` constants remains a future hardening item.

---

## 2. Changes Made (rev101)

### Security
- Secured file uploads with institution-prefixed filenames (`inst-{id}-…`).
- Security alert service: email/SMS/webhook on login spikes, OTP failures, unauthorized upload access.
- Auto-creates security incidents when brute-force thresholds are exceeded.
- OTP remains mandatory for all users except Super System Developer.

### Backup & recovery
- `src/services/backupService.js` — scheduled DB dump + uploads inventory every 6h (configurable).
- `scripts/backup-db.ps1` — Windows Task Scheduler script.
- API: `GET /api/system/backup/status`, `POST /api/system/backup/run` (Super System Developer).
- Dashboard: **Backup & Recovery** hub under Cloud & API Systems / Archives.

### Offline / PWA
- `public/sw.js` — service worker caches offline shell; shows `/offline.html` when server unreachable.
- `public/pwa-register.js` — registers SW on login and dashboard.
- API calls return JSON `{ offline: true }` when offline.

### Modules & sidebar
- Added missing sidebar entries: **Service Providers**, **BoM**, **Institutional Registers**.
- Fixed permission key: `institutional-registers` (was `registers-records`).
- Added canonical keys: `ai-settings`, `system-backup`.
- Backup tile routes to real backup hub (not recycle bin placeholder).

---

## 3. Module & Submodule Arrangement

### Core
| Parent | Submodules |
|--------|------------|
| Enterprise Dashboard | SSD only — system-wide KPIs |
| Institution Dashboard | All tenants — institution KPIs + 4 analytics panels |
| Control Center | Enterprise/Institution dash, Ops, AI monitor, Notifications, KPI, Server, API, Analytics |

### Enterprise
| Parent | Key submodules |
|--------|----------------|
| Registration & Institutions | Institution/User/HOI registration, Registry, Upgrade, Uploads, Access Control |
| Security & Audit | Audit logs, Incidents, Ops center, Access control (Encryption/Fraud tiles = roadmap) |
| Subscription & Billing | Plan tiers (roadmap) + Fee Status billing |
| AI Intelligence Center | Exam copilot, Analytics, AI Settings |
| Cloud & API Systems | SMS/Email APIs, **Backup Systems** (live), API/M-Pesa/Sync (roadmap) |
| Archives & Recovery | Recycle bin, **Backup Restoration** (live) |

### Academics
| Parent | Key submodules |
|--------|----------------|
| Admission & Learners | Bio, Register, Form, Letter, Processing Hub, Parent/Guardian |
| Teacher Professional | Documents, Schemes, Lesson plans/notes, Mark books, Assessment, Timetable |
| Timetable | AI/Class/Exam/Rooms/Clash (partial — class/exam/rooms scaffold) |
| Examinations & CBC | 17 tabs: Curriculum → Settings, Question Bank (SSD) |
| Attendance | Teacher, Support Staff, Learner |

### Operations
| Parent | Key submodules |
|--------|----------------|
| Staff Profiles | Teachers, Support Staff, **Service Providers**, **BoM** |
| HR Management | Leave, Recruitment, Institutional Letters, **Institutional Registers** |
| Finance | Fee Status, Structure, Payments, Payroll, Salary Advances, Procurement |
| Library, Hostel & Transport | Digital Library (live); Barcode/Hostel/Bus (roadmap) |

### Community & Governance
| Parent | Submodules |
|--------|------------|
| Communication | Announcements, SMS, Parents/BOM Results, Learner Materials |
| Welfare | Members, Contributions, Loans |
| Laws & Policies | Legal register |

### Public portals (outside dashboard)
- `admission-portal.html` → institution admission stakeholders
- `vacancies-portal.html` → HR recruitment
- `institution-application.html` → new institution onboarding

---

## 4. Security Posture Summary

| Layer | Status |
|-------|--------|
| Authentication | bcrypt + JWT + mandatory OTP (except SSD) |
| Authorization | Role + module grants + institution scope |
| Transport | HTTPS enforceable (`FORCE_HTTPS`), CSP (`ENABLE_CSP`) |
| Rate limiting | Login, OTP, public writes, account mutations |
| Audit | Full activity log + security incident desk |
| Alerting | Threshold-based email/SMS/webhook (rev101) |
| File access | Tenant-scoped secure uploads (rev101) |
| Backup | Automated DB + uploads inventory (rev101) |
| Offline | Service worker + offline page (rev101) |

**Note:** No system is "impossible to infiltrate." IMIS now implements defense-in-depth appropriate for learner biodata: tenant isolation, encrypted transport, hashed credentials, audit trails, alerting, and recoverable backups. Production requires strong `JWT_SECRET`, rotated credentials, off-site backups, and Africa's Talking/SMTP production keys.

---

## 5. Operator Checklist

1. Set in `.env`: `JWT_SECRET`, `BACKUP_ENABLED=true`, `SECURITY_ALERT_EMAIL`, `FORCE_Https=true`, `ENABLE_CSP=true`.
2. Schedule `scripts/backup-db.ps1` (Windows) or `scripts/backup-db.sh` (Linux cron).
3. Copy `backups/` to cloud storage daily.
4. Hard refresh dashboard: **Ctrl+F5** — verify `dash-bundle-rev101-security-final`.
5. Test offline: stop server → open dashboard → should show offline page.

---

## 6. Roadmap (not in rev101)

- Distinct `SYSTEM_DEVELOPER` role constant + assignment enforcement on all dev routes
- Redis-backed distributed rate limiting (multi-instance VPS)
- Field-level encryption for sensitive learner columns
- TOTP/2FA using existing `speakeasy` dependency
- Full timetable, library/hostel/transport, subscription billing modules
