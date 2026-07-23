#!/usr/bin/env node
/** Hotfix duplicate learner serials within an institution (PM2 crash-loop recovery). */
const path = require("path");
process.chdir(path.join(__dirname, ".."));
const { query } = require("../src/config/db");

(async () => {
  const dupes = await query(
    `SELECT institution_id, learner_serial_number, COUNT(*) AS c, GROUP_CONCAT(id ORDER BY id) AS ids
     FROM learners
     WHERE learner_serial_number IS NOT NULL
     GROUP BY institution_id, learner_serial_number
     HAVING COUNT(*) > 1
     ORDER BY institution_id, learner_serial_number`
  );
  if (!dupes.length) {
    console.log("[serial-hotfix] No within-institution duplicate serials.");
    process.exit(0);
  }
  console.log(`[serial-hotfix] Found ${dupes.length} duplicate serial group(s).`);
  for (const row of dupes) {
    const ids = String(row.ids || "").split(",").map(Number).filter(Boolean);
    const keepId = ids[0];
    const reassign = ids.slice(1);
    for (const learnerId of reassign) {
      await query(
        `UPDATE learners SET learner_serial_number = ? WHERE id = ? AND institution_id = ?`,
        [learnerId, learnerId, Number(row.institution_id)]
      );
      console.log(
        `[serial-hotfix] institution ${row.institution_id}: learner ${learnerId} serial -> ${learnerId} (kept ${keepId} on ${row.learner_serial_number})`
      );
    }
  }
  console.log("[serial-hotfix] Done.");
  process.exit(0);
})().catch((err) => {
  console.error("[serial-hotfix] FATAL:", err.message || err);
  process.exit(1);
});
