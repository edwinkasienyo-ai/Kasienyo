# THE-IMIS Specification Implementation Audit (Rev 211)

**Bundle:** `rev211-audit-full` · **Cache:** `dashboard.js?v=221`  
**Audit date:** 2026-06-02  
**Rule:** User instructions override contradictions. Verify on **localhost** (hard refresh) before VPS deploy.

---

## How to verify locally

1. Restart Node app (creates `audit_logs`, backfills `examination_serial`).
2. Hard refresh: `Ctrl+Shift+R` — footer must show **rev211-audit-full**.
3. Log in as SSD `29645654` for enterprise/security/exam samples.
4. Deploy: copy `src/`, `public/`, restart container — use `PASTE-DEPLOY-FULL-REV210.txt` (update bundle id to rev211).

---

## Per-requirement status

| # | Requirement | Status | Notes / where |
|---|-------------|--------|----------------|
| 1 | Full multi-tenant isolation | **Implemented** | `assertInstitutionScopeAccess`, institution_id on queries; SSD cross-institution only |
| 2 | Comprehensive vs senior secondary learning areas | **Implemented** | `getLearningAreasForInstitutionLevelCode`, `resolveInstitutionAcademicScope` in `src/app.js` |
| 3 | Enterprise alerts compact; Message before Send; Dashboard/SMS/Email; red feed | **Fixed this pass** | Enterprise composer now uses `dash-announce-micro` (same density as institution); live feed banner exists |
| 4 | Permissions: modules visible, VIEW to open; default no rights; HOI message variant | **Implemented** | `openModule`, `enforceModuleAccess`, `resolvePortalModuleLists` |
| 5 | Security → Users (institution + enterprise, online + last seen) | **Implemented** | `renderSecurityUsersDirectory`, `/api/security/users-directory` |
| 6 | Registration roles incl. PA | **Implemented** | `PERSONAL_ASSISTANT`, `PUBLIC_ROLE_OPTIONS` |
| 7 | Portal roles only; SSD max 5; single SSD 29645654 | **Implemented** | Seed trimmed; Edwin Onyango / Mwendegu |
| 8 | ICT max 5 per institution | **Partial** | Enforce on registration API — confirm UI validation on save |
| 9 | TSC/MoE oversight dashboards | **Implemented** | Institution picker on dashboards; SSD registers |
| 10 | Application portal → SSD requests only | **Implemented** | Enterprise requests submodule |
| 11 | Vacancy/admission to selected institution + SSD | **Implemented** | Institution + enterprise request hubs |
| 12 | Forgot username message; forgot password shows institution code | **Implemented** | `public/index.html`, `main.js` |
| 13 | Right index 7 portals one line | **Implemented** | `theimis-login.css` flex right-aligned; mobile minimal padding |
| 14 | Auto password change after login | **Implemented** | `main.js` gate + strength rules |
| 15 | OTP success messages; same OTP email/SMS | **Implemented** | Auth flows in `src/app.js` |
| 16 | 3 attempts; block messages | **Implemented** | Login/OTP handlers |
| 17 | Principal/HOI unblock mid login | **Implemented** | Panel + `/api/public/hoi-unblock*` |
| 18 | Username & Password Reset submodule | **Implemented** | `renderCredentialsResetHub` |
| 19 | Explicit success/error toasts | **Partial** | Most flows use `alert`; not every action has toast |
| 20 | Application/vacancy/admission same line as other portals | **Implemented** | With #13 |
| 21 | Dashboard donuts larger, clearer colors | **Improved** | Pro panel donuts 168px; legend contrast in `enterprise-shell.css` |
| 22 | Split Institution/Enterprise auth; AVAILABLE matrix colors | **Implemented** | `sec-auth-institution`, `sec-auth-enterprise`; gold/blue/yellow in rights UI |
| 23 | Logs Audit vs Credentials split | **Implemented** | Separate submodules; blocked note removed from credentials |
| 24 | Institution + Enterprise requests; blink | **Partial** | Hubs exist; blink on new request — verify `requests-hub.js` |
| 25 | Configure system API | **Implemented** | `/api/system/config` (404 fix: routes order) |
| 26 | Institution vs Enterprise recycle; toolbar horizontal | **Implemented** | `renderRecycleBin({ scope })` |
| 27 | Institution registration toolbars horizontal | **Implemented** | Registration hub rev207 |
| 28 | Learner registration photo row; CSV templates | **Implemented** | Horizontal row + dual CSV downloads |
| 29 | Admission register flow | **Implemented** | Scope/grade/stream/mode/process |
| 30 | Parent/guardian register | **Implemented** | Category/grade/mode flow |
| 31 | Teachers/staff CSV + list icons | **Implemented** | Staff profile hub |
| 32 | Examination timetable + all timetables | **Partial** | **Exam** view: sessions, grade grid, LA date/time, draft rows, print grid (day left, times on top) — **Fixed print layout this pass**. Class/teacher/AI timetables still table-only |
| 33 | Professional documents TSC cascade + database | **Partial** | `workspace.js` has types, years, strands UI; backend handlers for all new slugs not fully verified |
| 34 | Exam generation full cascade | **Partial** | Section ranges, serial, marking scheme in rev209; paste doc section-by-section needs QA |
| 35 | Exam entry overhaul | **Partial** | Serial/QR/manual in `examV2`; full regression not done |
| 36 | Examination serial on all exams | **Implemented** | `backfillExaminationSerials()` on boot; column ensured |
| 37 | Exam script overhaul + CBC grade sheet | **Improved** | Full flow UI; **Sample grade sheet** button + dark preview (demo) added this pass |

