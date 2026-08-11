"use strict";

/**
 * Institution-coded batch numbers — e.g. 042-CS-001-26-27-02-A-ET-SEL
 *   042-CS-001 = institution prefix (code / level / sequence 001)
 *   26-27      = academic year (short)
 *   02         = term (01 | 02 | 03)
 *   A          = district serial (first batch A, second B, …)
 *   ET-SEL     = exam session + grade scope
 *
 * Uniqueness: institution + academic year + term + assessment session (+ grade scope)
 */

function normalizeInstitutionCode(code) {
  return String(code || "").trim().replace(/\/+$/, "");
}

/** 042/CS/001 → 042-CS-001 */
function formatInstitutionPrefix(code) {
  const raw = normalizeInstitutionCode(code);
  if (!raw) return "INST-001";
  if (raw.includes("/")) {
    return raw
      .split("/")
      .map((p) => String(p || "").trim())
      .filter(Boolean)
      .join("-");
  }
  return raw.replace(/\s+/g, "-");
}

function batchLetterFromIndex(index) {
  let n = Math.max(0, Number(index) || 0);
  let out = "";
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

function letterToIndex(letter) {
  const L = String(letter || "").trim().toUpperCase();
  if (!L) return -1;
  let idx = 0;
  for (let i = 0; i < L.length; i++) {
    idx = idx * 26 + (L.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function splitCompactParts(compact) {
  const parts = String(compact || "").trim().split("-").filter(Boolean);
  if (parts.length >= 4 && /^\d{2}$/.test(parts[0]) && /^\d{2}$/.test(parts[1]) && /^0[1-3]$/.test(parts[2])) {
    return {
      year: `${parts[0]}-${parts[1]}`,
      term: parts[2],
      tail: parts.slice(3).join("-")
    };
  }
  return null;
}

function parseInstitutionCodedBatchNumber(batchNumber) {
  const bn = String(batchNumber || "").trim();
  const newMatch = bn.match(/^(.+?)-(\d{2}-\d{2})-(0[1-3])-([A-Z]{1,3})-(.+)$/);
  if (newMatch) {
    return {
      institutionPrefix: newMatch[1],
      letter: newMatch[4],
      term: newMatch[3],
      compact: `${newMatch[2]}-${newMatch[3]}-${newMatch[5]}`
    };
  }
  const letterMatch = bn.match(/^(.+?)-([A-Z]{1,3})-(\d{2}-\d{2}-0[1-3]-.+)$/);
  if (letterMatch) {
    const compact = letterMatch[3];
    return {
      institutionPrefix: letterMatch[1],
      letter: letterMatch[2],
      term: splitCompactParts(compact)?.term || null,
      compact
    };
  }
  const slashMatch = bn.match(/^(.+?)\/([A-Z]{1,3})\/(\d{2}-\d{2}-.+)$/i);
  if (slashMatch) {
    return {
      institutionPrefix: formatInstitutionPrefix(slashMatch[1]),
      letter: slashMatch[2].toUpperCase(),
      term: splitCompactParts(slashMatch[3])?.term || null,
      compact: slashMatch[3]
    };
  }
  return { institutionPrefix: null, letter: null, term: null, compact: bn };
}

function compactBatchNumber(batchNumber, institutionCode) {
  const bn = String(batchNumber || "").trim();
  const code = normalizeInstitutionCode(institutionCode);
  if (!bn) return "";
  const coded = parseInstitutionCodedBatchNumber(bn);
  if (coded.compact && coded.letter) return coded.compact;
  if (code && bn.startsWith(`${code}/`)) return bn.slice(code.length + 1);
  if (code && bn.startsWith(`${formatInstitutionPrefix(code)}-`)) {
    const rest = bn.slice(formatInstitutionPrefix(code).length + 1);
    const newRest = rest.match(/^(\d{2}-\d{2})-(0[1-3])-[A-Z]{1,3}-(.+)$/);
    if (newRest) return `${newRest[1]}-${newRest[2]}-${newRest[3]}`;
    const m = rest.match(/^[A-Z]{1,3}-(.+)$/);
    if (m) return m[1];
  }
  const slash = bn.indexOf("/");
  if (slash >= 0 && /\d{2}-\d{2}-\d{2}-/.test(bn.slice(slash + 1))) {
    return bn.slice(slash + 1);
  }
  return bn;
}

function buildInstitutionCodedBatchNumber(institutionPrefix, letter, compactBatch) {
  const prefix = formatInstitutionPrefix(institutionPrefix);
  const compact = String(compactBatch || "").trim().replace(/^\/+/, "");
  const L = String(letter || "").trim().toUpperCase();
  if (!prefix || !L || !compact) return String(compactBatch || compact || "").trim();
  const split = splitCompactParts(compact);
  if (split) {
    return `${prefix}-${split.year}-${split.term}-${L}-${split.tail}`;
  }
  return `${prefix}-${L}-${compact}`;
}

function buildPrefixedBatchNumber(institutionCode, compactNumber) {
  const code = normalizeInstitutionCode(institutionCode);
  const compact = String(compactNumber || "").trim().replace(/^\/+/, "");
  if (!code) return compact;
  if (!compact) return code;
  if (compact.startsWith(`${code}/`)) return compact;
  return `${code}/${compact}`;
}

function parseBatchJson(row) {
  if (!row?.batch_json) return {};
  if (typeof row.batch_json === "object") return row.batch_json;
  try {
    return JSON.parse(row.batch_json);
  } catch (_) {
    return {};
  }
}

function extractSerialLetter(row) {
  const bj = parseBatchJson(row);
  if (bj.batch_serial_letter) return String(bj.batch_serial_letter).trim().toUpperCase();
  const parsed = parseInstitutionCodedBatchNumber(row?.batch_number || "");
  return parsed.letter || null;
}

function formatYearShort(academicYear) {
  const m = String(academicYear || "").match(/(\d{2,4})\s*[\/\-]\s*(\d{2,4})/);
  if (m) return `${m[1].slice(-2)}-${m[2].slice(-2)}`;
  const y = new Date().getFullYear();
  return `${String(y).slice(-2)}-${String(y + 1).slice(-2)}`;
}

function formatTermCode(term) {
  const t = String(term || "").trim().toLowerCase();
  if (!t) return "02";
  if (/term\s*1\b|^t\s*1\b|^t1\b|first/.test(t)) return "01";
  if (/term\s*3\b|^t\s*3\b|^t3\b|third/.test(t)) return "03";
  if (/term\s*2\b|^t\s*2\b|^t2\b|second/.test(t)) return "02";
  if (/\b1\b/.test(t) && !/\b2\b/.test(t) && !/\b3\b/.test(t)) return "01";
  if (/\b3\b/.test(t)) return "03";
  if (/\b2\b/.test(t)) return "02";
  return "02";
}

function ensureCompactHasTerm(compact) {
  const split = splitCompactParts(compact);
  if (!split?.term) {
    throw new Error(`Batch compact suffix must include term (01|02|03): ${compact}`);
  }
  return compact;
}

function formatSessionCode(session) {
  const s = String(session || "").toLowerCase();
  if (/head/.test(s)) return "HS";
  if (/end.*term|summative/.test(s)) return "ET";
  if (/mid/.test(s)) return "MT";
  if (/cat\s*1/.test(s)) return "C1";
  if (/cat/.test(s)) return "CT";
  if (/mock/.test(s)) return "MK";
  if (/knec|joint/.test(s)) return "KN";
  if (/inter/.test(s)) return "IN";
  return s.split(/\s+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase()).join("").slice(0, 2) || "EX";
}

function formatGradeCode(grade) {
  const g = String(grade || "").trim();
  if (!g || /^all$/i.test(g)) return "ALL";
  if (/^selected$/i.test(g)) return "SEL";
  const ladder = { "Play Group": "PG", PP1: "PP1", PP2: "PP2" };
  if (ladder[g]) return ladder[g];
  const m = g.match(/Grade\s*(\d+)/i);
  if (m) return m[1];
  const fm = g.match(/Form\s*(\d+)/i);
  if (fm) return fm[1];
  return g.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase() || "G";
}

/** Compact tail: 26-27-02-ET-SEL (year · term · session · optional grade) */
function buildCompactExamSuffix(params = {}) {
  const parts = [
    formatYearShort(params.academicYear || params.academic_year),
    formatTermCode(params.term),
    formatSessionCode(params.examSession || params.exam_session)
  ];
  const gradeCode = params.gradeCode || formatGradeCode(params.grade);
  if (gradeCode && !/^G$/i.test(gradeCode)) parts.push(gradeCode);
  if (params.sequence) parts.push(String(params.sequence).padStart(3, "0"));
  return ensureCompactHasTerm(parts.filter(Boolean).join("-"));
}

function parseBatchSeq(batchNumber) {
  const parts = String(batchNumber || "").trim().split("-");
  const last = parseInt(parts[parts.length - 1], 10);
  return Number.isNaN(last) ? 0 : last;
}

async function fetchInstitutionCode(query, institutionId) {
  const rows = await query(
    `SELECT institution_code FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const row = rows[0] || {};
  return normalizeInstitutionCode(row.institution_code) || `INST${institutionId}`;
}

async function fetchInstitutionPrefix(query, institutionId) {
  const code = await fetchInstitutionCode(query, institutionId);
  return formatInstitutionPrefix(code);
}

async function getLettersInUse(query, institutionId, excludeBatchId = 0) {
  const rows = await query(
    `SELECT id, batch_number, batch_json, status FROM exam_batch_numbers
     WHERE institution_id = ? AND status IN ('active','inactive')`,
    [institutionId]
  ).catch(() => []);
  const letters = new Set();
  for (const row of rows) {
    if (excludeBatchId && Number(row.id) === Number(excludeBatchId)) continue;
    const letter = extractSerialLetter(row);
    if (letter) letters.add(letter);
  }
  return letters;
}

async function nextAvailableBatchLetter(query, institutionId, excludeBatchId = 0) {
  const inUse = await getLettersInUse(query, institutionId, excludeBatchId);
  for (let index = 0; index < 702; index++) {
    const letter = batchLetterFromIndex(index);
    if (!inUse.has(letter)) return letter;
  }
  throw new Error("Batch serial letters exhausted for this institution.");
}

async function isLetterInUse(query, institutionId, letter, excludeBatchId = 0) {
  const inUse = await getLettersInUse(query, institutionId, excludeBatchId);
  return inUse.has(String(letter || "").trim().toUpperCase());
}

/**
 * Assign institution serial letter and build full batch number.
 * @param {object} compactParams - academicYear, term, examSession, grade
 * @param {object} options - restoreLetter, excludeBatchId, keepBatchNumber
 */
async function assignBatchNumber(query, institutionId, compactParams = {}, options = {}) {
  const instPrefix = await fetchInstitutionPrefix(query, institutionId);
  const compact = buildCompactExamSuffix(compactParams);
  let letter;

  if (options.restoreLetter) {
    letter = String(options.restoreLetter).trim().toUpperCase();
    const taken = await isLetterInUse(query, institutionId, letter, options.excludeBatchId || 0);
    if (taken) {
      return {
        error: `Serial letter ${letter} is already assigned to another batch. Close or archive the conflicting batch first.`,
        status: 409
      };
    }
  } else {
    letter = await nextAvailableBatchLetter(query, institutionId, options.excludeBatchId || 0);
  }

  const batch_number = buildInstitutionCodedBatchNumber(instPrefix, letter, compact);
  return {
    batch_number,
    batch_serial_letter: letter,
    batch_serial_index: letterToIndex(letter),
    compact_batch_number: compact,
    institution_prefix: instPrefix
  };
}

async function nextInstitutionPrefixedSeq(query, institutionId, compactPrefix, institutionCode) {
  const code = normalizeInstitutionCode(institutionCode) || (await fetchInstitutionCode(query, institutionId));
  const patterns = [`${compactPrefix}-%`];
  if (code) patterns.push(`${code}/${compactPrefix}-%`, `${formatInstitutionPrefix(code)}-%${compactPrefix}-%`);

  let maxSeq = 0;
  for (const pattern of patterns) {
    const rows = await query(
      `SELECT batch_number FROM exam_batch_numbers
       WHERE institution_id = ? AND batch_number LIKE ?
       ORDER BY batch_number DESC LIMIT 1`,
      [institutionId, pattern]
    ).catch(() => []);
    if (rows[0]?.batch_number) {
      maxSeq = Math.max(maxSeq, parseBatchSeq(rows[0].batch_number));
    }
  }
  return String(maxSeq + 1).padStart(3, "0");
}

async function buildNewBatchNumber(query, institutionId, compactParams, options = {}) {
  return assignBatchNumber(query, institutionId, compactParams, options);
}

function batchNumberSqlMatch(batchNumber) {
  const bn = String(batchNumber || "").trim();
  const compact = compactBatchNumber(bn);
  const coded = parseInstitutionCodedBatchNumber(bn);
  const exact = [...new Set([bn, compact, coded.compact].filter(Boolean))];
  const likeSuffix = compact ? [`%/${compact}`, `%-${compact}`, `%${compact}`] : [];
  return { exact, likeSuffix };
}

async function resolveBatchRow(query, institutionId, batchNumber) {
  const match = batchNumberSqlMatch(batchNumber);
  const params = [institutionId];
  const clauses = [];
  for (const v of match.exact) {
    clauses.push("batch_number = ?");
    params.push(v);
  }
  for (const suffix of match.likeSuffix || []) {
    clauses.push("batch_number LIKE ?");
    params.push(suffix);
  }
  if (!clauses.length) return null;
  const rows = await query(
    `SELECT * FROM exam_batch_numbers
     WHERE institution_id = ? AND (${clauses.join(" OR ")})
     ORDER BY id DESC LIMIT 1`,
    params
  ).catch(() => []);
  return rows[0] || null;
}

function compareBatchLetters(a, b) {
  return letterToIndex(a) - letterToIndex(b);
}

/** Migrate all batches for one institution — assigns A,B,C… by created_at, rebuilds batch_number. */
async function migrateInstitutionBatchNumbers(query, institutionId, { dryRun = false } = {}) {
  const instPrefix = await fetchInstitutionPrefix(query, institutionId);
  const rows = await query(
    `SELECT id, batch_number, batch_json, academic_year, term, exam_session, grade, status, created_at
     FROM exam_batch_numbers WHERE institution_id = ?
     ORDER BY created_at ASC, id ASC`,
    [institutionId]
  ).catch(() => []);

  const updates = [];
  let letterIndex = 0;
  const letterByBatchId = new Map();

  for (const row of rows) {
    const bj = parseBatchJson(row);
    let letter = extractSerialLetter(row);
    if (!letter || bj._serial_migrated !== true) {
      letter = batchLetterFromIndex(letterIndex);
      letterIndex += 1;
    } else {
      letterIndex = Math.max(letterIndex, letterToIndex(letter) + 1);
    }
    letterByBatchId.set(Number(row.id), letter);

    const compact = ensureCompactHasTerm(
      bj.compact_batch_number ||
      compactBatchNumber(row.batch_number) ||
      buildCompactExamSuffix({
        academicYear: row.academic_year || bj.academic_year,
        term: row.term || bj.term,
        examSession: row.exam_session || bj.exam_session,
        grade: row.grade || bj.grade
      })
    );

    const batch_number = buildInstitutionCodedBatchNumber(instPrefix, letter, compact);
    const nextJson = {
      ...bj,
      batch_serial_letter: letter,
      batch_serial_index: letterToIndex(letter),
      compact_batch_number: compact,
      institution_prefix: instPrefix,
      _serial_migrated: true
    };

    updates.push({
      id: row.id,
      old_number: row.batch_number,
      batch_number,
      letter,
      batch_json: nextJson
    });
  }

  if (!dryRun) {
    for (const u of updates) {
      await query(
        `UPDATE exam_batch_numbers SET batch_number=?, batch_json=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
        [u.batch_number, JSON.stringify(u.batch_json), u.id, institutionId]
      );
    }
  }

  return { institution_id: institutionId, institution_prefix: instPrefix, updated: updates.length, batches: updates };
}

module.exports = {
  normalizeInstitutionCode,
  formatInstitutionPrefix,
  batchLetterFromIndex,
  letterToIndex,
  parseInstitutionCodedBatchNumber,
  buildInstitutionCodedBatchNumber,
  compactBatchNumber,
  buildPrefixedBatchNumber,
  parseBatchJson,
  extractSerialLetter,
  formatYearShort,
  formatTermCode,
  formatSessionCode,
  formatGradeCode,
  splitCompactParts,
  ensureCompactHasTerm,
  buildCompactExamSuffix,
  parseBatchSeq,
  fetchInstitutionCode,
  fetchInstitutionPrefix,
  getLettersInUse,
  nextAvailableBatchLetter,
  isLetterInUse,
  assignBatchNumber,
  nextInstitutionPrefixedSeq,
  buildNewBatchNumber,
  batchNumberSqlMatch,
  resolveBatchRow,
  compareBatchLetters,
  migrateInstitutionBatchNumbers
};
