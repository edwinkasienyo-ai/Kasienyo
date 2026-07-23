"use strict";

const { query } = require("../config/db");
const {
  DEFAULT_ASSIGNMENTS,
  TIMETABLE_ASSIGNMENT_ROWS,
  matchAssignments
} = require("../data/joelOminoLaAssignments");

const TEACHER_NAMES = Object.freeze({
  "001": "MRS. VERONICA OTIENO",
  "002": "MRS. VINCENCIA ORIGA",
  "003": "MISS BILHA OPONDO",
  "004": "MR. OKELO F.",
  "005": "MR. OLILA SETH",
  "006": "MR. BARACK GAVO",
  "007": "MR. AWUONDA WILLIAM",
  "008": "MR. BONYO SILAS",
  "009": "MISS RACHEL ANTEJO",
  "010": "MD. CONCEPTA T.",
  "011": "MD. ABIGAEL OKELO",
  "012": "MD. CAROLYNE MORAA",
  "013": "MD. NETTY JUMA",
  "014": "MD. MILLICENT A.",
  "015": "MD. GRACE AJODE",
  "016": "MD. WINNIE ODIPO",
  "017": "MD. BELLAH ODUOR",
  "018": "MD. CAROLYNE OYULA",
  "019": "MD. CHRISTINE ODWA",
  "020": "MR. CALVIN OBOGHO",
  "021": "MR. BENSON AMWAYI",
  "022": "MD. JACKLINE ADHIAMBO",
  "023": "MD. MAURINE ATIENO",
  "024": "MD. MARGARETTE OGUTU",
  "025": "MR. RODGERS OKUNGU",
  "026": "MD. VERA AUMA",
  "027": "MD. BERYL A.",
  "028": "MR. STEVE OTIENO",
  "029": "MR. TYRUS OMONDI",
  "030": "MD. MAURINE ACHIENG",
  "031": "MD. SHARON A.",
  "032": "MR. KEVIN OBUNDE",
  "033": "MD. VALLARY A.",
  "034": "MD. PHEOBE AWUOR",
  "035": "MD. TRACY AWUOR",
  "036": "TR. KEVIN OMONDI",
  "037": "MR. EDWIN ONYANGO"
});

