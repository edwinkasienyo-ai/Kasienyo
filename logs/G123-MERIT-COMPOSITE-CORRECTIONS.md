# Grade 1–3 Provisional Merit List — Composite Marks Correction Report
**Batch:** 26-27-02-MT-ALL-001 · **Joel Omino Comprehensive School**  
**Date:** 2026-07-11

## What was wrong

1. **Column-shift during entry** — Some marks were saved under **TOT / Jumla / parent learning areas** instead of **GRM, READ, LUG, KUS**, so the merit list showed **100** in totals while components did not add up (e.g. GRM+READ = 94 but TOT = 100).

2. **Phantom parent totals in the database** — Stored rows for **English Literature** and **Kiswahili Jumla** conflicted with component marks and forced wrong rankings.

3. **Tabulation rule bug** — TOT/Jumla was **capped at 100** even when GRM+READ or LUG+KUS summed higher (e.g. 50+86 showing as 100 instead of 136). Grades 1–3 now use **uncapped sum of parts** for display and server calculations.

4. **Equal-parts bug** — When GRM and READ were identical, the system sometimes treated one part as the total instead of summing.

## What was done on the live VPS

| Action | Result |
|--------|--------|
| Full CSV reconcile (`reconcile-csv-marks-joel.js`) | **540 learners** updated, **1,117** mark writes |
| G1–3 composite audit & fix | Phantom parent totals removed; parts restored from CSV |
| Moderation + merit list rebuild | Positions, grade/stream means, and general performance recalculated |
| Display fix deployed (`v51-g123-composite-fix`) | TOT/Jumla always derived from GRM+READ and LUG+KUS |

## Grades 1–3 corrections (sample)

These are examples where **incorrect 100s or wrong totals** were corrected back to component-based marks:

| Grade | Stream | Learner | Issue | Correction |
|-------|--------|---------|-------|------------|
| 3 | Orange | KAYLA JONES | Wrong READ/TOT from shifted entry | CSV source: GRM **50**, READ *(empty)*, TOT **50**, Jumla **90** |
| 3 | Violet | KEYLEN AKINYI | Verified | GRM **60** + READ **40** = TOT **100**; LUG **52** + KUS **36** = Jumla **88** |
| 3 | Yellow | STEPHANY EDITH | Phantom Kiswahili Jumla **100** in DB | Removed stored Jumla; display now from LUG+KUS |
| 2 | All | Multiple learners | TOT/Jumla ≠ GRM+READ / LUG+KUS | **61 G1–3 learners** had parent-total or component fixes in last reconcile |

## Rules now enforced (prevents repeat)

- **Marks entry / moderation / merit list** store **GRM, READ, LUG, KUS, MATHS, ILA** — not duplicate parent totals unless only total was entered.
- **TOT** = GRM + READ (Grades 1–3 literacy).
- **Jumla** = LUG + KUS (Grades 1–3 Kiswahili activities).
- **Integrated Learning Activities (ILA)** corrected where column-shift placed wrong values.
- Invalid phantom **100** parent rows are stripped when they disagree with parts by more than 0.05.

## What you should do

1. **Hard refresh** the dashboard: **Ctrl+Shift+R**
2. Open **Provisional Merit List** → Grade **1**, **2**, **3** → **Refresh** or **Full load Marks**
3. Spot-check learners you flagged (e.g. KAYLA JONES, KEYLEN AKINYI, rank leaders in Grade 2)
4. Re-print provisional list — **grade/stream means** and **general performance** should now match corrected marks

## Remaining edge cases (manual review)

- **Duplicate names** in the register (e.g. two **BRAVIN OKOTH** in Grade 3 Violet with LIN-1640 and LIN-2164) — ensure each is matched by **admission number** when editing.
- **WAYNE ONYANGO** (Grade 1 Yellow) — confirm single learner record LIN-2155.
- CSV row LIN-2164 has corrupt ILA **0.78** — treat LIN-1640 as authoritative for that name.

## Files changed

- `scripts/audit-g123-composite-marks-joel.js` — audit/fix tool
- `src/services/joelOminoLearningAreaGroups.js` — server tabulation
- `public/js/imis-merit-list-report.js` — merit display (v51)
- `public/dashboard.html` — cache bust

Full machine audit log on VPS: `/app/logs/g123-composite-audit-*.json`
