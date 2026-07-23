# THE-IMIS — EXAMINATION & ASSESSMENT COMPLETE MODULE INVENTORY & FORENSIC AUDIT

**Institution:** Joel Omino Comprehensive School (IMIS 042/CS/001) and multi-institution scale  
**Generated:** 2026-07-15T07:37:07.608Z  
**Scope:** Full Inventory Directive (Parts A–E) + Forensic Audit Directive (Phases 0–18)  
**Production path:** `public/js/imis-exam-workflow-pipeline.js` + `src/services/examWorkflowPipelineService.js`
**Registry:** `imis-exam-engine-registry.js` — **125 modules** (rev404)
**Auth guard:** `src/utils/examRouteRoleGuard.js` — levels view → moderate → approve → final

---

## PART A — MODULE HIERARCHY MAP

- **Examination & Assessment (Workflow Pipeline Hub)** — Active
  - Parent: Dashboard → Examinations & Academic
  - Files: public/js/imis-exam-workflow-pipeline.js (~24,400 lines)
  - DB: Multiple — see Part C

  - **Assessment Mapping** — Active
    - Parent: Workflow Pipeline
    - Files: imis-exam-workflow-pipeline.js ~14772–14850
    - DB: exam_assessment_mappings

  - **Batch Number Database** — Active
    - Parent: Workflow Pipeline
    - Files: imis-exam-workflow-pipeline.js ~batch CRUD
    - DB: exam_batch_numbers

  - **Exam Timetabling** — Active
    - Parent: Workflow Pipeline
    - Files: imis-exam-workflow-pipeline.js ~2980–4220
    - DB: exam_timetable_schedules
    - Observed issues: Dual MySQL (Docker vs host) caused stale slot data — mitigated v104

  - **Timetabling Database** — Active
    - Parent: Workflow Pipeline
    - Files: imis-exam-workflow-pipeline.js
    - DB: exam_timetable_schedules

  - **AI Auto Timetable** — Partial
    - Parent: Workflow Pipeline
    - Files: imis-exam-workflow-pipeline.js
    - DB: exam_timetable_schedules

  - **Room & Seating** — Active
    - Parent: Workflow Pipeline
    - Files: imis-exam-workflow-pipeline.js
    - DB: exam_room_seating_plans

  - **Exam Marking Authorization** — Active
    - Parent: Workflow Pipeline
    - Files: imis-exam-workflow-pipeline.js ~15356+
    - DB: exam_marking_authorizations

  - **Exam Entry Authorization** — Active
    - Parent: Workflow Pipeline
    - Files: imis-exam-workflow-pipeline.js ~15356+
    - DB: exam_entry_authorizations

  - **Exam Registration** — Active
    - Parent: Workflow Pipeline
    - Files: imis-exam-registration.js + pipeline
    - DB: exam_candidate_registrations, exam_registration_windows

  - **Nominal Roll** — Active
    - Parent: Workflow Pipeline
    - Files: imis-exam-workflow-pipeline.js
    - DB: exam_nominal_roll, exam_candidate_registrations

  - **Exam Generation / Paper Design** — Partial
    - Parent: Workflow Pipeline
    - Files: imis-exam-workflow-pipeline.js + imis-exam-creation-*
    - DB: generated_examinations, exam_papers
    - Observed issues: Section marks mapping partial per REV211 audit

  - **Question Bank Database** — Partial
    - Parent: Workflow Pipeline
    - Files: pipeline + question bank tabs
    - DB: question_bank_items, assessment_bank

  - **Marks Entry** — Active
    - Parent: Workflow Pipeline
    - Files: imis-exam-workflow-pipeline.js renderMarksEntry ~17676
    - DB: exam_marks_records, exam_marks_entry_trail

    - **Single Entry** — Active
      - Files: saveLearnerMarksFromRow ~6307
      - DB: exam_marks_records

    - **Bulk Entry (Save All)** — Active
      - Files: saveAllSavableMarks ~6501
      - DB: exam_marks_records

    - **Bulk Entry (CSV/OCR shell)** — Stubbed
      - Files: imis-exam-marking.js
      - DB: —
      - Observed issues: Placeholder UI only

    - **Mobile Entry shell** — Stubbed
      - Files: imis-exam-marking.js

    - **Correction workflow** — Partial
      - Files: moderation/amend + manual override
      - DB: exam_marks_records, exam_marks_manual_override
      - Observed issues: Delete marks forbidden; amend via moderation leadership

    - **Absence/Exemption (Not Done / Cancelled)** — Active
      - Files: special_code X/Y
      - DB: exam_marks_records.special_code

    - **Progress Centre** — Active
      - Files: buildMarksEntryProgressHtml ~17012
      - Observed issues: Deployed v106

    - **Entry Script (session email)** — Active
      - Files: deliverMarksEntrySessionScript
      - DB: —
      - Observed issues: Email requires SMTP; no QR/checksum sheet yet

    - **Marks Entry Session Record (QR/checksum)** — Partial
      - Observed issues: Phase 9 not fully built — trail exists, no session QR

    - **Post-save teacher lock** — Active
      - Files: resolveMarksEntryRowPostSaveLocked
      - Observed issues: v106 — admins bypass

    - **Entry Trail** — Active
      - Files: entry-trail tab + exam_marks_entry_trail
      - DB: exam_marks_entry_trail

  - **Examination Moderation** — Active
    - Parent: Workflow Pipeline
    - Files: renderModeration ~moderation tab
    - DB: exam_moderation_batches, exam_marks_records

    - **Moderation queue** — Active

    - **Approval/rejection workflow** — Partial
      - Observed issues: Process/revert/amend — leadership roles

    - **Moderator role permissions** — Active

    - **Moderation history/audit** — Partial
      - Observed issues: marks_json snapshots; full trail partial

    - **Incremental vs full load from Marks Entry** — Active

  - **Verification** — Active
    - Parent: Workflow Pipeline
    - DB: exam_verification_records

  - **Provisional Merit List** — Active
    - Parent: Exam Moderation & Merit Lists hub
    - Files: imis-merit-list-report.js (~4,750 lines)
    - DB: exam_merit_lists, exam_moderation_batches

    - **Mini Merit List** — Active

    - **Provisional Merit List** — Active

    - **Institution Merit List / Final Merit List** — Active

    - **Denominator/calculation engine** — Active
      - Files: computeJoelMeritTotals, band8FromScore
      - Observed issues: G1–3 core LA filter fixed v105

    - **Performance remarks engine** — Active
      - Files: MERIT_REMARK_BY_PL

    - **QR verification** — Active
      - Files: merit-report/qr-dataurl, register-serial

    - **Grade Analytics** — Active
      - Files: imis-merit-grade-analytics.js

    - **Stream / Subject Analysis** — Active
      - Files: subject-analysis, stream-analysis tabs

  - **Assessment Report (Learner Result Scripts)** — Active
    - Parent: Merit hub
    - Files: imis-exam-script-report.js + institutionExamScriptService.js
    - DB: exam_marks_records, exam_merit_lists

    - **Individual learner report** — Active

    - **Print/PDF layout** — Active

    - **Batch generation** — Partial

    - **DOCX export** — Stubbed

  - **Exam Malpractice Management** — Active
    - Parent: Workflow Pipeline
    - Files: renderMalpractice ~15741
    - DB: exam_malpractice_records
    - Observed issues: Not auto-linked to marks entry Cancelled in all paths

  - **Result Database** — Active
    - Parent: Merit hub
    - DB: exam_result_database

  - **Ranking / Report Cards / Gradebook tabs** — Partial
    - Parent: Workflow Pipeline
    - Observed issues: Some route to merit hub or legacy shells

  - **Reconciliation Engine** — Partial
    - Observed issues: grade1-reconcile audit/restore endpoints exist; no nightly continuous engine (Phase 11 gap)

  - **Audit Trail / Logging** — Partial
    - DB: exam_marks_entry_trail, mark_moderation_log, exam_module_audit, security audit
    - Observed issues: Phase 10 full immutable trail not complete for all actions

  - **Legacy exam-marking routes** — Deprecated
    - Files: routes/exam-marking.js
    - DB: exam_marks (legacy)
    - Observed issues: Parallel to exam_marks_records — confusion risk

  - **Digital Script Management** — Stubbed
    - Files: public/modules/examinations/exam-scripts.js

  - **Exam Command Center / Enterprise workspaces** — Partial
    - Files: imis-exam-command-center.js, imis-exam-enterprise-layer.js, 100+ workspace audit.js files
    - Observed issues: Many workspace shells with functional forms; production path is workflow pipeline

## PART A (SUPPLEMENT) — 125 REGISTRY MODULES BY PILLAR

