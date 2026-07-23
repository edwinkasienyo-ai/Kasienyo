# IMIS Rev206+ implementation status (37 requirements)

Last bundle: `rev208-security-users-hoi` (includes rev207 admission/exam scaffolding). Cache: `dashboard.js?v=218`, `main.js?v=218`, `theimis-login.css?v=218`.

## Done or substantially implemented

| # | Topic | Status |
|---|--------|--------|
| 3 | Dashboard delivery SMS / Email / Dashboard + compact enterprise composer | Partial — UI wired; banner persistence API may need full audit |
| 4 | AVAILABLE vs VIEW module gates, role-aware denial messages | Backend + `openModule` guards (verify all modules) |
| 5 | Security → Users (institution + enterprise directory) | **Done** — `/api/security/users-directory`, `renderSecurityUsersDirectory` |
| 6–8 | Portal roles, PA role constant | **PA** added to `ROLES`; registration UI may need PA label in all forms |
| 7 | SSD `29645654` only, Edwin / Mwendegu | Env defaults in `app.js` (verify DB has only one active SSD) |
| 12–13 | Forgot username message; portal tabs one line | **Done** in `index.html` |
| 14 | Auto password change gate (upper/lower/symbol, min 6) | **Done** in `main.js` + `requireFirstLoginPassword` |
| 15–16 | OTP / login attempt messages | Partial — `remaining_attempts` surfaced in `mapLoginErrorMessage` |
| 17 | Principal/HOI unblock on login | **Done** — panel + `/api/public/hoi-unblock*` |
| 18 | Username & Password Reset submodule | **Done** — `renderCredentialsResetHub` + PATCH username API |
| 22 | Split Institution / Enterprise Authentication & Permissions | Partial — titles/focus via `accessFocus`; category matrix UI still shared with `renderModuleRights` |
| 23 | Logs Audit vs credentials split | Documented in UI copy; blocked users stay in audit module |
| 25 | Configure system API 404 | Stub routes added earlier (`/api/system/config`) |
| 26–27 | Recycle split, horizontal toolbars | Partial — verify per submodule in dashboard |

## Partial / not complete

| # | Topic | Notes |
|---|--------|--------|
| 1 | Full multi-tenant isolation | Needs endpoint-by-endpoint audit |
| 2 | Comprehensive vs senior secondary CBC scoping | Filtering started in `dashboard.js`; extend all forms/APIs |
| 9–11 | TSC/MoE, application/vacancy/admission routing | Control centre + portals need full blink/DB workflow |
| 21 | Dashboard chart/donut visual refresh | CSS pass still needed |
| 24 | Institution/enterprise requests blink | Not fully verified |
| 27–37 | Registration toolbars, admission/parent CSV, staff import, exam timetable, grade sheet (EE1/ME…) | **Scaffolded** — see subagent notes; exam gen (34–36), professional docs DB (33), live PDF serial (36–37) still partial |
| 37 | `www.theimis.com` timeout | **Infrastructure** — nginx, Docker `imis_app`, DNS, firewall (see `PASTE-MEGA-UPDATE-REV206.txt`) |

## Localhost verification checklist

1. Start app (Laragon/Docker) and hard-refresh (`Ctrl+F5`).
2. Login ICT user (e.g. `Kasienyo`) — Staff portal, correct institution code.
3. Security → Users — online/offline lists load.
4. Security → Username & Password Reset — reset + username amend.
5. Security → Institution / Enterprise Authentication & Permissions — matrix opens.
6. Login → Principal/HOI Unblock — OTP + reset (test institution).
7. Enterprise Dashboard — SMS / Email / Dashboard delivery checkboxes.
8. Configure System — no “API endpoint not found”.

## Deploy

Use `PASTE-MEGA-UPDATE-REV206.txt` on VPS after localhost passes. Always copy **full** `public/` and `src/app.js`, then restart `imis_app`.