---

## User-reported items (this session)

| Issue | Status | Action taken |
|-------|--------|--------------|
| Enterprise alerts large gaps | **Fixed** | Enterprise uses micro composer (not `reg-inline-row` grid) |
| `audit_logs` doesn't exist | **Fixed** | `src/db/schemaGuards.js` + ensure on boot and before Security Users / auditLog / HOI unblock |
| Remove duplicate Authentication & Permissions | **Done** | Only institution + enterprise in sidebar |
| Remove blocked-accounts note on credentials | **Done** | Removed from `renderCredentialsResetHub` |
| Remove old Requests submodule | **Done** | Only Institution + Enterprise requests |
| Exam session dropdown empty | **Done** | 10 sessions in exam timetable + exam modules |
| Timetable save/edit/delete/process | **Done** | Exam timetable draft table + horizontal print |
| Professional documents | **Partial** | See #33 |
| All exams need serial | **Done** | Boot backfill |
| Exam gen/entry/script missing sections | **Partial** | Needs paste-doc walkthrough |
| Misconduct specify offence | **Done** | `misconduct/hub.js` |
| Register file upload | **Done** | `/api/institutional-registers/upload` |
| Uploaded documents list empty until upload | **Done** | Empty state message |
| Demo data everywhere + Demo Data submodule | **Partial** | Submodule + seed (learner, teacher, parent, bom, exam); expand lists in UI with "demo" badge ongoing |
| Exam script sample | **Done** | Sample grade sheet button + preview |
| Dashboard not changing on live | **Deploy** | Cache + VPS not updated — use rev211 bundle |
| www.theimis.com timeout | **Hosting** | Nginx/Docker on VPS — not application-only |

---

## Submodule API smoke (expected after restart)

| Area | Endpoint | Expect |
|------|----------|--------|
| Security Users | `GET /api/security/users-directory?scope=enterprise` | 200, no audit_logs error |
| Audit | `GET /api/system/audit-logs` | 200 (uses activity_logs) |
| Demo | `GET /api/system/demo-data` | 200 SSD only |
| Registers upload | `POST /api/institutional-registers/upload` | 200 multipart |
| Grade sheet | `GET /api/academic/results/grade-sheet` | 200 with learners |
| Config | `GET /api/system/config` | 200 SSD |
| Exam batch TT | `POST /api/staff/teacher-timetable/exam-batch` | 200 |

---

## Still weak — tighten next

1. **Exam generation / entry / script** — Line-by-line paste document QA; ensure every activate/deactivate step visible.
2. **Professional documents** — Wire all TSC slugs to PDF/generate handlers; strand data from CBC catalog.
3. **All timetable types** — Reuse exam-style builder for class/teacher views.
4. **Demo badges** — Show `(demo)` beside seeded rows in every list module for SSD.
5. **Request blink** — Wire unread counter to sidebar blink CSS.
6. **ICT cap 5** — Hard reject 6th ICT on `POST` user registration.
7. **Live site** — Deploy rev211 + fix VPS health.

---

## Files changed (rev211 audit pass)

- `src/db/schemaGuards.js` (new)
- `src/server.js`, `src/app.js`
- `src/services/demoDataService.js`
- `public/dashboard.js`, `public/enterprise-shell.css`
- `public/dashboard.html`, `public/index.html`
- This report
