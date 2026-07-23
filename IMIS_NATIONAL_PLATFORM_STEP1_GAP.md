# IMIS National Platform — Step 1 Gap Report (rev250)

> See also: [IMIS_NATIONAL_IMPLEMENTATION_STEPS.md](./IMIS_NATIONAL_IMPLEMENTATION_STEPS.md) for the full step-by-step checklist.

**Date:** 2026-06-02  
**Bundle:** `rev250-dashboard-intel`

## Step 1 Status: PARTIAL

Step 1 establishes the enterprise orchestration layer, governance foundation, role dashboards, and national engine registry. It is operational for development and UAT — not national-scale production.

---

## Implemented (DONE)

| Area | Status | Key files / endpoints |
|------|--------|----------------------|
| Enterprise Platform Layer | DONE (foundation) | `routes/enterprise-platform.js`, `public/js/imis-enterprise-platform.js` — `/api/enterprise/health`, `/workflows`, `/events/publish`, `/events/catalog`, `/notifications/trigger` |
| Governance Engine | DONE (foundation) | `routes/governance-engine.js`, `public/js/imis-governance-engine.js` — BoM, Policy, Compliance, Risk, Audit, Inspection with workflow transitions |
| Role dashboards rev250 | PARTIAL | `imis-dashboard-intelligence.js` — MoE, TSC, BoM, Parent, Teacher, Institution, Enterprise, **Principal**, County, Compliance, Risk |
| Dashboard intelligence API | PARTIAL | `routes/dashboard-intelligence.js` — scope enforcement, live SQL, `/api/dashboard/export` |
| National engine registry | DONE (catalog) | `config/imis-national-engines.js`, `public/js/imis-national-engines.js` |
| Attendance Intelligence API | PARTIAL | `routes/attendance-intelligence.js` — summary, risk, prediction stubs from live `attendance_records` |
| Lesson Coverage API | PARTIAL | `routes/lesson-coverage-engine.js` — planned/conducted/missed from `lesson_plans` |
| App wiring | DONE | `src/app.js` mounts enterprise, governance, attendance, lesson-coverage routes |
| Script loading | DONE | `dashboard.html` loads rev250 scripts |

---

## Gap Report by Engine (% = operational completeness vs directive)

| Engine | Est. % | What works | What's missing |
|--------|--------|------------|----------------|
| Enterprise Platform | 15% | File-backed workflow registry, event bus, notification queue | Kafka/RabbitMQ, visual workflow builder, SLA, recovery, load testing |
| Governance | 12% | JSON stores, 3+ transitions per module, dedicated workspaces | PA engine, whistleblower, anti-corruption, child protection, national reporting |
| Dashboards | 35% | Live KPIs/charts per role, scope isolation, export/drill gating | Full drill targets, all chart series from DWH, county/sub-county dashboards |
| Academic / Exam | 40% | rev249 manifest + dedicated workspaces | 160 modules need domain-specific forms, not universal workspace only |
| Attendance Intelligence | 20% | Summary + risk from DB | Transport, boarding, visitor, forecasting, AI dropout prediction |
| Lesson Coverage | 15% | Plan vs approved ratio | Timetable-linked conducted/missed/makeup lifecycle |
| Learner Lifecycle | 8% | Learners CRUD exists | Full admission→alumni timeline, documents, medical, special needs |
| Finance / Capitation | 25% | Fee payments, capitation in dashboards | Budgeting, reconciliation, parent-only capitation view |
| IAM / Security | 30% | RBAC, auth, audit hooks | MFA, RLS, tenant isolation at DB level, SSO/SAML |
| Notification | 15% | Trigger API + announcements table | SMS/email/push delivery, scheduling, retry, read receipts |
| Mobile (Flutter) | 0% | — | No app, no offline sync |
| BI / Data Warehouse | 0% | — | No ETL, no data lake, no national analytics warehouse |
| AI Engine | 5% | Rule-based insights in dashboard API | ML predictions, copilots, intervention workflows |

**Overall national vision completion: ~28–32%**

---

## Role Dashboard Enforcement

| Role | Scope | Enforced |
|------|-------|----------|
| MOD | moe, county, enterprise | Yes — no teacher HR ops in MoE UI |
| TSC | tsc | Yes — no capitation/finance charts |
| HEAD_OF_INSTITUTION | principal (preferred), institution | Yes |
| BOM | bom, principal, compliance, risk | Yes |
| PARENT | parent | Yes — linked learners only |

---

## Validation

1. Restart Node server.
2. Hard refresh dashboard (`Ctrl+F5`) — footer should show `rev250-dashboard-intel`.
3. **Principal:** login as `HEAD_OF_INSTITUTION` → Institution dashboard → Principal Command Center KPIs + workflow panel.
4. **MoE:** login as MOD → national scope → no teacher-management panels.
5. **TSC:** login as TSC → teacher/lesson coverage only.
6. **API smoke:**
   - `GET /api/enterprise/health`
   - `GET /api/governance/registry`
   - `GET /api/attendance-intelligence/summary?institution_id=1`
   - `GET /api/dashboard/intelligence?scope=principal&institution_id=1`

---

## Top 5 Next Priorities

1. **Learner Lifecycle Engine** — admission→exit workflows with timeline, parent linkage, documents.
2. **Teacher Performance Engine** — rank compliance from lesson coverage + mark submission + appraisal.
3. **Notification Engine hardening** — SMS/email providers, event-triggered parent alerts on attendance/results.
4. **Governance expansion** — PA, inspection reports, national reporting, policy acknowledgement tracking.
5. **Exam/Academic domain forms** — replace universal workspace with submodule-specific operational UIs per manifest.

---

## Blockers

- MySQL monolith (not PostgreSQL + read replicas per directive).
- No Kafka/RabbitMQ — events are file-backed.
- Several governance/audit tables may not exist; file stores used as fallback.
- `infrastructureScore` in principal scope uses placeholder until infrastructure engine exists.
- Flutter mobile not started.

---

## Files Changed (Step 1)

**Created:** `routes/enterprise-platform.js`, `routes/governance-engine.js`, `routes/attendance-intelligence.js`, `routes/lesson-coverage-engine.js`, `config/imis-national-engines.js`, `public/js/imis-enterprise-platform.js`, `public/js/imis-governance-engine.js`, `public/js/imis-national-engines.js`

**Modified:** `routes/dashboard-intelligence.js`, `public/js/imis-dashboard-intelligence.js`, `public/dashboard.js`, `public/dashboard.html`, `src/app.js`