| Pillar (focusKey) | Count | Status summary |
|-------------------|-------|----------------|
| dashboard | 6 | Partial — KPI/chart dashboards |
| exam-planning | 5 | Active — curriculum, timetable, seating |
| session-reporting | 13 | Active — mapping, auth, registration, nominal roll |
| exam-generation | 10 | Mixed — generation Active; paper design Partial |
| marking-entry | 8 | Active — marks entry, moderation hub, malpractice |
| results-processing | 17 | Mixed — merit/scripts Active; gradebook/ranking Stub |
| cbc-assessment | 7 | Stub — removed from sidebar |
| communication | 6 | Stub — parent/learner comm removed |
| analytics | 11 | Partial/Stub — hidden from sidebar |
| ai-academic | 10 | Stub |
| archives | 5 | Partial |
| backend engines | 29 | Partial/Stub — workspace scaffolds |

## PART B — DASHBOARD DATA RELAY MAP

| Dashboard | Widget | Data displayed | Source | Refresh | Issues |
|-----------|--------|----------------|--------|---------|--------|
| Institution Dashboard | Exam Status / Marks Entry Progress | Completion %, entered/total, batch moderation label | exam_marks_records, exam_moderation_batches, exam_merit_lists via dashboard-api.js | On-demand + cached ~120s | None known post v2 redesign |
| Institution Dashboard | Performance KPI cards | Mean scores, EE/ME/AE/BE counts when merit generated | exam_merit_lists / moderation | On-demand | — |
| Teacher Dashboard | Marks Entry Coverage chart | Teacher-scoped completion % | GET /api/dashboard/exam/marks-entry-progress | Fresh flag on load | — |
| Teacher Dashboard | Exam session summary | Active batch, entry window | exam_batch_numbers, entry auth | On-demand | — |
| Service Provider / SSD | Exam workflow access | Same pipeline tabs when institution context set | Workflow pipeline | Live on tab | — |
| Parent Dashboard | Last exam mean, rank, LA scores | Learner report aggregates | getParentLearnerReport / merit or marks | On-demand | Embargo not enforced in audit |
| Learner Dashboard | Last exam mean, subject scores | Portal learner view | Same as parent | On-demand | Phase 4a gap |
| MoE Dashboard | County/institution performance | Aggregated exam performance | getMoEPerformanceByCounty | On-demand | — |
| Enterprise / TSC / MoE / Finance / HR / BoM | — | No dedicated exam widgets found in codebase | — | — | N/A — not implemented |

## PART C — DATABASE SCHEMA EXTRACT

**Tables identified:** 91

### acad_calendar_terms
- **Migration source:** sql/migrations/007_exam_academic_foundation.sql
- **Row count:** Run `SELECT COUNT(*) FROM acad_calendar_terms` on production (not queried in this generator)

```sql
CREATE TABLE acad_calendar_terms (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  academic_year VARCHAR(32) NOT NULL,
  term_index TINYINT NOT NULL,
  term_name VARCHAR(32) NOT NULL,
  opens_on DATE NULL,
  closes_on DATE NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  holidays_note TEXT NULL,
  published_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_acad_cal_inst_year (institution_id, academic_year))
```

### acad_curric_master
- **Migration source:** sql/migrations/008_exam_academic_module_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM acad_curric_master` on production (not queried in this generator)

```sql
CREATE TABLE acad_curric_master (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  grade VARCHAR(40) NOT NULL,
  learning_area VARCHAR(120) NOT NULL,
  strand VARCHAR(120) NULL,
  sub_strand VARCHAR(120) NULL,
  status VARCHAR(40) DEFAULT 'Draft',
  coverage_pct DECIMAL(5,2) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_acad_curric (institution_id, grade))
```

### ai_intervention_plans
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM ai_intervention_plans` on production (not queried in this generator)

```sql
CREATE TABLE ai_intervention_plans (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  suggestion_id BIGINT UNSIGNED NULL,
  plan_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ai_interv_inst (institution_id))
```

### ai_suggestions
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM ai_suggestions` on production (not queried in this generator)

```sql
CREATE TABLE ai_suggestions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  module_key VARCHAR(80) NOT NULL,
  input_hash VARCHAR(64) NULL,
  content_json JSON NOT NULL,
  confidence_pct DECIMAL(5,2) DEFAULT 0,
  status ENUM('PENDING','APPROVED','REJECTED','EDITED') DEFAULT 'PENDING',
  approved_by BIGINT UNSIGNED NULL,
  approved_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ai_sugg_inst (institution_id, status))
```

### analytics_snapshots
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM analytics_snapshots` on production (not queried in this generator)

```sql
CREATE TABLE analytics_snapshots (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  snapshot_key VARCHAR(120) NOT NULL,
  scope VARCHAR(60) NULL,
  payload_json JSON NOT NULL,
  expires_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_analytics_snap (institution_id, snapshot_key),
  KEY idx_analytics_snap_exp (expires_at))
```

### archive_access_log
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM archive_access_log` on production (not queried in this generator)

```sql
CREATE TABLE archive_access_log (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  repository_type VARCHAR(60) NOT NULL,
  record_id VARCHAR(64) NULL,
  action ENUM('view','print','download','restore') NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  actor_ip VARCHAR(64) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_archive_log_inst (institution_id, repository_type))
```

### assessment_bank
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM assessment_bank` on production (not queried in this generator)

```sql
CREATE TABLE assessment_bank (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  instrument_type VARCHAR(60) NOT NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  config_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_assess_bank_sess (institution_id, session_id, status))
```

### assessment_blueprints
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM assessment_blueprints` on production (not queried in this generator)

```sql
CREATE TABLE assessment_blueprints (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  blueprint_id BIGINT UNSIGNED NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  cognitive_mix_json JSON NULL,
  validation_status VARCHAR(40) DEFAULT 'pending',
  validation_errors_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_assess_bp_sess (institution_id, session_id, status))
```

### assessment_calendar_events
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM assessment_calendar_events` on production (not queried in this generator)

```sql
CREATE TABLE assessment_calendar_events (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  event_title VARCHAR(255) NOT NULL,
  event_type VARCHAR(60) NULL,
  start_at DATETIME NOT NULL,
  end_at DATETIME NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  conflict_flag TINYINT(1) DEFAULT 0,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_assess_cal_inst (institution_id, start_at))
```

### assessment_factory
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM assessment_factory` on production (not queried in this generator)

```sql
CREATE TABLE assessment_factory (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  factory_code VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  artifact_count INT DEFAULT 0,
  status VARCHAR(40) DEFAULT 'draft',
  config_json JSON NULL,
  kpi_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_assess_factory (institution_id, factory_code),
  KEY idx_assess_factory_sess (institution_id, session_id, status))
```

### assessment_instruments
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM assessment_instruments` on production (not queried in this generator)

```sql
CREATE TABLE assessment_instruments (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  instrument_type VARCHAR(60) NOT NULL,
  title VARCHAR(255) NOT NULL,
  config_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_assess_inst_inst (institution_id))
```

### assessment_submissions
- **Migration source:** sql/migrations/013_exam_command_center_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM assessment_submissions` on production (not queried in this generator)

```sql
CREATE TABLE assessment_submissions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  assessment_id BIGINT UNSIGNED NULL,
  assessment_type VARCHAR(80) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  submitted_at DATETIME NULL,
  due_date DATE NULL,
  status VARCHAR(40) DEFAULT 'pending',
  approval_status VARCHAR(40) DEFAULT 'pending',
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_assess_sub_inst (institution_id, status))
```

### bulk_generation_jobs
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM bulk_generation_jobs` on production (not queried in this generator)

```sql
CREATE TABLE bulk_generation_jobs (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  job_type VARCHAR(60) NOT NULL,
  status VARCHAR(40) DEFAULT 'queued',
  progress_pct DECIMAL(5,2) DEFAULT 0,
  config_json JSON NULL,
  result_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bulk_gen_inst (institution_id, status))
```

### bulk_operation_log
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM bulk_operation_log` on production (not queried in this generator)

```sql
CREATE TABLE bulk_operation_log (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  operation_type VARCHAR(60) NOT NULL,
  status VARCHAR(40) DEFAULT 'queued',
  progress_pct DECIMAL(5,2) DEFAULT 0,
  config_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bulk_op_inst (institution_id, status))
```

### comm_messages
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM comm_messages` on production (not queried in this generator)

```sql
CREATE TABLE comm_messages (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  channel ENUM('sms','email','portal') NOT NULL,
  recipient_type VARCHAR(40) NULL,
  recipient_id BIGINT UNSIGNED NULL,
  subject VARCHAR(255) NULL,
  body TEXT NULL,
  delivery_status VARCHAR(40) DEFAULT 'queued',
  delivery_json JSON NULL,
  sent_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_comm_msg_inst (institution_id, channel, delivery_status))
```

### competency_assessments
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM competency_assessments` on production (not queried in this generator)

```sql
CREATE TABLE competency_assessments (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  competency_code VARCHAR(80) NULL,
  band VARCHAR(10) NULL,
  term VARCHAR(20) NULL,
  assessed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_comp_assess_inst (institution_id, learner_id))
```

### competency_evidence
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM competency_evidence` on production (not queried in this generator)

