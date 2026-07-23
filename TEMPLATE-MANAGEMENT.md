# Dynamic Template Management (rev116)

IMIS supports **runtime template management** — upload, activate, preview, rollback, and sandbox-test document templates without editing source code or restarting the server.

**UI:** Governance → **Templates** (SSD only)  
**Storage:** `uploads/templates/{module_key}/{version}/`  
**API base:** `/api/templates`

---

## Upload & activate workflow

1. Open **Templates** → tab **Upload**
2. Enter name, module (e.g. `exam-generation`), and template type
3. Choose file: **HTML**, **DOCX**, or **PDF** (max 10 MB)
4. Check **Activate immediately** (recommended)
5. Click **Upload Template**

Only **one active template** exists per `module_key` + `template_type`. Activation is instant for:

- Exam paper generation (`dynamic_template_html` in API response)
- Report cards, letters, fee statements (via template render service)
- Download endpoints

### Manage lifecycle

| Action | Tab / endpoint |
|--------|----------------|
| View active | **Active Templates** / `GET /api/templates` |
| Preview | Preview button / `GET /api/templates/:id/preview` |
| Deactivate | **Active Templates** / `PATCH /api/templates/:id/deactivate` |
| Version history | **Version History** / `GET /api/templates/:id/versions` |
| Rollback | **Version History** / `POST /api/templates/:id/rollback` |
| Archive | `DELETE /api/templates/:id` |
| Sandbox test | **Sandbox Test** / `POST /api/templates/sandbox/test` |

---

## Placeholder reference

Templates use `{{placeholder}}` syntax. The render engine injects values at generation time.

| Placeholder | Description |
|-------------|-------------|
| `{{student_name}}` | Learner full name |
| `{{admission_number}}` | Admission / learner ID |
| `{{term}}` | Academic term |
| `{{mean_score}}` | Mean score (reports) |
| `{{school_logo}}` | Institution logo / letterhead URL |
| `{{institution_name}}` | School name |
| `{{grade_or_form}}` | Grade or form |
| `{{learning_area}}` | Subject / learning area |
| `{{exam_type}}` | Exam session type |
| `{{academic_year}}` | e.g. `2026/2027` |
| `{{serial_number}}` | Exam serial |
| `{{qr_code}}` | QR payload or image |
| `{{section_a}}` | Section A body (exam content injected here) |
| `{{section_b}}` | Section B body |
| `{{section_c}}` | Section C body |
| `{{date}}` | Generation date |

Custom placeholders may be passed in sandbox/API `data` objects.

---

## Exam layout types (built-in samples)

Four sample layouts are **seeded on server start** (if not already present). Shared header: logo, institution name, learner meta, serial. Section layout differs:

| Template type key | Label |
|-------------------|--------|
| `exam-layout-unified-ab` | Unified Structure — Section A & B |
| `exam-layout-section-abc` | Section A, B & C |
| `exam-layout-multisection-pp12` | Multi-section PP1 & PP2 |
| `exam-layout-multisection-pp123` | Multi-section PP1, PP2 & PP3 |

**Tab:** **Exam Layout Samples**

- **Download** — reference HTML for each layout
- **Replace** — upload branded replacement; activate to go live
- Exam auto-generation maps structure/detail to layout type and returns `dynamic_template_html`

Mapping (exam generation):

| Structure | Detail | Layout key |
|-----------|--------|------------|
| `unified` / `structured` | `A_B` | `exam-layout-unified-ab` |
| `structured` | `A_B_C` | `exam-layout-section-abc` |
| `multi-section` | `PAPER_1_2` | `exam-layout-multisection-pp12` |
| `multi-section` | `PAPER_1_2_3` | `exam-layout-multisection-pp123` |

---

## Template types (modules) — rev125 audit

