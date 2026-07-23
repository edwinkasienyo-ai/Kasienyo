"use strict";

/**
 * Full presentation demo seed — two institutions isolated from live schools.
 * CS: Play Group → Grade 9 | SS: Grade 10–12 + Form 3/4 with pathways
 */
const fs = require("fs");
const path = require("path");
const { query } = require("../config/db");
const { hashPassword } = require("../utils/password");
const { filterRowByTableColumns } = require("../utils/tableColumns");
const { ROLES } = require("../config/constants");
const { MODULE_KEYS, EXAM_MODULE_ACCESS_KEYS, TEACHER_PROFESSIONAL_SUBMODULE_KEYS } = require("../config/moduleKeys");
const { registerDemoEntity } = require("./demoDataService");
const { grantModuleAccessRow } = require("./institutionProvisioningService");
const profileSvc = require("./institutionProfileService");
const wfSvc = require("./examWorkflowPipelineService");
const leaveRecovery = require("./leaveRecoveryService");
const { ensureAssignmentTables } = require("../../routes/assignments");
const { seedLabResources } = require("../../routes/laboratory-management");

const DEMO_PASSWORD = "Demo@2026";
const ACADEMIC_YEAR = "2026/2027";
const TERM = "Term Two";
const GOV_ROOT = path.join(__dirname, "..", "..", "_governance");

const CS_SPEC = {
  key: "CS",
  institution_name: "IMIS DEMO COMPREHENSIVE ACADEMY",
  institution_code: "900/CS/001",
  county: "Nairobi",
  email: "demo.comprehensive@imis-demo.local",
  phone: "+254700900001",
  grades: [
    "Play Group", "PP1", "PP2",
    ...Array.from({ length: 9 }, (_, i) => `Grade ${i + 1}`)
  ],
  streams: ["Blue", "Orange", "Yellow", "Violet"],
  learnersPerGrade: 10
};

const SS_SPEC = {
  key: "SS",
  institution_name: "IMIS DEMO SENIOR SECONDARY ACADEMY",
  institution_code: "901/SS/001",
  county: "Nairobi",
  email: "demo.senior@imis-demo.local",
  phone: "+254700901001",
  grades: ["Grade 10", "Grade 11", "Grade 12", "Form 3", "Form 4"],
  pathways: ["STEM", "Social Sciences", "Arts & Sports Science"],
  learnersPerGrade: 12
};

const ALL_PRESENTATION_MODULES = [
  ...new Set([
    ...Object.values(MODULE_KEYS),
    ...EXAM_MODULE_ACCESS_KEYS,
    ...TEACHER_PROFESSIONAL_SUBMODULE_KEYS,
    "dashboard-institution", "dashboard-finance", "dashboard-hr", "dashboard-teacher",
    "dashboard-parent", "dashboard-bom", "dashboard-learner", "dashboard-support-staff",
    "dashboard-service-provider", "timetable-hub", "teacher-professional", "hr-staff-hub",
    "vacancies-hub", "leave-recovery-hub", "assignments-hub", "learner-attendance-management",
    "staff-workforce-management", "learner-daily-register", "misconduct-track",
    "finance-fee-status", "procurement-hub", "stores-inventory-management",
    "institutional-registers", "reporting-centre", "library-management", "laboratory-management",
    "ict-management", "hostel-management", "transport-management", "communication-announcements",
    "comms-center", "event-management", "welfare-members", "governance-hub", "parent-management",
    "system-cbc-editor", "admission", "management-teachers", "management-non-teaching",
    "management-bom", "management-service-providers", "service-providers-hub"
  ])
];

const CS_LEARNING_AREAS = [
  "English", "Kiswahili", "Mathematics", "Integrated Science", "Social Studies",
  "CRE", "Agriculture", "Creative Arts", "Physical Education"
];

const SS_PATHWAY_LAS = {
  STEM: ["Mathematics", "Biology", "Chemistry", "Physics", "Computer Studies", "English", "Kiswahili"],
  "Social Sciences": ["History and Citizenship", "Geography", "Business Studies", "English", "Kiswahili"],
  "Arts & Sports Science": ["Fine Arts", "Music and Dance", "Sports and Recreation", "English", "Kiswahili"]
};

const FIRST_NAMES_M = ["DEMO JOHN", "DEMO PETER", "DEMO JAMES", "DEMO BRIAN", "DEMO SAMUEL"];
const FIRST_NAMES_F = ["DEMO MARY", "DEMO GRACE", "DEMO FAITH", "DEMO JANE", "DEMO ANNE"];
const LAST_NAMES = ["SAMPLE", "PRESENT", "ACADEMY", "TRIAL", "SHOWCASE"];

function demoAdmission(prefix, grade, index) {
  const g = String(grade).replace(/\s+/g, "").toUpperCase().slice(0, 6);
  return `${prefix}-${g}-${String(index).padStart(3, "0")}`;
}

function demoBirthCert(prefix, serial) {
  return `BC/${prefix}/${String(serial).padStart(6, "0")}`;
}

function demoUpi(serial) {
  return `UPI-DEMO-${String(serial).padStart(6, "0")}`;
}

function learnerIdentityFields(prefix, serial) {
  return {
    birth_certificate_number: demoBirthCert(prefix, serial),
    upi_number: demoUpi(serial),
    assessment_number: `ASM-${prefix}-${String(serial).padStart(5, "0")}`,
    date_of_birth: "2012-06-15"
  };
}

async function ensureInstitution(spec) {
  const existing = await query(
    `SELECT id, institution_name, institution_code FROM institutions
     WHERE institution_code = ? LIMIT 1`,
    [spec.institution_code]
  );
  if (existing.length) {
    return { id: Number(existing[0].id), created: false, institution: existing[0] };
  }
  const result = await query(
    `INSERT INTO institutions
      (institution_name, institution_code, email, phone, county, sub_county, location, is_active)
     VALUES (?, ?, ?, ?, ?, 'Demo', 'Presentation', 1)`,
    [spec.institution_name, spec.institution_code, spec.email, spec.phone, spec.county]
  );
  return {
    id: Number(result.insertId),
    created: true,
    institution: { id: result.insertId, institution_name: spec.institution_name, institution_code: spec.institution_code }
  };
}

async function upsertDemoUser(institutionId, spec, credentials) {
  const username = String(spec.username).trim().toLowerCase();
  const existing = await query(
    `SELECT id, username FROM users WHERE institution_id = ? AND username = ? LIMIT 1`,
    [institutionId, username]
  );
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  if (existing.length) {
    await query(
      `UPDATE users SET full_name = ?, role = ?, email = ?, phone = ?, is_active = 1 WHERE id = ?`,
      [spec.full_name, spec.role, spec.email || null, spec.phone || null, existing[0].id]
    );
    credentials.push({ username, password: DEMO_PASSWORD, role: spec.role, full_name: spec.full_name, existing: true });
    return Number(existing[0].id);
  }
  const result = await query(
    `INSERT INTO users
      (institution_id, full_name, username, password_hash, password_last_changed_at, must_change_password, role, email, phone, is_active)
     VALUES (?, ?, ?, ?, NOW(), 0, ?, ?, ?, 1)`,
    [institutionId, spec.full_name, username, passwordHash, spec.role, spec.email || null, spec.phone || null]
  );
  const userId = Number(result.insertId);
  await registerDemoEntity({ institutionId, entityType: "user", entityId: userId, label: `demo ${spec.role}` });
  credentials.push({ username, password: DEMO_PASSWORD, role: spec.role, full_name: spec.full_name, existing: false });
  return userId;
}

async function grantAllModules(institutionId, userId) {
  let granted = 0;
  for (const moduleKey of ALL_PRESENTATION_MODULES) {
    try {
      await grantModuleAccessRow(query, { institutionId, userId, moduleKey, createdByUserId: userId });
      granted += 1;
    } catch (_) { /* skip invalid keys on older schemas */ }
  }
  return granted;
}