```sql
CREATE TABLE competency_evidence (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  competency_code VARCHAR(80) NULL,
  evidence_type ENUM('image','pdf','video','text') DEFAULT 'text',
  file_path VARCHAR(512) NULL,
  description TEXT NULL,
  retain_until DATE NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_comp_evidence_inst (institution_id, learner_id))
```

### continuous_assessments
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM continuous_assessments` on production (not queried in this generator)

```sql
CREATE TABLE continuous_assessments (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  ca_type VARCHAR(60) NOT NULL,
  weight_pct DECIMAL(5,2) NOT NULL,
  term VARCHAR(20) NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cont_assess_inst (institution_id, term))
```

### data_validation_runs
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM data_validation_runs` on production (not queried in this generator)

```sql
CREATE TABLE data_validation_runs (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NULL,
  run_type VARCHAR(60) NOT NULL,
  status VARCHAR(40) DEFAULT 'pending',
  error_count INT DEFAULT 0,
  errors_json JSON NULL,
  run_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_data_val_inst (institution_id, batch_id))
```

### digital_scripts
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM digital_scripts` on production (not queried in this generator)

```sql
CREATE TABLE digital_scripts (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  registration_id BIGINT UNSIGNED NULL,
  paper_id BIGINT UNSIGNED NULL,
  file_path VARCHAR(512) NULL,
  retain_until DATE NULL,
  status VARCHAR(40) DEFAULT 'stored',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_digital_scripts_inst (institution_id))
```

### exam_alerts
- **Migration source:** sql/migrations/013_exam_command_center_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_alerts` on production (not queried in this generator)

```sql
CREATE TABLE exam_alerts (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  severity VARCHAR(20) DEFAULT 'warning',
  alert_type VARCHAR(80) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NULL,
  source_module VARCHAR(80) NULL,
  target_module VARCHAR(80) NULL,
  status VARCHAR(40) DEFAULT 'open',
  assigned_to BIGINT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_alerts_inst (institution_id, status, severity))
```

### exam_approval_chains
- **Migration source:** sql/migrations/007_exam_academic_foundation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_approval_chains` on production (not queried in this generator)

```sql
CREATE TABLE exam_approval_chains (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  assessment_type VARCHAR(64) NOT NULL,
  stage1_role VARCHAR(64) NULL,
  stage2_role VARCHAR(64) NULL,
  stage3_role VARCHAR(64) NULL,
  timeout_hours INT NULL DEFAULT 48,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_exam_approval_inst (institution_id))
```

### exam_approval_queue
- **Migration source:** sql/migrations/014_exam_command_center_v2.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_approval_queue` on production (not queried in this generator)

```sql
CREATE TABLE exam_approval_queue (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  entity_label VARCHAR(255) NULL,
  approval_role VARCHAR(60) NOT NULL,
  approval_stage VARCHAR(60) NOT NULL,
  status VARCHAR(40) DEFAULT 'pending',
  submitted_by VARCHAR(255) NULL,
  submitted_at DATETIME NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  grade VARCHAR(40) NULL,
  target_module VARCHAR(80) NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_appr_queue_inst (institution_id, approval_role, status))
```

### exam_assessment_mappings
- **Migration source:** sql/migrations/017_exam_workflow_pipeline.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_assessment_mappings` on production (not queried in this generator)

```sql
CREATE TABLE exam_assessment_mappings (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  academic_year varchar(20) NOT NULL,
  term varchar(40) NOT NULL,
  exam_session varchar(80) NOT NULL,
  grade varchar(40) NOT NULL,
  institution_level varchar(40) DEFAULT NULL,
  status enum('draft','verified','confirmed','archived') DEFAULT 'draft',
  mapping_json json NOT NULL,
  exam_code_prefix varchar(80) DEFAULT NULL,
  created_by bigint unsigned DEFAULT NULL,
  updated_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_map_inst (institution_id, grade, status),
  KEY idx_exam_map_year (institution_id, academic_year, term))
```

### exam_attendance_sessions
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_attendance_sessions` on production (not queried in this generator)

```sql
CREATE TABLE exam_attendance_sessions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  registration_id BIGINT UNSIGNED NULL,
  attendance_status ENUM('present','absent','late','excused') DEFAULT 'present',
  marked_by BIGINT UNSIGNED NULL,
  marked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  notes TEXT NULL,
  KEY idx_exam_att_sess (institution_id, session_id))
```

### exam_batch_numbers
- **Migration source:** sql/migrations/017_exam_workflow_pipeline.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_batch_numbers` on production (not queried in this generator)

```sql
CREATE TABLE exam_batch_numbers (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  mapping_id bigint unsigned DEFAULT NULL,
  batch_number varchar(64) NOT NULL,
  grade varchar(40) NOT NULL,
  academic_year varchar(20) DEFAULT NULL,
  term varchar(40) DEFAULT NULL,
  exam_session varchar(80) DEFAULT NULL,
  batch_json json NOT NULL,
  status enum('active','archived') DEFAULT 'active',
  created_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exam_batch_num (institution_id, batch_number),
  KEY idx_exam_batch_grade (institution_id, grade, status))
```

### exam_blueprints
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_blueprints` on production (not queried in this generator)

```sql
CREATE TABLE exam_blueprints (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  cognitive_mix_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_blue_inst (institution_id))
```

### exam_candidate_eligibility
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_candidate_eligibility` on production (not queried in this generator)

```sql
CREATE TABLE exam_candidate_eligibility (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  candidate_registration_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  eligibility_status ENUM('Eligible','Provisionally Eligible','Not Eligible') DEFAULT 'Provisionally Eligible',
  reasons_json JSON NULL,
  verified_by BIGINT UNSIGNED NULL,
  verified_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_cand_elig (institution_id, session_id, learner_id),
  KEY idx_exam_cand_elig_status (institution_id, session_id, eligibility_status))
```

### exam_candidate_numbers
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_candidate_numbers` on production (not queried in this generator)

```sql
CREATE TABLE exam_candidate_numbers (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  candidate_registration_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  candidate_number VARCHAR(64) NOT NULL,
  generated_by BIGINT UNSIGNED NULL,
  generated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_cand_num (institution_id, session_id, candidate_number),
  UNIQUE KEY uq_exam_cand_num_learner (institution_id, session_id, learner_id),
  KEY idx_exam_cand_nums (institution_id, session_id))
```

### exam_candidate_qrcodes
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_candidate_qrcodes` on production (not queried in this generator)

```sql
CREATE TABLE exam_candidate_qrcodes (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  candidate_registration_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  candidate_number VARCHAR(64) NULL,
  qr_payload TEXT NOT NULL,
  card_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_cand_qr (institution_id, session_id, learner_id),
  KEY idx_exam_cand_qr_sess (institution_id, session_id))
```

### exam_candidate_registrations
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_candidate_registrations` on production (not queried in this generator)

```sql
CREATE TABLE exam_candidate_registrations (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  admission_number VARCHAR(64) NULL,
  learner_name VARCHAR(255) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  registration_mode VARCHAR(40) DEFAULT 'single',
  status VARCHAR(40) DEFAULT 'registered',
  registered_by BIGINT UNSIGNED NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_cand_reg (institution_id, session_id, learner_id),
  KEY idx_exam_cand_reg_sess (institution_id, session_id, grade, stream))
```

### exam_candidate_subjects
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_candidate_subjects` on production (not queried in this generator)

```sql
CREATE TABLE exam_candidate_subjects (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  candidate_registration_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  learning_area VARCHAR(120) NOT NULL,
  subject_code VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'assigned',
  validation_message TEXT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_cand_subj (institution_id, session_id, learner_id, learning_area),
  KEY idx_exam_cand_subj_reg (institution_id, candidate_registration_id))
```

### exam_command_calendar_events
- **Migration source:** sql/migrations/013_exam_command_center_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_command_calendar_events` on production (not queried in this generator)

```sql
CREATE TABLE exam_command_calendar_events (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  event_type VARCHAR(60) NOT NULL,
  title VARCHAR(255) NOT NULL,
  event_date DATE NOT NULL,
  end_date DATE NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'draft',
  published TINYINT(1) DEFAULT 0,
  source_module VARCHAR(80) NULL,
  metadata_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_exam_cal_inst_date (institution_id, event_date, event_type))
```

### exam_command_center_metrics
- **Migration source:** sql/migrations/014_exam_command_center_v2.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_command_center_metrics` on production (not queried in this generator)

```sql
CREATE TABLE exam_command_center_metrics (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  metric_key VARCHAR(80) NOT NULL,
  metric_label VARCHAR(120) NOT NULL,
  metric_value DECIMAL(12,2) DEFAULT 0,
  metric_unit VARCHAR(20) NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  source_module VARCHAR(80) NULL,
  computed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cc_metrics_inst (institution_id, metric_key, academic_year, term))
```

### exam_config_sessions
- **Migration source:** sql/migrations/007_exam_academic_foundation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_config_sessions` on production (not queried in this generator)

