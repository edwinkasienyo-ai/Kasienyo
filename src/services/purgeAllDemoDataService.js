"use strict";

const { query } = require("../config/db");
const { deleteAllDemoEntities } = require("./demoDataService");

const DEMO_INSTITUTION_CODES = Object.freeze(["0001", "DEFAULT"]);

async function safeDelete(sql, params = []) {
  try {
    const result = await query(sql, params);
    return Number(result?.affectedRows || 0);
  } catch (_) {
    return 0;
  }
}

async function isDemoInstitutionId(institutionId) {
  const id = Number(institutionId || 0);
  if (!id) return false;
  const rows = await query(
    `SELECT id FROM institutions WHERE id = ? AND institution_code IN (?, ?) LIMIT 1`,
    [id, ...DEMO_INSTITUTION_CODES]
  ).catch(() => []);
  return rows.length > 0;
}

async function purgeExamWorkflowDemo(institutionId = null) {
  if (!institutionId) {
    throw new Error("Exam workflow purge requires a demo institution id. Production marks and learners are protected.");
  }
  if (!(await isDemoInstitutionId(institutionId))) {
    throw new Error("Production institution exam data is protected and cannot be purged.");
  }
  const instClause = " AND institution_id = ?";
  const instParams = [institutionId];
  const tables = [
    "exam_marks_records",
    "exam_merit_lists",
    "exam_moderation_batches",
    "exam_verification_records",
    "exam_malpractice_records",
    "exam_marking_authorizations",
    "exam_entry_authorizations",
    "exam_candidate_registrations",
    "exam_room_seating_plans",
    "exam_timetable_schedules",
    "exam_registration_windows",
    "exam_workflow_generated_papers",
    "exam_nominal_roll",
    "exam_batch_numbers",
    "exam_assessment_mappings"
  ];
  const counts = {};
  for (const table of tables) {
    counts[table] = await safeDelete(`DELETE FROM ${table} WHERE 1=1${instClause}`, instParams);
  }
  return counts;
}
async function purgePatternDemoRows() {
  const counts = {};

  counts.demo_registry = (await deleteAllDemoEntities()).deleted || 0;

  counts.learners_demo_name = await safeDelete(
    `DELETE FROM learners
     WHERE full_name LIKE 'Demo %'
        OR full_name LIKE '% Demo %'
        OR admission_number LIKE 'DEMO-%'
        OR admission_number LIKE 'LRN2026%'
        OR birth_certificate_number = 'DEMO-BC'`
  );

  counts.learners_demo_registry = await safeDelete(
    `DELETE l FROM learners l
     INNER JOIN demo_data_registry d ON d.entity_type = 'learner' AND d.entity_id = l.id`
  );

  counts.users_demo = await safeDelete(
    `DELETE FROM users
     WHERE username LIKE 'demo_%'
        OR email LIKE '%@demo.local'
        OR full_name LIKE 'Demo %'`
  );

  counts.users_demo_registry = await safeDelete(
    `DELETE u FROM users u
     INNER JOIN demo_data_registry d ON d.entity_type IN ('teacher','parent','bom','user') AND d.entity_id = u.id
     WHERE u.role NOT IN ('SUPER_SYSTEM_DEVELOPER','SYSTEM_DEVELOPER')`
  );

  counts.academic_exams_demo = await safeDelete(
    `DELETE FROM academic_exams
     WHERE title LIKE '%(demo)%'
        OR title LIKE '%demo)%'
        OR examination_serial LIKE 'DEMO-%'`
  );

  counts.academic_marks_demo = await safeDelete(
    `DELETE FROM academic_marks
     WHERE learner_name LIKE 'Demo %'
        OR learner_name LIKE '% Demo Learner%'`
  );

  counts.admission_online_demo = await safeDelete(
    `DELETE FROM admission_online_requests
     WHERE applicant_name LIKE 'Demo %'
        OR parent_name LIKE 'Demo %'`
  );

  counts.teacher_profiles_demo = await safeDelete(
    `DELETE FROM teacher_profiles
     WHERE email_address LIKE '%@demo.imis'
        OR email_address LIKE '%@demo.local'
        OR full_name IN ('Grace Wanjiku','Peter Ochieng','Jane Muthoni')`
  );

  counts.non_teaching_profiles_demo = await safeDelete(
    `DELETE FROM non_teaching_staff_profiles
     WHERE email_address LIKE '%@demo.imis'
        OR email_address LIKE '%@demo.local'
        OR full_name IN ('Mary Akinyi')`
  );

  counts.bom_profiles_demo = await safeDelete(
    `DELETE FROM bom_profiles
     WHERE email_address LIKE '%@demo.imis'
        OR full_name IN ('Sarah Njeri')`
  );

  counts.pa_profiles_demo = await safeDelete(
    `DELETE FROM pa_profiles
     WHERE email_address LIKE '%@demo.imis'
        OR full_name IN ('Lucy Chebet')`
  );

  counts.sponsor_profiles_demo = await safeDelete(
    `DELETE FROM sponsor_profiles
     WHERE email_address LIKE '%@demo.imis'
        OR full_name IN ('David Kimani')`
  );

  counts.service_provider_profiles_demo = await safeDelete(
    `DELETE FROM service_provider_profiles
     WHERE email_address LIKE '%@demo.imis'
        OR email_address LIKE '%@bright.demo'
        OR full_name LIKE '%Bright Supplies%'`
  );

  counts.exam_results_hub_uploads = await safeDelete(`DELETE FROM exam_results_hub_uploads WHERE 1=1`);

  counts.exam_database_archive = await safeDelete(
    `DELETE FROM exam_database_archive WHERE institution_id IN (
       SELECT id FROM institutions WHERE institution_code IN ('0001','DEFAULT')
     ) OR title LIKE '%demo%'`
  );

  counts.academic_exams_inst_demo = await safeDelete(
    `DELETE FROM academic_exams WHERE institution_id IN (
       SELECT id FROM institutions WHERE institution_code IN ('0001','DEFAULT')
     )`
  );

  counts.academic_marks_inst_demo = await safeDelete(
    `DELETE FROM academic_marks WHERE institution_id IN (
       SELECT id FROM institutions WHERE institution_code IN ('0001','DEFAULT')
     )`
  );

  return counts;
}

