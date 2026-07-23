const {
  PLATFORM_COMPANY_NAME,
  isPlatformOperatorInstitutionName
} = require("../constants/platformBrand");

const PRIVATE_INSTITUTION_TYPE_VALUES = new Set(["system", "developer", "internal", "platform"]);

const DEFAULT_PRIVATE_NAME_FRAGMENTS = [
  "the imis enterprise",
  "imis enterprise limited",
  "mwendegu",
  "mwendegu enterprise",
  "super system developer",
  "system developer console",
  "enterprise limited"
];

function normalizeInstitutionText(value) {
  return String(value || "").trim().toUpperCase();
}

function getSystemDeveloperInstitutionCode() {
  return String(process.env.SYSTEM_DEVELOPER_INSTITUTION_CODE || "0001").trim();
}

function getSystemDeveloperInstitutionName() {
  return String(process.env.SYSTEM_DEVELOPER_INSTITUTION_NAME || PLATFORM_COMPANY_NAME).trim();
}

function getExcludedInstitutionCodes() {
  const codes = new Set(
    [getSystemDeveloperInstitutionCode(), ...(String(process.env.PUBLIC_PORTAL_EXCLUDED_INSTITUTION_CODES || "").split(","))]
      .map((item) => normalizeInstitutionText(item))
      .filter(Boolean)
  );
  return Array.from(codes);
}

function getExcludedNameFragments() {
  const fragments = new Set(
    [
      ...DEFAULT_PRIVATE_NAME_FRAGMENTS,
      ...(String(process.env.PUBLIC_PORTAL_EXCLUDED_NAME_FRAGMENTS || "").split(","))
    ]
      .map((item) => normalizeInstitutionText(item))
      .filter(Boolean)
  );
  return Array.from(fragments);
}

function isPrivatePortalInstitution(row = {}) {
  const code = normalizeInstitutionText(row.institution_code);
  const name = normalizeInstitutionText(row.institution_name);
  const type = String(row.institution_type || "").trim().toLowerCase();

  if (code && getExcludedInstitutionCodes().includes(code)) {
    return true;
  }

  if (isPlatformOperatorInstitutionName(row.institution_name)) {
    return true;
  }

  if (code && /(?:^|\/)0*001$/.test(code) && (
    name.includes("MWENDEGU")
    || name.includes("THE IMIS ENTERPRISE")
    || name.includes("IMIS ENTERPRISE")
  )) {
    return true;
  }

  if ((name.includes("MWENDEGU") || name.includes("THE IMIS ENTERPRISE") || name.includes("IMIS ENTERPRISE"))
    && (code.endsWith("0001") || code.endsWith("/0001") || code === "0001")) {
    return true;
  }

  const systemName = normalizeInstitutionText(getSystemDeveloperInstitutionName());
  if (systemName && name === systemName) {
    return true;
  }

  for (const fragment of getExcludedNameFragments()) {
    if (fragment && name.includes(fragment)) {
      return true;
    }
  }

  if (type && PRIVATE_INSTITUTION_TYPE_VALUES.has(type)) {
    return true;
  }

  return false;
}

function filterPublicPortalInstitutions(rows = []) {
  return rows.filter((row) => !isPrivatePortalInstitution(row));
}

module.exports = {
  PLATFORM_COMPANY_NAME,
  getSystemDeveloperInstitutionCode,
  getSystemDeveloperInstitutionName,
  getExcludedInstitutionCodes,
  getExcludedNameFragments,
  isPrivatePortalInstitution,
  filterPublicPortalInstitutions
};