async function seedLearnersCS(institutionId, prefix) {
  let created = 0;
  let serial = 0;
  for (const grade of CS_SPEC.grades) {
    for (let i = 1; i <= CS_SPEC.learnersPerGrade; i += 1) {
      serial += 1;
      const isFemale = i % 2 === 0;
      const isPwd = i === 2 || i === 8;
      const first = isFemale ? FIRST_NAMES_F[(i - 1) % FIRST_NAMES_F.length] : FIRST_NAMES_M[(i - 1) % FIRST_NAMES_M.length];
      const last = LAST_NAMES[(serial - 1) % LAST_NAMES.length];
      const fullName = `${first} ${last}`;
      const parsed = profileSvc.splitLearnerName(fullName) || { full_name: fullName, first_name: first, last_name: last };
      const stream = CS_SPEC.streams[(i - 1) % CS_SPEC.streams.length];
      const adm = demoAdmission(prefix, grade, i);
      const exists = await query(
        `SELECT id FROM learners WHERE institution_id = ? AND admission_number = ? LIMIT 1`,
        [institutionId, adm]
      );
      if (exists.length) continue;
      const base = {
        institution_id: institutionId,
        full_name: parsed.full_name,
        first_name: parsed.first_name,
        last_name: parsed.last_name,
        admission_number: adm,
        grade,
        stream,
        gender: isFemale ? "Female" : "Male",
        status: "Active",
        parent_full_name: `PARENT OF ${parsed.full_name}`,
        parent_phone: `+254700${String(100000 + serial).slice(-6)}`,
        parent_email: `parent.${prefix.toLowerCase()}.${serial}@imis-demo.local`,
        learner_condition: isPwd ? "With disability" : "None",
        disability_type: isPwd ? "Physical disability" : null,
        ...learnerIdentityFields(prefix, serial)
      };
      const row = await filterRowByTableColumns("learners", base);
      const cols = Object.keys(row);
      const result = await query(
        `INSERT INTO learners (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        cols.map((c) => row[c])
      );
      await registerDemoEntity({ institutionId, entityType: "learner", entityId: result.insertId, label: "demo learner" });
      created += 1;
    }
  }
  return created;
}

async function seedLearnersSS(institutionId, prefix) {
  let created = 0;
  let serial = 0;
  for (const grade of SS_SPEC.grades) {
    for (let i = 1; i <= SS_SPEC.learnersPerGrade; i += 1) {
      serial += 1;
      const pathway = SS_SPEC.pathways[(i - 1) % SS_SPEC.pathways.length];
      const isFemale = i % 2 === 0;
      const isPwd = i === 3 || i === 9;
      const first = isFemale ? FIRST_NAMES_F[(i - 1) % FIRST_NAMES_F.length] : FIRST_NAMES_M[(i - 1) % FIRST_NAMES_M.length];
      const last = LAST_NAMES[(serial - 1) % LAST_NAMES.length];
      const fullName = `${first} ${last}`;
      const parsed = profileSvc.splitLearnerName(fullName) || { full_name: fullName, first_name: first, last_name: last };
      const adm = demoAdmission(prefix, grade, i);
      const exists = await query(
        `SELECT id FROM learners WHERE institution_id = ? AND admission_number = ? LIMIT 1`,
        [institutionId, adm]
      );
      if (exists.length) continue;
      const base = {
        institution_id: institutionId,
        full_name: parsed.full_name,
        first_name: parsed.first_name,
        last_name: parsed.last_name,
        admission_number: adm,
        grade,
        stream: pathway,
        form_name: grade,
        gender: isFemale ? "Female" : "Male",
        status: "Active",
        parent_full_name: `PARENT OF ${parsed.full_name}`,
        parent_phone: `+254701${String(100000 + serial).slice(-6)}`,
        parent_email: `parent.${prefix.toLowerCase()}.${serial}@imis-demo.local`,
        learner_condition: isPwd ? "With disability" : "None",
        disability_type: isPwd ? "Visual impairment" : null,
        ...learnerIdentityFields(prefix, serial)
      };
      const row = await filterRowByTableColumns("learners", base);
      const cols = Object.keys(row);
      const result = await query(
        `INSERT INTO learners (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        cols.map((c) => row[c])
      );
      await registerDemoEntity({ institutionId, entityType: "learner", entityId: result.insertId, label: "demo learner" });
      created += 1;
    }
  }
  return created;
}

async function upsertTeacherProfile(institutionId, fullName, tscSuffix = "") {
  const existing = await query(
    `SELECT id FROM teacher_profiles WHERE institution_id = ? AND UPPER(full_name) = ? LIMIT 1`,
    [institutionId, fullName.toUpperCase()]
  );
  if (existing.length) return Number(existing[0].id);
  const base = {
    institution_id: institutionId,
    full_name: fullName,
    tsc_number: tscSuffix ? `DEMO/TSC/${tscSuffix}` : `DEMO/TSC/${Date.now()}`,
    id_number: `DEMO-ID-${tscSuffix || "000"}`,
    employment_status: "Active"
  };
  const row = await filterRowByTableColumns("teacher_profiles", base);
  const cols = Object.keys(row);
  const result = await query(
    `INSERT INTO teacher_profiles (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => row[c])
  );
  return Number(result.insertId);
}

async function upsertSupportProfile(institutionId, fullName, designation, staffNumber) {
  const existing = await query(
    `SELECT id FROM non_teaching_staff_profiles WHERE institution_id = ? AND UPPER(full_name) = ? LIMIT 1`,
    [institutionId, fullName.toUpperCase()]
  );
  if (existing.length) return Number(existing[0].id);
  const base = {
    institution_id: institutionId,
    full_name: fullName,
    designation,
    staff_number: staffNumber,
    employment_status: "Active",
    id_number: `DEMO-NTS-${staffNumber}`
  };
  const row = await filterRowByTableColumns("non_teaching_staff_profiles", base);
  const cols = Object.keys(row);
  const result = await query(
    `INSERT INTO non_teaching_staff_profiles (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => row[c])
  );
  return Number(result.insertId);
}

async function upsertBomProfile(institutionId, fullName) {
  const existing = await query(
    `SELECT id FROM bom_profiles WHERE institution_id = ? AND UPPER(full_name) = ? LIMIT 1`,
    [institutionId, fullName.toUpperCase()]
  );
  if (existing.length) return Number(existing[0].id);
  const base = {
    institution_id: institutionId,
    full_name: fullName,
    position_title: "Board Member",
    id_number: `DEMO-BOM-${Date.now()}`
  };
  const row = await filterRowByTableColumns("bom_profiles", base);
  const cols = Object.keys(row);
  const result = await query(
    `INSERT INTO bom_profiles (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => row[c])
  );
  return Number(result.insertId);
}

async function upsertSupplierProfile(institutionId, fullName, company) {
  const existing = await query(
    `SELECT id FROM service_provider_profiles WHERE institution_id = ? AND UPPER(full_name) = ? LIMIT 1`,
    [institutionId, fullName.toUpperCase()]
  );
  if (existing.length) return Number(existing[0].id);
  const base = {
    institution_id: institutionId,
    full_name: fullName,
    company_name: company,
    service_category: "Supplies",
    id_number: `DEMO-SUP-${Date.now()}`
  };
  const row = await filterRowByTableColumns("service_provider_profiles", base);
  const cols = Object.keys(row);
  const result = await query(
    `INSERT INTO service_provider_profiles (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => row[c])
  );
  return Number(result.insertId);
}

async function seedStaffBundle(institutionId, prefix, credentials, learningAreas) {
  const hoiId = await upsertDemoUser(institutionId, {
    username: `hoi.${prefix.toLowerCase()}`,
    full_name: `DEMO PRINCIPAL ${prefix}`,
    role: ROLES.HEAD_OF_INSTITUTION,
    email: `hoi.${prefix.toLowerCase()}@imis-demo.local`,
    phone: "+254700000100"
  }, credentials);
  await grantAllModules(institutionId, hoiId);

  await upsertDemoUser(institutionId, {
    username: `deputy.${prefix.toLowerCase()}`,
    full_name: `DEMO DEPUTY ${prefix}`,
    role: ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    email: `deputy.${prefix.toLowerCase()}@imis-demo.local`
  }, credentials);

  await upsertDemoUser(institutionId, {
    username: `dos.${prefix.toLowerCase()}`,
    full_name: `DEMO DIRECTOR OF STUDIES ${prefix}`,
    role: ROLES.DIRECTOR_OF_STUDIES,
    email: `dos.${prefix.toLowerCase()}@imis-demo.local`
  }, credentials);

  let tIdx = 0;
  for (const la of learningAreas) {
    tIdx += 1;
    const tp = tIdx <= 2;
    const tName = `DEMO TEACHER ${la.toUpperCase().slice(0, 12)} ${prefix}`;
    await upsertTeacherProfile(institutionId, tName, String(tIdx));
    await upsertDemoUser(institutionId, {
      username: `t${tIdx}.${prefix.toLowerCase()}`,
      full_name: tName,
      role: ROLES.TEACHER,
      email: `teacher${tIdx}.${prefix.toLowerCase()}@imis-demo.local`
    }, credentials);
    if (tp) {
      const tpName = `DEMO TP TEACHER ${la.toUpperCase().slice(0, 8)} ${prefix}`;
      const tpId = await upsertTeacherProfile(institutionId, tpName, `TP${tIdx}`);
      await query(
        `UPDATE teacher_profiles SET employment_status = 'On Teaching Practice'
         WHERE id = ? AND institution_id = ?`,
        [tpId, institutionId]
      ).catch(() => null);
    }
  }

  let sIdx = 0;
  const supportRoles = ["Bursar", "Secretary", "Security", "Cook", "Lab Assistant"];
  for (let i = 0; i < supportRoles.length; i += 1) {
    sIdx += 1;
    const sName = `DEMO ${supportRoles[i].toUpperCase()} ${prefix}`;
    await upsertSupportProfile(institutionId, sName, supportRoles[i], `${prefix}-NTS-${String(sIdx).padStart(3, "0")}`);
    await upsertDemoUser(institutionId, {
      username: `support${i + 1}.${prefix.toLowerCase()}`,
      full_name: sName,
      role: ROLES.NON_TEACHING_STAFF,
      email: `support${i + 1}.${prefix.toLowerCase()}@imis-demo.local`
    }, credentials);
  }

  for (let i = 1; i <= 3; i += 1) {
    const bName = `DEMO BOM MEMBER ${i} ${prefix}`;
    await upsertBomProfile(institutionId, bName);
    await upsertDemoUser(institutionId, {
      username: `bom${i}.${prefix.toLowerCase()}`,
      full_name: bName,
      role: ROLES.BOM,
      email: `bom${i}.${prefix.toLowerCase()}@imis-demo.local`
    }, credentials);
  }

  for (let i = 1; i <= 2; i += 1) {
    const sName = `DEMO SUPPLIER ${i} ${prefix}`;
    await upsertSupplierProfile(institutionId, sName, `Demo Supplies Ltd ${i}`);
    await upsertDemoUser(institutionId, {
      username: `supplier${i}.${prefix.toLowerCase()}`,
      full_name: sName,
      role: ROLES.SERVICE_PROVIDER,
      email: `supplier${i}.${prefix.toLowerCase()}@imis-demo.local`
    }, credentials);
  }

  for (let i = 1; i <= 3; i += 1) {
    await upsertDemoUser(institutionId, {
      username: `parent${i}.${prefix.toLowerCase()}`,
      full_name: `DEMO PARENT ${i} ${prefix}`,
      role: ROLES.PARENT,
      email: `parent${i}.${prefix.toLowerCase()}@imis-demo.local`
    }, credentials);
  }

  return { hoiId };
}

async function tableHasColumn(table, column) {
  const rows = await query(
    `SELECT COUNT(*) AS total FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  ).catch(() => [{ total: 0 }]);
  return Number(rows[0]?.total || 0) > 0;
}

async function insertFiltered(table, base) {
  const row = await filterRowByTableColumns(table, base);
  const cols = Object.keys(row);
  if (!cols.length) return null;
  return query(
    `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => row[c])
  );
}

