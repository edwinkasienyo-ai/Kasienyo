# IMIS Examination & Academic Module — Full Audit (rev239)

**Bundle:** `rev239-exam-functional-suite`  
**Date:** 2026-06-06

## Flow (recommended path)

```
Core → Curriculum → Plan → Content → Assess → Process → Results → Analytics → Enterprise+
```

Use the **horizontal flow stepper** at the top of any workspace module, or follow the sidebar groups in order.

---

## How routing works

| Handler | Behaviour |
|---------|-----------|
| **legacy** | Opens full production UI (`renderCbcCurriculumEditor`) — same as Exam Generation photo |
| **production alias** | 50+ workspace tabs auto-route to production legacy tabs |
| **factory** | Assessment Factory (16 artifacts) |
| **workspace** | 9-panel shell + **functional form** (session, year, term, grade, stream, LA, strands) |
| **external** | Opens linked module (timetable, parents, notifications) |

**Production button** on any functional form opens the legacy workspace for that module.

---

## Module inventory by group

### Core (11)
| Submodule | Works via | Has |
|-----------|-----------|-----|
| Dashboard | Command centre + KPIs + workflow monitor | Live APIs, context bar, dashboard refresh |
| Examination Configuration | Functional form → **Production → Settings** | Sessions, types, grading rules sections |
| Curriculum Mapping | **Production → Curriculum tab** | Learning areas, strands, sub-strands, outcomes, values |
| Assessment Framework | Functional form + **Production → Curriculum** | Weightings, templates sections |
| Achievement Level Engine | Workspace + EE/ME/AE/BE/EM form | Save bands API, CBC preview |
| Workflow Governance | Workspace WORKSPACE_CONFIG | Gates, transitions |
| Approval Matrix | Workspace | Approval chains API |
| Operations Center | Workspace | Pipeline, pending queues |
| Academic Audit Center | **Production → Compliance** | Audit trail |
| Dashboard Integration | **Production → Portal Insights** | Sync logs |
| Settings Center | **Production → Settings** | Institution exam settings |

### Planning (7)
| Submodule | Routes to | Purpose |
|-----------|-----------|---------|
| Examination Registration | lifecycle | Register candidates |
| Examination Planning | lifecycle | Plan sessions |
| Timetabling | external → timetable-hub | Exam timetable |
| Room & Seating | lifecycle | Seating plans |
| Invigilation | lifecycle | Invigilator roster |
| Examination Administration | lifecycle | Admin workflow |

### Content (11)
| Submodule | Routes to | Purpose |
|-----------|-----------|---------|
| Assessment Factory | factory UI | 16 CBC artifacts, cascade selects |
| **Examination Generation** | **exam-generation (FULL FORM)** | Session, year, term, grade, stream, LA, strands, generate, print |
| Question Bank | question-bank | Create, import, moderate items |
| Assessment Bank | exam-database | Merged → exam database |
| Marking Scheme | exam-generation | Scheme builder |
| Teacher/Learner Notes | templates | Notes templates |
| Reference Materials | templates | Reference docs |
| Digital Library | exam-database | Content library |

### Assessment Types (11)
All route to **exam-generation** or **assessment-tracking** for creation; functional form provides type + context selectors.

### Processing (9)
| Submodule | Routes to | Purpose |
|-----------|-----------|---------|
| Attendance During Exams | exam-scripts | Script tracking |
| Exam Scripts | exam-scripts | Collection |
| Script Security | exam-scripts | Security |
| **Mark Entry Center** | **exam-entry (FULL FORM)** | Marks per class/grade/stream |
| Marking | exam-entry | Mark capture |
| Moderation | exam-entry | Moderation queue |
| Verification | exam-entry | Verify marks |
| Results Processing | gradebook + batch workflow | Validate→release chain |

### Results (13)
| Submodule | Routes to | Purpose |
|-----------|-----------|---------|
| **Gradebook** | gradebook | Per-learner subjects, EE/ME/AE/BE |
| Ranking / Position | gradebook | Rank engines |
| **Report Cards** | assessment-reports | CBC report output |
| Transcripts | progress-reports | Progress docs |
| Promotion / Graduation | lifecycle + decision tables | Promotion/graduation APIs |
| Certificates / Awards | assessment-reports | Certificate output |
| Appeals | functional workspace | Remarking |
| Parent/Learner/Teacher comm | portal-insights | Communications |

### Analytics (6)
| Submodule | Routes to |
|-----------|-----------|
| Academic Analytics | analytics |
| CBC / Competency / Institutional | analytics |
| County / National | analytics + rollup APIs |

### Operations, AI, Compliance, Extended, Enterprise+
Workspace modules with functional forms; key items with APIs: print jobs, competency evidence, digital CBT, version control, marketplace.

---

## Functional form (every workspace module)

Each non-legacy workspace shows:

1. **Flow stepper** (9 steps, horizontal)
2. **Toolbar:** View · Edit · Save · Delete · Download · Print · Process · Production
3. **Academic selectors:** Session, Year, Term, Grade, Stream, Learning Area, Week, Type
4. **Strands / Sub-strands** (curriculum & content modules)
5. **CBC bands preview** (results modules): EE, ME, AE, BE, EM
6. **Section fields** per active section tab

Selectors load from:
- `/api/exam-engine/academic-calendar`
- `/api/exam-engine/context/options`
- `/api/meta/lesson-plan-cascade`

---

## Merged / redirected (no duplicate UI)

| Removed from standalone UI | Merged into |
|--------------------------|-------------|
| Assessment Bank | Exam Database |
| AI Exam Generator | Exam Generation |
| Learner/Teacher comm modules | Portal Insights |
| Multiple audit centers | Compliance (Academic Audit uses compliance tab) |

---

## Dashboard communication

All actions publish `IMIS_EXAM_EVENT_BUS` events → `refreshDashboardFromExamEngine()` updates:
- Institution / Teacher / Parent / Finance / HR dashboard KPIs
- Performance charts when academic year changes

---

## Verification checklist

1. Hard refresh (`Ctrl+F5`) — footer `rev239-exam-functional-suite`
2. **Examination Generation** → full gold form (photo reference)
3. **Curriculum Mapping** → Production → curriculum tab with LA/strands
4. **Mark Entry** → Production → exam entry with grade/stream/LA
5. **Report Cards** → Production → assessment reports with CBC output
6. Any other submodule → functional form + **Production** button
7. Change header Year/Term/Week → Apply → open exam module → selectors pre-filled

---

## Files changed (rev239)

- `public/js/imis-exam-functional-forms.js` — NEW
- `public/js/imis-exam-engine.js` — legacy routing map, functional workspace
- `public/enterprise-shell.css` — flow stepper, toolbar, CBC bands
- `public/dashboard.html` — script load v239
- `public/dashboard.js` — bundle id
