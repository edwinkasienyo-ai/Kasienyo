"use strict";

const { query } = require("../src/config/db");

const REGISTRATION_CATEGORY_ROLES = {
  teaching_staff: [
    "ICT_OFFICER",
    "ICT_TEACHER",
    "DIRECTOR_OF_STUDIES",
    "EXAMINATION_OFFICER",
    "HEAD_OF_DEPARTMENT",
    "TEACHER",
    "SENIOR_TEACHER",
    "STRETCH_TEACHER",
    "CLASS_TEACHER",
    "SUBJECT_TEACHER",
    "SNE_TEACHER",
    "GUIDANCE_TEACHER"
  ],
  support_staff: [
    "NTS_MATRON",
    "NTS_BOARDING_MASTER",
    "NTS_WARDEN",
    "NTS_RECEPTIONIST",
    "NTS_BURSAR",
    "NTS_ACCOUNTANT",
    "NTS_ACCOUNTS_CLERK",
    "NTS_CASHIER",
    "NTS_REGISTRAR",
    "NTS_ADMISSIONS_OFFICER",
    "NTS_INSTITUTION_SECRETARY",
    "NTS_LIBRARIAN",
    "NTS_LAB_TECH",
    "NTS_STOREKEEPER",
    "NTS_SCHOOL_NURSE",
    "NTS_SECURITY_OFFICER",
    "NTS_WATCHMAN",
    "NTS_COOK",
    "NTS_KITCHEN_ASSISTANT",
    "NTS_DISHWASHER",
    "NTS_GROUNDSMAN",
    "NTS_GROUNDSWOMAN",
    "NTS_GARDENER",
    "NTS_CLEANER",
    "NTS_JANITOR",
    "NTS_DRIVER",
    "NTS_PORTER",
    "NTS_CARETAKER",
    "NTS_LAUNDRY_STAFF",
    "NTS_PLUMBER",
    "NTS_ELECTRICIAN",
    "NTS_CARPENTER",
    "NTS_PAINTER",
    "NTS_CASUAL_STAFF"
  ],
  tp_ptc_vl: ["TP_STUDENT", "TP_VOLUNTEER", "TP_ATTACHEE", "TP_OTHER"],
  bom: ["BOM_CHAIRPERSON", "BOM_VICE_CHAIRPERSON", "BOM_MEMBER", "BOM_OTHER", "BOM_COOPTED"],
  pa: ["PA_CHAIRPERSON", "PA_VICE_CHAIRPERSON", "PA_MEMBER", "PA_OTHER", "PA_COOPTED"],
  sponsor: [],
  service_provider: []
};

const PROFILE_CATEGORIES = [
  { key: "teaching_staff", label: "Teaching Staff", table: "teacher_profiles", usernameField: "tsc_number", altUsernameField: "id_number" },
  { key: "support_staff", label: "Support Staff", table: "non_teaching_staff_profiles", usernameField: "id_number" },
  { key: "tp_ptc_vl", label: "Staff on TP/PTC/VL", table: "teacher_profiles", usernameField: "id_number", filter: "tp" },
  { key: "bom", label: "BoM", table: "bom_profiles", usernameField: "id_number" },
  { key: "pa", label: "PA", table: "pa_profiles", usernameField: "id_number" },
  { key: "sponsor", label: "Sponsor", table: "sponsor_profiles", usernameField: "id_number" },
  { key: "service_provider", label: "Service Providers", table: "service_provider_profiles", usernameField: "id_number" }
];

async function findDuplicateRegistration({ tscNumber, idNumber, institutionId }) {
  const hits = [];
  const tsc = String(tscNumber || "").trim();
  const idn = String(idNumber || "").trim();
  const instId = Number(institutionId || 0);

  if (tsc) {
    const teachers = await query(
      `SELECT id, full_name, tsc_number, id_number, institution_id FROM teacher_profiles
       WHERE tsc_number = ? ${instId ? "AND institution_id = ?" : ""} LIMIT 5`,
      instId ? [tsc, instId] : [tsc]
    ).catch(() => []);
    teachers.forEach((r) => hits.push({ category: "Teaching Staff", ...r }));
  }
  if (idn) {
    const tables = [
      ["Support Staff", "non_teaching_staff_profiles"],
      ["BoM", "bom_profiles"],
      ["PA", "pa_profiles"],
      ["Sponsor", "sponsor_profiles"],
      ["Service Provider", "service_provider_profiles"]
    ];
    for (const [label, table] of tables) {
      const rows = await query(
        `SELECT id, full_name, id_number, institution_id FROM ${table}
         WHERE id_number = ? ${instId ? "AND institution_id = ?" : ""} LIMIT 3`,
        instId ? [idn, instId] : [idn]
      ).catch(() => []);
      rows.forEach((r) => hits.push({ category: label, ...r }));
    }
    const teacherById = await query(
      `SELECT id, full_name, tsc_number, id_number, institution_id FROM teacher_profiles
       WHERE id_number = ? ${instId ? "AND institution_id = ?" : ""} LIMIT 3`,
      instId ? [idn, instId] : [idn]
    ).catch(() => []);
    teacherById.forEach((r) => hits.push({ category: "Teaching Staff", ...r }));
  }
  const userDup = await query(
    `SELECT id, username, full_name, role, institution_id FROM users
     WHERE (username = ? OR username = ? OR id_number = ?) ${instId ? "AND institution_id = ?" : ""}
     LIMIT 5`,
    instId ? [tsc || idn, idn, idn, instId] : [tsc || idn, idn, idn]
  ).catch(() => []);
  userDup.forEach((r) => hits.push({ category: "Registered User", role: r.role, ...r }));
  return hits;
}

