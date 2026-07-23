# Multitenant Security Audit — rev117-security-multitenant

**Date:** 2026-05-24  
**Build:** `ui-deploy-rev117-security-multitenant` / `dash-bundle-rev117-security-multitenant`

## Summary

| Result | Count |
|--------|------:|
| **Pass** | 14 |
| **Fail (fixed)** | 3 |
| **Remaining risk (Low)** | 2 |

## Pass — API areas (institution_id enforced)

| Area | Mechanism | Status |
|------|-----------|--------|
| Learners / Admission CRUD | `requireInstitutionScopeForRequest` + `WHERE institution_id = ?` | **Pass** |
| Staff profiles (teachers, non-teaching, BOM) | moduleConfigs CRUD scoping | **Pass** |
| Teacher resources | institution scope + teacher role column filter | **Pass** |
| Attendance | institution scope on all CRUD | **Pass** |
| Academic exams & marks | institution scope on all CRUD | **Pass** |
| Finance (fees, payroll, procurement) | institution scope on all CRUD | **Pass** |
| HR leave & recruitment | institution scope on all CRUD | **Pass** |
| Welfare | institution scope on all CRUD | **Pass** |
| Communication messages | institution scope | **Pass** |
| Recycle bin | `determineRecycleVisibilityScope` + cross-institution 403 | **Pass** |
| Institution registry edit/view | `assertInstitutionScopeAccess` | **Pass** |
| User list (institution roles) | `WHERE u.institution_id = ?` | **Pass** |
| Global search | resolves tenant via `requireInstitutionScopeForRequest` | **Pass** |
| Exam generation stack | institution-scoped exam tables | **Pass** |

## Fail → Fixed

| Issue | Fix |
|-------|-----|
| **Live System Configuration UI never registered** — `hub.js` returned early because `window.request` was undefined at load time (script loads before `dashboard.js`) | Lazy `apiRequest()` resolver; always export `renderSystemConfigHub` / `renderDynamicTemplateHub`; expose `window.request` from dashboard |
| **`GET /api/system/config` returned 404** — API catch-all middleware was registered before system-config and template routes | Moved 404 catch-all handlers to end of `app.js` (after all route registrations) |
| **Module mutations without edit-grant check** — institution users with VIEW-only grants could POST/PUT/DELETE via generic CRUD routes | Added `hasModuleEditAccess`, `enforceModuleMutationAccess` on POST/PUT/DELETE in moduleConfigs loop |

## Remaining risks (Low)

| Risk | Mitigation |
|------|------------|
| **Super/System Developer cross-tenant reads** — by design for platform ops | Restrict SSD/SD accounts; audit logs on sensitive reads |
| **Legacy single-key teacher resources grant** — parent key `management-teacher-resources` still grants all teacher-professional submodules via bundle logic | Prefer granting individual `teacher-professional-*` keys in Access Control (rev117) |

## Cross-institution access

- Institution users attempting another institution's data receive **403** via `assertInstitutionScopeAccess`.
- Only **Super System Developer** (and scoped System Developer assignments) may operate across institutions.

## Verification steps

1. Hard refresh dashboard → bundle `dash-bundle-rev117-security-multitenant`.
2. Log in as institution HoI → confirm `/api/users` returns only own institution.
3. Log in as SSD → Governance → **System Configuration** → Live Configuration loads email/SMS/branding/URLs.
4. Grant VIEW without UPDATE on a module → POST returns 403.