```sql
CREATE TABLE exam_config_sessions (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  session_name VARCHAR(255) NOT NULL,
  session_type VARCHAR(64) NULL,
  term_weights JSON NULL,
  workflow_state VARCHAR(32) NOT NULL DEFAULT 'draft',
  version INT NOT NULL DEFAULT 1,
  published_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_config_inst_version (institution_id, version))
```

### exam_config_sessions
- **Migration source:** sql/migrations/008_exam_academic_module_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_config_sessions` on production (not queried in this generator)

```sql
CREATE TABLE exam_config_sessions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_name VARCHAR(120) NOT NULL,
  session_type VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'draft',
  policy_json JSON NULL,
  published_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_config_inst (institution_id))
```

### exam_dashboard_kpi
- **Migration source:** sql/migrations/008_exam_academic_module_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_dashboard_kpi` on production (not queried in this generator)

```sql
CREATE TABLE exam_dashboard_kpi (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(20) NULL,
  kpi_key VARCHAR(60) NOT NULL,
  kpi_value DECIMAL(14,2) DEFAULT 0,
  snapshot_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_dash_kpi (institution_id, academic_year, term))
```

### exam_dashboard_widgets
- **Migration source:** sql/migrations/014_exam_command_center_v2.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_dashboard_widgets` on production (not queried in this generator)

```sql
CREATE TABLE exam_dashboard_widgets (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  widget_key VARCHAR(80) NOT NULL,
  widget_label VARCHAR(120) NOT NULL,
  widget_value VARCHAR(255) NULL,
  widget_type VARCHAR(40) DEFAULT 'metric',
  section_key VARCHAR(60) NULL,
  sort_order INT DEFAULT 0,
  target_module VARCHAR(80) NULL,
  api_path VARCHAR(255) NULL,
  is_active TINYINT(1) DEFAULT 1,
  metadata_json JSON NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_dash_widgets_inst (institution_id, section_key, is_active))
```

### exam_database_archive
- **Migration source:** sql/migrations/add_exam_database_archive.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_database_archive` on production (not queried in this generator)

```sql
CREATE TABLE exam_database_archive (id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  academic_exam_id BIGINT NULL,
  created_by_user_id BIGINT NULL,
  title VARCHAR(255) NOT NULL,
  subject VARCHAR(150) NULL,
  grade_level VARCHAR(60) NULL,
  stream VARCHAR(60) NULL,
  class_name VARCHAR(120) NULL,
  exam_body LONGTEXT NULL,
  exam_html LONGTEXT NULL,
  marking_scheme LONGTEXT NULL,
  section_allocation VARCHAR(512) NULL,
  metadata JSON NULL,
  source_event VARCHAR(40) NOT NULL DEFAULT 'process',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_exam_db_archive_inst_created (institution_id, created_at),
  INDEX idx_exam_db_archive_exam (institution_id, academic_exam_id),
  INDEX idx_exam_db_archive_filters (institution_id, grade_level, subject),
  CONSTRAINT fk_exam_db_archive_institution FOREIGN KEY (institution_id) REFERENCES institutions(id))
```

### exam_entry_authorizations
- **Migration source:** sql/migrations/018_exam_entry_authorizations.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_entry_authorizations` on production (not queried in this generator)

```sql
CREATE TABLE exam_entry_authorizations (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned DEFAULT NULL,
  user_id bigint unsigned DEFAULT NULL,
  staff_name varchar(255) DEFAULT NULL,
  role_type varchar(60) NOT NULL DEFAULT 'teacher',
  grades_json json DEFAULT NULL,
  streams_json json DEFAULT NULL,
  learning_areas_json json DEFAULT NULL,
  entry_start datetime DEFAULT NULL,
  entry_end datetime DEFAULT NULL,
  created_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_entry_auth (institution_id, batch_id, staff_name))
```

### exam_event_bus_log
- **Migration source:** sql/migrations/007_exam_academic_foundation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_event_bus_log` on production (not queried in this generator)

```sql
CREATE TABLE exam_event_bus_log (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  bus_name VARCHAR(64) NOT NULL DEFAULT 'examEventBus',
  event_type VARCHAR(128) NOT NULL,
  payload JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_exam_event_bus_inst (institution_id),
  INDEX idx_exam_event_bus_type (event_type))
```

### exam_incidents
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_incidents` on production (not queried in this generator)

```sql
CREATE TABLE exam_incidents (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  registration_id BIGINT UNSIGNED NULL,
  incident_type VARCHAR(60) NOT NULL,
  severity VARCHAR(20) DEFAULT 'medium',
  description TEXT NULL,
  status VARCHAR(40) DEFAULT 'open',
  reported_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_incidents_inst (institution_id, status))
```

### exam_invigilators
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_invigilators` on production (not queried in this generator)

```sql
CREATE TABLE exam_invigilators (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  room_id BIGINT UNSIGNED NULL,
  staff_id BIGINT UNSIGNED NULL,
  staff_name VARCHAR(255) NULL,
  role VARCHAR(40) DEFAULT 'invigilator',
  duty_date DATE NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_invig_sess (institution_id, session_id))
```

### exam_kpi_cache
- **Migration source:** sql/migrations/014_exam_command_center_v2.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_kpi_cache` on production (not queried in this generator)

```sql
CREATE TABLE exam_kpi_cache (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  kpi_key VARCHAR(80) NOT NULL,
  kpi_label VARCHAR(120) NOT NULL,
  kpi_value DECIMAL(12,2) DEFAULT 0,
  kpi_delta VARCHAR(40) NULL,
  accent_color VARCHAR(20) NULL,
  target_module VARCHAR(80) NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  cached_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_kpi_cache (institution_id, kpi_key, academic_year, term))
```

### exam_live_monitoring
- **Migration source:** sql/migrations/014_exam_command_center_v2.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_live_monitoring` on production (not queried in this generator)

```sql
CREATE TABLE exam_live_monitoring (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  session_name VARCHAR(255) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  room_code VARCHAR(40) NULL,
  candidates_expected INT DEFAULT 0,
  candidates_present INT DEFAULT 0,
  scripts_collected INT DEFAULT 0,
  status VARCHAR(40) DEFAULT 'scheduled',
  started_at DATETIME NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_live_mon_inst (institution_id, status))
```

### exam_malpractice_records
- **Migration source:** sql/migrations/017_exam_workflow_pipeline.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_malpractice_records` on production (not queried in this generator)

```sql
CREATE TABLE exam_malpractice_records (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned DEFAULT NULL,
  learner_id bigint unsigned DEFAULT NULL,
  learner_name varchar(255) DEFAULT NULL,
  grade varchar(40) DEFAULT NULL,
  learning_area varchar(120) DEFAULT NULL,
  incident_type varchar(80) DEFAULT NULL,
  description text,
  outcome varchar(120) DEFAULT NULL,
  status varchar(40) DEFAULT 'open',
  reported_by bigint unsigned DEFAULT NULL,
  metadata_json json DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_malpractice (institution_id, batch_id, status))
```

### exam_marking_authorizations
- **Migration source:** sql/migrations/017_exam_workflow_pipeline.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_marking_authorizations` on production (not queried in this generator)

```sql
CREATE TABLE exam_marking_authorizations (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned DEFAULT NULL,
  user_id bigint unsigned DEFAULT NULL,
  staff_name varchar(255) DEFAULT NULL,
  role_type varchar(60) NOT NULL DEFAULT 'teacher',
  grades_json json DEFAULT NULL,
  streams_json json DEFAULT NULL,
  learning_areas_json json DEFAULT NULL,
  can_enter_marks tinyint(1) DEFAULT 0,
  can_mark_papers tinyint(1) DEFAULT 0,
  papers_json json DEFAULT NULL,
  created_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_mark_auth (institution_id, batch_id, user_id))
```

### exam_marks
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_marks` on production (not queried in this generator)

```sql
CREATE TABLE exam_marks (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NULL,
  registration_id BIGINT UNSIGNED NULL,
  learner_id BIGINT UNSIGNED NULL,
  subject VARCHAR(120) NULL,
  marks DECIMAL(6,2) NULL,
  grade VARCHAR(10) NULL,
  cbc_band VARCHAR(10) NULL,
  status VARCHAR(40) DEFAULT 'draft',
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_marks_inst (institution_id, batch_id))
```

### exam_marks_entry_trail
- **Migration source:** sql/migrations/021_exam_marks_entry_trail.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_marks_entry_trail` on production (not queried in this generator)