async function seedFinance(institutionId, grades) {
  let structures = 0;
  let payments = 0;
  for (const grade of grades) {
    const amount = grade.includes("Grade") && parseInt(grade.match(/\d+/)?.[0] || "5", 10) >= 7 ? 45000 : 28000;
    const exists = await query(
      `SELECT id FROM finance_fee_structures WHERE institution_id = ? AND grade = ? AND term = ? LIMIT 1`,
      [institutionId, grade, TERM]
    );
    if (!exists.length) {
      await insertFiltered("finance_fee_structures", {
        institution_id: institutionId,
        grade,
        term: TERM,
        academic_year: ACADEMIC_YEAR,
        year: new Date().getFullYear(),
        amount,
        amount_required: amount,
        description: `Demo fees - ${grade}`,
        status: "Active"
      }).catch(() => null);
      structures += 1;
    }
  }
  const learners = await query(
    `SELECT id, grade, admission_number FROM learners WHERE institution_id = ? ORDER BY id LIMIT 80`,
    [institutionId]
  );
  for (const learner of learners) {
    const exists = await query(
      `SELECT id FROM finance_fee_payments WHERE institution_id = ? AND learner_id = ? AND term = ? LIMIT 1`,
      [institutionId, learner.id, TERM]
    );
    if (exists.length) continue;
    const paid = Math.random() > 0.35;
    if (!paid) continue;
    await insertFiltered("finance_fee_payments", {
      institution_id: institutionId,
      learner_id: learner.id,
      grade: learner.grade,
      term: TERM,
      academic_year: ACADEMIC_YEAR,
      amount_paid: 15000 + Math.floor(Math.random() * 20000),
      payment_method: "M-Pesa",
      receipt_number: `DEMO-RCP-${learner.admission_number}`,
      payment_date: new Date().toISOString().slice(0, 10)
    }).catch(() => null);
    payments += 1;
  }
  const staff = await query(
    `SELECT id, full_name FROM users WHERE institution_id = ? AND role IN ('TEACHER','NON_TEACHING_STAFF') LIMIT 10`,
    [institutionId]
  );
  if (await tableHasColumn("finance_payroll_records", "month_label")) {
    for (const s of staff) {
      const exists = await query(
        `SELECT id FROM finance_payroll_records WHERE institution_id = ? AND staff_name = ? AND month_label = ? LIMIT 1`,
        [institutionId, s.full_name, "July 2026"]
      );
      if (exists.length) continue;
      await insertFiltered("finance_payroll_records", {
        institution_id: institutionId,
        staff_name: s.full_name,
        month_label: "July 2026",
        basic_salary: 65000,
        net_pay: 58000,
        status: "Processed"
      }).catch(() => null);
    }
  } else {
    for (const s of staff.slice(0, 5)) {
      await insertFiltered("finance_payroll_records", {
        institution_id: institutionId,
        staff_name: s.full_name,
        basic_salary: 65000,
        net_pay: 58000,
        status: "Processed"
      }).catch(() => null);
    }
  }
  await insertFiltered("finance_procurement_records", {
    institution_id: institutionId,
    title: "Demo stationery order",
    supplier_name: "Demo Supplies Ltd 1",
    amount: 85000,
    status: "Approved",
    procurement_date: new Date().toISOString().slice(0, 10),
    description: "Presentation demo procurement"
  }).catch(() => null);
  return { structures, payments };
}

async function seedTeacherTimetableSS(institutionId) {
  const teachers = await query(
    `SELECT id, full_name FROM teacher_profiles WHERE institution_id = ? ORDER BY id LIMIT 20`,
    [institutionId]
  );
  if (!teachers.length) return 0;
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  const slots = [
    ["08:00:00", "08:40:00"], ["08:40:00", "09:20:00"], ["09:20:00", "10:00:00"],
    ["10:20:00", "11:00:00"], ["11:00:00", "11:40:00"], ["11:40:00", "12:20:00"]
  ];
  let count = 0;
  let tIdx = 0;
  for (const grade of ["Grade 10", "Grade 11", "Grade 12"]) {
    for (const pathway of SS_SPEC.pathways) {
      const las = SS_PATHWAY_LAS[pathway] || SS_PATHWAY_LAS.STEM;
      for (let d = 0; d < days.length; d += 1) {
        for (let s = 0; s < Math.min(4, slots.length); s += 1) {
          const la = las[(d + s) % las.length];
          const teacher = teachers[tIdx % teachers.length];
          tIdx += 1;
          const exists = await query(
            `SELECT id FROM teacher_timetable
             WHERE institution_id = ? AND grade = ? AND stream = ? AND learning_area = ? AND day_of_week = ? AND lesson_order = ?
             LIMIT 1`,
            [institutionId, grade, pathway, la, days[d], s + 1]
          );
          if (exists.length) continue;
          await query(
            `INSERT INTO teacher_timetable
              (institution_id, teacher_profile_id, teacher_name, timetable_category, term, grade, stream,
               learning_area, day_of_week, lesson_order, start_time, end_time, lessons_per_week, notes)
             VALUES (?, ?, ?, 'Normal Lesson', ?, ?, ?, ?, ?, ?, ?, ?, 1, 'Demo pathway timetable')`,
            [
              institutionId, teacher.id, teacher.full_name, TERM, grade, pathway, la,
              days[d], s + 1, slots[s][0], slots[s][1]
            ]
          );
          count += 1;
        }
      }
    }
  }
  return count;
}