async function ensureTeachersTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS joel_omino_la_teachers (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      teacher_code VARCHAR(8) NOT NULL,
      teacher_name VARCHAR(120) NOT NULL,
      subject VARCHAR(120) NOT NULL,
      level VARCHAR(40) NULL,
      grades_json JSON NULL,
      streams_json JSON NULL,
      notes VARCHAR(255) NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_jo_la (institution_id, teacher_code, subject, level)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

async function insertAssignmentRow(institutionId, row) {
  const name = TEACHER_NAMES[row.teacher_code] || `Teacher ${row.teacher_code}`;
  await query(
    `INSERT INTO joel_omino_la_teachers
      (institution_id, teacher_code, teacher_name, subject, level, grades_json, streams_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       teacher_name=VALUES(teacher_name),
       grades_json=VALUES(grades_json),
       streams_json=VALUES(streams_json),
       updated_at=NOW()`,
    [
      institutionId,
      row.teacher_code,
      name,
      row.subject,
      row.level || null,
      JSON.stringify(row.grades || []),
      JSON.stringify(row.streams || [])
    ]
  );
}

async function seedDefaultAssignments(institutionId, options = {}) {
  await ensureTeachersTable();
  const force = Boolean(options.force);
  const existing = await query(
    `SELECT COUNT(*) AS n FROM joel_omino_la_teachers WHERE institution_id = ?`,
    [institutionId]
  );
  const count = Number(existing[0]?.n || 0);
  if (count > 0 && !force) return { seeded: false, count, message: "Register already populated." };
  if (force && count > 0) {
    await query(`DELETE FROM joel_omino_la_teachers WHERE institution_id = ?`, [institutionId]);
  }
  for (const row of DEFAULT_ASSIGNMENTS) {
    await insertAssignmentRow(institutionId, row);
  }
  return { seeded: true, count: DEFAULT_ASSIGNMENTS.length, force };
}

async function listTeachers(institutionId) {
  await seedDefaultAssignments(institutionId);
  const rows = await query(
    `SELECT id, teacher_code, teacher_name, subject, level, grades_json, streams_json, notes
     FROM joel_omino_la_teachers WHERE institution_id = ? ORDER BY subject, teacher_code`,
    [institutionId]
  );
  return rows.map((r) => ({
    ...r,
    grades: typeof r.grades_json === "string" ? JSON.parse(r.grades_json) : r.grades_json || [],
    streams: typeof r.streams_json === "string" ? JSON.parse(r.streams_json) : r.streams_json || []
  }));
}

function filterTeachersByLaGrade(teachers, { subject = "", grade = "" } = {}) {
  const gradeNum = String(grade).match(/(\d+)/)?.[1] || "";
  const subjectNorm = String(subject || "").toLowerCase().replace(/[^a-z0-9]+/g, " ");
  return (teachers || []).filter((row) => {
    const sub = String(row.subject || "").toLowerCase().replace(/[^a-z0-9]+/g, " ");
    const subjectOk =
      !subjectNorm || sub === subjectNorm || sub.includes(subjectNorm) || subjectNorm.includes(sub);
    const grades = Array.isArray(row.grades) ? row.grades.map(String) : [];
    const gradeOk = !gradeNum || grades.includes(gradeNum) || grades.some((g) => gradeNum === g);
    return subjectOk && gradeOk;
  });
}

function timetableMatchesForLaGrade(subject, grade, stream = "") {
  return matchAssignments({ subject, grade, stream });
}

async function upsertTeacherRow(institutionId, payload) {
  await ensureTeachersTable();
  const id = Number(payload.id || 0);
  const grades = JSON.stringify(payload.grades || []);
  const streams = JSON.stringify(payload.streams || []);
  const code = String(payload.teacher_code || "").replace(/\D/g, "").padStart(3, "0");
  const name = payload.teacher_name || TEACHER_NAMES[code] || "";
  if (id) {
    await query(
      `UPDATE joel_omino_la_teachers SET teacher_code=?, teacher_name=?, subject=?, level=?, grades_json=?, streams_json=?, notes=? WHERE id=? AND institution_id=?`,
      [code, name, payload.subject, payload.level || null, grades, streams, payload.notes || null, id, institutionId]
    );
    return { id, updated: true };
  }
  const result = await query(
    `INSERT INTO joel_omino_la_teachers
      (institution_id, teacher_code, teacher_name, subject, level, grades_json, streams_json, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE teacher_name=VALUES(teacher_name), grades_json=VALUES(grades_json), streams_json=VALUES(streams_json), notes=VALUES(notes)`,
    [institutionId, code, name, payload.subject, payload.level || null, grades, streams, payload.notes || null]
  );
  return { id: result.insertId, created: true };
}

function buildTeachersRegisterForMerit(rows) {
  const bySubject = {};
  rows.forEach((r) => {
    if (!bySubject[r.subject]) bySubject[r.subject] = { title: `${r.subject} Teachers`, rows: [] };
    const gradeLabel = (r.grades || []).length
      ? `Gr.${(r.grades || []).join(",")}`
      : r.level === "junior_secondary"
        ? "Gr.7–9"
        : r.level === "upper_primary"
          ? "Gr.4–6"
          : "Gr.1–3";
    bySubject[r.subject].rows.push({
      grades: gradeLabel,
      name: r.teacher_name,
      streams: (r.streams || []).length ? (r.streams || []).join(", ") : "All Streams",
      mean: "—",
      band: "ME"
    });
  });
  return { subjects: Object.values(bySubject) };
}

module.exports = {
  TEACHER_NAMES,
  DEFAULT_ASSIGNMENTS,
  TIMETABLE_ASSIGNMENT_ROWS,
  ensureTeachersTable,
  listTeachers,
  upsertTeacherRow,
  seedDefaultAssignments,
  buildTeachersRegisterForMerit,
  filterTeachersByLaGrade,
  timetableMatchesForLaGrade,
  matchAssignments
};
