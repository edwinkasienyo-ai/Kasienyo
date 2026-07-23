# Roles & UI Fix Report — rev152

**Date:** 2026-05-27  
**Bundle:** `rev152-roles-and-ui-fix`  
**Source of truth for roles:** `public/index.html` portal role dropdown

---

## Summary

| Area | Status | Notes |
|------|--------|-------|
| Portal roles aligned with login index | Done | `PUBLIC_ROLE_OPTIONS` trimmed to 14 login roles in `src/app.js` |
| Principal/HOI & ICT Manager registration | Done | Only `HEAD_OF_INSTITUTION` + `ICT_MANAGER`; labels match index |
| Removed "Head of Institution" registration label | Done | Uses `portalRoleLabel()` → **Principal / HOI** |
| SSD registration auto role | Done | Readonly **Super System Developer**; hidden `SUPER_SYSTEM_DEVELOPER` value |
| Admission single submodule | Done | Empty focus → picker only; strict focus shows one panel |
| Registration single submodule | Done | Sections default `display:none`; `registrationFocus` shows one workspace |
| Gold hub section styling | Done | `submodule-section-gold`, `hub-section-title` in `enterprise-shell.css` |
| Build stamp | Done | `rev152-roles-and-ui-fix` in `dashboard.js`, `app.js`, `server.js` |

---

## 1. Roles (server)

**File:** `src/app.js`

- `PUBLIC_ROLE_OPTIONS` now matches `public/index.html` exactly (no `ADMIN`, `SYSTEM_DEVELOPER`, `SUPPLIER`, etc. in assignable portal list).
- `IIMS_BUILD_STAMP` → `rev152-roles-and-ui-fix`.
- Default admission letter sign-off → **Principal / HOI** (not "Head of Institution").

**Verify:** `GET /api/meta` or login footer shows `rev152-roles-and-ui-fix`. Register a user as SSD — assignable roles list should match login dropdown labels.

---

## 2. Roles (dashboard registration)

**File:** `public/dashboard.js`

- `PORTAL_ROLE_LABELS` / `portalRoleLabel()` — labels match index.html (e.g. **Principal / HOI**, **D / Principal - HOI**, **S / Teacher**, **HoD**).
- **SSD Registration:** role field readonly; POST uses `SUPER_SYSTEM_DEVELOPER`.
- **Principal/HOI & ICT Manager Registration:** dropdown only `HEAD_OF_INSTITUTION`, `ICT_MANAGER`.
- **User Registration:** portal roles only via `PORTAL_ROLE_KEYS`.
- Profile table filter uses `ICT_MANAGER` instead of `SYSTEM_ADMINISTRATOR`.

---

## 3. Single submodule — Admission

**Root cause:** `(!focusMode || focusMode === "bio")` showed **all** panels when no sub-module was selected.

**Fix:**

- No `admissionFocus` → picker message only (no panels).
- With `admissionFocus` → strict equality (`focusMode === "register"`, etc.) so only one panel is visible.

**Verify:** Sidebar → Admission → **Admission Register** — only register table; **Learners Registration** — only bio form.

---

## 4. Single submodule — Registration & other hubs

- Registration sections start hidden; `hideAllSections()` + `registrationFocus` shows one section.
- Hub picker header hidden when a focus is active.
- Existing gold classes (`submodule-section-gold`, `hub-section-title`) applied to registration/admission headers.

**Verify:** Registration → **Principal/HOI & ICT Manager Registration** — only that form; not institution/SSD/user sections together.

---

## 5. Cache bust

| Asset | Version |
|-------|---------|
| `public/dashboard.js` | `v=152` |
| `public/enterprise-shell.css` | `v=152` |
| `CLIENT_UI_BUNDLE_ID` | `rev152-roles-and-ui-fix` |

Hard refresh (Ctrl+F5) after deploy.

---

## 6. Incident note

During this run, `public/dashboard.js` was briefly empty on disk (likely concurrent agent write). Restored from git and re-applied rev152 fixes. If UI looks like an old bundle, confirm file size ~800KB+ and bundle chip shows `rev152-roles-and-ui-fix`.

---

## Files changed

- `public/dashboard.js`
- `public/dashboard.html`
- `public/enterprise-shell.css`
- `src/app.js`
- `src/server.js`
- `ROLES-AND-UI-FIX-REPORT.md` (this file)