async function seedTeacherTimetableCS(institutionId) {
  const teachers = await query(
    `SELECT id, full_name FROM teacher_profiles WHERE institution_id = ? ORDER BY id LIMIT 15`,
    [institutionId]
  );
  if (!teachers.length) return 0;
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  const slots = [["08:00:00", "08:40:00"], ["08:40:00", "09:20:00"], ["10:00:00", "10:40:00"]];
  let count = 0;
  let tIdx = 0;
  for (const grade of ["Grade 7", "Grade 8", "Grade 9"]) {
    for (const stream of CS_SPEC.streams.slice(0, 2)) {
      for (let d = 0; d < days.length; d += 1) {
        for (let s = 0; s < slots.length; s += 1) {
          const la = CS_LEARNING_AREAS[(d + s + tIdx) % CS_LEARNING_AREAS.length];
          const teacher = teachers[tIdx % teachers.length];
          tIdx += 1;
          await query(
            `INSERT INTO teacher_timetable
              (institution_id, teacher_profile_id, teacher_name, timetable_category, term, grade, stream,
               learning_area, day_of_week, lesson_order, start_time, end_time, lessons_per_week)
             VALUES (?, ?, ?, 'Normal Lesson', ?, ?, ?, ?, ?, ?, ?, ?, 2)`,
            [
              institutionId, teacher.id, teacher.full_name, TERM, grade, stream, la,
              days[d], s + 1, slots[s][0], slots[s][1]
            ]
          ).catch(() => null);
          count += 1;
        }
      }
    }
  }
  return count;
}

function writeGovernance(institutionId) {
  const base = path.join(GOV_ROOT, String(institutionId));
  fs.mkdirSync(path.join(base, "bom"), { recursive: true });
  fs.mkdirSync(path.join(base, "policy"), { recursive: true });
  fs.mkdirSync(path.join(base, "risk"), { recursive: true });
  const now = new Date().toISOString();
  const bomMeetings = [{
    id: `demo-bom-${institutionId}-1`,
    title: "Demo Board Meeting — Term Two Planning",
    scheduled_at: now,
    status: "Scheduled",
    venue: "Board Room",
    agenda: "Review demo finances, staffing, and examination readiness",
    created_at: now
  }];
  const policies = [{
    id: `demo-policy-${institutionId}-1`,
    title: "Demo Child Protection Policy",
    status: "Published",
    version: "1.0",
    effective_date: now.slice(0, 10)
  }];
  const risks = [{
    id: `demo-risk-${institutionId}-1`,
    title: "Demo infrastructure maintenance",
    likelihood: "Medium",
    impact: "Medium",
    status: "Mitigating"
  }];
  fs.writeFileSync(path.join(base, "bom", "meetings.json"), JSON.stringify(bomMeetings, null, 2));
  fs.writeFileSync(path.join(base, "policy", "policies.json"), JSON.stringify(policies, null, 2));
  fs.writeFileSync(path.join(base, "risk", "register.json"), JSON.stringify(risks, null, 2));
}

async function seedCommunications(institutionId) {
  await query(
    `INSERT INTO communication_announcements (institution_id, title, body, audience, status, published_at)
     SELECT ?, 'Welcome to IMIS Demo', 'This is a presentation demonstration institution.', 'All', 'Published', NOW()
     FROM DUAL WHERE NOT EXISTS (
       SELECT 1 FROM communication_announcements WHERE institution_id = ? AND title = 'Welcome to IMIS Demo'
     )`,
    [institutionId, institutionId]
  ).catch(() => null);
  await query(
    `INSERT INTO communication_messages (institution_id, subject, body, channel, status)
     SELECT ?, 'Demo SMS Alert', 'Presentation demo message — no action required.', 'SMS', 'Sent'
     FROM DUAL WHERE NOT EXISTS (
       SELECT 1 FROM communication_messages WHERE institution_id = ? AND subject = 'Demo SMS Alert'
     )`,
    [institutionId, institutionId]
  ).catch(() => null);
}

async function seedWelfare(institutionId) {
  const staff = await query(
    `SELECT id, full_name FROM users WHERE institution_id = ? AND role IN ('TEACHER','NON_TEACHING_STAFF','HEAD_OF_INSTITUTION') LIMIT 6`,
    [institutionId]
  );
  let count = 0;
  for (const s of staff) {
    await query(
      `INSERT INTO welfare_members (institution_id, member_name, membership_status, joined_at)
       SELECT ?, ?, 'Active', CURDATE()
       FROM DUAL WHERE NOT EXISTS (
         SELECT 1 FROM welfare_members WHERE institution_id = ? AND member_name = ?
       )`,
      [institutionId, s.full_name, institutionId, s.full_name]
    ).catch(() => null);
    count += 1;
  }
  return count;
}

async function seedHR(institutionId) {
  await query(
    `INSERT INTO hr_leave_requests (institution_id, staff_name, leave_type, start_date, end_date, status, reason)
     SELECT ?, 'DEMO SECRETARY CS', 'Annual', DATE_ADD(CURDATE(), INTERVAL 14 DAY), DATE_ADD(CURDATE(), INTERVAL 21 DAY), 'Approved', 'Demo leave record'
     FROM DUAL WHERE NOT EXISTS (
       SELECT 1 FROM hr_leave_requests WHERE institution_id = ? AND staff_name LIKE 'DEMO SECRETARY%'
     )`,
    [institutionId, institutionId]
  ).catch(() => null);
}

async function seedAttendance(institutionId) {
  return seedPresentationDashboardLiveData(institutionId, { attendanceOnly: true });
}

async function seedPresentationDashboardLiveData(institutionId, opts = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const learners = await query(
    `SELECT id, full_name, grade, stream FROM learners WHERE institution_id = ? ORDER BY id`,
    [institutionId]
  );
  const teachers = await query(
    `SELECT id, full_name FROM teacher_profiles WHERE institution_id = ? ORDER BY id`,
    [institutionId]
  );
  const supportStaff = await query(
    `SELECT id, full_name FROM non_teaching_staff_profiles WHERE institution_id = ? ORDER BY id LIMIT 12`,
    [institutionId]
  ).catch(() => []);

  await query(
    `DELETE FROM attendance_records WHERE institution_id = ? AND DATE(attendance_date) = ?`,
    [institutionId, today]
  ).catch(() => null);

  let learnerCount = 0;
  for (const l of learners) {
    const status = Number(l.id) % 11 === 0 ? "Absent" : (Number(l.id) % 17 === 0 ? "Late" : "Present");
    await insertFiltered("attendance_records", {
      institution_id: institutionId,
      attendance_type: "Learner",
      person_id: l.id,
      person_name: l.full_name,
      learner_id: l.id,
      grade: l.grade,
      stream: l.stream || "All",
      attendance_date: today,
      status,
      remarks: "Presentation demo attendance"
    }).catch(() => null);
    learnerCount += 1;
  }

  let teacherPresent = 0;
  for (const t of teachers) {
    const status = Number(t.id) % 13 === 0 ? "Absent" : "Present";
    if (status === "Present") teacherPresent += 1;
    await insertFiltered("attendance_records", {
      institution_id: institutionId,
      attendance_type: "Teacher",
      person_id: t.id,
      person_name: t.full_name,
      grade: null,
      stream: null,
      attendance_date: today,
      status,
      remarks: "Presentation demo staff attendance"
    }).catch(() => null);
  }

  for (const s of supportStaff) {
    const status = Number(s.id) % 9 === 0 ? "Absent" : "Present";
    await insertFiltered("attendance_records", {
      institution_id: institutionId,
      attendance_type: "Support Staff",
      person_id: s.id,
      person_name: s.full_name,
      attendance_date: today,
      status,
      remarks: "Presentation demo support staff attendance"
    }).catch(() => null);
  }

  // Term attendance trend (last 30 weekdays)
  if (!opts.attendanceOnly) {
    for (let dayOffset = 1; dayOffset <= 30; dayOffset += 1) {
      const d = new Date();
      d.setDate(d.getDate() - dayOffset);
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      const dateStr = d.toISOString().slice(0, 10);
      const sample = learners.slice(0, Math.min(learners.length, 24));
      for (const l of sample) {
        const exists = await query(
          `SELECT id FROM attendance_records WHERE institution_id = ? AND learner_id = ? AND attendance_date = ? LIMIT 1`,
          [institutionId, l.id, dateStr]
        ).catch(() => []);
        if (exists.length) continue;
        await insertFiltered("attendance_records", {
          institution_id: institutionId,
          attendance_type: "Learner",
          person_id: l.id,
          person_name: l.full_name,
          learner_id: l.id,
          grade: l.grade,
          stream: l.stream || "All",
          attendance_date: dateStr,
          status: Number(l.id + dayOffset) % 12 === 0 ? "Absent" : "Present",
          remarks: "Demo trend"
        }).catch(() => null);
      }
    }
  }

  await query(
    `DELETE FROM imis_attendance_visitors WHERE institution_id = ? AND visit_date = ?`,
    [institutionId, today]
  ).catch(() => null);
  const visitors = [
    { visitor_name: "DEMO PARENT VISITOR", purpose: "Fee enquiry", status: "Checked In", time_in: "08:15" },
    { visitor_name: "DEMO TSC OFFICER", purpose: "Routine inspection", status: "Checked In", time_in: "09:40" },
    { visitor_name: "DEMO SUPPLIER REP", purpose: "Stationery delivery", status: "Checked Out", time_in: "10:05" }
  ];
  for (let i = 0; i < visitors.length; i += 1) {
    const v = visitors[i];
    await insertFiltered("imis_attendance_visitors", {
      institution_id: institutionId,
      visitor_name: v.visitor_name,
      id_number: `DEMO-VIS-${i + 1}`,
      phone: `+254700${String(200000 + i).slice(-6)}`,
      purpose: v.purpose,
      host_name: "DEMO PRINCIPAL",
      visit_date: today,
      time_in: v.time_in,
      badge_no: `V-DEMO-${i + 1}`,
      status: v.status
    }).catch(() => null);
  }

  if (!opts.attendanceOnly) {
    await seedAdmissionApplicationsDemo(institutionId);
    await seedInstitutionOperationsDemo(institutionId);
    await seedAcademicMarksDemo(institutionId);
    await seedTeacherClassAttendanceDemo(institutionId);
  }

  return {
    learners: learnerCount,
    teachers_present: teacherPresent,
    visitors: visitors.length
  };
}

