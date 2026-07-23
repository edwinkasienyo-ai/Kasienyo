# Template Management — User Guide (rev128)

Governance → **Dynamic Template Management** (`/modules/template-management/hub.js?v=128`)

## Overview

The rev128 template hub uses a **catalog + workspace** layout:

- **Left panel** — searchable list of all template types, grouped by category
- **Right workspace** — tabs for Preview, Generate, Redesign, Download, Upload, and History

## Step 1: Select a template type

1. Open **Governance → Templates** (Super System Developer).
2. Use the search box to filter by name or type key.
3. Browse groups:
   - **Exam Papers** — exam paper + four section layout types
   - **Reports** — report cards, progress, CBC reports, fee statements
   - **Letters** — institutional, admission, transfer, recommendation
   - **Teacher Docs** — schemes, lesson plans, notes, record of work, mark book
   - **Registers** — learner, staff, attendance
   - **CBC Layouts** — assessment, exam, script, certificates, finance docs, etc.
4. Click a catalog item — the workspace opens on the right.

## Step 2: Preview

1. Open the **Preview** tab (default).
2. Live preview loads sample data for the active template.
3. Use **Refresh** to reload; **Test** runs a sandbox render.

## Step 3: AI Generate (new design)

1. Open **Generate**.
2. Optionally enter design instructions (colors, layout, sections).
3. Click **Generate** — uses OpenAI when `OPENAI_API_KEY` is set; otherwise rule-based HTML.
4. Review the preview iframe.
5. Click **Save** to store as a **draft** (not production-active).

## Step 4: AI Redesign & Certify

1. Open **Redesign**.
2. Enter redesign instructions and click **Redesign** — repeat until satisfied.
3. Click **Save Draft** to keep a non-active version.
4. When ready, click **Certify & Activate** — confirms and sets the design as **production-active** (deactivates siblings of the same type).

> **Certification** is required for AI/redesign workflows unless you upload with "Activate immediately" checked.

## Step 5: Upload replacement

1. Open **Upload**.
2. Drag and drop HTML, DOCX, or PDF (max 10MB) onto the drop zone.
3. Optionally check **Activate immediately** to skip certification.
4. Upload creates a new version instantly.

## Step 6: Download & History

- **Download** — fetches the current active file.
- **History** — version snapshots, rollback to any prior version (rollback also activates).

## Exam paper layouts

All four section types share a common header (logo, institution, learner meta) with distinct section structures:

| Type key | Description |
|----------|-------------|
| `exam-layout-unified-ab` | Section A & B |
| `exam-layout-section-abc` | Section A, B & C |
| `exam-layout-multisection-pp12` | Paper 1 & 2 |
| `exam-layout-multisection-pp123` | Paper 1, 2 & 3 |

## API reference

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/templates/catalog` | Grouped catalog |
| GET | `/api/templates` | All template rows |
| GET | `/api/templates/:id/preview` | Live preview HTML |
| POST | `/api/templates/ai-generate` | AI new design |
| POST | `/api/templates/ai-redesign` | AI redesign existing |
| POST | `/api/templates/save-draft` | Save HTML draft |
| POST | `/api/templates/upload` | File upload |
| PATCH | `/api/templates/:id/activate` | Certify / activate |
| POST | `/api/templates/:id/rollback` | Rollback version |

## Troubleshooting

- Hard refresh **Ctrl+F5** after deploy; confirm `hub.js?v=128` in Network tab.
- Preview blank → run **Governance → Live Configuration → Diagnostics → Reseed Templates**.
- AI returns rule-based only → set `OPENAI_API_KEY` in environment / Live Settings.
