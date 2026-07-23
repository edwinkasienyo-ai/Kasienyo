const { ROLES } = require("../config/constants");

function cleanValue(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function normalizePersonName(value) {
  return cleanValue(value).toLowerCase().replace(/\s+/g, " ");
}

function normalizeRole(value) {
  const base = cleanValue(value).toUpperCase().replace(/[\s/]+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  if (!base) return "";
  const roleAliases = {
    SUPER_SYSTEM_DEVELOPER: ROLES.SUPER_SYSTEM_DEVELOPER,
    SUPER_SYSTEMDEVELOPER: ROLES.SUPER_SYSTEM_DEVELOPER,
    SYSTEM_DEVELOPER: ROLES.SUPER_SYSTEM_DEVELOPER,
    SYTEM_DEVELOPER: ROLES.SUPER_SYSTEM_DEVELOPER,
    SYSTEMDEVELOPER: ROLES.SUPER_SYSTEM_DEVELOPER,
    HOI2: ROLES.HEAD_OF_INSTITUTION_2,
    HOI_2: ROLES.HEAD_OF_INSTITUTION_2,
    PRINCIPAL_HOI2: ROLES.HEAD_OF_INSTITUTION_2,
    PRINCIPAL_HOI_2: ROLES.HEAD_OF_INSTITUTION_2,
    PRINCIPAL: ROLES.HEAD_OF_INSTITUTION,
    HOI: ROLES.HEAD_OF_INSTITUTION
  };
  if (roleAliases[base]) return roleAliases[base];
  return Object.values(ROLES).includes(base) ? base : base;
}

const SUPER_SYSTEM_DEVELOPER_USERNAMES = Array.from(
  new Set(
    cleanValue(process.env.SUPER_SYSTEM_DEVELOPER_USERNAMES || "952252")
      .split(",")
      .map((item) => cleanValue(item))
      .filter(Boolean)
  )
);

const PRIMARY_SUPER_SYSTEM_DEVELOPER_USERNAMES = Array.from(
  new Set(
    cleanValue(
      process.env.PRIMARY_SUPER_SYSTEM_DEVELOPER_USERNAMES ||
        process.env.PRIMARY_SUPER_SYSTEM_DEVELOPER_USERNAME ||
        process.env.SYSTEM_DEVELOPER_USERNAME ||
        process.env.SUPER_SYSTEM_DEVELOPER_USERNAME ||
        "952252"
    )
      .split(",")
      .map((item) => cleanValue(item))
      .filter(Boolean)
  )
);

const PRIMARY_SUPER_SYSTEM_DEVELOPER_FULL_NAMES = [];

function isPrimarySuperSystemDeveloperUser(user = {}) {
  const username = cleanValue(user.username || "");
  if (!username || !PRIMARY_SUPER_SYSTEM_DEVELOPER_USERNAMES.includes(username)) {
    return false;
  }
  const roleKey = normalizeRole(user.role);
  return roleKey === ROLES.SUPER_SYSTEM_DEVELOPER || roleKey === ROLES.SYSTEM_DEVELOPER;
}

function isRegisteredSuperSystemDeveloperUser(user = {}) {
  const username = cleanValue(user.username || "");
  if (!username || username !== "952252") return false;
  const roleKey = normalizeRole(user.role);
  return roleKey === ROLES.SUPER_SYSTEM_DEVELOPER || roleKey === ROLES.SYSTEM_DEVELOPER;
}

function isSuperSystemDeveloperUsername(value) {
  return SUPER_SYSTEM_DEVELOPER_USERNAMES.includes(cleanValue(value));
}

function isSuperSystemDeveloperRole(role) {
  return normalizeRole(role) === ROLES.SUPER_SYSTEM_DEVELOPER;
}

function isAnySystemDeveloperRole(role) {
  const normalized = normalizeRole(role);
  return normalized === ROLES.SUPER_SYSTEM_DEVELOPER || normalized === ROLES.SYSTEM_DEVELOPER;
}

function resolveEffectiveAuthContext(user = {}) {
  const username = cleanValue(user.username || "");
  const roleFromSource = normalizeRole(user.role);
  const teachingRoles = new Set([
    ROLES.TEACHER,
    ROLES.SENIOR_TEACHER,
    ROLES.HEAD_OF_DEPARTMENT,
    ROLES.DIRECTOR_OF_STUDIES,
    ROLES.CLASS_TEACHER
  ]);
  if (teachingRoles.has(roleFromSource)) {
    return {
      role: roleFromSource,
      portal: "institution",
      portal_type: "institution",
      is_institution_portal: true,
      is_super_system_developer: false,
      is_primary_super_system_developer: false,
      institution_display_name: null
    };
  }
  const isPrimary = isPrimarySuperSystemDeveloperUser(user);
  const isKnownSuperUsername = Boolean(
    username
    && isSuperSystemDeveloperUsername(username)
    && (isSuperSystemDeveloperRole(roleFromSource) || isAnySystemDeveloperRole(roleFromSource))
  );
  const forceSuper =
    isRegisteredSuperSystemDeveloperUser(user)
    || (isPrimary && isSuperSystemDeveloperRole(roleFromSource))
    || isKnownSuperUsername;
  const role = forceSuper ? ROLES.SUPER_SYSTEM_DEVELOPER : roleFromSource;
  const isSuper = role === ROLES.SUPER_SYSTEM_DEVELOPER;
  return {
    role,
    portal: isSuper ? "enterprise" : "institution",
    portal_type: isSuper ? "enterprise" : "institution",
    is_institution_portal: !isSuper,
    is_super_system_developer: isSuper,
    is_primary_super_system_developer: isPrimary,
    institution_display_name: isSuper ? "Platform / All Institutions" : null
  };
}

function buildAuthTokenPayload(base = {}) {
  const effective = resolveEffectiveAuthContext(base);
  return {
    ...base,
    role: effective.role,
    portal: effective.portal,
    portal_type: effective.portal_type,
    is_institution_portal: effective.is_institution_portal,
    is_super_system_developer: effective.is_super_system_developer,
    is_primary_super_system_developer: effective.is_primary_super_system_developer
  };
}

function applyEffectiveAuthClaims(payload = {}) {
  const effective = resolveEffectiveAuthContext(payload);
  return {
    ...payload,
    role: effective.role,
    portal: effective.portal,
    portal_type: effective.portal_type,
    is_institution_portal: effective.is_institution_portal,
    is_super_system_developer: effective.is_super_system_developer,
    is_primary_super_system_developer: effective.is_primary_super_system_developer
  };
}

function accountQualifiesForSuperDeveloperLogin(account = {}) {
  const probe = {
    username: account?.payload?.username || account?.identity || "",
    full_name: account?.payload?.full_name || "",
    role: account?.role || account?.payload?.role || ""
  };
  return (
    isSuperSystemDeveloperRole(probe.role) ||
    isAnySystemDeveloperRole(probe.role) ||
    isPrimarySuperSystemDeveloperUser(probe) ||
    isSuperSystemDeveloperUsername(probe.username)
  );
}

module.exports = {
  resolveEffectiveAuthContext,
  buildAuthTokenPayload,
  applyEffectiveAuthClaims,
  accountQualifiesForSuperDeveloperLogin,
  isPrimarySuperSystemDeveloperUser,
  isRegisteredSuperSystemDeveloperUser,
  isSuperSystemDeveloperUsername,
  isSuperSystemDeveloperRole,
  isAnySystemDeveloperRole
};