async function seedAdmissionApplicationsDemo(institutionId) {
  const batches = [
    { status: "PENDING", count: 4 },
    { status: "APPROVED", count: 6 },
    { status: "REJECTED", count: 2 }
  ];
  for (const row of batches) {
    for (let i = 0; i < row.count; i += 1) {
      const name = `DEMO APPLICANT ${row.status} ${i + 1}`;
      const exists = await query(
        `SELECT id FROM online_admission_requests
         WHERE institution_id = ? AND learner_name = ? LIMIT 1`,
        [institutionId, name]
      ).catch(() => []);
      if (exists.length) continue;
      await insertFiltered("online_admission_requests", {
        institution_id: institutionId,
        applicant_email: `demo.adm.${row.status.toLowerCase()}${i + 1}@imis-demo.local`,
        applicant_phone: "+254700000111",
        learner_name: name,
        learner_type: "NEW",
        grade_or_form: "Grade 10",
        stream: "STEM",
        status: row.status,
        payload_json: JSON.stringify({ application_ref: `DEMO-ADM-${row.status}-${i + 1}`, source: "presentation_demo" })
      }).catch(() => null);
    }
  }
}

async function seedInstitutionOperationsDemo(institutionId) {
  const today = new Date().toISOString().slice(0, 10);
  const in14 = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const in21 = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);

  await insertFiltered("institution_events", {
    institution_id: institutionId,
    title: "Demo Prize Giving Day",
    event_type: "Ceremony",
    event_date: in14,
    venue: "School Hall",
    status: "Scheduled",
    description: "Presentation demo upcoming event"
  }).catch(() => null);

  await insertFiltered("institution_events", {
    institution_id: institutionId,
    title: "Demo STEM Fair",
    event_type: "Academic",
    event_date: in21,
    venue: "Science Block",
    status: "Scheduled",
    description: "Presentation demo STEM showcase"
  }).catch(() => null);

  await insertFiltered("governance_meetings", {
    institution_id: institutionId,
    meeting_type: "BoM",
    title: "Demo Board of Management Meeting",
    meeting_date: in14,
    venue: "Board Room",
    status: "Scheduled"
  }).catch(() => null);

  await insertFiltered("governance_meetings", {
    institution_id: institutionId,
    meeting_type: "PA",
    title: "Demo Parents Association Meeting",
    meeting_date: in21,
    venue: "Dining Hall",
    status: "Scheduled"
  }).catch(() => null);

  await insertFiltered("policy_documents", {
    institution_id: institutionId,
    title: "Demo Child Protection Policy Review",
    policy_type: "Safeguarding",
    review_due_date: in14,
    status: "Active"
  }).catch(() => null);

  await query(
    `INSERT INTO communication_announcements (institution_id, title, body, audience, status, priority, published_at, created_at)
     SELECT ?, 'Demo Staff Briefing — Marks Entry', 'All teachers: marks entry window is open for the active batch.', 'Staff', 'Published', 'high', NOW(), NOW()
     FROM DUAL WHERE NOT EXISTS (
       SELECT 1 FROM communication_announcements WHERE institution_id = ? AND title LIKE 'Demo Staff Briefing%'
     )`,
    [institutionId, institutionId]
  ).catch(() => null);
}

async function seedAcademicMarksDemo(institutionId) {
  const existing = await query(
    `SELECT COUNT(*) AS c FROM academic_marks WHERE institution_id = ?`,
    [institutionId]
  ).catch(() => [{ c: 0 }]);
  if (Number(existing[0]?.c || 0) >= 40) return { skipped: true };

  const learners = await query(
    `SELECT id, full_name, grade, stream FROM learners WHERE institution_id = ? ORDER BY id LIMIT 36`,
    [institutionId]
  );
  const subjects = ["Mathematics", "English", "Kiswahili", "Biology", "History and Citizenship", "Business Studies"];
  let created = 0;
  for (const l of learners) {
    for (const subject of subjects.slice(0, 3)) {
      const marks = 45 + ((Number(l.id) + subject.length) % 45);
      await insertFiltered("academic_marks", {
        institution_id: institutionId,
        learner_id: l.id,
        learner_name: l.full_name,
        grade: l.grade,
        stream: l.stream || "STEM",
        subject,
        marks,
        percentage: marks,
        term: TERM,
        year: new Date().getFullYear(),
        exam_type: "Mid Term",
        status: "verified"
      }).catch(() => null);
      created += 1;
    }
  }
  return { created };
}

async function seedTeacherClassAttendanceDemo(institutionId) {
  const learners = await query(
    `SELECT id, full_name, grade, stream, admission_number FROM learners
     WHERE institution_id = ? AND grade IN ('Grade 10','Grade 9','Grade 8')
     ORDER BY id LIMIT 24`,
    [institutionId]
  );
  const today = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < learners.length; i += 1) {
    const l = learners[i];
    const status = i % 8 === 0 ? "Absent" : "Present";
    await insertFiltered("learner_class_attendance", {
      institution_id: institutionId,
      learner_id: l.id,
      learner_name: l.full_name,
      grade: l.grade,
      stream: l.stream || "STEM",
      attendance_date: today,
      status,
      remarks: "Demo class register"
    }).catch(() => null);
    await query(
      `INSERT INTO imis_attendance_class_register
        (institution_id, lsin, admission_no, person_name, grade, stream, register_date, status, method, remarks, created_by_user_id)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'Manual', 'Presentation demo class register', 1
       FROM DUAL WHERE NOT EXISTS (
         SELECT 1 FROM imis_attendance_class_register
         WHERE institution_id = ? AND register_date = ? AND admission_no = ? AND deleted_at IS NULL
       )`,
      [
        institutionId,
        `LSIN-DEMO-${l.id}`,
        l.admission_number || `ADM-${l.id}`,
        l.full_name,
        l.grade,
        l.stream || "STEM",
        today,
        status,
        institutionId,
        today,
        l.admission_number || `ADM-${l.id}`
      ]
    ).catch(() => null);
  }
}

