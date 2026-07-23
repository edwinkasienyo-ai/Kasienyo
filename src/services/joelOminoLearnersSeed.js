"use strict";

const { query } = require("../config/db");
const { filterRowByTableColumns } = require("../utils/tableColumns");

const JOEL_OMINO_INSTITUTION_CODE = "042/CS/001";

const LEARNER_SPECS = [
  { first: "FAITH", middle: "AKINYI", last: "OTIENO", grade: "Grade 7", stream: "A", gender: "Female" },
  { first: "BRIAN", middle: "ODHIAMBO", last: "OKELLO", grade: "Grade 7", stream: "A", gender: "Male" },
  { first: "GRACE", middle: "ATIENO", last: "MWANGI", grade: "Grade 7", stream: "A", gender: "Female" },
  { first: "KEVIN", middle: "OCHIENG", last: "ONYANGO", grade: "Grade 7", stream: "A", gender: "Male" },
  { first: "MERCY", middle: "WANJIRU", last: "KAMAU", grade: "Grade 7", stream: "A", gender: "Female" },
  { first: "JAMES", middle: "KIPROTICH", last: "MUTAI", grade: "Grade 7", stream: "B", gender: "Male" },
  { first: "LUCY", middle: "CHEPKOECH", last: "LANGAT", grade: "Grade 7", stream: "B", gender: "Female" },
  { first: "DANIEL", middle: "WEKESA", last: "SIMIYU", grade: "Grade 7", stream: "B", gender: "Male" },
  { first: "ANN", middle: "MILLICENT", last: "NJERI", grade: "Grade 7", stream: "B", gender: "Female" },
  { first: "PETER", middle: "OMONDI", last: "OCHIENG", grade: "Grade 7", stream: "B", gender: "Male" },
  { first: "RUTH", middle: "AWUOR", last: "ODHIAMBO", grade: "Grade 8", stream: "A", gender: "Female" },
  { first: "MICHAEL", middle: "OTIENO", last: "OLUOCH", grade: "Grade 8", stream: "A", gender: "Male" },
  { first: "SHARON", middle: "CHEPKIRUI", last: "KIPLANGAT", grade: "Grade 8", stream: "A", gender: "Female" },
  { first: "SAMUEL", middle: "ONYANGO", last: "OMONDI", grade: "Grade 8", stream: "A", gender: "Male" },
  { first: "NAOMI", middle: "ACHIENG", last: "OLUOCH", grade: "Grade 8", stream: "A", gender: "Female" },
  { first: "COLLINS", middle: "BARASA", last: "WETANGULA", grade: "Grade 8", stream: "B", gender: "Male" },
  { first: "JACINTA", middle: "ADHIAMBO", last: "OMONDI", grade: "Grade 8", stream: "B", gender: "Female" },
  { first: "VICTOR", middle: "KIPCHUMBA", last: "KORIR", grade: "Grade 8", stream: "B", gender: "Male" },
  { first: "PATRICIA", middle: "WAMBUI", last: "NGUGI", grade: "Grade 8", stream: "B", gender: "Female" },
  { first: "ERIC", middle: "OTIENO", last: "OCHIENG", grade: "Grade 8", stream: "B", gender: "Male" },
  { first: "WINNIE", middle: "AKOTH", last: "OTIENO", grade: "Grade 9", stream: "A", gender: "Female" },
  { first: "PAUL", middle: "OMONDI", last: "OCHIENG", grade: "Grade 9", stream: "A", gender: "Male" },
  { first: "CATHERINE", middle: "WANGUI", last: "KARIUKI", grade: "Grade 9", stream: "A", gender: "Female" },
  { first: "STEPHEN", middle: "OTIENO", last: "OMONDI", grade: "Grade 9", stream: "A", gender: "Male" },
  { first: "LINDA", middle: "CHEBET", last: "RUTO", grade: "Grade 9", stream: "A", gender: "Female" },
  { first: "FELIX", middle: "OLOO", last: "AYIEKO", grade: "Grade 9", stream: "B", gender: "Male" },
  { first: "MARY", middle: "ATIENO", last: "OMONDI", grade: "Grade 9", stream: "B", gender: "Female" },
  { first: "DENNIS", middle: "KIPTOO", last: "YATOR", grade: "Grade 9", stream: "B", gender: "Male" },
  { first: "JOYCE", middle: "WANJIKU", last: "MUTUA", grade: "Grade 9", stream: "B", gender: "Female" },
  { first: "TOM", middle: "OTIENO", last: "ONYANGO", grade: "Grade 9", stream: "B", gender: "Male" }
];

