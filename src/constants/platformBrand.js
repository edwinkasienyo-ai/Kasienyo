"use strict";

/** Legal / platform operator name shown across IMIS. */
const PLATFORM_COMPANY_NAME = "Barrister Digital Solutions Limited";

/** Legacy names kept for filtering old DB rows until migrated. */
const LEGACY_PLATFORM_COMPANY_NAMES = Object.freeze([
  "MWENDEGU ENTERPRISE LIMITED",
  "Mwendegu Enterprise Limited",
  "Mwendegu Enterprise"
]);

function isPlatformOperatorInstitutionName(name) {
  const n = String(name || "").trim().toLowerCase();
  if (!n) return false;
  if (n.includes("barrister digital")) return true;
  if (n.includes("the imis enterprise") || n.includes("imis enterprise limited")) return true;
  if (n.includes("mwendegu")) return true;
  if (n.includes("system developer") && n.includes("console")) return true;
  return false;
}

module.exports = {
  PLATFORM_COMPANY_NAME,
  LEGACY_PLATFORM_COMPANY_NAMES,
  isPlatformOperatorInstitutionName
};