async function seedTeacherT1Grade10Timetable(institutionId, prefix) {
  const username = `t1.${prefix.toLowerCase()}`;
  const teacherRow = await query(
    `SELECT u.full_name, tp.id AS teacher_profile_id
     FROM users u
     LEFT JOIN teacher_profiles tp ON tp.institution_id = u.institution_id AND UPPER(tp.full_name) = UPPER(u.full_name)
     WHERE u.institution_id = ? AND u.username = ? LIMIT 1`,
    [institutionId, username]
  );
  const teacher = teacherRow[0];
  if (!teacher?.full_name) return { entries: 0 };

  const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  const slots = [
    ["08:00:00", "08:40:00"], ["08:40:00", "09:20:00"], ["10:00:00", "10:40:00"], ["11:00:00", "11:40:00"]
  ];
  const grade = prefix === "SS" ? "Grade 10" : "Grade 9";
  const stream = prefix === "SS" ? "STEM" : "Orange";
  const learningAreas = prefix === "SS"
    ? SS_PATHWAY_LAS.STEM
    : CS_LEARNING_AREAS.slice(0, 6);

  await query(
    `DELETE FROM teacher_timetable
     WHERE institution_id = ? AND LOWER(TRIM(teacher_name)) = LOWER(TRIM(?)) AND grade = ?`,
    [institutionId, teacher.full_name, grade]
  ).catch(() => null);

  let count = 0;
  for (const day of dayNames) {
    for (let s = 0; s < slots.length; s += 1) {
      const la = learningAreas[(dayNames.indexOf(day) + s) % learningAreas.length];
      await query(
        `INSERT INTO teacher_timetable
          (institution_id, teacher_profile_id, teacher_name, timetable_category, term, grade, stream,
           learning_area, day_of_week, lesson_order, start_time, end_time, lessons_per_week, notes)
         VALUES (?, ?, ?, 'Normal Lesson', ?, ?, ?, ?, ?, ?, ?, ?, 1, 'Demo teacher dashboard timetable')`,
        [
          institutionId, teacher.teacher_profile_id || null, teacher.full_name, TERM,
          grade, stream, la, day, s + 1, slots[s][0], slots[s][1]
        ]
      ).catch(() => null);
      count += 1;
    }
  }
  return { entries: count, teacher: teacher.full_name, grade, learningAreas };
}

async function seedAssignments(institutionId, hoiId, grades) {
  await ensureAssignmentTables(query);
  const existing = await query(
    `SELECT COUNT(*) AS c FROM assignments WHERE institution_id = ?`,
    [institutionId]
  );
  if (Number(existing[0]?.c || 0) >= 3) return { created: 0, skipped: true };

  const demos = [
    { title: "Demo Homework — Fractions", assignment_type: "homework", grade: grades.find((g) => /grade\s*7/i.test(g)) || grades[grades.length - 1] || "Grade 7", learning_area: "Mathematics" },
    { title: "Demo Weekend — Composition", assignment_type: "weekend", grade: grades.find((g) => /grade\s*6/i.test(g)) || grades[Math.max(0, grades.length - 2)] || "Grade 6", learning_area: "English" },
    { title: "Demo Project — Soil Study", assignment_type: "project", grade: grades.find((g) => /grade\s*5/i.test(g)) || grades[0] || "Grade 5", learning_area: "Integrated Science", is_project: 1 },
    { title: "Demo Pathway Task — Lab Report", assignment_type: "project", grade: grades.find((g) => /grade\s*10/i.test(g)) || grades[0] || "Grade 10", learning_area: "Biology", is_project: 1 }
  ];
  let created = 0;
  for (const d of demos) {
    await query(
      `INSERT INTO assignments (institution_id, title, assignment_type, grade, learning_area, status, total_marks, is_project, created_by, due_date)
       VALUES (?, ?, ?, ?, ?, 'published', 20, ?, ?, DATE_ADD(CURDATE(), INTERVAL 14 DAY))`,
      [institutionId, d.title, d.assignment_type, d.grade, d.learning_area, d.is_project ? 1 : 0, hoiId]
    ).catch(() => null);
    created += 1;
  }
  return { created };
}

async function seedMisconduct(institutionId) {
  const existing = await query(
    `SELECT COUNT(*) AS c FROM misconduct_incidents WHERE institution_id = ?`,
    [institutionId]
  );
  if (Number(existing[0]?.c || 0) >= 3) return { created: 0, skipped: true };

  const offences = await query(
    `SELECT id, offence_name FROM misconduct_offences WHERE is_active = 1 ORDER BY sort_order LIMIT 5`
  );
  const learners = await query(
    `SELECT id, full_name, grade, stream FROM learners WHERE institution_id = ? ORDER BY id LIMIT 6`,
    [institutionId]
  );
  if (!learners.length || !offences.length) return { created: 0 };

  let created = 0;
  for (let i = 0; i < Math.min(5, learners.length); i += 1) {
    const l = learners[i];
    const off = offences[i % offences.length];
    const d = new Date();
    d.setDate(d.getDate() - (i + 1));
    await query(
      `INSERT INTO misconduct_incidents (
        institution_id, learner_id, learner_name, grade, stream, offence_id, offence_name,
        incident_date, location, report_method, severity, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Classroom block', 'Teacher report', ?, ?)`,
      [
        institutionId, l.id, l.full_name, l.grade, l.stream || null,
        off.id, off.offence_name, d.toISOString().slice(0, 10),
        i % 2 === 0 ? "moderate" : "minor", i < 2 ? "open" : "resolved"
      ]
    ).catch(() => null);
    created += 1;
  }
  return { created };
}

async function seedWelfareExtended(institutionId) {
  const members = await query(
    `SELECT id, member_name FROM welfare_members WHERE institution_id = ? LIMIT 5`,
    [institutionId]
  );
  if (!members.length) return { contributions: 0, loans: 0 };

  let contributions = 0;
  let loans = 0;
  for (const m of members) {
    await query(
      `INSERT INTO welfare_contributions (institution_id, member_id, amount, contribution_date, payment_method, notes)
       SELECT ?, ?, ?, CURDATE(), 'Payroll deduction', 'Demo welfare contribution'
       FROM DUAL WHERE NOT EXISTS (
         SELECT 1 FROM welfare_contributions WHERE institution_id = ? AND member_id = ?
       )`,
      [institutionId, m.id, 500 + Math.floor(Math.random() * 500), institutionId, m.id]
    ).catch(() => null);
    contributions += 1;

    await query(
      `INSERT INTO welfare_loans (institution_id, member_id, loan_amount, balance, status, purpose, disbursed_at)
       SELECT ?, ?, 15000, 12000, 'Active', 'Demo emergency loan', CURDATE()
       FROM DUAL WHERE NOT EXISTS (
         SELECT 1 FROM welfare_loans WHERE institution_id = ? AND member_id = ?
       )`,
      [institutionId, m.id, institutionId, m.id]
    ).catch(() => null);
    loans += 1;
  }
  return { contributions, loans };
}