async function listProfileCandidates({ institutionId, category }) {
  const instId = Number(institutionId || 0);
  const cat = String(category || "teaching_staff").toLowerCase();
  if (cat === "teaching_staff" || cat === "tp_ptc_vl") {
    return query(
      `SELECT id, full_name, tsc_number, id_number, phone_number, email_address, employment_status
       FROM teacher_profiles WHERE institution_id = ? ORDER BY full_name ASC LIMIT 500`,
      [instId]
    ).catch(() => []);
  }
  if (cat === "support_staff") {
    return query(
      `SELECT id, full_name, id_number AS id_number, staff_number, phone_number, email_address, position_department AS department
       FROM non_teaching_staff_profiles WHERE institution_id = ? ORDER BY full_name ASC LIMIT 500`,
      [instId]
    ).catch(() => []);
  }
  if (cat === "bom") {
    return query(
      `SELECT id, full_name, id_number, phone_number, email_address, position FROM bom_profiles
       WHERE institution_id = ? ORDER BY full_name ASC LIMIT 200`,
      [instId]
    ).catch(() => []);
  }
  if (cat === "pa") {
    return query(
      `SELECT id, full_name, id_number, phone_number, email_address, position FROM pa_profiles
       WHERE institution_id = ? ORDER BY full_name ASC LIMIT 200`,
      [instId]
    ).catch(() => []);
  }
  if (cat === "sponsor") {
    return query(
      `SELECT id, full_name, id_number, phone_number, email_address, organisation_name FROM sponsor_profiles
       WHERE institution_id = ? ORDER BY full_name ASC LIMIT 200`,
      [instId]
    ).catch(() => []);
  }
  if (cat === "service_provider") {
    return query(
      `SELECT id, COALESCE(company_name, full_name) AS full_name, id_number, kra_pin,
              phone_number, email_address, provider_category
       FROM service_provider_profiles WHERE institution_id = ? ORDER BY full_name ASC LIMIT 200`,
      [instId]
    ).catch(() => []);
  }
  return [];
}

const DEMO_CANDIDATES = {
  teaching_staff: [
    { id: 9001, full_name: "Grace Wanjiku", tsc_number: "482910", id_number: "28471903", phone_number: "254712345678", email_address: "grace.wanjiku@demo.imis", employment_status: "Active", demo: true },
    { id: 9002, full_name: "Peter Ochieng", tsc_number: "773821", id_number: "30192847", phone_number: "254723456789", email_address: "peter.ochieng@demo.imis", employment_status: "Active", demo: true },
    { id: 9003, full_name: "Jane Muthoni", tsc_number: "551204", id_number: "31245678", phone_number: "254701112233", email_address: "jane.muthoni@demo.imis", employment_status: "Active", demo: true },
    { id: 9004, full_name: "Samuel Kiprop", tsc_number: "664512", id_number: "28765432", phone_number: "254722334455", email_address: "samuel.kiprop@demo.imis", employment_status: "Active", demo: true },
    { id: 9005, full_name: "Faith Achieng", tsc_number: "889321", id_number: "29876543", phone_number: "254733445566", email_address: "faith.achieng@demo.imis", employment_status: "Active", demo: true },
    { id: 9006, full_name: "Daniel Njoroge", tsc_number: "902114", id_number: "27654321", phone_number: "254744556677", email_address: "daniel.njoroge@demo.imis", employment_status: "Active", demo: true },
    { id: 9007, full_name: "Lucy Wambui", tsc_number: "715608", id_number: "26543210", phone_number: "254755667788", email_address: "lucy.wambui@demo.imis", employment_status: "Active", demo: true }
  ],
  support_staff: [
    { id: 9101, full_name: "Mary Akinyi", id_number: "11223344", staff_number: "SS-001", phone_number: "254734567890", email_address: "mary.akinyi@demo.imis", department: "Accounts", demo: true },
    { id: 9102, full_name: "John Cook", id_number: "22334455", staff_number: "SS-002", phone_number: "254745678901", email_address: "john.cook@demo.imis", department: "Kitchen / Cook", demo: true }
  ],
  tp_ptc_vl: [
    { id: 9201, full_name: "James Mutua", id_number: "55667788", tsc_number: "", phone_number: "254745678901", email_address: "james.mutua@demo.imis", employment_status: "Active", demo: true }
  ],
  bom: [
    { id: 9301, full_name: "Sarah Njeri", id_number: "66778899", position: "Chairperson", phone_number: "254756789012", email_address: "sarah.njeri@demo.imis", demo: true }
  ],
  pa: [
    { id: 9401, full_name: "Lucy Chebet", id_number: "77889900", position: "Member", phone_number: "254767890123", email_address: "lucy.chebet@demo.imis", demo: true }
  ],
  sponsor: [
    { id: 9501, full_name: "David Kimani", id_number: "88990011", organisation_name: "THE IMIS ENTERPRISE LIMITED", phone_number: "254778901234", email_address: "david.kimani@demo.imis", demo: true }
  ],
  service_provider: [
    { id: 9601, full_name: "Bright Supplies Ltd", id_number: "SP-001", kra_pin: "A001234567B", phone_number: "254789012345", email_address: "info@brightsupplies.demo", provider_category: "Goods", demo: true }
  ]
};

