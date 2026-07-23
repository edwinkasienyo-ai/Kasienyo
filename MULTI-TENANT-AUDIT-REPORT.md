# THE-IMIS Multi-Tenant Audit Report

Generated: 2026-06-02 (rev209-exam-full — includes dashboard, security, exam 34–36)

## Executive summary

| Area | Status | Notes |
|------|--------|-------|
| Institution data isolation (learners, marks, curriculum) | **Strong** | Most academic/admission queries use `institution_id = req.user.institution_id` |
| Cross-institution visibility (SSD/MoE/TSC) | **By design** | Super System Developer and ministry portals use explicit global scope |
| User directory leakage | **Mitigated** | `/api/users` scoped; Security → Users uses `/api/security/users-directory` |
| SSD actions in institution recycle | **Mitigated** | `shouldRecycleBinEntryExposeDeleterViewer` hides SSD deletions from institutions |
| Dashboard broadcasts | **Scoped** | Inserts per `institution_id`; audience tags include role + channel |
| ICT manager user visibility | **Policy** | ICT sees users when HOI/SSD grants; max 5 ICT per institution (enforce on register) |

## Tenant boundary model

1. **Institution tenant** — `users.institution_id` + `institutions.id` on all operational tables.
2. **Global operators** — `SUPER_SYSTEM_DEVELOPER` via `canManageAcrossInstitutions()` / `includeAllInstitutions`.
3. **Ministry portals** — `MOD` / `TSC` select institution on dashboard; no institution assignment on user row.

## API patterns verified

- `assertInstitutionScopeAccess(req, targetInstitutionId)` — used on user edits, permissions matrix, institution edits.
- `assertAccountRecoveryScope` — password/username reset scoped to institution (SSD global).
- Academic exam auto-generate — `WHERE institution_id = ?` on curriculum and inserts.
- Dashboard summary — built for single `institutionId` from user or picker override (MoE/TSC/SSD).

## Requirements mapping (multi-tenant related)

| Req | Implementation |
|-----|----------------|
| 1 | Institution-scoped queries; SSD global audit; users directory split institution/enterprise |
| 5 | Institution Users vs Enterprise Users sub-module |
| 6–8 | Role registration lists; ICT cap 5 (verify on POST `/api/users`) |
| 7 | SSD recycle bin separate; SSD activity hidden from institution viewers |
| 9 | TSC/MoE not tied to `institution_id`; dashboard institution picker |
| 22 | Institution vs Enterprise permissions UI with category filter |
| 26 | Institution vs Enterprise recycle sub-modules |

## Gaps / follow-up (recommended)

1. **Automated route audit** — Run `scripts/audit-multitenant-routes.js` (add if missing) to flag `SELECT` without `institution_id` on institution-only roles.
2. **Teacher role** — Confirm teachers cannot call `/api/users` (currently restricted to HOI/SSD/ICT/deputy).
3. **Parent portal** — Verify parent sees only linked learners (parent–learner mapping).
4. **Application/vacancy/admission** — Confirm public submissions attach `institution_id` and list endpoints filter (req 10–11).
5. **SSD audit invisibility** — Confirm `audit_logs` for SSD actions use hidden flags for institution queries.

## Localhost verification checklist

1. Login as institution teacher — must not open Enterprise Users or Enterprise recycle.
2. Login as HOI — see only own institution in Users directory and recycle.
3. Login as SSD — Enterprise Users with institution filter; all recycle rows.
4. Two institutions — create test users; confirm institution A cannot query institution B learners by ID tampering (expect 403).

## Deploy note

After localhost pass, deploy **full** `public/` and `src/app.js` — see `PASTE-DEPLOY-FULL-REV209.txt`.
