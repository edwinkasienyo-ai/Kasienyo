"use strict";

const JOEL_OMINO_CODE = "042/CS/001";
const JOEL_STREAMS_FOUR = Object.freeze(["Blue", "Orange", "Violet", "Yellow"]);
const JOEL_STREAMS_THREE = Object.freeze(["Orange", "Violet", "Yellow"]);

const DEFAULT_PROFILE = Object.freeze({
  institution_id: null,
  institution_code: "",
  institution_name: "",
  composite_merit: false,
  stream_bands: null,
  letterhead_defaults: null
});

const CODE_PROFILES = Object.freeze({
  [JOEL_OMINO_CODE]: {
    composite_merit: true,
    stream_bands: {
      "1-6": [...JOEL_STREAMS_THREE],
      "7-9": [...JOEL_STREAMS_FOUR]
    },
    letterhead_defaults: {
      motto: "Aspire For Excellence",
      postal_address: "PO BOX 4286-40100 KISUMU",
      phone: "0748-747-167",
      primary_email: "joelominojuniorschool@gmail.com",
      email: "joelominopri06@yahoo.com"
    }
  }
});

const profileCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function gradeBandNum(grade) {
  const m = String(grade || "").match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function streamsForGradeFromProfile(profile, grade) {
  const bands = profile?.stream_bands;
  if (!bands) return [];
  const n = gradeBandNum(grade);
  if (n >= 7 && n <= 9 && bands["7-9"]) return [...bands["7-9"]];
  if (n >= 1 && n <= 6 && bands["1-6"]) return [...bands["1-6"]];
  return [];
}

function normalizeStreamsForGrade(profile, grade, streams = []) {
  const cleaned = [...new Set((streams || []).map((s) => String(s || "").trim()).filter(Boolean))];
  const defaults = streamsForGradeFromProfile(profile, grade);
  if (!defaults.length) return cleaned.sort((a, b) => a.localeCompare(b));
  const n = gradeBandNum(grade);
  const filtered = cleaned.filter((s) => !(n >= 1 && n <= 6 && s.toLowerCase() === "blue"));
  if (!filtered.length) return [...defaults];
  return [...new Set([...defaults, ...filtered])].sort((a, b) => a.localeCompare(b));
}

async function loadInstitutionExamProfile(query, institutionId) {
  const id = Number(institutionId || 0);
  if (!id) return { ...DEFAULT_PROFILE };
  const cached = profileCache.get(id);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.profile;

  const rows = await query(
    `SELECT id, institution_code, institution_name, letterhead_file_path, watermark_file_path
     FROM institutions WHERE id = ? LIMIT 1`,
    [id]
  ).catch(() => []);
  const row = rows[0] || {};
  const code = String(row.institution_code || "").trim();
  const name = String(row.institution_name || "").trim();
  const codeProfile = CODE_PROFILES[code] || null;
  const nameJoel = /joel\s*omino/i.test(name);

  const profile = {
    institution_id: id,
    institution_code: code,
    institution_name: name,
    composite_merit: Boolean(codeProfile?.composite_merit || nameJoel),
    stream_bands: codeProfile?.stream_bands || (nameJoel ? CODE_PROFILES[JOEL_OMINO_CODE].stream_bands : null),
    letterhead_defaults: codeProfile?.letterhead_defaults || null,
    letterhead_file_path: row.letterhead_file_path || "",
    watermark_file_path: row.watermark_file_path || ""
  };

  profileCache.set(id, { at: Date.now(), profile });
  return profile;
}

async function usesCompositeMerit(query, institutionId) {
  const profile = await loadInstitutionExamProfile(query, institutionId);
  return Boolean(profile.composite_merit);
}

async function isJoelStyleInstitution(query, institutionId) {
  return usesCompositeMerit(query, institutionId);
}

function invalidateInstitutionExamProfile(institutionId) {
  profileCache.delete(Number(institutionId || 0));
}

module.exports = {
  JOEL_OMINO_CODE,
  loadInstitutionExamProfile,
  usesCompositeMerit,
  isJoelStyleInstitution,
  streamsForGradeFromProfile,
  normalizeStreamsForGrade,
  invalidateInstitutionExamProfile
};
