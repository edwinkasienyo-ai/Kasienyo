"use strict";

/**
 * Learning-area alias map — canonical keys must exist in batch mark keys.
 * Built from server-log mismatches (Religious Education / Mathematics / abbreviations).
 * Review before production ship.
 */
const LEARNING_AREA_ALIAS_MAP = {
  // Religious Education family
  "Religious Education": "Christian Religious Education Activities",
  "Religious Education Activities": "Christian Religious Education Activities",
  CRE: "Christian Religious Education Activities",
  RE: "Christian Religious Education Activities",
  "Christian Religious Education": "Christian Religious Education Activities",

  // Mathematics family
  Mathematics: "Mathematical Activities",
  MATHS: "Mathematical Activities",
  MATH: "Mathematical Activities",
  Math: "Mathematical Activities",
  MAT: "Mathematical Activities",

  // Integrated Science
  "Integrated Science": "Integrated Science Paper 1",
  INTS: "Integrated Science Paper 1",
  "SCI/TECH": "Science and Technology",

  // English
  "English Grammar": "English Grammar",
  GRM: "English Grammar",
  "English Composition": "English Composition",
  COMP: "English Composition",
  "English Literature": "English Literature",
  TOT: "English Literature",
  READ: "English Reading",
  "ENG/KSL": "English/KSL",

  // Kiswahili
  Kiswahili: "Kiswahili Lugha",
  LUG: "Kiswahili Lugha",
  "Kiswahili Lugha": "Kiswahili Lugha",
  "Kiswahili Insha": "Kiswahili Insha",
  INS: "Kiswahili Insha",
  "Kiswahili Kusoma": "Kiswahili Kusoma",
  KUS: "Kiswahili Kusoma",
  JUM: "Kiswahili Lugha",
  Jumla: "Kiswahili Lugha",
  "KIS/KSL": "Kiswahili/KSL",

  // Social / Agriculture / Arts / PT
  SST: "Social Studies",
  "Social Studies": "Social Studies",
  AGRIC: "Agriculture and Nutrition",
  CA: "Creative Arts and Sports",
  "Creative Arts and Sports": "Creative Arts and Sports",
  "C/A": "Creative Arts",
  PT: "Pre-Technical Studies",
  "Pre-Technical Studies": "Pre-Technical Studies",

  // Lower primary CBC
  "Integrated Learning Activities": "Integrated Learning Activities",
  ILA: "Integrated Learning Activities"
};

function buildLearningAreaLookup(markKeysPresent, extraAliases = {}) {
  const lookup = new Map();
  const aliasMap = { ...LEARNING_AREA_ALIAS_MAP, ...extraAliases };
  for (const key of markKeysPresent || []) {
    lookup.set(String(key).trim().toLowerCase(), key);
  }
  for (const [alias, canonical] of Object.entries(aliasMap)) {
    const canonKey = String(canonical).trim().toLowerCase();
    if (lookup.has(canonKey)) {
      lookup.set(String(alias).trim().toLowerCase(), lookup.get(canonKey));
    }
  }
  return lookup;
}

function resolveMarkKey(lookup, laName) {
  if (!lookup || !laName) return null;
  return lookup.get(String(laName).trim().toLowerCase()) || null;
}

module.exports = {
  LEARNING_AREA_ALIAS_MAP,
  buildLearningAreaLookup,
  resolveMarkKey
};
