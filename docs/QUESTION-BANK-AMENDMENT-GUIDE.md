# Question bank amendment guide (Super System Developer)

## Two layers

1. **Platform file bank** (`QuestionBank/` on the server) — national/shared JSON bundles. Changes are written to disk immediately (no deployment log).
2. **Institution database bank** (`exam_question_bank` table) — per-institution stems used by exam auto-generation. Updated via dashboard or by syncing from platform files.

## Dashboard path

1. Sign in as **Super System Developer**.
2. Open **Examination** → **Question Bank** tab.
3. Use **Platform file bank** (top section) for shared Pre-Technical / national content.
4. Use **Institution question bank** (lower section) for institution-scoped items.

## Amend platform JSON (immediate effect on disk)

1. In **Bundle path**, paste the folder path under `QuestionBank`, for example:
   `Pre-Technical-Studies/Grade 7/1.0 Foundations of Pre-Technical Studies/1.1 Introduction to Pre-Technical Studies`
2. Click **Load bundle** — JSON appears in the editor.
3. Edit:
   - **Strand** / **Sub-strand** headers (metadata on the bundle).
   - `section_a` (MCQ): each item needs `stem`, `options[]`, `correct` (answer text). The server auto-fills `answer_letter` (A–D) on save.
   - `section_b` (structured): `stem` or `prompt` per item.
4. Click **Save bundle** — writes `questions.json` and runs **Sync to institutions** so all institutions receive updated stems in the database.
5. Optional: **Sync to institutions** alone re-imports the file without re-editing JSON.

## Amend institution items (database)

1. Filter by grade, learning area, strand, or sub-strand.
2. Click **Edit** on a row — amend stem, strand, sub-strand, and optional MCQ JSON.
3. On save, the API normalizes MCQ JSON and sets `answer` / `correct` fields automatically.
4. Set status to **READY** when the item should be used in exam generation.

## Add new institution items

1. Fill **Learning area**, **Strand**, **Sub-strand**, **Stem**, and type (STRUCTURED or MCQ).
2. For MCQ, paste JSON with `options` and either `answer` (letter) or `correct` (option text).
3. Click **Save item**.

## API reference (SSD only for platform)

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/platform/question-bank/catalog` | List learning areas / grades / strands |
| GET | `/api/platform/question-bank/bundle?rel_path=...` | Load one bundle |
| PUT | `/api/platform/question-bank/bundle` | Save bundle (`sync_institutions: true` optional) |
| POST | `/api/platform/question-bank/sync-institutions` | Push file content to all institutions |
| GET/POST/PATCH | `/api/academic/question-bank` | Institution-scoped CRUD |

## Comprehensive school institution codes

When registering a **Comprehensive** institution, level **CS** produces codes like `047/CS/001` (county / CS / serial), same pattern as Primary **P**, Junior Secondary **JS**, and Senior Secondary **SS**.

## Institution safety

- Institutions cannot deactivate, suspend, or delete **their own** institution (except controlled SSD workflows).
- Institution delete requires typing the exact **institution_code** as `confirm_phrase`.
- Deactivated institutions remain visible in the registry for Super/System Developers.