```sql
CREATE TABLE exam_marks_entry_trail (id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  batch_id BIGINT NOT NULL,
  learner_id BIGINT NULL,
  learner_name VARCHAR(255) NULL,
  grade VARCHAR(60) NULL,
  stream VARCHAR(80) NULL,
  learning_area VARCHAR(180) NULL,
  marks DECIMAL(8,2) NULL,
  special_code VARCHAR(8) NULL,
  actor_user_id VARCHAR(100) NULL,
  actor_name VARCHAR(255) NULL,
  actor_role VARCHAR(80) NULL,
  ip_address VARCHAR(64) NULL,
  user_agent TEXT NULL,
  device_label VARCHAR(255) NULL,
  summary_text VARCHAR(500) NULL,
  metadata_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_marks_trail_inst_batch (institution_id, batch_id, created_at),
  INDEX idx_marks_trail_inst_created (institution_id, created_at),
  INDEX idx_marks_trail_actor (institution_id, actor_user_id, created_at))
```

### exam_marks_records
- **Migration source:** sql/migrations/017_exam_workflow_pipeline.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_marks_records` on production (not queried in this generator)

```sql
CREATE TABLE exam_marks_records (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  learner_id bigint unsigned NOT NULL,
  candidate_registration_id bigint unsigned DEFAULT NULL,
  learning_area varchar(120) NOT NULL,
  marks decimal(8,2) DEFAULT NULL,
  special_code varchar(8) DEFAULT NULL,
  entered_by bigint unsigned DEFAULT NULL,
  status enum('entered','moderated','verified') DEFAULT 'entered',
  metadata_json json DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exam_marks (institution_id, batch_id, learner_id, learning_area),
  KEY idx_exam_marks_batch (institution_id, batch_id, status))
```

### exam_merit_lists
- **Migration source:** sql/migrations/017_exam_workflow_pipeline.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_merit_lists` on production (not queried in this generator)

```sql
CREATE TABLE exam_merit_lists (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  grade varchar(40) DEFAULT NULL,
  list_json json NOT NULL,
  generated_by bigint unsigned DEFAULT NULL,
  generated_at datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_merit (institution_id, batch_id, grade))
```

### exam_moderation_batches
- **Migration source:** sql/migrations/017_exam_workflow_pipeline.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_moderation_batches` on production (not queried in this generator)

```sql
CREATE TABLE exam_moderation_batches (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  grade varchar(40) DEFAULT NULL,
  marks_json json NOT NULL,
  total_marks decimal(10,2) DEFAULT NULL,
  position_rank int DEFAULT NULL,
  status enum('pending','processed','verified') DEFAULT 'pending',
  processed_by bigint unsigned DEFAULT NULL,
  processed_at datetime DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exam_mod_batch (institution_id, batch_id, grade),
  KEY idx_exam_mod_status (institution_id, status))
```

### exam_module_audit
- **Migration source:** sql/migrations/008_exam_academic_module_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_module_audit` on production (not queried in this generator)

```sql
CREATE TABLE exam_module_audit (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  module_key VARCHAR(80) NOT NULL,
  entity_id VARCHAR(64) NULL,
  action VARCHAR(40) NOT NULL,
  mutation VARCHAR(60) NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  old_value_json JSON NULL,
  new_value_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_audit_inst_mod (institution_id, module_key))
```

### exam_module_items
- **Migration source:** sql/migrations/008_exam_academic_module_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_module_items` on production (not queried in this generator)

```sql
CREATE TABLE exam_module_items (id VARCHAR(64) PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  module_key VARCHAR(80) NOT NULL,
  title VARCHAR(255) NOT NULL,
  status VARCHAR(40) DEFAULT 'Draft',
  grade VARCHAR(40) NULL,
  metadata_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_exam_items_inst_mod (institution_id, module_key),
  KEY idx_exam_items_status (status))
```

### exam_module_registry
- **Migration source:** sql/migrations/008_exam_academic_module_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_module_registry` on production (not queried in this generator)

```sql
CREATE TABLE exam_module_registry (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  module_key VARCHAR(80) NOT NULL,
  engine ENUM('exam','academic') NOT NULL DEFAULT 'exam',
  workflow_state VARCHAR(40) DEFAULT 'Draft',
  config_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_mod_inst (institution_id, module_key))
```

### exam_paper_versions
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_paper_versions` on production (not queried in this generator)

```sql
CREATE TABLE exam_paper_versions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  paper_id BIGINT UNSIGNED NOT NULL,
  version_number INT NOT NULL,
  content_json JSON NULL,
  diff_summary TEXT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_paper_ver (institution_id, paper_id))
```

### exam_papers
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_papers` on production (not queried in this generator)

```sql
CREATE TABLE exam_papers (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  blueprint_id BIGINT UNSIGNED NULL,
  serial_number VARCHAR(80) NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  watermark VARCHAR(40) DEFAULT 'DRAFT',
  security_level VARCHAR(40) DEFAULT 'DRAFT',
  current_version INT DEFAULT 1,
  content_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_paper_serial (institution_id, serial_number),
  KEY idx_exam_papers_inst (institution_id))
```

### exam_pipeline_status
- **Migration source:** sql/migrations/014_exam_command_center_v2.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_pipeline_status` on production (not queried in this generator)

```sql
CREATE TABLE exam_pipeline_status (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  stage_key VARCHAR(60) NOT NULL,
  stage_label VARCHAR(120) NOT NULL,
  stage_order INT DEFAULT 0,
  item_count INT DEFAULT 0,
  status VARCHAR(40) DEFAULT 'pending',
  target_module VARCHAR(80) NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pipeline_stage (institution_id, stage_key, academic_year, term))
```

### exam_qr_codes
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_qr_codes` on production (not queried in this generator)

```sql
CREATE TABLE exam_qr_codes (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  generated_examination_id BIGINT UNSIGNED NULL,
  paper_id BIGINT UNSIGNED NULL,
  serial_number VARCHAR(80) NULL,
  qr_payload TEXT NOT NULL,
  watermark VARCHAR(40) DEFAULT 'DRAFT',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_qr_sess (institution_id, session_id))
```

### exam_rankings
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_rankings` on production (not queried in this generator)

```sql
CREATE TABLE exam_rankings (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  rank_position INT NULL,
  total_marks DECIMAL(8,2) NULL,
  mean_pct DECIMAL(6,2) NULL,
  scope VARCHAR(40) DEFAULT 'class',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_rank_inst (institution_id, batch_id))
```

### exam_readiness
- **Migration source:** sql/migrations/014_exam_command_center_v2.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_readiness` on production (not queried in this generator)

```sql
CREATE TABLE exam_readiness (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  readiness_key VARCHAR(80) NOT NULL,
  readiness_label VARCHAR(120) NOT NULL,
  score_pct DECIMAL(5,2) DEFAULT 0,
  weight_pct DECIMAL(5,2) DEFAULT 0,
  source_module VARCHAR(80) NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  computed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_readiness_v2_inst (institution_id, readiness_key))
```

### exam_readiness_scores
- **Migration source:** sql/migrations/013_exam_command_center_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_readiness_scores` on production (not queried in this generator)

```sql
CREATE TABLE exam_readiness_scores (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  metric_key VARCHAR(80) NOT NULL,
  metric_label VARCHAR(120) NOT NULL,
  score_pct DECIMAL(5,2) DEFAULT 0,
  source_module VARCHAR(80) NULL,
  computed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_readiness_inst (institution_id, metric_key))
```

### exam_registration_sessions
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_registration_sessions` on production (not queried in this generator)

```sql
CREATE TABLE exam_registration_sessions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  registration_status ENUM('Closed','Open','Published') DEFAULT 'Closed',
  window_start DATETIME NULL,
  window_end DATETIME NULL,
  opened_by BIGINT UNSIGNED NULL,
  closed_by BIGINT UNSIGNED NULL,
  published_at DATETIME NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_reg_sess (institution_id, session_id),
  KEY idx_exam_reg_sess_status (institution_id, registration_status))
```

### exam_registration_windows
- **Migration source:** sql/migrations/017_exam_workflow_pipeline.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_registration_windows` on production (not queried in this generator)

```sql
CREATE TABLE exam_registration_windows (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  academic_year varchar(20) DEFAULT NULL,
  grade varchar(40) DEFAULT NULL,
  window_status enum('Closed','Open','Published') DEFAULT 'Closed',
  window_start datetime DEFAULT NULL,
  window_end datetime DEFAULT NULL,
  opened_by bigint unsigned DEFAULT NULL,
  closed_by bigint unsigned DEFAULT NULL,
  metadata_json json DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exam_reg_window (institution_id, batch_id),
  KEY idx_exam_reg_window_status (institution_id, window_status))
```

### exam_registrations
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_registrations` on production (not queried in this generator)

```sql
CREATE TABLE exam_registrations (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  admission_number VARCHAR(64) NULL,
  learner_name VARCHAR(255) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'registered',
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_reg_sess (institution_id, session_id))
```