function demoCandidatesForCategory(category) {
  const cat = String(category || "teaching_staff").toLowerCase();
  return Array.isArray(DEMO_CANDIDATES[cat]) ? DEMO_CANDIDATES[cat] : [];
}

function normalizeUsername(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const cleaned = raw.replace(/^TSC[-\s]*/i, "").replace(/^ID[-\s]*/i, "").trim() || raw;
  return cleaned.toUpperCase();
}

function resolveSuggestedUsername(profile, category) {
  const cat = String(category || "").toLowerCase();
  const tsc = normalizeUsername(profile?.tsc_number);
  const idn = normalizeUsername(profile?.id_number);
  if (cat === "teaching_staff" || cat === "tp_ptc_vl") {
    return tsc || idn || "";
  }
  return idn || tsc || "";
}

function resolveSuggestedRole(profile, category) {
  if (profile?.suggested_role) return String(profile.suggested_role).trim();
  const cat = String(category || "").toLowerCase();
  const allowed = REGISTRATION_CATEGORY_ROLES[cat] || [];
  if (allowed.length === 1) return allowed[0];
  const dept = String(profile?.department || profile?.position_department || profile?.position || "").toLowerCase();
  if (cat === "teaching_staff" || cat === "tp_ptc_vl") return "TEACHER";
  if (cat === "bom") return profile?.position?.toLowerCase().includes("chair") ? "BOM_CHAIRPERSON" : "BOM_MEMBER";
  if (cat === "pa") return profile?.position?.toLowerCase().includes("chair") ? "PA_CHAIRPERSON" : "PA_MEMBER";
  if (cat === "sponsor") return "";
  if (cat === "service_provider") return "";
  if (cat === "support_staff") {
    if (/cook|kitchen|chef/.test(dept)) return "NTS_COOK";
    if (/ict|information technology/.test(dept)) return "ICT_MANAGER";
    if (/deputy|d\/principal|d\.principal/.test(dept)) return "DEPUTY_HEAD_OF_INSTITUTION";
    if (/principal|hoi|head of institution/.test(dept)) return "HEAD_OF_INSTITUTION";
    return "NTS_CASUAL_STAFF";
  }
  return allowed[0] || "TEACHER";
}

function mountUserProfileRegistration(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, ROLES } = deps;
  if (!app || !auth) return;

  const roles = [
    ROLES?.SUPER_SYSTEM_DEVELOPER,
    ROLES?.SYSTEM_DEVELOPER,
    ROLES?.HEAD_OF_INSTITUTION,
    ROLES?.DEPUTY_HEAD_OF_INSTITUTION,
    ROLES?.ICT_MANAGER
  ].filter(Boolean);

  app.get(
    "/api/users/profile-registration/categories",
    auth,
    asyncHandler(async (_req, res) => {
      res.json({ categories: PROFILE_CATEGORIES, registration_category_roles: REGISTRATION_CATEGORY_ROLES });
    })
  );

  app.get(
    "/api/users/profile-registration/candidates",
    auth,
    enforceRole?.(roles),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.query?.institution_id || req.user?.institution_id || 0);
      const category = String(req.query?.category || "teaching_staff");
      if (!institutionId) return res.status(400).json({ error: "institution_id is required." });
      let rows = await listProfileCandidates({ institutionId, category });
      let demo = false;
      if (!rows.length) {
        rows = demoCandidatesForCategory(category);
        demo = rows.length > 0;
      }
      res.json({
        demo,
        candidates: rows.map((row) => ({
          ...row,
          suggested_username: resolveSuggestedUsername(row, category),
          suggested_role: resolveSuggestedRole(row, category)
        }))
      });
    })
  );

  app.post(
    "/api/users/profile-registration/check-duplicate",
    auth,
    enforceRole?.(roles),
    asyncHandler(async (req, res) => {
      const hits = await findDuplicateRegistration({
        tscNumber: req.body?.tsc_number,
        idNumber: req.body?.id_number,
        institutionId: req.body?.institution_id || req.user?.institution_id
      });
      res.json({ duplicate: hits.length > 0, matches: hits });
    })
  );
}

module.exports = {
  mountUserProfileRegistration,
  PROFILE_CATEGORIES,
  REGISTRATION_CATEGORY_ROLES,
  findDuplicateRegistration
};