function buildFullName(spec) {
  return [spec.first, spec.middle, spec.last].filter(Boolean).join(" ");
}

function birthYearForGrade(grade) {
  const map = { "Grade 7": 2013, "Grade 8": 2012, "Grade 9": 2011 };
  return map[grade] || 2013;
}

function parentNameFor(spec) {
  return `${spec.last} ${spec.gender === "Female" ? "PETER" : "MARY"}`;
}

async function resolveJoelOminoInstitutionId() {
  const rows = await query(
    `SELECT id, institution_name, institution_code
     FROM institutions
     WHERE institution_code = ?
     LIMIT 1`,
    [JOEL_OMINO_INSTITUTION_CODE]
  );
  if (!rows.length) {
    throw new Error(`Institution not found: ${JOEL_OMINO_INSTITUTION_CODE}`);
  }
  return Number(rows[0].id);
}

async function insertLearner(institutionId, spec, serial) {
  const fullName = buildFullName(spec);
  const admissionNumber = `JOC/2026/${String(serial).padStart(3, "0")}`;
  const birthYear = birthYearForGrade(spec.grade);
  const base = {
    institution_id: institutionId,
    full_name: fullName,
    first_name: spec.first,
    middle_name: spec.middle,
    last_name: spec.last,
    admission_number: admissionNumber,
    date_of_admission: "2026-01-06",
    grade: spec.grade,
    stream: spec.stream,
    birth_certificate_number: `BC/042/JOC/${String(serial).padStart(4, "0")}`,
    date_of_birth: `${birthYear}-03-${String((serial % 28) + 1).padStart(2, "0")}`,
    gender: spec.gender,
    nationality: "Kenyan",
    county: "Kisumu",
    sub_county: "Kisumu Central",
    location: "Nyalenda",
    year_joined: 2026,
    term_joined: "Term 1",
    status: "Active",
    parent_full_name: parentNameFor(spec),
    parent_relationship: "Parent",
    parent_phone: `07${String(10000000 + serial).slice(-8)}`,
    parent_nationality: "Kenyan",
    parent_residence: "Nyalenda, Kisumu"
  };

  const insertRow = await filterRowByTableColumns("learners", base);
  const cols = Object.keys(insertRow);
  const placeholders = cols.map(() => "?").join(", ");
  const result = await query(
    `INSERT INTO learners (${cols.join(", ")}) VALUES (${placeholders})`,
    cols.map((c) => insertRow[c])
  );
  const learnerId = result.insertId;
  const serialCols = await query("SHOW COLUMNS FROM learners LIKE 'learner_serial_number'").catch(() => []);
  if (serialCols.length) {
    await query(
      `UPDATE learners SET learner_serial_number = COALESCE(learner_serial_number, ?) WHERE id = ?`,
      [learnerId, learnerId]
    );
  }
  return { id: learnerId, admission_number: admissionNumber, full_name: fullName };
}

async function seedJoelOminoLearners(options = {}) {
  const institutionId = Number(options.institution_id || 0) || (await resolveJoelOminoInstitutionId());
  const force = Boolean(options.force);

  const existing = await query(
    `SELECT COUNT(*) AS c FROM learners WHERE institution_id = ?`,
    [institutionId]
  );
  const existingCount = Number(existing[0]?.c || 0);
  if (existingCount > 0 && !force) {
    return {
      institution_id: institutionId,
      skipped: true,
      message: `${existingCount} learner(s) already registered for Joel Omino. Use force=true to add more.`,
      created: 0,
      learners: []
    };
  }

  const created = [];
  let serial = existingCount + 1;
  for (const spec of LEARNER_SPECS) {
    // eslint-disable-next-line no-await-in-loop
    const row = await insertLearner(institutionId, spec, serial);
    created.push(row);
    serial += 1;
  }

  return {
    institution_id: institutionId,
    institution_code: JOEL_OMINO_INSTITUTION_CODE,
    skipped: false,
    created: created.length,
    learners: created
  };
}

module.exports = {
  JOEL_OMINO_INSTITUTION_CODE,
  LEARNER_SPECS,
  seedJoelOminoLearners,
  resolveJoelOminoInstitutionId
};
