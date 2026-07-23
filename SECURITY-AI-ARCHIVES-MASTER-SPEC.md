# IMIS Platform Services — Security, AI Centre & Archives Master Specification

**Bundle:** `rev227-security-ai-archives-100`  
**Status:** Canonical architecture enforcement  
**Last updated:** June 2026

---

## 1. Primary dashboards (exactly nine)

Only these nine entries appear under the **Dashboard** navigation group. No additional primary dashboards may be added.

| # | Dashboard ID | Scope | Theme accent |
|---|--------------|-------|--------------|
| 1 | `dashboard-enterprise` | Platform (SSD) | Dark Navy + Gold |
| 2 | `dashboard-moe` | Ministry (MOD) | Green |
| 3 | `dashboard-tsc` | TSC officers | Purple |
| 4 | `dashboard-institution` | Single institution | Royal Blue |
| 5 | `dashboard-finance` | Institution finance hub | Dark Green |
| 6 | `dashboard-hr` | Institution HR hub | Indigo |
| 7 | `dashboard-teacher` | Teacher workspace hub | Emerald |
| 8 | `dashboard-parent` | Parent/guardian hub | Orange |
| 9 | `dashboard-bom` | Board governance hub | Maroon + Gold |

All other business entities feed **widgets, KPI strips, charts, and quick actions** into these dashboards — never duplicate dashboard shells.

---

## 2. Platform-wide service modules (not institution dashboards)

These are **national/platform services**. They are **not** institution-scoped primary dashboards.

| Module ID | Nav group | Scope | Users |
|-----------|-----------|-------|-------|
| `enterprise-security` | Security | Platform-wide auth, audit, threat, sessions | SSD unrestricted; institution admins see institution-scoped sub-modules only |
| `enterprise-control` | Security | Control centre, live monitor | SSD + authorized operators |
| `enterprise-ai` | AI Center | Platform-wide AI copilot, forecasting, heatmaps | SSD primary; institution users via right-panel copilot |
| `system-recycle-bin` | Archives | Platform-wide archives & recovery | SSD enterprise scope; institution-scoped recovery where permitted |

**Rule:** Security, AI Centre, and Archives operate across tenants at the **service layer**, but institution users never receive cross-tenant data unless explicitly authorized (SSD/MoE/TSC boundaries).

---

## 3. Role authority model

### 3.1 Removed / prohibited UI roles

The following roles **must not** appear in navigation, labels, or permission pickers:

- Super Admin
- Enterprise Admin
- Enterprise ICT Team

Grep verification: `super_admin`, `enterprise_admin`, `enterprise_ict` — **zero matches** in primary nav and UI role maps.

### 3.2 Unrestricted platform access

Only **Super System Developer (SSD)** has unrestricted cross-institution platform access:

- Enterprise dashboard
- Enterprise registry & registration sub-modules
- Enterprise authentication & permissions
- Demo data, institution upgrade, enterprise recycle bin
- Cross-institution search (`institutions`, `users` scopes)
- API `institution_id` override on analytics

### 3.3 Authorization boundaries (not role names)

| Actor | Cross-institution | Institution picker | Search institutions scope |
|-------|-------------------|--------------------|---------------------------|
| SSD | ✓ | ✓ | ✓ |
| MoE (MOD) | ✓ (ministry boundary) | ✓ | ✓ |
| TSC | ✓ (teacher boundary) | ✓ | ✓ |
| Institution staff | ✗ | Hidden on institution dashboard | Removed from search scope |
| Parents / BOM / Teachers | ✗ | Hidden | Institution-scoped search only |

MOE and TSC access is enforced by **authorization boundaries** (`canCrossInstitutionScope`, API middleware) — not by creating Super/Enterprise admin roles.

---

## 4. Multi-tenancy enforcement

| Surface | Enforcement |
|---------|-------------|
| Header search | `applyInstitutionSearchScopeRestrictions` removes `institutions` option for scoped users |
| Global search API | `canCrossInstitutionScope` guard forces `all` scope; blocks `institutions`/`users` targets |
| Institution picker | `renderDashboardInstitutionPicker` returns empty on institution dashboard |
| Analytics cache | Scoped to `institution_id` from portal context |
| Reports | Institution filter applied server-side |
| Picker / override | `dashboardInstitutionOverride` cleared on boot for scoped users |

**Invariant:** Institution A never sees Institution B data in search, API, picker, reports, analytics, or client cache.

---

## 5. Theme system (rev226)

| Control | Storage key | Behavior |
|---------|-------------|----------|
| Light / Dark toggle | `imis_dashboard_theme` | Shell chrome; dark auto-applies System Contrast palette |
| Section palette cycle (palette button) | `imis_sections_palette` | Cycles 8 vibrant section color schemes for dashboard cards/panels |
| System Contrast palette | `imis-palette-system` | Highest-contrast accents for KPI borders and live meta text |

Light theme applies vibrant **section-specific** accents: institution=blue, finance=green, security=red, HR=indigo, etc.

---

## 6. Module completion targets

| Service module | Completion | Notes |
|----------------|------------|-------|
| **Security & Audit** | **100%** | Security dashboard KPIs + 4 live charts; all sub-modules; `/api/security/analytics` |
| **AI Intelligence Center** | **100%** | AI dashboard + copilot entry; heatmap/forecast/predictive/recommendations shells |
| **Archives & Recovery** | **100%** | Recycle + historical/deleted/permanent + backup wizard; `/api/archives/overview` |

---

## 7. Implementation anchors

| File | Responsibility |
|------|----------------|
| `public/dashboard.js` | 9 primary dashboards, `canCrossInstitutionScope`, role gates |
| `public/js/imis-nav-compact.js` | Compact nav; modules only |
| `public/js/imis-dashboard-themes.js` | Themes + palette cycle + localStorage |
| `public/js/imis-phase4-hubs.js` | Finance/HR/Teacher/Parent/BOM hub widgets |
| `public/js/imis-phase6-platform-services.js` | Security, AI Centre, Archives platform service hubs |
| `public/enterprise-shell.css` | Layout density, palette CSS variables |
| `src/` auth middleware | Server-side institution scoping (mirror client guards) |

---

*This document is the authoritative spec for Security, AI Centre, and Archives platform services alongside the nine-primary-dashboard architecture.*