async function purgeInstitutionExamPipeline(institutionId) {
  if (!institutionId) return {};
  return purgeExamWorkflowDemo(institutionId);
}

/**
 * Remove all seeded/demo records system-wide.
 * Preserves real institutions, SSD accounts, and production learners/marks/users/exams.
 */
async function purgeAllDemoData(options = {}) {
  const targetInstitutionId = Number(options.institution_id || 0) || null;
  const summary = { pattern: {}, exam_workflow: {}, total_deleted: 0 };
  summary.pattern = await purgePatternDemoRows();

  const instIds = targetInstitutionId
    ? [targetInstitutionId]
    : (
        await query(`SELECT id FROM institutions WHERE institution_code IN ('0001','DEFAULT')`).catch(() => [])
      ).map((r) => Number(r.id));

  for (const instId of instIds) {
    if (!instId) continue;
    const part = await purgeInstitutionExamPipeline(instId);
    Object.entries(part).forEach(([k, v]) => {
      summary.exam_workflow[k] = Number(summary.exam_workflow[k] || 0) + Number(v || 0);
    });
  }

  summary.total_deleted =
    Object.values(summary.pattern).reduce((a, b) => a + Number(b || 0), 0) +
    Object.values(summary.exam_workflow).reduce((a, b) => a + Number(b || 0), 0);

  return summary;
}

module.exports = { purgeAllDemoData, purgePatternDemoRows, purgeExamWorkflowDemo };
