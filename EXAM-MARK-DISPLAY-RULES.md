# Exam Mark Display Rules (IMIS)

Strict rules shared by **merit lists**, **assessment reports**, **performance summary**, **moderation**, and **all future batches**.

## Single resolver

All Joel composite totals use **`resolveJoelCompositeTotal()`** in `src/services/joelOminoLearningAreaGroups.js` (via `buildJoelMeritRow()` / `resolveJoelLaDisplayMark()`).

## TOT / JUM rule (Grade 7–9 Joel Omino)

| Column | Rule |
|--------|------|
| **English TOT** | **GRM + COMP** when both numeric (any split e.g. 30+70); combined **Total capped at 100**. One part only uses that part. |
| **Kiswahili JUM** | **LUG + INS** — same rule as English TOT. |

**Mean score (merit list):** Sum of numeric LA totals ÷ **all examined LAs in batch** (e.g. 60+30 with X elsewhere → total 90, mean 90÷9=10). All X → mean **X**. Any **Y** (cancelled) in one LA → learner gets **Y** on all LAs and ranks last.

**Never** use parent rows **English** or **Kiswahili** for TOT/JUM — they are stripped by `sanitizeJoelSubjectMarks()`.

Component sum **always wins** when all parts are present (Head Start, Mid Term, End Term, and future uploads).

## Display marks

- Shown scores are **0–100** (rounded integers), never above 100.
- Band codes: Joel G7–9 → `band8FromPct()` (EE1, ME1, …); others → `bandFromPct()`.

## Database reads

- Prefer **`marks`** over **`percentage`**: `COALESCE(marks, percentage)`.
- **Batch isolation (firm):** When `batch_number` / `batch_id` is selected, load marks only from `exam_marks_records` (and workflow tables) for that batch. Never merge `academic_marks` rows keyed only by `exam_type` + `term` across Head Start, Mid Term, End Term, or other batches. Guard: `src/utils/batchScopeGuard.js`.
- Workflow batches: load from `exam_marks_records WHERE batch_id = ?`.
- `fillAbsentSubjects()` marks **entry** subjects only — never auto-fills TOT/JUM columns with X. X-filled absent subjects do **not** make an LA appear on merit lists.

## Merit list learning areas (firm)

- A learning-area column appears only if **at least one learner in the batch has a numeric mark** for that LA (or composite component).
- X/Y/absent codes alone never qualify an LA for merit columns — use `groupHasBatchData()` / `filterGroupsForBatch()`.
- Mean % uses examined LAs only (`satLaCount` denominator in `buildJoelMeritRow()`).

## Consistency requirement

Merit list, assessment report, performance dashboard, and PDF export **must** call the same resolver — no exam-type-specific shortcuts.
