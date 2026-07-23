"use strict";

const { ROLES } = require("../config/constants");
const { isAnyPrincipalHoiRole } = require("../services/hoiPeerIsolationService");

function normalizeExamRole(role) {
  let base = String(role || "")
    .trim()
    .toUpperCase()
    .replace(/[\s/]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  const aliases = {
    HOI2: ROLES.HEAD_OF_INSTITUTION_2,
    HOI_2: ROLES.HEAD_OF_INSTITUTION_2,
    PRINCIPAL_HOI2: ROLES.HEAD_OF_INSTITUTION_2,
    PRINCIPAL_HOI_2: ROLES.HEAD_OF_INSTITUTION_2,
    HEAD_OF_INSTITUTION_2: ROLES.HEAD_OF_INSTITUTION_2,
    HOI: ROLES.HEAD_OF_INSTITUTION,
    PRINCIPAL: ROLES.HEAD_OF_INSTITUTION,
    HEAD_OF_SCHOOL: ROLES.HEAD_OF_INSTITUTION,
    HEAD_TEACHER: ROLES.HEAD_OF_INSTITUTION,
    EXAM_OFFICER: ROLES.EXAMINATION_OFFICER,
    EXAMINATION_OFFICER: ROLES.EXAMINATION_OFFICER,
    DIRECTOR_OF_STUDY: ROLES.DIRECTOR_OF_STUDIES,
    DIRECTOR_OF_STUDIES: ROLES.DIRECTOR_OF_STUDIES,
    DOS: ROLES.DIRECTOR_OF_STUDIES,
    DOS_EXAM_OFFICER: ROLES.DIRECTOR_OF_STUDIES,
    ADMINISTRATOR: ROLES.ADMIN,
    SCHOOL_ADMIN: ROLES.ADMIN,
    SUPER_SYSTEMDEVELOPER: ROLES.SUPER_SYSTEM_DEVELOPER,
    SYSTEMDEVELOPER: ROLES.SUPER_SYSTEM_DEVELOPER,
    TP_STUDENT: "TP_STUDENT",
    TP_VOLUNTEER: "TP_VOLUNTEER",
    TP_ATTACHEE: "TP_ATTACHEE",
    TP_OTHER: "TP_OTHER",
    TP_VL: "TP_VOLUNTEER"
  };
  if (aliases[base]) return aliases[base];
  if (base.includes("DIRECTOR") && base.includes("STUD")) return ROLES.DIRECTOR_OF_STUDIES;
  if (Object.values(ROLES).includes(base)) return base;
  return base;
}

const INSTITUTION_LEADERSHIP = new Set([
  ROLES.HEAD_OF_INSTITUTION,
  ROLES.HEAD_OF_INSTITUTION_2,
  ROLES.ADMIN
]);

const LEVELS = {
  view: new Set([
    "TEACHER",
    "CLASS_TEACHER",
    "SENIOR_TEACHER",
    "HEAD_OF_DEPARTMENT",
    "HOD",
    "DEPUTY_PRINCIPAL",
    "DEPUTY_HEAD_OF_INSTITUTION",
    "PRINCIPAL",
    "DIRECTOR_OF_STUDIES",
    "EXAMINATION_OFFICER",
    "NON_TEACHING_STAFF",
    "TP_STUDENT",
    "TP_VOLUNTEER",
    "TP_ATTACHEE",
    "TP_OTHER",
    "TP_VL",
    ROLES.HEAD_OF_INSTITUTION,
    ROLES.HEAD_OF_INSTITUTION_2,
    ROLES.ADMIN,
    ROLES.SUPER_SYSTEM_DEVELOPER,
    ROLES.ICT_MANAGER
  ]),
  moderate: new Set([
    "HEAD_OF_DEPARTMENT",
    "HOD",
    "DEPUTY_PRINCIPAL",
    "DEPUTY_HEAD_OF_INSTITUTION",
    "PRINCIPAL",
    "DIRECTOR_OF_STUDIES",
    "EXAMINATION_OFFICER",
    ROLES.HEAD_OF_INSTITUTION,
    ROLES.HEAD_OF_INSTITUTION_2,
    ROLES.ADMIN,
    ROLES.SUPER_SYSTEM_DEVELOPER,
    ROLES.ICT_MANAGER
  ]),
  approve: new Set([
    "DEPUTY_PRINCIPAL",
    "DEPUTY_HEAD_OF_INSTITUTION",
    "PRINCIPAL",
    "DIRECTOR_OF_STUDIES",
    "EXAMINATION_OFFICER",
    ROLES.HEAD_OF_INSTITUTION,
    ROLES.HEAD_OF_INSTITUTION_2,
    ROLES.ADMIN,
    ROLES.SUPER_SYSTEM_DEVELOPER,
    ROLES.ICT_MANAGER
  ]),
  final: new Set([
    "PRINCIPAL",
    "DIRECTOR_OF_STUDIES",
    "EXAMINATION_OFFICER",
    ROLES.HEAD_OF_INSTITUTION,
    ROLES.HEAD_OF_INSTITUTION_2,
    ROLES.ADMIN,
    ROLES.SUPER_SYSTEM_DEVELOPER,
    ROLES.ICT_MANAGER
  ])
};

const LEVEL_ALIASES = { save: "moderate" };

function roleAtLeast(role, minLevel) {
  const normalized = normalizeExamRole(role);
  const level = LEVEL_ALIASES[minLevel] || minLevel;
  if (LEVELS[level]?.has(normalized)) return true;
  if (level === "view" && /^TP_/i.test(normalized)) return true;
  if (isAnyPrincipalHoiRole(normalized) && ["view", "moderate", "approve", "final"].includes(level)) {
    return true;
  }
  if (INSTITUTION_LEADERSHIP.has(normalized) && ["view", "moderate", "approve", "final"].includes(level)) {
    return true;
  }
  return false;
}

function requireExamRole(req, res, minLevel, rev = "exam") {
  if (!roleAtLeast(req.user?.role, minLevel)) {
    res.status(403).json({ error: "Insufficient role for this operation.", rev });
    return false;
  }
  return true;
}

module.exports = {
  normalizeExamRole,
  roleAtLeast,
  requireExamRole
};
