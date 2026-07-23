# IMIS National Platform — Implementation Steps (rev250)

Status legend: **DONE** | **PARTIAL** | **TODO**

Bundle revision: **rev250**

---

## Step 1: Enterprise Platform Orchestration Layer — **PARTIAL**

### What works
- `routes/enterprise-platform.js` — workflow registry CRUD, event publish/catalog, notification bridge, health/status/engine list
- `public/js/imis-enterprise-platform.js` — client event bus, dashboard refresh on events, exam/academic bus bridge, workflow panel hydration
- Mounted in `src/app.js` at `/api/enterprise/*`
- Script loaded in `public/dashboard.html?v=250`

### Gaps
- No SSE/stream consumer endpoint (poll-only via catalog sync)
- Workflow registry is file-backed (`_enterprise/`), not MySQL
- Notification bridge falls back to file queue when `communication_announcements` insert fails
- No UI workspace for enterprise orchestration (panel only on Principal dashboard sidebar)

### Files
- `routes/enterprise-platform.js`
- `public/js/imis-enterprise-platform.js`
- `config/imis-national-engines.js` (engine catalog for `/api/enterprise/engines`)
- `src/app.js`, `public/dashboard.html`

### Validate
1. Restart server
2. Ctrl+F5 on dashboard
3. `GET /api/enterprise/health` (auth) → `{ rev: "rev250", status: "ok" }`
4. `GET /api/enterprise/status` → engine counts
5. Principal dashboard sidebar shows Enterprise Workflows panel (empty until workflows POSTed)

---

## Step 2: Complete Role Dashboards — **PARTIAL**

### What works
- Scopes: `moe`, `tsc`, `bom`, `principal`, `teacher`, `parent`, `institution`, `enterprise`, `county`, `compliance`, `risk`
- Live KPIs from `/api/dashboard/summary` + `/api/dashboard/intelligence`
- MoE: learners, enrollment, gender, capitation, welfare, support staff, BoM count — **no teacher management KPIs**
- TSC: teachers, attendance, lesson coverage — **no capitation/finance KPIs**
- BoM: academic + attendance + teacher + finance + capitation + discipline (live DB + governance file store)
- Principal (`HEAD_OF_INSTITUTION`): academic + attendance + discipline + finance + teacher + risk KPIs
- Export: `GET /api/dashboard/export` (JSON/CSV, gated roles)
- Drill: `GET /api/dashboard/drill/:metric` (learners, attendance, discipline, teachers)
- `renderPrimaryDashboardHub()` uses `principal` scope for HOI; `resolveDashboardScope()` maps HOI → `principal`

### Gaps
- Many MoE/TSC chart slots render only when summary payload includes matching series (empty canvas + live KPI strip otherwise)
- Infrastructure score still placeholder (72) pending facilities module
- Drill-down UI is alert-based stub; full modal/grid not built
- CSV export via chart button uses query token (prefer Authorization header in next pass)
- `buildDashboardSummaryUrl` treats `principal` as unknown scope → institution summary (acceptable but not explicit)

### Files
- `routes/dashboard-intelligence.js`
- `public/js/imis-dashboard-intelligence.js`
- `public/dashboard.js`
- `public/dashboard.html`

### Validate
| Role | Scope | URL / action |
|------|-------|--------------|
| MOD | moe | Open dashboard-moe |
| TSC | tsc | Open dashboard-tsc |
| HOI | principal | Open dashboard-institution → Principal Command Center |
| BOM | bom | Open dashboard-bom hub |
| SSD | enterprise | dashboard-enterprise + export button |
| HOI/Admin | export | Click Export on institution/principal dashboard |

---

## Step 3: National Engine Registry — **PARTIAL**

### What works
- `config/imis-national-engines.js` — 10 engines with modules, workflows, apiPrefix
- `public/js/imis-national-engines.js` — client catalog + `renderNavStrip()`
- `GET /api/enterprise/engines` exposes server catalog

### Gaps
- Nav strip not auto-mounted on dashboard (call `IMIS_NATIONAL_ENGINES.renderNavStrip(el)` from hub shell in next phase)
- Teacher Performance engine apiPrefix points to governance stub, not dedicated TSC service
- No engine health aggregation dashboard

