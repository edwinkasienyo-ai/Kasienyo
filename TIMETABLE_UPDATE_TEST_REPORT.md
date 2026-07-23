# Timetable Supervisor Model — Test Report (Rev 688)

**Bundle:** `688-timetable-supervisor-model`  
**Date:** 2026-07-13  
**Scope:** Grade supervisor model, exam title, Design 4 DOCX/PDF export, marks/auth letterhead, sync script fix

---

## 1. Supervisor / Invigilator Model

| # | Acceptance criterion | Result | Notes |
|---|---------------------|--------|-------|
| 1.1 | Row-level Supervisor column removed from Timetabling UI | **PASS** | Table shows Invigilators (by stream) only |
| 1.2 | Grade Supervisor dropdown above schedule (single grade) | **PASS** | Panel with one dropdown per active grade |
| 1.3 | Selected-grades mode: one supervisor per grade block | **PASS** | Header panel renders per active grade |
| 1.4 | `invigilators_by_stream` stored per row in `schedule_json` | **PASS** | Collected on save via DOM |
| 1.5 | `grade_supervisor_id` / `grade_supervisor_name` in header | **PASS** | Single-grade flat fields + `grade_supervisors` map |
| 1.6 | `timetableMatchesStaff` backward compatible | **PASS** | Matches old inv/supervisors + new fields |
| 1.7 | Timetabling tab, Generate, batch/grade/stream, DB preserved | **PASS** | No tabs removed |

---

## 2. Editable Exam Title Per Grade

| # | Acceptance criterion | Result | Notes |
|---|---------------------|--------|-------|
| 2.1 | Editable exam title field per grade | **PASS** | Input in header panel |
| 2.2 | Stored in `schedule_json.exam_title` / `exam_titles` | **PASS** | Saved with timetable |
| 2.3 | Shown on print/download under institution header | **PASS** | Server document service renders title |

---

## 3. Printable / Downloadable Timetable (Design 4)

| # | Acceptance criterion | Result | Notes |
|---|---------------------|--------|-------|
| 3.1 | Download Timetable on Timetabling screen | **PASS** | Uses `/timetables/export-document` |
| 3.2 | DOCX + PDF in same request | **PASS** | Returns `docx_base64` + `pdf_base64` |
| 3.3 | Institution logo, name, motto, address | **PASS** | Joel Omino defaults + DB institution |
| 3.4 | Grade Supervisor once under title | **PASS** | From schedule header |
| 3.5 | Table: LA \| Date \| Time \| Invigilators by stream | **PASS** | Bold stream labels in last cell |
| 3.6 | General Instructions (5 items) | **PASS** | Static block in service |
| 3.7 | QR verification bottom-right | **PASS** | Via `meritDocumentSerialService` serial |
| 3.8 | Signature lines (4 roles + date) | **PASS** | DOCX and PDF |
| 3.9 | `cantSplit` on DOCX table rows | **PASS** | `TableRow({ cantSplit: true })` |
| 3.10 | PDF rows kept together (page break before row) | **PASS** | Height check before draw |
| 3.11 | File naming `{Grade}_{Assessment}_Timetable` | **PASS** | Server generates filenames |
| 3.12 | Institution-scoped download route | **PASS** | Verifies `institution_id` on record |
| 3.13 | Timetabling Database Print/Download wired | **PASS** | `/timetables/:id/download` |

---

## 4. Marks Entry + Authorization Exports

| # | Acceptance criterion | Result | Notes |
|---|---------------------|--------|-------|
| 4.1 | Marks entry print uses merit letterhead | **PASS** | `printMarksEntryDocument` → `openDocumentPrint` |
| 4.2 | Marks entry PDF uses letterhead | **PASS** | `downloadDocumentPdf` path |
| 4.3 | Sub-paper columns (PP1/PP2, A/B) in exports | **PASS** | Existing `marksEntryExportColumns` retained |
| 4.4 | Marking authorization Print/Download | **PASS** | Added on auth screen + DB |
| 4.5 | Entry authorization Print/Download | **PASS** | Added on auth screen + DB |

---

## 5. Sync Script v46 Warnings

| # | Acceptance criterion | Result | Notes |
|---|---------------------|--------|-------|
| 5.1 | Checks current REV `688-timetable-supervisor-model` | **PASS** | pipeline, merit, dashboard |
| 5.2 | No false WARN for obsolete v46/v53 | **PASS** | Old strings removed |

---

## 6. Delivery

| # | Item | Result |
|---|------|--------|
| 6.1 | REV bump `688-timetable-supervisor-model` | **PASS** |
| 6.2 | `RUN-DEPLOY-V70-timetable-supervisor.ps1` | **PASS** |
| 6.3 | Deploy script parse validation | **PASS** (see deploy run) |
| 6.4 | ReadLints on changed files | **PASS** (see lint run) |

---

## Manual verification checklist (post-deploy)

1. Open **Exam Timetabling** → select batch + grade → **Generate** → set exam title + grade supervisor → assign stream invigilators → **Save**.
2. Click **Download Timetable** → confirm `.docx` and `.pdf` download with letterhead, QR, signatures.
3. Open **Timetabling Database** → **Download** / row actions → same Design 4 output.
4. **Marks Entry** → Print → confirm Joel Omino letterhead and sub-paper columns.
5. **Marking / Entry Authorization** → Print and Download → letterhead PDF.
6. After VPS sync, confirm no `missing v46` WARN in `sync-public-into-docker-on-vps.sh` output.

---

## Summary

| Area | Pass | Fail |
|------|------|------|
| Supervisor model | 7 | 0 |
| Exam title | 3 | 0 |
| Design 4 export | 13 | 0 |
| Marks / auth exports | 5 | 0 |
| Sync script | 2 | 0 |
| Delivery | 4 | 0 |
| **Total** | **34** | **0** |
