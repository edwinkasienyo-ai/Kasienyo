const { query } = require("../config/db");
const { hashPassword } = require("../utils/password");
const { filterRowByTableColumns } = require("../utils/tableColumns");
const { ROLES } = require("../config/constants");

async function listDemoEntities() {
  const rows = await query(
    `SELECT d.id, d.institution_id, d.entity_type, d.entity_id, d.label, d.metadata_json, d.created_at,
            i.institution_code, i.institution_name
     FROM demo_data_registry d
     LEFT JOIN institutions i ON i.id = d.institution_id
     ORDER BY d.entity_type ASC, d.id DESC`
  ).catch(() => []);
  return rows.map((row) => ({
    ...row,
    is_demo: 1,
    demo_label: row.label || "demo"
  }));
}

async function registerDemoEntity({ institutionId, entityType, entityId, label, metadata = null }) {
  await query(
    `INSERT INTO demo_data_registry (institution_id, entity_type, entity_id, label, metadata_json)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE label = VALUES(label), metadata_json = VALUES(metadata_json)`,
    [
      institutionId || null,
      entityType,
      entityId,
      label || "demo",
      metadata ? JSON.stringify(metadata) : null
    ]
  );
}

async function insertLearnerDemo(instId, spec) {
  const base = {
    institution_id: instId,
    full_name: spec.full_name,
    first_name: spec.first_name,
    last_name: spec.last_name,
    admission_number: spec.admission_number,
    grade: spec.grade,
    stream: spec.stream || null,
    birth_certificate_number: spec.birth_certificate_number || "DEMO-BC",
    gender: spec.gender || "Male"
  };
  const insertRow = await filterRowByTableColumns("learners", base);
  const cols = Object.keys(insertRow);
  if (!cols.length) throw new Error("No valid learner columns for demo insert.");
  const placeholders = cols.map(() => "?").join(", ");
  const result = await query(
    `INSERT INTO learners (${cols.join(", ")}) VALUES (${placeholders})`,
    cols.map((c) => insertRow[c])
  );
  return result.insertId;
}

async function insertUserDemo(instId, spec) {
  const base = {
    institution_id: instId,
    full_name: spec.full_name,
    username: spec.username,
    password_hash: await hashPassword("Demo@2026"),
    role: spec.role,
    email: spec.email,
    phone: spec.phone
  };
  const insertRow = await filterRowByTableColumns("users", base);
  if (!insertRow.password_hash) insertRow.password_hash = await hashPassword("Demo@2026");
  const cols = Object.keys(insertRow);
  const placeholders = cols.map(() => "?").join(", ");
  const result = await query(
    `INSERT INTO users (${cols.join(", ")}) VALUES (${placeholders})`,
    cols.map((c) => insertRow[c])
  );
  return result.insertId;
}

async function seedDemoPack(institutionId, actorUserId) {
  const instId = Number(institutionId);
  if (!instId) throw new Error("institution_id is required.");
  const created = [];
  const ts = Date.now();

  const learnerSpecs = [
    { full_name: "Demo Achieng Mary", first_name: "Achieng", last_name: "Mary", grade: "Grade 6", stream: "A", admission_number: `DEMO-L6A-${ts}` },
    { full_name: "Demo Omondi Kevin", first_name: "Omondi", last_name: "Kevin", grade: "Grade 6", stream: "A", admission_number: `DEMO-L6A2-${ts}` },
    { full_name: "Demo Odhiambo Ben", first_name: "Odhiambo", last_name: "Ben", grade: "Grade 6", stream: "A", admission_number: `DEMO-L6A3-${ts}` },
    { full_name: "Demo Wanjiku Grace", first_name: "Wanjiku", last_name: "Grace", grade: "Grade 5", stream: "B", admission_number: `DEMO-L5B-${ts}` },
    { full_name: "Demo Kamau Peter", first_name: "Kamau", last_name: "Peter", grade: "Grade 4", stream: "", admission_number: `DEMO-L4-${ts}` }
  ];

  for (const spec of learnerSpecs) {
    const learnerId = await insertLearnerDemo(instId, spec);
    await registerDemoEntity({
      institutionId: instId,
      entityType: "learner",
      entityId: learnerId,
      label: "demo learner"
    });
    created.push({ entity_type: "learner", entity_id: learnerId, grade: spec.grade, stream: spec.stream });
  }

  const teacherId = await insertUserDemo(instId, {
    full_name: "Demo Teacher",
    username: `demo_t_${ts}`,
    role: "TEACHER",
    email: "demo.teacher@demo.local",
    phone: "+254700000001"
  });
  await registerDemoEntity({ institutionId: instId, entityType: "teacher", entityId: teacherId, label: "demo teacher" });
  created.push({ entity_type: "teacher", entity_id: teacherId });

  const parentId = await insertUserDemo(instId, {
    full_name: "Demo Parent",
    username: `demo_p_${ts}`,
    role: "PARENT",
    email: "demo.parent@demo.local",
    phone: "+254700000002"
  });
  await registerDemoEntity({ institutionId: instId, entityType: "parent", entityId: parentId, label: "demo parent" });
  created.push({ entity_type: "parent", entity_id: parentId });

  const bomId = await insertUserDemo(instId, {
    full_name: "Demo BoM Member",
    username: `demo_bom_${ts}`,
    role: "BOM",
    email: "demo.bom@demo.local",
    phone: "+254700000003"
  });
  await registerDemoEntity({ institutionId: instId, entityType: "bom", entityId: bomId, label: "demo bom" });
  created.push({ entity_type: "bom", entity_id: bomId });

  const demoSerial = `DEMO-EXM-${ts}`;
  const examBase = {
    institution_id: instId,
    title: "Midterm - Grade 6 - Mathematics (demo)",
    grade: "Grade 6",
    term: "Term Two",
    year: "2025/2026",
    subject: "Mathematics",
    examination_serial: demoSerial
  };
  const examRow = await filterRowByTableColumns("academic_exams", examBase);
  const examCols = Object.keys(examRow);
  const examResult = await query(
    `INSERT INTO academic_exams (${examCols.join(", ")}) VALUES (${examCols.map(() => "?").join(", ")})`,
    examCols.map((c) => examRow[c])
  );
  await registerDemoEntity({
    institutionId: instId,
    entityType: "academic_exam",
    entityId: examResult.insertId,
    label: "demo exam"
  });
  created.push({ entity_type: "academic_exam", entity_id: examResult.insertId });

  return { seeded: created.length, items: created, actor_user_id: actorUserId };
}

async function deleteAllDemoEntities() {
  const rows = await listDemoEntities();
  for (const row of rows) {
    const type = String(row.entity_type || "").toLowerCase();
    const id = Number(row.entity_id || 0);
    if (!id) continue;
    if (type === "learner") {
      await query("DELETE FROM learners WHERE id = ?", [id]).catch(() => {});
    } else if (["teacher", "parent", "bom", "user"].includes(type)) {
      await query("DELETE FROM users WHERE id = ?", [id]).catch(() => {});
    } else if (type === "academic_exam") {
      await query("DELETE FROM academic_exams WHERE id = ?", [id]).catch(() => {});
    }
  }
  await query("DELETE FROM demo_data_registry").catch(() => {});
  return { deleted: rows.length };
}

module.exports = {
  listDemoEntities,
  registerDemoEntity,
  seedDemoPack,
  deleteAllDemoEntities,
  ROLES
};
