/**
 * Canonical portal role catalog — keep aligned with public/main.js PORTAL_ROLE_OPTIONS.
 */
const PORTAL_ROLE_CATALOG = {
  teachingStaff: [
    { value: "HEAD_OF_INSTITUTION", label: "Principal / HOI", category: "teaching-staff" },
    { value: "HEAD_OF_INSTITUTION_2", label: "Principal / HOI 2", category: "teaching-staff" },
    { value: "DEPUTY_HEAD_OF_INSTITUTION", label: "Deputy Principal / HOI", category: "teaching-staff" },
    { value: "ICT_MANAGER", label: "ICT Manager", category: "teaching-staff" },
    { value: "ICT_OFFICER", label: "ICT Officer", category: "teaching-staff" },
    { value: "ICT_TEACHER", label: "ICT Teacher", category: "teaching-staff" },
    { value: "DIRECTOR_OF_STUDIES", label: "Director of Studies", category: "teaching-staff" },
    { value: "EXAMINATION_OFFICER", label: "Examination Officer", category: "teaching-staff" },
    { value: "HEAD_OF_DEPARTMENT", label: "Head of Department", category: "teaching-staff" },
    { value: "TEACHER", label: "Teacher", category: "teaching-staff" },
    { value: "SENIOR_TEACHER", label: "Senior Teacher", category: "teaching-staff" },
    { value: "STRETCH_TEACHER", label: "Stretch Teacher", category: "teaching-staff" },
    { value: "CLASS_TEACHER", label: "Class Teacher", category: "teaching-staff" },
    { value: "SUBJECT_TEACHER", label: "Subject Teacher", category: "teaching-staff" },
    { value: "SNE_TEACHER", label: "SNE Teacher", category: "teaching-staff" },
    { value: "GUIDANCE_TEACHER", label: "Guidance Teacher", category: "teaching-staff" },
    { value: "ADMIN", label: "Administrator", category: "teaching-staff" }
  ],
  supportStaff: [
    { value: "NTS_MATRON", label: "Matron", category: "support-staff" },
    { value: "NTS_BOARDING_MASTER", label: "Boarding Master", category: "support-staff" },
    { value: "NTS_WARDEN", label: "Warden", category: "support-staff" },
    { value: "NTS_RECEPTIONIST", label: "Receptionist", category: "support-staff" },
    { value: "NTS_BURSAR", label: "Bursar", category: "support-staff" },
    { value: "NTS_ACCOUNTANT", label: "Accountant", category: "support-staff" },
    { value: "NTS_ACCOUNTS_CLERK", label: "Accounts Clerk", category: "support-staff" },
    { value: "NTS_CASHIER", label: "Cashier", category: "support-staff" },
    { value: "NTS_REGISTRAR", label: "Registrar", category: "support-staff" },
    { value: "NTS_ADMISSIONS_OFFICER", label: "Admissions Officer", category: "support-staff" },
    { value: "NTS_INSTITUTION_SECRETARY", label: "Institution Secretary", category: "support-staff" },
    { value: "NTS_LIBRARIAN", label: "Librarian", category: "support-staff" },
    { value: "NTS_LAB_TECH", label: "Laboratory Technician", category: "support-staff" },
    { value: "NTS_STOREKEEPER", label: "Storekeeper", category: "support-staff" },
    { value: "NTS_SCHOOL_NURSE", label: "School Nurse", category: "support-staff" },
    { value: "NTS_SECURITY_OFFICER", label: "Security Officer", category: "support-staff" },
    { value: "NTS_WATCHMAN", label: "Watchman", category: "support-staff" },
    { value: "NTS_COOK", label: "Cook", category: "support-staff" },
    { value: "NTS_KITCHEN_ASSISTANT", label: "Kitchen Assistant", category: "support-staff" },
    { value: "NTS_DISHWASHER", label: "Dishwasher", category: "support-staff" },
    { value: "NTS_GROUNDSMAN", label: "Groundsman", category: "support-staff" },
    { value: "NTS_GROUNDSWOMAN", label: "Groundswoman", category: "support-staff" },
    { value: "NTS_GARDENER", label: "Gardener", category: "support-staff" },
    { value: "NTS_CLEANER", label: "Cleaner", category: "support-staff" },
    { value: "NTS_JANITOR", label: "Janitor", category: "support-staff" },
    { value: "NTS_DRIVER", label: "Driver", category: "support-staff" },
    { value: "NTS_PORTER", label: "Porter", category: "support-staff" },
    { value: "NTS_CARETAKER", label: "Caretaker", category: "support-staff" },
    { value: "NTS_LAUNDRY_STAFF", label: "Laundry Staff", category: "support-staff" },
    { value: "NTS_PLUMBER", label: "Plumber", category: "support-staff" },
    { value: "NTS_ELECTRICIAN", label: "Electrician", category: "support-staff" },
    { value: "NTS_CARPENTER", label: "Carpenter", category: "support-staff" },
    { value: "NTS_PAINTER", label: "Painter", category: "support-staff" },
    { value: "NTS_CASUAL_STAFF", label: "Casual Staff", category: "support-staff" },
    { value: "NON_TEACHING_STAFF", label: "Support Staff", category: "support-staff" }
  ],
  bomPa: [
    { value: "BOM_CHAIRPERSON", label: "Chairperson", category: "bom-pa" },
    { value: "BOM_VICE_CHAIRPERSON", label: "Vice Chairperson", category: "bom-pa" },
    { value: "BOM_MEMBER", label: "Member", category: "bom-pa" },
    { value: "BOM_OTHER", label: "Other", category: "bom-pa" },
    { value: "BOM_COOPTED", label: "Co-opted Member", category: "bom-pa" },
    { value: "PA_CHAIRPERSON", label: "PA Chairperson", category: "bom-pa" },
    { value: "PA_VICE_CHAIRPERSON", label: "PA Vice Chairperson", category: "bom-pa" },
    { value: "PA_MEMBER", label: "PA Member", category: "bom-pa" },
    { value: "PA_OTHER", label: "PA Other", category: "bom-pa" },
    { value: "PA_COOPTED", label: "PA Co-opted Member", category: "bom-pa" }
  ],
  tpPtcVl: [
    { value: "TP_STUDENT", label: "Student on Teaching Practice/Practicum", category: "tp-ptc-vl-at" },
    { value: "TP_VOLUNTEER", label: "Volunteers", category: "tp-ptc-vl-at" },
    { value: "TP_ATTACHEE", label: "Attachees", category: "tp-ptc-vl-at" },
    { value: "TP_OTHER", label: "Others", category: "tp-ptc-vl-at" }
  ],
  community: [
    { value: "PARENT", label: "Parent / Guardian", category: "parent" },
    { value: "LEARNER", label: "Learner", category: "learner" },
    { value: "SERVICE_PROVIDER", label: "Service Provider", category: "service-provider" }
  ],
  platform: [
    { value: "SUPER_SYSTEM_DEVELOPER", label: "Super System Developer", category: "developer" },
    { value: "TSC", label: "Teacher Service Commission", category: "tsc" },
    { value: "MOD", label: "Ministry of Education", category: "moe" }
  ]
};

