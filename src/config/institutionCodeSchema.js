"use strict";

const { COUNTIES } = require("./registrationData");

/** Kenya education regions for MoE/TSC oversight codes. */
const KENYA_REGIONS = [
  { code: "01", name: "Nairobi Area" },
  { code: "02", name: "Rift Valley Region" },
  { code: "03", name: "Nyanza Region" },
  { code: "04", name: "Western Region" },
  { code: "05", name: "Eastern Region" },
  { code: "06", name: "Central" },
  { code: "07", name: "North Eastern Region" },
  { code: "08", name: "Coast Region" }
];

const REGION_BY_CODE = Object.fromEntries(KENYA_REGIONS.map((r) => [r.code, r]));
const REGION_BY_NAME = Object.fromEntries(
  KENYA_REGIONS.map((r) => [String(r.name || "").trim().toUpperCase(), r])
);

/** County code (001-047) -> region code (01-08). */
const COUNTY_REGION_MAP = {
  "001": "08", "002": "08", "003": "08", "004": "08", "005": "08", "006": "08",
  "007": "07", "008": "07", "009": "07",
  "010": "05", "011": "05", "012": "05", "013": "05", "014": "05", "015": "05", "016": "05", "017": "05",
  "018": "06", "019": "06", "020": "06", "021": "06", "022": "06",
  "023": "02", "024": "02", "025": "02", "026": "02", "027": "02", "028": "02", "029": "02", "030": "02",
  "031": "02", "032": "02", "033": "02", "034": "02", "035": "02", "036": "02",
  "037": "04", "038": "04", "039": "04", "040": "04",
  "041": "03", "042": "03", "043": "03", "044": "03", "045": "03", "046": "03",
  "047": "01"
};

/** Fixed platform institution codes. */
const PLATFORM_INSTITUTION_CODES = {
  SSD: "254/SSD/001",
  SD: "254/SD/001",
  MOE_NATIONAL: "254/MOE/001",
  TSC_NATIONAL: "254/TSC/001"
};

function cleanValue(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function padThree(value) {
  return String(Number(value) || 0).padStart(3, "0");
}

/**
 * Sub-county abbreviation from name.
 * Kisumu East -> KE, Kisumu Central -> KC, Mbita -> MB, MBITA -> MB
 */
function buildSubCountyAbbrev(subCountyName = "") {
  const raw = cleanValue(subCountyName).replace(/[^a-zA-Z\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  const words = raw.split(" ").filter(Boolean);
  if (words.length >= 2) {
    return `${words[0].charAt(0)}${words[1].charAt(0)}`.toUpperCase();
  }
  const word = words[0].toUpperCase();
  return word.slice(0, 2);
}

function resolveCountyRecord(countyNameOrCode = "") {
  const token = cleanValue(countyNameOrCode);
  if (!token) return null;
  if (/^\d{3}$/.test(token)) {
    return COUNTIES.find((c) => c.code === token) || null;
  }
  const upper = token.toUpperCase();
  return COUNTIES.find((c) => String(c.name || "").trim().toUpperCase() === upper) || null;
}

function getCountiesForRegion(regionCode = "") {
  const code = padThree(regionCode).slice(-2);
  return COUNTIES.filter((county) => COUNTY_REGION_MAP[county.code] === code);
}

function resolveRegionForCounty(countyCode = "") {
  const county = resolveCountyRecord(countyCode);
  if (!county) return null;
  const regionCode = COUNTY_REGION_MAP[county.code];
  return regionCode ? REGION_BY_CODE[regionCode] || null : null;
}

function resolveRegion(regionCodeOrName = "") {
  const token = cleanValue(regionCodeOrName);
  if (!token) return null;
  if (/^\d{2}$/.test(token)) return REGION_BY_CODE[token] || null;
  return REGION_BY_NAME[token.toUpperCase()] || null;
}

/**
 * School institution code: {county}/{subCounty}/{level}/{serial}
 * e.g. 042/KC/CS/001
 */
function buildSchoolInstitutionCodePrefix({ countyCode, subCountyAbbrev, categoryCode }) {
  const county = padThree(countyCode);
  const sub = cleanValue(subCountyAbbrev).toUpperCase().slice(0, 2);
  const level = cleanValue(categoryCode).toUpperCase();
  if (!county || !sub || !level) return "";
  return `${county}/${sub}/${level}/`;
}

/**
 * MoE/TSC oversight institution code by jurisdiction.
 */
function buildOversightInstitutionCode({
  role = "MOD",
  jurisdictionLevel = "national",
  regionCode = "",
  countyCode = "",
  subCountyName = ""
} = {}) {
  const roleKey = cleanValue(role).toUpperCase();
  const level = cleanValue(jurisdictionLevel).toLowerCase();
  if (level === "national") {
    return roleKey === "TSC" ? PLATFORM_INSTITUTION_CODES.TSC_NATIONAL : PLATFORM_INSTITUTION_CODES.MOE_NATIONAL;
  }
  const region = resolveRegion(regionCode);
  const regionPart = region?.code || padThree(regionCode).slice(-2);
  if (level === "region") {
    return `254/${regionPart}/001`;
  }
  const county = resolveCountyRecord(countyCode);
  const countyPart = county?.code || padThree(countyCode);
  if (level === "county") {
    return `254/${regionPart}/${countyPart}/001`;
  }
  if (level === "sub_county" || level === "subcounty") {
    const sub = buildSubCountyAbbrev(subCountyName);
    return `254/${regionPart}/${countyPart}/${sub}`;
  }
  return "";
}

function buildOversightScopePayload({
  jurisdictionLevel = "national",
  regionCode = "",
  countyName = "",
  countyCode = "",
  subCountyName = "",
  institutionCode = ""
} = {}) {
  const level = cleanValue(jurisdictionLevel).toLowerCase();
  const county = resolveCountyRecord(countyName || countyCode);
  const region = resolveRegion(regionCode) || resolveRegionForCounty(county?.code || countyCode);
  const code = cleanValue(institutionCode).toUpperCase() || buildOversightInstitutionCode({
    role: "MOD",
    jurisdictionLevel: level,
    regionCode: region?.code || regionCode,
    countyCode: county?.code || countyCode,
    subCountyName
  });
  return {
    level,
    jurisdiction_level: level,
    institution_code: code,
    code_prefix: code.replace(/\/[^/]+$/, ""),
    region_code: region?.code || cleanValue(regionCode),
    region_name: region?.name || "",
    county: county?.name || cleanValue(countyName),
    county_code: county?.code || padThree(countyCode),
    sub_county: cleanValue(subCountyName),
    sub_county_code: buildSubCountyAbbrev(subCountyName)
  };
}

module.exports = {
  KENYA_REGIONS,
  PLATFORM_INSTITUTION_CODES,
  buildSubCountyAbbrev,
  buildSchoolInstitutionCodePrefix,
  buildOversightInstitutionCode,
  buildOversightScopePayload,
  getCountiesForRegion,
  resolveCountyRecord,
  resolveRegion,
  resolveRegionForCounty,
  padThree
};