async function seedExamWorkflow(institutionId, hoiId) {
  try {
    const result = await wfSvc.seedDemoData(query, institutionId, hoiId, { force: true });
    return { ok: !result.error, ...result };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

async function seedLeaveRecoveryModule(institutionId, hoiUser) {
  try {
    return await leaveRecovery.seedDemoData(institutionId, hoiUser);
  } catch (err) {
    return { seeded: false, error: err.message || String(err) };
  }
}

async function seedLaboratory(institutionId, hoiId) {
  try {
    await seedLabResources(query, institutionId, hoiId);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

async function seedClassTeachers(institutionId) {
  const teachers = await query(
    `SELECT id, full_name FROM teacher_profiles WHERE institution_id = ? ORDER BY id LIMIT 8`,
    [institutionId]
  );
  const grades = await query(
    `SELECT DISTINCT grade, stream FROM learners WHERE institution_id = ? ORDER BY grade LIMIT 12`,
    [institutionId]
  );
  let count = 0;
  for (let i = 0; i < Math.min(teachers.length, grades.length); i += 1) {
    const t = teachers[i];
    const g = grades[i];
    await query(
      `INSERT INTO class_teacher_assignments (institution_id, teacher_profile_id, teacher_name, grade, stream, academic_year, term)
       SELECT ?, ?, ?, ?, ?, ?, ?
       FROM DUAL WHERE NOT EXISTS (
         SELECT 1 FROM class_teacher_assignments
         WHERE institution_id = ? AND grade = ? AND COALESCE(stream,'') = COALESCE(?, '')
       )`,
      [
        institutionId, t.id, t.full_name, g.grade, g.stream || null, ACADEMIC_YEAR, TERM,
        institutionId, g.grade, g.stream || null
      ]
    ).catch(() => null);
    count += 1;
  }
  return count;
}

async function seedExtendedModules(institutionId, hoiId, spec) {
  const hoiUser = { id: hoiId, institution_id: institutionId, full_name: `DEMO PRINCIPAL ${spec.key}`, role: ROLES.HEAD_OF_INSTITUTION };
  const [
    exam,
    assignments,
    misconduct,
    welfareExt,
    leave,
    lab,
    classTeachers
  ] = await Promise.all([
    seedExamWorkflow(institutionId, hoiId),
    seedAssignments(institutionId, hoiId, spec.grades || []),
    seedMisconduct(institutionId),
    seedWelfareExtended(institutionId),
    seedLeaveRecoveryModule(institutionId, hoiUser),
    seedLaboratory(institutionId, hoiId),
    seedClassTeachers(institutionId)
  ]);
  return { exam, assignments, misconduct, welfare: welfareExt, leave, lab, class_teachers: classTeachers };
}

async function seedInstitutionProfile(institutionId, spec) {
  await profileSvc.saveInstitutionProfile(query, institutionId, {
    motto: "Excellence Through Innovation — IMIS Demo",
    postal_address: "P.O. Box 9000-00100, Nairobi",
    phones: [spec.phone],
    emails: [spec.email],
    website: "https://www.theimis.com"
  });
}

const { seedDemoAttendanceEcosystem } = require("../../routes/attendance-ecosystem");
const { seedLamDemo } = require("../../routes/learner-attendance-management");
const { seedDemoVacancies } = require("../../routes/vacancies-hub");

const PRESENTATION_MODULE_GAPS = [
  { module: "parent-management", focus: "overview", title: "Parent portal engagement" },
  { module: "parent-management", focus: "communication", title: "Parent communications" },
  { module: "parent-management", focus: "engagement", title: "Parent engagement events" },
  { module: "hr-staff-hub", focus: "overview", title: "Staff HR operations" },
  { module: "hr-staff-hub", focus: "leave", title: "Leave management" },
  { module: "hr-staff-hub", focus: "appraisal", title: "Staff appraisal cycle" },
  { module: "vacancies-hub", focus: "dashboard", title: "Recruitment pipeline" },
  { module: "procurement-hub", focus: "overview", title: "Procurement requests" },
  { module: "stores-inventory-management", focus: "overview", title: "Stores & inventory" },
  { module: "library-management", focus: "catalog", title: "Library catalog" },
  { module: "ict-management", focus: "assets", title: "ICT asset register" },
  { module: "hostel-management", focus: "overview", title: "Boarding allocation" },
  { module: "transport-management", focus: "overview", title: "Transport routes" },
  { module: "comms-center", focus: "overview", title: "Communications centre" },
  { module: "comms-center", focus: "announcements", title: "Announcements" },
  { module: "comms-center", focus: "messages", title: "Staff messages" },
  { module: "event-management", focus: "overview", title: "School events calendar" },
  { module: "event-management", focus: "meetings", title: "Board & staff meetings" },
  { module: "event-management", focus: "sports", title: "Sports events" },
  { module: "event-management", focus: "trips", title: "School trips" },
  { module: "event-management", focus: "calendar", title: "Events calendar" },
  { module: "finance-centre", focus: "overview", title: "Finance centre overview" },
  { module: "finance-centre", focus: "fees", title: "Fee collection" },
  { module: "finance-centre", focus: "budget", title: "Budget tracking" },
  { module: "examination-centre", focus: "overview", title: "Examination centre" },
  { module: "examination-centre", focus: "batches", title: "Exam batches" },
  { module: "examination-centre", focus: "marks", title: "Marks entry progress" },
  { module: "examination-centre", focus: "event-management", title: "Exam event management" }
];

function gapItems(module, focus, title, prefix) {
  const tag = prefix.toUpperCase();
  return [
    { id: 1, ref: `${tag}-GAP-001`, title: `${title} — Term Two review`, status: "Active", updated_at: new Date().toISOString().slice(0, 10) },
    { id: 2, ref: `${tag}-GAP-002`, title: `${title} — pending approvals`, status: "Pending", updated_at: new Date().toISOString().slice(0, 10) },
    { id: 3, ref: `${tag}-GAP-003`, title: `${title} — completed records`, status: "Completed", updated_at: new Date().toISOString().slice(0, 10) }
  ];
}

function writeModuleGapStores(institutionId, prefix) {
  const base = path.join(GOV_ROOT, String(institutionId), "module-gap");
  PRESENTATION_MODULE_GAPS.forEach(({ module, focus, title }) => {
    const dir = path.join(base, module);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, `${focus}.json`),
      JSON.stringify({ items: gapItems(module, focus, title, prefix) }, null, 2)
    );
  });
}

async function seedLessonPlansAndWork(institutionId, prefix, grades, learningAreas) {
  const teachers = await query(
    `SELECT id, full_name FROM teacher_profiles WHERE institution_id = ? ORDER BY id LIMIT 12`,
    [institutionId]
  );
  if (!teachers.length) return { lesson_plans: 0, records_of_work: 0 };

  const existing = await query(
    `SELECT COUNT(*) AS c FROM lesson_plans WHERE institution_id = ?`,
    [institutionId]
  ).catch(() => [{ c: 0 }]);
  const existingCount = Number(existing[0]?.c || 0);
  if (existingCount >= 24) {
    return { lesson_plans: existingCount, records_of_work: existingCount, skipped: true };
  }

  let plans = 0;
  let work = 0;
  const statuses = ["approved", "approved", "submitted", "approved"];
  for (let i = 0; i < Math.min(teachers.length, 8); i += 1) {
    const teacher = teachers[i];
    const grade = grades[Math.min(i, grades.length - 1)] || "Grade 7";
    const la = learningAreas[i % learningAreas.length] || "Mathematics";
    const status = statuses[i % statuses.length];
    await insertFiltered("lesson_plans", {
      institution_id: institutionId,
      teacher_name: teacher.full_name,
      grade,
      stream: prefix === "SS" ? "STEM" : "Blue",
      learning_area: la,
      term: TERM,
      week_no: (i % 4) + 1,
      academic_year: ACADEMIC_YEAR,
      title: `Demo ${la} lesson plan — Week ${(i % 4) + 1}`,
      status,
      notes: "Presentation demo lesson plan"
    }).catch(() => null);
    plans += 1;
    await insertFiltered("records_of_work", {
      institution_id: institutionId,
      teacher_name: teacher.full_name,
      grade,
      stream: prefix === "SS" ? "STEM" : "Blue",
      learning_area: la,
      term: TERM,
      week_no: (i % 4) + 1,
      academic_year: ACADEMIC_YEAR,
      topic: `Demo ${la} — conducted lesson`,
      status: "conducted",
      lesson_date: new Date().toISOString().slice(0, 10)
    }).catch(() => null);
    work += 1;
  }
  return { lesson_plans: plans, records_of_work: work };
}

async function seedPrimaryTeacherTimetable(institutionId, prefix, learningAreas) {
  const teacherRow = await query(
    `SELECT u.full_name, tp.id AS teacher_profile_id
     FROM users u
     LEFT JOIN teacher_profiles tp ON tp.institution_id = u.institution_id AND UPPER(tp.full_name) = UPPER(u.full_name)
     WHERE u.institution_id = ? AND u.username = ? LIMIT 1`,
    [institutionId, `t1.${prefix.toLowerCase()}`]
  );
  const teacher = teacherRow[0];
  if (!teacher?.full_name) return 0;

  const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  const today = dayNames[new Date().getDay() === 0 || new Date().getDay() === 6 ? 0 : new Date().getDay() - 1];
  const slots = [
    ["08:00:00", "08:40:00"], ["08:40:00", "09:20:00"], ["10:00:00", "10:40:00"], ["11:00:00", "11:40:00"]
  ];
  const grade = prefix === "SS" ? "Grade 10" : "Grade 9";
  const stream = prefix === "SS" ? "STEM" : "Orange";
  let count = 0;

  for (const day of dayNames) {
    for (let s = 0; s < slots.length; s += 1) {
      const la = learningAreas[s % learningAreas.length] || "Mathematics";
      const exists = await query(
        `SELECT id FROM teacher_timetable
         WHERE institution_id = ? AND day_of_week = ? AND lesson_order = ? AND LOWER(TRIM(teacher_name)) = LOWER(TRIM(?)) LIMIT 1`,
        [institutionId, day, s + 1, teacher.full_name]
      ).catch(() => []);
      if (exists.length) continue;
      await query(
        `INSERT INTO teacher_timetable
          (institution_id, teacher_profile_id, teacher_name, timetable_category, term, grade, stream,
           learning_area, day_of_week, lesson_order, start_time, end_time, lessons_per_week, notes)
         VALUES (?, ?, ?, 'Normal Lesson', ?, ?, ?, ?, ?, ?, ?, ?, 1, 'Presentation demo timetable')`,
        [
          institutionId, teacher.teacher_profile_id || null, teacher.full_name, TERM,
          grade, stream, la, day, s + 1, slots[s][0], slots[s][1]
        ]
      ).catch(() => null);
      count += 1;
    }
  }
  return { entries: count, teacher: teacher.full_name, today };
}

async function seedExamMarksGradeStream(institutionId) {
  const result = await query(
    `UPDATE exam_marks_records m
     INNER JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     SET m.grade = COALESCE(NULLIF(TRIM(m.grade), ''), l.grade, l.form_name),
         m.stream = COALESCE(NULLIF(TRIM(m.stream), ''), l.stream)
     WHERE m.institution_id = ?`,
    [institutionId]
  ).catch(() => ({ affectedRows: 0 }));
  return Number(result?.affectedRows || 0);
}

async function seedExamEntryAuthorizations(institutionId, prefix, learningAreas) {
  const batchRows = await query(
    `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id = ? ORDER BY id DESC LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const batchId = batchRows[0]?.id;
  if (!batchId) return { created: 0 };

  const teachers = await query(
    `SELECT id, full_name FROM users WHERE institution_id = ? AND role = 'TEACHER' ORDER BY id LIMIT 6`,
    [institutionId]
  );
  const entryStart = new Date(Date.now() - 86400000).toISOString().slice(0, 19).replace("T", " ");
  const entryEnd = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 19).replace("T", " ");
  let created = 0;

  for (const t of teachers) {
    const exists = await query(
      `SELECT id FROM exam_entry_authorizations WHERE institution_id = ? AND batch_id = ? AND user_id = ? LIMIT 1`,
      [institutionId, batchId, t.id]
    ).catch(() => []);
    if (exists.length) continue;
    const las = learningAreas.slice(0, 3);
    const grades = prefix === "SS" ? ["Grade 10", "Grade 11"] : ["Grade 7", "Grade 8", "Grade 9"];
    await query(
      `INSERT INTO exam_entry_authorizations
        (institution_id, batch_id, user_id, staff_name, role_type, grades_json, streams_json, learning_areas_json, entry_start, entry_end, created_by)
       VALUES (?, ?, ?, ?, 'Teacher', ?, ?, ?, ?, ?, ?)`,
      [
        institutionId, batchId, t.id, t.full_name,
        JSON.stringify(grades),
        JSON.stringify(prefix === "SS" ? SS_SPEC.pathways.slice(0, 2) : CS_SPEC.streams.slice(0, 2)),
        JSON.stringify(las),
        entryStart, entryEnd, t.id
      ]
    ).catch(() => null);
    created += 1;
  }
  return { created, batch_id: batchId };
}

async function seedProfessionalDocuments(institutionId, prefix) {
  const existing = await query(
    `SELECT COUNT(*) AS c FROM imis_pd_documents WHERE institution_id = ?`,
    [institutionId]
  ).catch(() => [{ c: 0 }]);
  if (Number(existing[0]?.c || 0) >= 4) return { created: 0, skipped: true };

  const teachers = await query(
    `SELECT full_name FROM teacher_profiles WHERE institution_id = ? ORDER BY id LIMIT 4`,
    [institutionId]
  );
  let created = 0;
  const types = ["lesson_plan", "scheme_of_work", "lesson_plan", "assessment_rubric"];
  for (let i = 0; i < Math.min(teachers.length, 4); i += 1) {
    const ref = `PD-${prefix}-${Date.now()}-${i}`;
    await query(
      `INSERT INTO imis_pd_documents
        (institution_id, document_ref, title, output_type, status, version, teacher_name, content_html, term, academic_year)
       VALUES (?, ?, ?, ?, 'approved', 1, ?, ?, ?, ?)`,
      [
        institutionId, ref,
        `Demo ${types[i].replace(/_/g, " ")} — ${prefix}`,
        types[i], teachers[i].full_name,
        `<p>Presentation demo professional document for ${teachers[i].full_name}.</p>`,
        TERM, ACADEMIC_YEAR
      ]
    ).catch(() => null);
    created += 1;
  }
  return { created };
}

async function seedFinanceBalances(institutionId) {
  const learners = await query(
    `SELECT id, grade, admission_number FROM learners WHERE institution_id = ? ORDER BY id LIMIT 60`,
    [institutionId]
  );
  let balances = 0;
  for (const l of learners) {
    const exists = await query(
      `SELECT id FROM finance_fee_balances WHERE institution_id = ? AND learner_id = ? LIMIT 1`,
      [institutionId, l.id]
    ).catch(() => []);
    if (exists.length) continue;
    const balance = Math.random() > 0.55 ? 0 : 5000 + Math.floor(Math.random() * 15000);
    await insertFiltered("finance_fee_balances", {
      institution_id: institutionId,
      learner_id: l.id,
      grade: l.grade,
      term: TERM,
      academic_year: ACADEMIC_YEAR,
      balance,
      amount_required: 28000,
      amount_paid: Math.max(0, 28000 - balance)
    }).catch(() => null);
    balances += 1;
  }
  return balances;
}

async function seedPresentationAttendanceModules(institutionId, hoiId) {
  await seedLamDemo(query, institutionId, hoiId).catch(() => null);
  await seedDemoAttendanceEcosystem(query, institutionId, hoiId).catch(() => null);
  return { lam: true, ecosystem: true };
}

async function refreshPresentationDemoData(institutionId, hoiId, spec, prefix, learningAreas) {
  writeModuleGapStores(institutionId, prefix);
  const dashboardLive = await seedPresentationDashboardLiveData(institutionId);
  const lesson = await seedLessonPlansAndWork(institutionId, prefix, spec.grades || [], learningAreas);
  const t1Timetable = await seedTeacherT1Grade10Timetable(institutionId, prefix);
  const timetable = await seedPrimaryTeacherTimetable(institutionId, prefix, learningAreas);
  const marksGrade = await seedExamMarksGradeStream(institutionId);
  const entryAuth = await seedExamEntryAuthorizations(institutionId, prefix, learningAreas);
  const pd = await seedProfessionalDocuments(institutionId, prefix);
  const balances = await seedFinanceBalances(institutionId);
  const attendance = await seedPresentationAttendanceModules(institutionId, hoiId);
  const vacancies = await seedDemoVacancies(query, institutionId).catch(() => ({ seeded: false }));
  return { dashboardLive, lesson, t1Timetable, timetable, marksGrade, entryAuth, pd, balances, attendance, vacancies };
}

async function seedPresentationInstitution(spec, prefix, learnerSeedFn, learningAreas) {
  const credentials = [];
  const ensured = await ensureInstitution(spec);
  const institutionId = ensured.id;
  await seedInstitutionProfile(institutionId, spec);
  const learners = await learnerSeedFn(institutionId, prefix);
  const staff = await seedStaffBundle(institutionId, prefix, credentials, learningAreas);
  const finance = await seedFinance(institutionId, spec.grades || []);
  const timetable = spec.key === "SS"
    ? await seedTeacherTimetableSS(institutionId)
    : await seedTeacherTimetableCS(institutionId);
  writeGovernance(institutionId);
  await seedCommunications(institutionId);
  await seedWelfare(institutionId);
  await seedHR(institutionId);
  await seedAttendance(institutionId);
  const extended = await seedExtendedModules(institutionId, staff.hoiId, spec);
  const refreshed = await refreshPresentationDemoData(institutionId, staff.hoiId, spec, prefix, learningAreas);
  return {
    institution_id: institutionId,
    institution_code: spec.institution_code,
    institution_name: spec.institution_name,
    created: ensured.created,
    learners,
    finance,
    timetable_entries: timetable,
    extended,
    refreshed,
    credentials
  };
}

async function seedFullPresentationDemo() {
  const cs = await seedPresentationInstitution(CS_SPEC, "CS", seedLearnersCS, CS_LEARNING_AREAS);
  const ss = await seedPresentationInstitution(
    SS_SPEC,
    "SS",
    seedLearnersSS,
    [...new Set(Object.values(SS_PATHWAY_LAS).flat())]
  );
  const report = {
    password: DEMO_PASSWORD,
    login_url: "https://www.theimis.com",
    comprehensive: cs,
    senior_secondary: ss,
    notes: [
      "Use ONLY these demo institutions for presentations — never Joel Omino or Wanyama live data.",
      "All demo users share password Demo@2026 unless changed.",
      "Principal/HOI accounts have full module access grants."
    ]
  };
  const reportPath = path.join(__dirname, "../../reports/presentation-demo-credentials.json");
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");
  return report;
}

module.exports = {
  DEMO_PASSWORD,
  CS_SPEC,
  SS_SPEC,
  seedFullPresentationDemo,
  seedPresentationInstitution
};
