"use strict";
const { query, pool } = require("../src/config/db");
const wfSvc = require("../src/services/examWorkflowPipelineService");

async function shutdown() {
  try {
    const activePool = pool;
    if (activePool && typeof activePool.end === "function") await activePool.end();
  } catch (_) { /* optional */ }
}

const institutionId = Number(
  (process.argv.find((a) => a.startsWith("--institution=")) || "").split("=")[1] || 3
);

(async () => {
  const linked = await query(
    `SELECT tp.id AS profile_id, tp.full_name AS profile_name, tp.user_id,
            u.full_name AS registry_name, u.username
     FROM teacher_profiles tp
     LEFT JOIN users u ON u.id = tp.user_id AND u.institution_id = tp.institution_id
     WHERE tp.institution_id = ?
     ORDER BY tp.full_name ASC`,
    [institutionId]
  );

  const mismatched = linked.filter((r) =>
    r.user_id && r.profile_name && r.registry_name
    && String(r.profile_name).trim().toLowerCase() !== String(r.registry_name).trim().toLowerCase()
  );

  const unlinkedProfiles = linked.filter((r) => !r.user_id);
  const teachers = await wfSvc.listWorkflowTeachersGrouped(query, institutionId);

  console.log(`Institution ${institutionId}`);
  console.log(`Teacher profiles: ${linked.length}, linked: ${linked.filter((r) => r.user_id).length}`);
  console.log(`Name mismatches (linked): ${mismatched.length}`);
  if (mismatched.length) console.log(JSON.stringify(mismatched, null, 2));

  console.log(`Unlinked profiles (sample):`, unlinkedProfiles.slice(0, 5).map((r) => r.profile_name));

  const entryAuth = await query(
    `SELECT ea.id, ea.staff_name, ea.user_id, u.full_name AS registry_name
     FROM exam_entry_authorizations ea
     LEFT JOIN users u ON u.id = ea.user_id
     WHERE ea.institution_id = ?
     ORDER BY ea.id DESC LIMIT 20`,
    [institutionId]
  );
  const staleAuth = entryAuth.filter((r) =>
    r.user_id && r.registry_name
    && String(r.staff_name).trim().toLowerCase() !== String(r.registry_name).trim().toLowerCase()
  );
  console.log(`Entry auth rows (recent 20): ${entryAuth.length}, stale: ${staleAuth.length}`);
  if (staleAuth.length) console.log(JSON.stringify(staleAuth, null, 2));

  console.log(`Workflow teacher count: ${(teachers.items || []).length}`);
  console.log("Workflow sample:", (teachers.items || []).slice(0, 10).map((t) => `${t.full_name} (uid=${t.user_id || "-"})`).join("\n  "));

  await shutdown();
  process.exit(mismatched.length || staleAuth.length ? 2 : 0);
})().catch(async (e) => {
  console.error(e);
  await shutdown();
  process.exit(1);
});
