# Submodule Audit — rev107-professional-portals

**Build:** `dash-bundle-rev107-professional-portals` / `ui-deploy-rev107-professional-portals`

## Fixes in this release

| Area | Issue | Fix |
|------|-------|-----|
| Institution application portal | Register appeared unresponsive (weak password + status hidden at page bottom) | Status moved to top; password hint + validation; visible errors via `iaGlobalStatus` |
| Vacancies portal | Same portal feedback gaps | Status at top; password hint; required-field checks |
| Admission portal | Status visibility | Already top-mounted; shared `PortalApi.showStatus` now scrolls into view |
| Teacher Professional Documents | Old instruction text, duplicate headers, generic CRUD | New `renderTeacherProfessionalWorkspace` with list + comprehensive form; old hub copy removed |
| Control Centre → Templates | Duplicate Templates entry | Removed `control-templates` from `enterprise-control` submodules |
| Sidebar (Templates / Laws) | Last items cut off | `padding-bottom: 96px` on `.sidebar-scroll` in `styles.css` + `enterprise-shell.css` |
| Library / Hostel / Transport submodules | Placeholder-only tiles | Added `renderLibraryHostelFocus` minimal working draft UI per `lhtFocus` |

## Submodule routing verification

All `SIDEBAR_SUBMODULES` entries route through `openModule()` to one of:

- Dedicated renderer (`renderTeacherProfessionalWorkspace`, `renderSystemTemplatesHub`, `renderCbcCurriculumEditor`, etc.)
- Enterprise placeholder hub with working tiles (`renderEnterprisePlaceholderHub`)
- CRUD module via `moduleConfigs` (`renderCrudModule`)
- Library/hostel focus workspace (`renderLibraryHostelFocus`)

### Teacher Professional Documents (`teacher-professional`)

| Submodule | Route | Renderer |
|-----------|-------|----------|
| Schemes of Work | `management-teacher-resources` + `resourceType: schemes` | `renderTeacherProfessionalWorkspace` |
| Lesson Plans | `lesson-plans` | same |
| Lesson Notes | `lesson-notes` | same |
| Record of Work Covered | `record-of-work` | same |
| Mark Books | `system-cbc-editor` + `examTab: gradebook` | CBC examination gradebook |
| Assessment Records | `system-cbc-editor` + `examTab: assessment-tracking` | CBC assessment tracking |
| Teacher Timetable | `timetable-hub` + `timetableView: teacher` | `renderTimetableEnterpriseHub` |

### Templates (single module)

- **Kept:** `system-templates` at end of sidebar (Governance group, SSD-only)
- **Removed:** Control Centre duplicate `control-templates`

### Portals (public)

| Portal | Register / Login / Forgot | API base |
|--------|---------------------------|----------|
| Institution application | ✅ | `/api/public/institution-applications/*` |
| Vacancies | ✅ | `/api/public/vacancies/*` |
| Admission | Submit + track (no account) | `/api/public/online-admission*` |

## Manual test checklist

1. Hard refresh dashboard (`Ctrl+F5`) — confirm bundle `dash-bundle-rev107-professional-portals`.
2. **Institution application** (`/institution-application.html`): Register with 10-character password → visible error at top; retry with 12+ char strong password → success message.
3. **Vacancies** (`/vacancies-portal.html`): Sign up / log in / forgot password — status always visible at top.
4. **Teacher Professional Documents** → open Schemes of Work / Lesson Plans — no old “Teacher planning hub…” text; save, edit, delete, print, AI generate.
5. **Sidebar** — scroll to Templates (SSD) or Laws; confirm last submodule fully visible.
6. **Control Centre** — confirm Templates tile no longer listed (only Governance → Templates at sidebar end).
