# IMIS REV550 Platform Amendments

Incremental platform scope for Joel Omino–safe deployment. **Do not commit** until VPS validation passes.

## Status summary (25 items)

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Multitenant institution scope | **Done** | `tenantQuery.js` + `tenantScope.js` — institution_id enforced; MOD/TSC national pick |
| 2 | User privacy (SSD/HOI only) | **Done** | `userPrivacy.js` — SSD, HOI, HOI2, DHOI only view others' full details |
| 3 | SSD archive separation | **Done** | `softDeleteService.js` — SSD deletes → `recycle_bin_items.institution_id = 0` (enterprise archive) |
| 4 | Unlimited people registries | **Done** | `UNLIMITED_LIST_MAX` + `UNLIMITED_PEOPLE_REGISTRY_TABLES` in `institutionModulePolicy.js` |
| 5 | MoE/TSC communication hubs | **Done** | `routes/national-communication.js` + hub UI + sidebar modules |
| 6 | MoE jurisdiction on registration | **Done** | Horizontal fields in `dashboard.js`; `oversight_scope` on POST `/api/users` |
| 7 | Enterprise dashboard cleanup | **Done** | No cockpit/register; `ent-inst-count` + `ent-health-badge` only in toolbar |
| 8 | Enterprise institution scope | **Done** | `ent-inst-select` → `IMIS_DATA.setSsdInstitutionScope` on all KPI loads |
| 9 | MoE dashboard cleanup | **Done** | Learners KPI first; no cockpit/risk; Mwendegu filtered via `dashboard-data.js` |
| 10 | TSC dashboard cleanup | **Done** | No cockpit/risk/AI; learning area label; attendance 0 when empty |
| 11 | TSC Joel Omino teacher data | **Partial** | Category falls back to total teachers; full LA breakdown needs lesson-plan seed |
| 12 | Access management HOI/HOI2/DHOI | **Done** | `isInstitutionAccessManagementRole` + module policy bypass for security modules |
| 13 | Professional documents tab hide | **Done** | CSS hides `pd-dashboard`; default focus → generator |
| 14 | TPD horizontal generator layout | **Done** | Scoped CSS in `imis-amendments-rev550.css` (grid sidebar + main) |
| 15 | Global entry dates lock | **Done** | Save dates locks per-LA pickers; saved window banner; HOI bypass |
| 16 | Entry auth tick persistence | **Done** | `eaPendingSelections` survives grade/stream change until save |
| 17 | Marks entry status column | **Done** | blank / X / Y column (Done / Not Done / Cancelled) |
| 18 | English/Kiswahili auto-sum | **Existing** | `resolveJoelCompositeTotal()` in marks entry composite grid |
| 19 | Moderation all learners | **Existing** | All learners shown; edit limited to authorized LAs |
| 20 | Verification sort/filter | **Partial** | Pipeline exists; full verification grid UI next phase |
| 21 | Merit list PL/Points/Remark | **Done** | PL (EE1..), PTS (8.0..1.0), REMARK; ADM NO hidden for JS grades |
| 22 | Merit competition ranking | **Existing** | `assignCompetitionRanks()` in `institutionMeritReportService.js` |
| 23 | Merit QR full list | **Existing** | QR block in merit report renderer |
| 24 | Governance catalog visibility | **Done** | `imis-amendments-rev550.css` overflow fix for governance-hub sections |
| 25 | Red marquee continuous scroll | **Done** | `imis-amendments-rev489.css` keyframes `translateX(0)` → `translateX(-50%)` |

---

## Dashboard data-source map

### Enterprise (`dashboard-enterprise.js`)
| KPI | API / table / submodule |
|-----|-------------------------|
| Total institutions | `GET /api/enterprise/dashboard/stats` · `institutions` |
| Active / pending institutions | Same · `institutions.status` |
| Total learners | Same · `learners` |
| Total teachers | Same · `teacher_profiles` |
| Online now | Session heartbeat · `user_sessions` |
| Platform health | `GET /api/system/health` · ops metrics |
| Institution drill-down | `GET /api/enterprise/institutions` + scope via `IMIS_DATA.setSsdInstitutionScope` |

### MoE (`dashboard-moe.js`)
| KPI | API / table / submodule |
|-----|-------------------------|
| Total learners nationally | `GET /api/moe/dashboard/stats` · `learners` |
| Male / female / GPI | Same · gender aggregates |
| Enrollment by level | `GET /api/moe/dashboard/enrollment-by-level` · `learners.grade` |
| Performance by county | `GET /api/moe/dashboard/performance-by-county` · `exam_marks_records` |
| BoM compliance | `GET /api/moe/dashboard/bom-compliance` · `bom_profiles` |
| Institution filter | `IMIS_NATIONAL_FILTERS` · excludes Mwendegu (`dashboard-data.js`) |
| Communication hub | `moe-communication-hub` · `POST/GET /api/national-communication/*` |

### TSC (`dashboard-tsc.js`)
| KPI | API / table / submodule |
|-----|-------------------------|
| Total teachers | `GET /api/tsc/dashboard/stats` · `teacher_profiles` |
| Teacher category | Same · `teacher_profiles.teacher_category` |
| Attendance today | Same · `attendance_records` (Teacher) |
| Lesson coverage | `GET /api/tsc/dashboard/lesson-coverage` · `lesson_plans` |
| Attendance by type | `GET /api/tsc/dashboard/attendance-by-type` |
| Communication hub | `tsc-communication-hub` · `POST/GET /api/national-communication/*` |

### Institution (`dashboard-institution.js`)
| KPI | API / table / submodule |
|-----|-------------------------|
| Learners / attendance | `GET /api/dashboard/institution/summary` |
| Exam status | `GET /api/dashboard/exam/status` · exam workflow |
| Last exam performance | Merit API · `institutionMeritReportService` |

### Teacher (`dashboard-teacher.js`)
| KPI | Source |
|-----|--------|
| Lessons today | `timetable` + staff assignment |
| Marks entry due | `exam_entry_authorizations` |
| Class mean | Marks for assigned grade/stream/LA only |

### Parent portal
| KPI | Source |
|-----|--------|
| Child results | `GET /api/parent/results` · learner link |
| Select learner | `guardian_id` → multiple learners |

### Exam workflow (institution)
| Step | API / submodule |
|------|-------------------|
| Entry authorization | `POST /api/exam-engine/workflow/entry-auth*` |
| Marks entry | `exam-entry` · `exam_marks_records` |
| Moderation | `exam_moderation` · `exam-workflow-pipeline` |
| Merit list | `GET /api/exam-engine/merit-report` · `imis-merit-list-report.js` |

---

## Exam mark display rule

See `EXAM-MARK-DISPLAY-RULES.md` — **`resolveJoelCompositeTotal()`** for Head Start, Mid Term, End Term composites.

---

## Deploy

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
.\HOTFIX-REV550-PLATFORM.ps1
```

VPS: `cd /var/www/imis && pm2 restart imis && pm2 save`

Hard-refresh dashboard: **Ctrl+Shift+R**