### exam_result_database
- **Migration source:** sql/migrations/019_exam_result_database.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_result_database` on production (not queried in this generator)

```sql
CREATE TABLE exam_result_database (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NOT NULL,
  merit_list_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
  batch_number VARCHAR(80) DEFAULT NULL,
  academic_year VARCHAR(20) DEFAULT NULL,
  term VARCHAR(40) DEFAULT NULL,
  exam_session VARCHAR(80) DEFAULT NULL,
  grade VARCHAR(60) DEFAULT NULL,
  learner_count INT NOT NULL DEFAULT 0,
  class_mean DECIMAL(6,2) DEFAULT NULL,
  list_json JSON NOT NULL,
  synced_by BIGINT UNSIGNED DEFAULT NULL,
  synced_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exam_result_db_inst_batch (institution_id, batch_id),
  KEY idx_exam_result_db_inst_filters (institution_id, academic_year, term, grade),
  KEY idx_exam_result_db_merit (merit_list_id))
```

### exam_room_seating_plans
- **Migration source:** sql/migrations/017_exam_workflow_pipeline.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_room_seating_plans` on production (not queried in this generator)

```sql
CREATE TABLE exam_room_seating_plans (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  timetable_id bigint unsigned DEFAULT NULL,
  plan_json json NOT NULL,
  status enum('draft','confirmed','archived') DEFAULT 'draft',
  created_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_room_batch (institution_id, batch_id))
```

### exam_rooms
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_rooms` on production (not queried in this generator)

```sql
CREATE TABLE exam_rooms (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  room_code VARCHAR(40) NOT NULL,
  room_name VARCHAR(120) NULL,
  capacity INT DEFAULT 0,
  building VARCHAR(80) NULL,
  status VARCHAR(40) DEFAULT 'active',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_rooms_inst (institution_id))
```

### exam_seating
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_seating` on production (not queried in this generator)

```sql
CREATE TABLE exam_seating (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  room_id BIGINT UNSIGNED NOT NULL,
  registration_id BIGINT UNSIGNED NULL,
  seat_number VARCHAR(20) NULL,
  row_label VARCHAR(10) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_seating_sess (institution_id, session_id))
```

### exam_security_logs
- **Migration source:** sql/migrations/014_exam_command_center_v2.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_security_logs` on production (not queried in this generator)

```sql
CREATE TABLE exam_security_logs (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  incident_type VARCHAR(60) NOT NULL,
  severity VARCHAR(20) DEFAULT 'medium',
  description TEXT NULL,
  candidate_name VARCHAR(255) NULL,
  room_code VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'open',
  logged_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  KEY idx_sec_logs_inst (institution_id, status, severity))
```

### exam_serial_numbers
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_serial_numbers` on production (not queried in this generator)

```sql
CREATE TABLE exam_serial_numbers (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  generated_examination_id BIGINT UNSIGNED NULL,
  paper_id BIGINT UNSIGNED NULL,
  serial_number VARCHAR(80) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  issued_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_serial (institution_id, serial_number),
  KEY idx_exam_serial_sess (institution_id, session_id))
```

### exam_session_grades
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_session_grades` on production (not queried in this generator)

```sql
CREATE TABLE exam_session_grades (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  grade VARCHAR(40) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_sess_grade (institution_id, session_id, grade),
  KEY idx_exam_sess_grades (institution_id, session_id))
```

### exam_session_learning_areas
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_session_learning_areas` on production (not queried in this generator)

```sql
CREATE TABLE exam_session_learning_areas (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  learning_area VARCHAR(120) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_sess_la (institution_id, session_id, learning_area),
  KEY idx_exam_sess_las (institution_id, session_id))
```

### exam_session_streams
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_session_streams` on production (not queried in this generator)

```sql
CREATE TABLE exam_session_streams (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  stream VARCHAR(40) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_sess_stream (institution_id, session_id, stream),
  KEY idx_exam_sess_streams (institution_id, session_id))
```

### exam_sessions
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_sessions` on production (not queried in this generator)

```sql
CREATE TABLE exam_sessions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_name VARCHAR(120) NOT NULL,
  session_type VARCHAR(40) NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(20) NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  status VARCHAR(40) DEFAULT 'draft',
  policy_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_exam_sess_inst (institution_id, status))
```

### exam_submission_tracker
- **Migration source:** sql/migrations/014_exam_command_center_v2.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_submission_tracker` on production (not queried in this generator)

```sql
CREATE TABLE exam_submission_tracker (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  teacher_id BIGINT UNSIGNED NULL,
  teacher_name VARCHAR(255) NOT NULL,
  subject VARCHAR(120) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  assessment_type VARCHAR(80) NULL,
  due_date DATE NULL,
  submitted_at DATETIME NULL,
  status VARCHAR(40) DEFAULT 'pending',
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_sub_track_inst (institution_id, status, grade, term))
```

### exam_timetable_schedules
- **Migration source:** sql/migrations/017_exam_workflow_pipeline.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_timetable_schedules` on production (not queried in this generator)

```sql
CREATE TABLE exam_timetable_schedules (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  schedule_json json NOT NULL,
  status enum('draft','published','archived') DEFAULT 'draft',
  created_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_tt_batch (institution_id, batch_id))
```

### exam_verification_records
- **Migration source:** sql/migrations/017_exam_workflow_pipeline.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_verification_records` on production (not queried in this generator)

```sql
CREATE TABLE exam_verification_records (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  grade varchar(40) DEFAULT NULL,
  verified_by bigint unsigned DEFAULT NULL,
  verified_at datetime DEFAULT NULL,
  status enum('pending','verified') DEFAULT 'pending',
  metadata_json json DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_verify (institution_id, batch_id, status))
```

### exam_workflow_gates
- **Migration source:** sql/migrations/007_exam_academic_foundation.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_workflow_gates` on production (not queried in this generator)

```sql
CREATE TABLE exam_workflow_gates (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  module_key VARCHAR(64) NOT NULL,
  state_from VARCHAR(64) NOT NULL,
  state_to VARCHAR(64) NOT NULL,
  required_role VARCHAR(64) NULL,
  timeout_hours INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_exam_wf_gates_inst (institution_id))
```

### exam_workflow_status
- **Migration source:** sql/migrations/013_exam_command_center_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM exam_workflow_status` on production (not queried in this generator)

```sql
CREATE TABLE exam_workflow_status (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  stage VARCHAR(60) NOT NULL,
  status VARCHAR(40) DEFAULT 'pending',
  approved_by BIGINT UNSIGNED NULL,
  approved_role VARCHAR(60) NULL,
  approved_at DATETIME NULL,
  remarks TEXT NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_wf_status_inst (institution_id, entity_type, stage))
```

### generated_examinations
- **Migration source:** sql/migrations/015_exam_registration_creation.sql
- **Row count:** Run `SELECT COUNT(*) FROM generated_examinations` on production (not queried in this generator)

```sql
CREATE TABLE generated_examinations (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  blueprint_id BIGINT UNSIGNED NULL,
  marking_scheme_id BIGINT UNSIGNED NULL,
  paper_id BIGINT UNSIGNED NULL,
  serial_number VARCHAR(80) NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  generation_status VARCHAR(40) DEFAULT 'draft',
  approval_chain_json JSON NULL,
  content_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_gen_exam_sess (institution_id, session_id, generation_status))
```

### grade_assessment_status
- **Migration source:** sql/migrations/013_exam_command_center_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM grade_assessment_status` on production (not queried in this generator)

```sql
CREATE TABLE grade_assessment_status (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  grade_label VARCHAR(40) NOT NULL,
  assigned INT DEFAULT 0,
  submitted INT DEFAULT 0,
  pending INT DEFAULT 0,
  overdue INT DEFAULT 0,
  completion_pct DECIMAL(5,2) DEFAULT 0,
  snapshot_date DATE NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_grade_status (institution_id, grade_label, snapshot_date))
```

### learner_portfolios
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM learner_portfolios` on production (not queried in this generator)

```sql
CREATE TABLE learner_portfolios (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  artifact_title VARCHAR(255) NULL,
  competency_tags JSON NULL,
  file_path VARCHAR(512) NULL,
  term VARCHAR(20) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_portfolio_inst (institution_id, learner_id))
```

### mark_moderation_log
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM mark_moderation_log` on production (not queried in this generator)

```sql
CREATE TABLE mark_moderation_log (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NULL,
  step_role ENUM('teacher','hod','deputy','principal') NOT NULL,
  step_order TINYINT NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  action VARCHAR(40) NOT NULL,
  remarks TEXT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_mark_mod_inst (institution_id, batch_id))
```

### mark_verification
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM mark_verification` on production (not queried in this generator)

```sql
CREATE TABLE mark_verification (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NOT NULL,
  verified_by BIGINT UNSIGNED NULL,
  verifier_role VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'pending',
  signed_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_mark_verify_batch (institution_id, batch_id, verifier_role))
```

### marking_schemes
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM marking_schemes` on production (not queried in this generator)

```sql
CREATE TABLE marking_schemes (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  paper_id BIGINT UNSIGNED NULL,
  title VARCHAR(255) NOT NULL,
  scheme_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_mark_scheme_inst (institution_id))
```

### merit_document_serials
- **Migration source:** sql/migrations/024_merit_document_serials.sql
- **Row count:** Run `SELECT COUNT(*) FROM merit_document_serials` on production (not queried in this generator)