| Category | Template type keys |
|----------|-------------------|
| **Reports & Documents** | `report-card`, `exam-paper`, `fee-statement`, `progress-report`, `letter`, `certificate`, `admission-form`, `admission-letter`, `transfer-letter`, `recommendation-letter`, `payslip`, `receipt`, `invoice`, `bom-minutes`, `staff-id-card` |
| **Exam layouts** | `exam-layout-unified-ab`, `exam-layout-section-abc`, `exam-layout-multisection-pp12`, `exam-layout-multisection-pp123` |
| **CBC templates** | `cbc-assessment-template`, `cbc-exam-template`, `cbc-script-template`, `cbc-report-template` |
| **Teacher Professional** | `schemes-of-work`, `lesson-plan`, `lesson-notes`, `record-of-work`, `mark-book` |
| **Registers** | `learner-register`, `staff-register`, `attendance-register` |

**Upload dropdown:** 31 template types · **Module keys:** 16 options (exam-generation, assessment-reports, progress-reports, finance-fee-payments, finance-procurement, finance-payroll, admission, admission-letter, hr-institutional-letters, management-bom, teacher-professional-*, institutional-registers).

| Module key | Typical template types |
|------------|------------------------|
| `exam-generation` | Exam layouts, CBC templates, `exam-paper` |
| `assessment-reports` | `report-card`, `progress-report`, `cbc-report-template` |
| `progress-reports` | `progress-report` |
| `finance-fee-payments` | `fee-statement`, `receipt` |
| `finance-payroll` | `payslip` |
| `finance-procurement` | `invoice` |
| `admission` | `admission-form` |
| `admission-letter` | `admission-letter` |
| `hr-institutional-letters` | `letter`, `certificate`, `transfer-letter`, `recommendation-letter`, `staff-id-card` |
| `management-bom` | `bom-minutes` |
| `teacher-professional-schemes` | `schemes-of-work` |
| `teacher-professional-lesson-plans` | `lesson-plan` |
| `teacher-professional-lesson-notes` | `lesson-notes` |
| `teacher-professional-record-of-work` | `record-of-work` |
| `teacher-professional-mark-books` | `mark-book` |
| `institutional-registers` | `learner-register`, `staff-register`, `attendance-register` |

---

## Post-hosting amendment guide

1. **Do not** edit files under `public/modules/examinations/templates/` on production for routine changes
2. Upload new HTML/DOCX/PDF via **Templates → Upload**
3. Use **Sandbox Test** before activate
4. **Activate** — next exam generation / download uses new design
5. Keep `.env` SMTP/SMS in System Configuration for live credential rotation (see **HOSTING-LIVE-UPDATES.md**)

Fallback: if active template file is missing, the engine auto-reverts to the latest entry in `document_template_versions`.

Caching: active templates cached in memory (~60 s TTL). Activation clears cache immediately.

---

## API reference

All routes require **SSD** authentication.

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/templates/upload` | Multipart: `file`, `name`, `module_key`, `template_type`, `activate` |
| `GET` | `/api/templates` | List templates; `?module_key=` `?template_type=` |
| `GET` | `/api/templates/:id/preview` | HTML preview with sample data |
| `PATCH` | `/api/templates/:id/activate` | Set active (deactivates siblings) |
| `PATCH` | `/api/templates/:id/deactivate` | Deactivate |
| `POST` | `/api/templates/:id/rollback` | Body: `{ "version_history_id": N }` |
| `DELETE` | `/api/templates/:id` | Archive |
| `GET` | `/api/templates/:id/download` | Download file |
| `GET` | `/api/templates/:id/versions` | Version history |
| `POST` | `/api/templates/sandbox/test` | Body: `{ "module_key", "template_type", "data": {} }` |

### System configuration (related)

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/system/config` | List config items |
| `PATCH` | `/api/system/config` | Body: `{ "updates": [{ "key", "value" }] }` |
| `POST` | `/api/system/config/remote-update-hook` | Deployment stub |

---

## Database tables

| Table | Purpose |
|-------|---------|
| `document_templates` | Active catalog |
| `document_template_versions` | Rollback snapshots |
| `template_audit_log` | Who did what when |
| `system_config` | Live runtime configuration |

---

## Branding

Default public URL in config and sample templates: **https://www.theimis.com**

Build stamp: `rev125-dashboard-donuts`