const ALL_PORTAL_ROLE_ENTRIES = Object.values(PORTAL_ROLE_CATALOG).flat();

const INSTITUTION_USER_REGISTRATION_EXCLUDED = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "SYSTEM_DEVELOPER",
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "ICT_MANAGER",
  "ADMIN",
  "MOD",
  "TSC"
]);

const PORTAL_TAB_GROUP_LABELS = {
  "teaching-staff": "Teaching Staff Portal",
  "support-staff": "Support Staff Portal",
  "bom-pa": "BoM & PA Portal",
  "parent": "Parent / Guardian Portal",
  "learner": "Learner Portal",
  "service-provider": "Service Provider Portal",
  "tp-ptc-vl-at": "Staff on TP/PT/VL/AT"
};

const PLATFORM_PORTAL_CATEGORIES = new Set(["developer", "moe", "tsc"]);

const INSTITUTION_MODULE_RIGHTS_EXCLUDED = new Set(["TSC", "MOD", "SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"]);

function getAllPortalRoleValues() {
  return ALL_PORTAL_ROLE_ENTRIES.map((row) => row.value);
}

function getPortalRoleLabelsMap() {
  const map = {};
  ALL_PORTAL_ROLE_ENTRIES.forEach((row) => {
    map[row.value] = row.label;
  });
  map.SYSTEM_DEVELOPER = map.SUPER_SYSTEM_DEVELOPER;
  map.SYSTEM_ADMINISTRATOR = map.ICT_MANAGER;
  return map;
}

function getPortalRoleLabel(roleValue = "") {
  const key = String(roleValue || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  return getPortalRoleLabelsMap()[key] || String(roleValue || "User").replace(/_/g, " ");
}

function getInstitutionUserRegistrationRoleValues() {
  return getInstitutionUserRegistrationRoleOptions().map((row) => row.value);
}

function getInstitutionUserRegistrationRoleOptions() {
  const seen = new Set();
  const rows = [];
  ALL_PORTAL_ROLE_ENTRIES.forEach((entry) => {
    if (INSTITUTION_USER_REGISTRATION_EXCLUDED.has(entry.value)) return;
    if (PLATFORM_PORTAL_CATEGORIES.has(entry.category)) return;
    if (seen.has(entry.value)) return;
    seen.add(entry.value);
    rows.push({
      value: entry.value,
      label: entry.label,
      group: PORTAL_TAB_GROUP_LABELS[entry.category] || entry.category
    });
  });
  return rows;
}

const INSTITUTION_ADMIN_REGISTRATION_ROLES = [
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "ICT_MANAGER"
];

function getInstitutionAdminRegistrationRoleValues() {
  return INSTITUTION_ADMIN_REGISTRATION_ROLES.slice();
}

function getModuleRightsRoleCategories(accessFocus = "") {
  const focus = String(accessFocus || "").toLowerCase();
  const rows = [{ value: "", label: "All categories" }];
  ALL_PORTAL_ROLE_ENTRIES.forEach((entry) => {
    if (focus === "institution" && INSTITUTION_MODULE_RIGHTS_EXCLUDED.has(entry.value)) return;
    rows.push({ value: entry.value, label: entry.label, group: entry.category });
  });
  return rows;
}

module.exports = {
  PORTAL_ROLE_CATALOG,
  ALL_PORTAL_ROLE_ENTRIES,
  getAllPortalRoleValues,
  getPortalRoleLabelsMap,
  getPortalRoleLabel,
  getInstitutionUserRegistrationRoleValues,
  getInstitutionUserRegistrationRoleOptions,
  PORTAL_TAB_GROUP_LABELS,
  getInstitutionAdminRegistrationRoleValues,
  INSTITUTION_ADMIN_REGISTRATION_ROLES,
  getModuleRightsRoleCategories,
  INSTITUTION_USER_REGISTRATION_EXCLUDED,
  INSTITUTION_MODULE_RIGHTS_EXCLUDED
};