```sql
CREATE TABLE merit_document_serials (id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  serial_no varchar(120) NOT NULL,
  scope_level varchar(32) NOT NULL DEFAULT 'institution',
  scope_grade varchar(40) DEFAULT NULL,
  scope_stream varchar(64) DEFAULT NULL,
  scope_learner_id bigint unsigned DEFAULT NULL,
  scope_admission varchar(64) DEFAULT NULL,
  batch_id bigint unsigned DEFAULT NULL,
  batch_number varchar(64) DEFAULT NULL,
  academic_year varchar(20) DEFAULT NULL,
  term varchar(40) DEFAULT NULL,
  exam_type varchar(80) DEFAULT NULL,
  data_hash char(64) NOT NULL,
  payload_json json DEFAULT NULL,
  generated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  generated_by bigint unsigned DEFAULT NULL,
  generated_by_name varchar(255) DEFAULT NULL,
  generated_by_role varchar(80) DEFAULT NULL,
  print_ip varchar(64) DEFAULT NULL,
  system_status varchar(40) DEFAULT 'Active',
  status enum('ACTIVE','SUPERSEDED','REVOKED') NOT NULL DEFAULT 'ACTIVE',
  superseded_by_serial varchar(120) DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_merit_doc_serial (serial_no),
  KEY idx_merit_doc_inst_batch (institution_id, batch_id),
  KEY idx_merit_doc_status (status, generated_at))
```

### question_bank_items
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM question_bank_items` on production (not queried in this generator)

```sql
CREATE TABLE question_bank_items (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  question_text TEXT NOT NULL,
  question_type VARCHAR(40) NULL,
  difficulty VARCHAR(20) NULL,
  marks DECIMAL(6,2) DEFAULT 1,
  learning_area VARCHAR(120) NULL,
  strand VARCHAR(120) NULL,
  status VARCHAR(40) DEFAULT 'draft',
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qbank_inst (institution_id, learning_area))
```

### report_card_comments
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM report_card_comments` on production (not queried in this generator)

```sql
CREATE TABLE report_card_comments (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NULL,
  learner_id BIGINT UNSIGNED NULL,
  step_role ENUM('teacher','hod','principal') NOT NULL,
  comment_text TEXT NULL,
  status VARCHAR(40) DEFAULT 'pending',
  author_user_id BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_rc_comments_inst (institution_id, batch_id, learner_id))
```

### results_batches
- **Migration source:** sql/migrations/012_exam_phases_2_6_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM results_batches` on production (not queried in this generator)

```sql
CREATE TABLE results_batches (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_code VARCHAR(64) NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  grade VARCHAR(40) NULL,
  term VARCHAR(20) NULL,
  status VARCHAR(40) DEFAULT 'processing',
  released_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_results_batch (institution_id, batch_code))
```

### teacher_assessment_submissions
- **Migration source:** sql/migrations/013_exam_command_center_tables.sql
- **Row count:** Run `SELECT COUNT(*) FROM teacher_assessment_submissions` on production (not queried in this generator)

```sql
CREATE TABLE teacher_assessment_submissions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  teacher_id BIGINT UNSIGNED NULL,
  teacher_name VARCHAR(255) NOT NULL,
  subject VARCHAR(120) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  assessment_type VARCHAR(80) NULL,
  due_date DATE NULL,
  submitted_at DATETIME NULL,
  status VARCHAR(40) DEFAULT 'pending',
  remarks TEXT NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_teacher_sub_inst (institution_id, status, grade))