### Files
- `config/imis-national-engines.js`
- `public/js/imis-national-engines.js`
- `routes/enterprise-platform.js`

### Validate
- Browser console: `IMIS_NATIONAL_ENGINES.ENGINES.length === 10`
- `GET /api/enterprise/engines` (auth)

---

## Step 4: Attendance Intelligence + Lesson Coverage — **PARTIAL**

### What works
- `routes/attendance-intelligence.js` — summary, risk list, health (graceful empty when tables missing)
- `routes/lesson-coverage-engine.js` — summary, trends, health
- Mounted in `src/app.js`

### Gaps
- No dedicated client workspace UI (API-only foundation)
- `records_of_work` table may not exist on all deployments → coverage trends empty
- Predictions are rule-based, not ML
- Dashboard intelligence does not yet call these APIs for KPI overrides (uses inline SQL)

### Files
- `routes/attendance-intelligence.js`
- `routes/lesson-coverage-engine.js`
- `src/app.js`

### Validate
```
GET /api/attendance-intelligence/health
GET /api/attendance-intelligence/summary?type=learner
GET /api/lesson-coverage/health
GET /api/lesson-coverage/summary
```

---

## Step 5: Governance Engine Foundation — **PARTIAL**

### What works
- `routes/governance-engine.js` — BoM, policy, compliance, risk, audit, inspection modules (file-backed CRUD + transitions)
- `public/js/imis-governance-engine.js` — client workspace definitions
- Compliance/risk dashboard scopes merge governance file store + `misconduct_records`
- Mounted at `/api/governance/*`

### Gaps
- File store only (`_governance/`) — no MySQL governance tables yet
- BoM meetings/resolutions are stubs until populated via API
- No inspection scheduling integration
- Governance hub module navigation not fully wired from national engines strip

### Files
- `routes/governance-engine.js`
- `public/js/imis-governance-engine.js`
- `routes/dashboard-intelligence.js` (compliance/risk/bom enrichment)

### Validate
```
GET /api/governance/registry
GET /api/governance/compliance/score/summary?institution_id=1
POST /api/governance/bom/meetings (create stub meeting)
```

---

## Step 6: Documentation — **DONE**

This file.

---

## Step 7: Learner Lifecycle Engine (national) — **TODO**

- Central promotion/transition service beyond institution scope
- National learner ID cross-county search

## Step 8: Finance & Capitation National Roll-up — **TODO**

- County/national capitation reconciliation
- MoE capitation charts need institution-level roll-up queries in summary API

## Step 9: Teacher Performance Engine (TSC national) — **TODO**

- Dedicated `/api/tsc/*` service
- CPD tracking tables

## Step 10: Unified National Command Center (SSD) — **TODO**

- Single SSD cockpit wiring all engine health endpoints
- Real-time event stream UI

---

## Honest completion estimate

| Area | ~Complete |
|------|-----------|
| Enterprise orchestration | 55% |
| Role dashboards | 65% |
| Engine registry | 45% |
| Attendance / lesson APIs | 40% |
| Governance foundation | 50% |
| **National vision overall** | **~48%** |

---

## Top 5 next priorities

1. Wire `IMIS_NATIONAL_ENGINES.renderNavStrip()` into dashboard command center headers
2. Replace infrastructure placeholder with facilities/inventory queries when tables exist
3. MySQL migrations for governance + enterprise workflow persistence
4. Connect attendance/lesson coverage APIs into dashboard KPI refresh loop
5. Full drill-down modal UI (learners, attendance rows) replacing alert stub

---

## Known blockers

| Blocker | Impact |
|---------|--------|
| `records_of_work` may be absent | Lesson coverage trends empty |
| Governance data file-backed only | No cross-server replication |
| No national capitation allocation table | MoE capitation charts use payment notes heuristic |
| `communication_announcements` schema varies | Notification bridge may queue to file only |

---

## Quick validation checklist

1. `node -c` on changed JS route/client files (see below)
2. Restart Node server (`npm start` or existing process manager)
3. Ctrl+F5 dashboard
4. Test roles: MOD → moe, TSC → tsc, HOI → principal, BOM → bom, SSD → enterprise
5. Network tab: `/api/dashboard/intelligence?scope=principal`, `/api/enterprise/health`, `/api/governance/registry`
