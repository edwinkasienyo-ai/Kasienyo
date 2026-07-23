"use strict";

const { normalizeName } = require("./joelOminoPdfParser");

/** Collapse spaces in first token: "LEON HENRY" → "LEONHENRY". */
function collapseFirstName(name) {
  const parts = normalizeName(name).split(" ").filter(Boolean);
  if (parts.length <= 2) return normalizeName(name);
  const last = parts[parts.length - 1];
  const first = parts.slice(0, -1).join("");
  return `${first} ${last}`;
}

/** Known register typos vs official merit-list spellings. */
const FIRST_NAME_ALIASES = {
  STANDLEY: "STANLEY",
  STANLEY: "STANDLEY",
  HARUM: "HARUN",
  HARUN: "HARUM",
  PHRAZIA: "FREZIA",
  FREZIA: "PHRAZIA",
  ICTOR: "ICTORY",
  ICTORY: "ICTORY",
  GLORIA: "GLORY",
  GLORY: "GLORIA",
  LEILA: "LEILA",
  POLICUP: "POLYCAP",
  POLYCAP: "POLICUP",
  STACY: "STACEY",
  STACEY: "STACY",
  BENITA: "ENITA",
  ENITA: "BENITA",
  BRAVIN: "BRAVIAN",
  BRAVIAN: "BRAVIN",
  VANDICAL: "VANDIKEL",
  VANDIKEL: "VANDICAL"
};

function firstNameToken(name) {
  return normalizeName(name).split(" ")[0] || "";
}

function lastNameToken(name) {
  const parts = normalizeName(name).split(" ").filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "";
}

function isValidNameFix(dbName, pdfName, stream) {
  const db = normalizeName(dbName);
  const pdf = normalizeName(pdfName);
  if (!db || !pdf || db === pdf) return false;

  const streamLetter = { Blue: "B", Violet: "V", Orange: "O", Yellow: "Y" }[String(stream || "").trim()];
  const dbFirst = db.split(" ")[0] || "";
  const pdfFirst = pdf.split(" ")[0] || "";

  if (streamLetter && pdf.startsWith(streamLetter) && pdf.slice(streamLetter.length) === db) {
    if (/^[RIVO][A-Z]{3,}$/.test(dbFirst)) return true;
    if (/^[LE][A-Z]{4,}$/.test(dbFirst)) return true;
    if (streamLetter === "V" && /^[A][A-Z]{3,}$/.test(dbFirst)) return true;
    return false;
  }

  if (streamLetter && db.startsWith(streamLetter) && db.slice(streamLetter.length) === pdf) {
    return false;
  }

  if (Math.abs(pdf.length - db.length) <= 2) {
    const dist = levenshtein(dbFirst, pdfFirst);
    if (dist <= 2 && pdf.length >= db.length) return true;
  }

  return false;
}

function eatenInitialVariants(stream, fullName) {
  const norm = normalizeName(fullName);
  const streamLetters = { Blue: "B", Violet: "V", Orange: "O", Yellow: "Y" };
  const letter = streamLetters[String(stream || "").trim()];
  const variants = new Set([norm]);
  if (letter && norm.startsWith(letter)) variants.add(norm.slice(1).trim());
  if (letter && !norm.startsWith(letter)) variants.add(`${letter}${norm}`.trim());
  return [...variants].filter(Boolean);
}

function nameKeys(stream, fullName) {
  const norm = normalizeName(fullName);
  const collapsed = collapseFirstName(fullName);
  const last = lastNameToken(fullName);
  const first = firstNameToken(fullName);
  const alias = FIRST_NAME_ALIASES[first];
  const keys = new Set([
    `${stream}|${norm}`,
    `${stream}|${collapsed}`
  ]);
  if (alias && last) {
    keys.add(`${stream}|${alias} ${last}`);
    keys.add(`${stream}|${alias}${last === first ? "" : ` ${last}`}`.trim());
  }
  return [...keys];
}

function levenshtein(a, b) {
  const s = String(a || "");
  const t = String(b || "");
  if (s === t) return 0;
  const m = s.length;
  const n = t.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => i);
  for (let j = 1; j <= n; j += 1) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= m; i += 1) {
      const tmp = dp[i];
      dp[i] = s[i - 1] === t[j - 1] ? prev : 1 + Math.min(prev, dp[i], dp[i - 1]);
      prev = tmp;
    }
  }
  return dp[m];
}

/**
 * Build lookup map from parsed merit-list learners (multiple keys per learner).
 * @param {Array<{ stream: string, full_name: string }>} parsedLearners
 */
function buildParsedLearnerLookup(parsedLearners) {
  const byExactKey = new Map();
  const byStreamLast = new Map();

  (parsedLearners || []).forEach((learner) => {
    const stream = String(learner.stream || "").trim();
    nameKeys(stream, learner.full_name).forEach((key) => {
      if (!byExactKey.has(key)) byExactKey.set(key, learner);
    });
    const last = lastNameToken(learner.full_name);
    const bucket = `${stream}|${last}`;
    if (!byStreamLast.has(bucket)) byStreamLast.set(bucket, []);
    byStreamLast.get(bucket).push(learner);
  });

  return { byExactKey, byStreamLast };
}