```

## PART D — API ENDPOINT MAP

Base: `/api/exam-engine/workflow` (+ legacy `/api/exam-engine/marks`)

| Method | Path | Auth | Rate limit / Idempotency | Frontend caller |
|--------|------|------|---------------------------|------------------|
| GET | /api/dashboard/exam/batch-breakdown | view+institution | — | workflow pipeline tabs |
| GET | /api/dashboard/exam/marks-entry-progress | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| GET | /api/dashboard/exam/status | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/marks/audit | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| POST | /api/exam-engine/marks/bulk-upload | view+institution scope; leadership for some merit sync | NOT CONFIRMED | saveLearnerMarksFromRow, saveAllSavableMarks |
| GET | /api/exam-engine/marks/export | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| POST | /api/exam-engine/marks/import | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| GET | /api/exam-engine/marks/learner | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| POST | /api/exam-engine/marks/moderation-sequence | view+institution scope; leadership for some merit sync | NOT CONFIRMED | moderation tab, pushSavedMarksToModerationAndMerit |
| GET | /api/exam-engine/marks/summary | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| POST | /api/exam-engine/marks/validate | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/batches | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/batches/:id | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/batches/:id/archive | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/batches/:id/restore | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/batches/manual-generate | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/class-teachers | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/curriculum-context | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/curriculum/sync | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/demo/seed | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/entry-auth | view+institution scope; leadership for some merit sync | — | entry authorization tab |
| GET | /api/exam-engine/workflow/entry-auth/:id | view+institution scope; leadership for some merit sync | — | entry authorization tab |
| GET | /api/exam-engine/workflow/entry-auth/active-banner | view+institution scope; leadership for some merit sync | — | entry authorization tab |
| POST | /api/exam-engine/workflow/entry-auth/bulk | view+institution scope; leadership for some merit sync | — | entry authorization tab |
| GET | /api/exam-engine/workflow/entry-auth/check | view+institution scope; leadership for some merit sync | — | entry authorization tab |
| POST | /api/exam-engine/workflow/entry-auth/dates | view+institution scope; leadership for some merit sync | — | entry authorization tab |
| POST | /api/exam-engine/workflow/entry-auth/notify | view+institution scope; leadership for some merit sync | — | entry authorization tab |
| GET | /api/exam-engine/workflow/exam-script/:learnerId | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/exam-script/:learnerId/pdf | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/generation/:id/pdf | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/generation/:id/print | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/generation/:id/zip | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/generation/generate | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/generation/generate-all | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/generation/papers | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/grade1-reconcile/audit | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/grade1-reconcile/restore | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/learners | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/learners/register-enrollment | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/legacy-batches/preview | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/legacy-batches/register | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/malpractice | view+institution scope; leadership for some merit sync | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/malpractice/:id | view+institution scope; leadership for some merit sync | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/mapped-exams | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/mappings | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/mappings/:id | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/mappings/:id/confirm | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/mappings/:id/generate-batch | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/mappings/:id/verify | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/marking-auth | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/marking-auth/:id | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/marking-auth/check | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/marks | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/marks-entry-learner/:learnerId | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/marks-entry/session/process | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/marks/:id | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/marks/bulk | view+institution scope; leadership for some merit sync | NOT CONFIRMED | saveLearnerMarksFromRow, saveAllSavableMarks |
| GET | /api/exam-engine/workflow/marks/entry | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/marks/entry-trail | view+institution scope; leadership for some merit sync | NOT CONFIRMED | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/merit-list/:batchId | view+institution scope; leadership for some merit sync | — | imis-merit-list-report, pipeline merit tabs |
| POST | /api/exam-engine/workflow/merit-list/:batchId/exclude-learner | view+institution scope; leadership for some merit sync | — | imis-merit-list-report, pipeline merit tabs |
| POST | /api/exam-engine/workflow/merit-list/:batchId/generate | view+institution scope; leadership for some merit sync | — | imis-merit-list-report, pipeline merit tabs |
| POST | /api/exam-engine/workflow/merit-list/:batchId/include-learner | view+institution scope; leadership for some merit sync | — | imis-merit-list-report, pipeline merit tabs |
| POST | /api/exam-engine/workflow/merit-list/:batchId/sync-marks | view+institution scope; leadership for some merit sync | NOT CONFIRMED | imis-merit-list-report, pipeline merit tabs |
| GET | /api/exam-engine/workflow/merit-report/client-meta | view+institution scope; leadership for some merit sync | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/merit-report/institution-wide | view+institution scope; leadership for some merit sync | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/merit-report/learner/:learnerId | view+institution scope; leadership for some merit sync | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/merit-report/pdf | view+institution scope; leadership for some merit sync | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/merit-report/pdf-from-json | view+institution scope; leadership for some merit sync | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/merit-report/qr-dataurl | view+institution scope; leadership for some merit sync | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/merit-report/register-serial | view+institution scope; leadership for some merit sync | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/moderation | view+institution scope; leadership for some merit sync | — | moderation tab, pushSavedMarksToModerationAndMerit |
| POST | /api/exam-engine/workflow/moderation/:batchId/process | view+institution scope; leadership for some merit sync | — | moderation tab, pushSavedMarksToModerationAndMerit |
| POST | /api/exam-engine/workflow/moderation/amend | view+institution scope; leadership for some merit sync | — | moderation tab, pushSavedMarksToModerationAndMerit |
| POST | /api/exam-engine/workflow/moderation/revert | view+institution scope; leadership for some merit sync | — | moderation tab, pushSavedMarksToModerationAndMerit |
| GET | /api/exam-engine/workflow/nominal-roll | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/nominal-roll/:id | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/nominal-roll/export/pdf | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/registration/active-banner | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/registration/close | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/registration/extend | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/registration/open | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/registration/open-windows | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/registration/register | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/registration/window | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/registration/windows | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/registration/windows/:id | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/room-seating | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/save-learner-name | view+institution | — | workflow pipeline tabs |
| POST | /api/exam-engine/workflow/secure-delete/request-otp | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/streams | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/teachers | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/teachers/enriched | view+institution | — | workflow pipeline tabs |
| GET | /api/exam-engine/workflow/timetables | view+institution | — | exam-timetabling tab |
| GET | /api/exam-engine/workflow/timetables/:id | view+institution | — | exam-timetabling tab |
| GET | /api/exam-engine/workflow/timetables/:id/download | view+institution | — | exam-timetabling tab |
| POST | /api/exam-engine/workflow/timetables/ai-auto-generate | view+institution | — | exam-timetabling tab |
| POST | /api/exam-engine/workflow/timetables/export-document | view+institution | — | exam-timetabling tab |
| GET | /api/exam-engine/workflow/verification/:batchId | view+institution | — | workflow pipeline tabs |

## PART E — GAP SUMMARY

1. 125 registry modules in imis-exam-engine-registry.js — 118 are backend-only workspace scaffolds (Partial/Stub)
2. exam_nominal_roll table used in code but NO CREATE TABLE migration in sql/migrations/
3. Dual marks storage: exam_marks_records (production) vs exam_marks (legacy exam-marking.js bulk-upload)
4. Dual moderation: exam_moderation_batches (workflow) vs mark_moderation_log (teacher→HOD→Deputy→Principal in exam-marking.js)
5. Dual verification: exam_verification_records (workflow) vs mark_verification (legacy exam-marking.js)
6. Bulk/Mobile/OCR marks entry — stub only in imis-exam-marking.js
7. Digital script vault — stub in public/modules/examinations/exam-scripts.js
8. GET /registration/active-banner returns hard-coded empty array (stub)
9. Report Cards, Gradebook, Ranking tabs — placeholder renderResultsTab() only
10. Phase 9 session QR/checksum/printable audit sheet — not built
11. Phase 11 nightly reconciliation engine — scripts only (grade1-reconcile), no scheduler
12. Phase 14a API rate limiting on marks save — not confirmed
13. Parent/Learner portal results embargo trigger — not fully defined in code
14. Teacher authorization auto-revoke on reassignment — manual via entry auth UI only
15. Merit generation triple entry points: wfSvc.generateMeritList, meritListService, institutionMeritReportService
16. Dashboard performance fallback chain: academic_marks → exam_marks_records → merit JSON → moderation JSON
17. Dual MySQL (Docker vs host PM2) — operational risk for timetables/marks
18. Idempotency keys on mark save — not implemented
19. CBC Assessment + Communication + Analytics sidebar modules (29+) — removed/hidden, mostly Stub
20. Additional route files: exam-engine.js (48), exam-planning.js (28), exam-creation-extended.js (16), exam-registration.js (11), exam-archives.js (10), exam-cbc.js (8), exam-result-database.js (8), exam-results.js (8), exam-comm.js (5), exam-results-hub.js (5), exam-ai.js (4), exam-analytics.js (3)

---

# FORENSIC AUDIT DIRECTIVE — PHASES 0–18

| Phase | Title | Status | Findings |
|-------|-------|--------|----------|
| 0 | Pre-Audit Safeguards | NOT EXECUTED | No dedicated audit branch backup confirmed in this exercise. PM2 production at Joel Omino. Recommend full mysqldump + audit/exam-assessment-integrity branch before Phase 5+ code changes. |
| 1 | Complete Forensic Audit | DOCUMENTED (this report) | See Parts A–E. Key risks: dual DB instances, legacy exam_marks table, stub modules, moderation client skip on exam-entry tab (mitigated v106 live sync). |
| 2 | Data Flow Mapping | DOCUMENTED | Mark lifecycle: Teacher → Marks Entry UI → POST /marks/bulk → exam_marks_records → scheduleProcessModeration → exam_moderation_batches.marks_json → merit-list generate/sync → imis-merit-list-report.js → Assessment Report / Analytics / Dashboard APIs. |
| 3 | Single Source of Truth | PARTIAL | exam_marks_records is authoritative for workflow. exam_moderation_batches.marks_json and exam_merit_lists.list_json are denormalized caches. Risk if moderation not processed after save. |
| 4 | Database Integrity | PARTIAL | All core tables have PK + institution_id. exam_marks_entry_trail lacks FK to institution_id enforcement in app layer only. exam_merit_lists has no UNIQUE on batch+grade. |
| 4a | Session Locking & Authorization | PARTIAL | Global entry window enforced. Post-save teacher lock v106. Session lock after moderation approval not automatic. Teacher reassignment expiry not automated. Parent/learner embargo trigger unclear. |
| 5 | Enterprise Save Engine | PARTIAL | saveMarks/saveMarksBulk validate auth, nominal roll, marks range. Missing: idempotency key, read-back verify, full 20-step transaction wrapper, unified rollback message taxonomy. |
| 6 | Live Synchronization | PARTIAL → IMPROVED v106 | pushSavedMarksToModerationAndMerit + syncMeritListsAfterMarkSave on save. Offline queue with reconciliation on reconnect. Not all surfaces auto-refresh without tab visit. |
| 7 | Marks Entry Progress Centre | ACTIVE v106 | saved/total counter, welcome banner, green rows implemented. |
| 8 | Learner Entry Status | PARTIAL | Done/Not Done/Cancelled + saved/locked states. Full status enum (Verified, Moderated, etc.) not unified in UI. |
| 9 | Marks Entry Session Record | PARTIAL | Entry script email with session number MES-*. Missing: QR, checksum, printable audit sheet, device/IP capture on session record. |
| 10 | Complete Audit Trail | PARTIAL | exam_marks_entry_trail logs saves. Not all print/export/view actions logged. No immutable delete policy documented. |
| 11 | Reconciliation Engine | PARTIAL | grade1-reconcile audit/restore scripts. No scheduled nightly reconciliation job in production. |
| 12 | Analytics Validation | PARTIAL | Merit analytics from latest moderation. Term-on-term growth / strand competency partial in workspace shells. |
| 13 | Performance | UNKNOWN | Connection pool 200. Bulk chunk 120. Load test for thousands concurrent not documented. |
| 14 | Security | PARTIAL | institution_id scoping in service layer. Leadership/admin bypass documented. Cross-institution tests exist in audit scripts. |
| 14a | Rate Limiting | GAP | No dedicated rate limit on /marks/bulk identified. Telegram alerting exists for uptime. |
| 15 | Backup & Recovery | PARTIAL | Manual VPS backups. No auto-backup before marks entry window documented. |
| 16 | Testing | PARTIAL | scripts/test-merit-*, test-marks-entry-progress.js, audit-*.js exist. No full CI suite for all Phase 16 scenarios. |
| 17 | Documentation & Rollback | THIS DOCUMENT | Rollback: redeploy prior cache-bust + PM2 restart; DB restore from mysqldump. |
| 18 | Final Acceptance | NOT MET | See checklist in directive — several items partial (session QR, idempotency, full reconciliation, parent embargo). |

## Data Flow Diagram (Phase 2)

```
Learning Area Teacher
  → Marks Entry (exam-entry tab)
  → POST /api/exam-engine/workflow/marks/bulk
  → examWorkflowPipelineService.saveMarksBulk
  → exam_marks_records (SOURCE OF TRUTH)
  → scheduleProcessModeration → exam_moderation_batches.marks_json
  → merit-list generate/sync → exam_merit_lists.list_json
  → imis-merit-list-report.js (Provisional/Final Merit List UI)
  → imis-exam-script-report.js (Assessment Report)
  → imis-merit-grade-analytics.js (Analytics)
  → dashboard-api.js (Institution/Teacher KPIs)
  → Parent/Learner portals (embargo — partial)
  → Print/PDF/CSV exports
```

## Phase 18 Acceptance Checklist

- [x] **No learner mark disappears after save** — MET — exam_marks_records UPSERT
- [ ] **No mark becomes 0/100 unless entered** — PARTIAL — validation exists; edge cases in moderation merge
- [ ] **Marks Entry, Moderation, Merit, Reports, Analytics identical** — PARTIAL — requires moderation process after save
- [ ] **Transaction-safe, idempotent, audited, synchronized saves** — PARTIAL — idempotency gap
- [ ] **Every action traceable** — PARTIAL — trail for marks; not all exports
- [ ] **Every session has serial + printable audit sheet** — GAP — email session number only v106
- [x] **No UX/terminology changed** — MET — surgical additions only
- [x] **Rollback documented** — MET — this document + deploy scripts