/**
 * Match a DB learner row to a parsed merit-list learner.
 * @param {{ stream: string, full_name: string }} dbLearner
 * @param {{ byExactKey: Map, byStreamLast: Map }} lookup
 */
function matchDbLearnerToParsed(dbLearner, lookup) {
  const stream = String(dbLearner.stream || "").trim();
  for (const key of nameKeys(stream, dbLearner.full_name)) {
    const hit = lookup.byExactKey.get(key);
    if (hit) return hit;
  }

  const last = lastNameToken(dbLearner.full_name);
  const first = firstNameToken(dbLearner.full_name);
  const collapsedFirst = first.replace(/\s+/g, "");
  const candidates = lookup.byStreamLast.get(`${stream}|${last}`) || [];

  if (candidates.length === 1) {
    const c = candidates[0];
    const cf = firstNameToken(c.full_name).replace(/\s+/g, "");
    const dist = Math.min(
      levenshtein(collapsedFirst, cf),
      levenshtein(first, firstNameToken(c.full_name)),
      FIRST_NAME_ALIASES[first] === firstNameToken(c.full_name) ? 0 : Infinity
    );
    if (dist <= 2 || collapseFirstName(dbLearner.full_name) === collapseFirstName(c.full_name)) {
      return c;
    }
    return null;
  }

  let best = null;
  let bestDist = Infinity;
  candidates.forEach((c) => {
    const cf = firstNameToken(c.full_name).replace(/\s+/g, "");
    const parsedCollapsed = collapseFirstName(c.full_name);
    const dbCollapsed = collapseFirstName(dbLearner.full_name);
    if (parsedCollapsed === dbCollapsed) {
      bestDist = 0;
      best = c;
      return;
    }
    const dist = Math.min(
      levenshtein(collapsedFirst, cf),
      levenshtein(first, firstNameToken(c.full_name)),
      FIRST_NAME_ALIASES[first] === firstNameToken(c.full_name) ? 0 : Infinity
    );
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  });

  if (best && bestDist <= 2) return best;

  if (last && candidates.length > 1) {
    const firstHits = candidates.filter((c) => firstNameToken(c.full_name) === first);
    if (firstHits.length === 1) return firstHits[0];
  }

  return null;
}

function collapsedFirstOnly(name) {
  const parts = normalizeName(name).split(" ").filter(Boolean);
  if (parts.length <= 1) return parts[0] || "";
  return parts.slice(0, -1).join("");
}

/**
 * Match a parsed merit-list learner to a DB register row (reverse of matchDbLearnerToParsed).
 * Handles truncated register names (e.g. LEON HENRY → LEONHENRY OMONDI).
 */
function matchParsedLearnerToDb(parsedLearner, dbLearners) {
  const stream = String(parsedLearner.stream || "").trim();
  const parsedNorm = normalizeName(parsedLearner.full_name);
  const parsedCollapsed = collapseFirstName(parsedLearner.full_name);
  const parsedFirstCollapsed = collapsedFirstOnly(parsedLearner.full_name);

  for (const db of dbLearners || []) {
    if (String(db.stream || "").trim() !== stream) continue;
    const dbNorm = normalizeName(db.full_name);
    if (dbNorm === parsedNorm) return db;
    if (collapseFirstName(db.full_name) === parsedCollapsed) return db;
    for (const key of nameKeys(stream, db.full_name)) {
      if (key === `${stream}|${parsedNorm}` || key === `${stream}|${parsedCollapsed}`) return db;
    }
  }

  const parsedLast = lastNameToken(parsedLearner.full_name);
  const streamMatches = (dbLearners || []).filter((d) => String(d.stream || "").trim() === stream);

  for (const db of streamMatches) {
    const dbParts = normalizeName(db.full_name).split(" ").filter(Boolean);
    const dbFirstCollapsed = collapsedFirstOnly(db.full_name);
    if (dbParts.length === 2 && parsedFirstCollapsed && dbFirstCollapsed === parsedFirstCollapsed) {
      return db;
    }
  }

  const lookup = buildParsedLearnerLookup([parsedLearner]);
  let best = null;
  let bestDist = Infinity;
  for (const db of streamMatches) {
    const hit = matchDbLearnerToParsed(db, lookup);
    if (hit && normalizeName(hit.full_name) === parsedNorm) {
      const dist = levenshtein(normalizeName(db.full_name), parsedNorm);
      if (dist < bestDist) {
        bestDist = dist;
        best = db;
      }
    }
  }
  if (best && bestDist <= 2) return best;

  return null;
}

module.exports = {
  buildParsedLearnerLookup,
  matchDbLearnerToParsed,
  matchParsedLearnerToDb,
  nameKeys,
  eatenInitialVariants,
  isValidNameFix,
  collapseFirstName,
  collapsedFirstOnly,
  firstNameToken,
  lastNameToken
};
