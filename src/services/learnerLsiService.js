"use strict";

const { query } = require("../config/db");

function cleanValue(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function learnerHasIdentityName(row = {}) {
  if (cleanValue(row.first_name)) return true;
  const full = cleanValue(row.full_name);
  return Boolean(full.split(/\s+/).filter(Boolean)[0]);
}

function deriveFirstName(row = {}) {
  const first = cleanValue(row.first_name);
  if (first) return first;
  const full = cleanValue(row.full_name);
  return full.split(/\s+/).filter(Boolean)[0] || "";
}

function extractGradePart(grade = "", formName = "") {
  const level = String(grade || formName || "").trim();
  const numMatch = level.match(/(\d+)/);
  if (numMatch) return numMatch[1];
  const lower = level.toLowerCase();
  if (lower.includes("play")) return "PG";
  if (lower === "pp1") return "PP1";
  if (lower === "pp2") return "PP2";
  return "";
}

function formatLearnerSchoolIdentity(serialNumber) {
  const serial = Number(serialNumber || 0);
  if (!serial || !Number.isFinite(serial) || serial <= 0) return "";
  return `LPI/${String(Math.trunc(serial)).padStart(3, "0")}`;
}

function parseLearnerSchoolIdentity(value = "") {
  const raw = String(value || "").trim().toUpperCase();
  const prefixed = raw.match(/^LPI[\/\-]?(\d+)$/);
  if (prefixed) return Number(prefixed[1] || 0);
  if (/^\d+$/.test(raw)) return Number(raw);
  return 0;
}

function buildLearnerSystemId(serialNumber, grade = "", formName = "", stream = "", options = {}) {
  const preview = Boolean(options.preview);
  const gradePart = extractGradePart(grade, formName);
  if (!gradePart) return "";
  const streamVal = String(stream || "").trim();
  const serial = Number(serialNumber || 0);
  const seqToken = preview ? "....." : String(serial).padStart(5, "0");
  if (!preview && (!serial || !Number.isFinite(serial) || serial <= 0)) return "";
  if (streamVal) return `${seqToken}/${gradePart}/${streamVal.charAt(0).toUpperCase()}`;
  return `${seqToken}/${gradePart}`;
}

async function nextLearnerSerialForInstitution(institutionId) {
  const id = Number(institutionId || 0);
  if (!id) return 1;
  const [row] = await query(
    `SELECT MAX(learner_serial_number) AS max_serial
     FROM learners
     WHERE institution_id = ?`,
    [id]
  );
  return Number(row?.max_serial || 0) + 1;
}

async function previewLearnerPersonalNumber(
  institutionId,
  { first_name = "", learner_id = 0, grade = "", form_name = "", stream = "" } = {}
) {
  const instId = Number(institutionId || 0);
  const learnerId = Number(learner_id || 0);
  const firstName = cleanValue(first_name);

  if (learnerId && instId) {
    const [existing] = await query(
      `SELECT learner_serial_number, first_name, grade, form_name, stream
       FROM learners
       WHERE id = ? AND institution_id = ?
       LIMIT 1`,
      [learnerId, instId]
    );
    if (existing?.learner_serial_number) {
      const serial = Number(existing.learner_serial_number);
      return {
        ready: Boolean(firstName || existing.first_name),
        next_serial: serial,
        learner_personal_number: formatLearnerSchoolIdentity(serial),
        learner_system_id: buildLearnerSystemId(
          serial,
          existing.grade,
          existing.form_name,
          existing.stream
        ),
        preview_only: true
      };
    }
  }

  if (!firstName) {
    return {
      ready: false,
      learner_personal_number: "",
      learner_system_id: "",
      preview_only: true
    };
  }

  const nextSerial = await nextLearnerSerialForInstitution(instId);
  const learner_system_id = buildLearnerSystemId(nextSerial, grade, form_name, stream, { preview: false });
  return {
    ready: true,
    next_serial: nextSerial,
    learner_personal_number: formatLearnerSchoolIdentity(nextSerial),
    learner_system_id,
    preview_only: true
  };
}

async function assignLearnerSystemId(learnerId, institutionId) {
  const id = Number(learnerId || 0);
  const instId = Number(institutionId || 0);
  if (!id || !instId) return null;
  const [row] = await query(
    `SELECT id, grade, form_name, stream, learner_serial_number
     FROM learners
     WHERE id = ? AND institution_id = ?
     LIMIT 1`,
    [id, instId]
  );
  if (!row) return null;
  const serial = Number(row.learner_serial_number || 0);
  if (!serial) return null;
  const lsi = buildLearnerSystemId(serial, row.grade, row.form_name, row.stream);
  if (!lsi) return null;
  await query(`UPDATE learners SET learner_system_id = ? WHERE id = ? AND institution_id = ?`, [lsi, id, instId]);
  return lsi;
}

async function assignLearnerSchoolIdentityIfMissing(learnerId, institutionId) {
  const id = Number(learnerId || 0);
  const instId = Number(institutionId || 0);
  if (!id || !instId) return null;
  const [row] = await query(
    `SELECT learner_serial_number, first_name, full_name
     FROM learners
     WHERE id = ? AND institution_id = ?
     LIMIT 1`,
    [id, instId]
  );
  if (!row) return null;
  if (row.learner_serial_number) return Number(row.learner_serial_number);
  if (!learnerHasIdentityName(row)) return null;
  const nextSerial = await nextLearnerSerialForInstitution(instId);
  await query(
    `UPDATE learners
     SET learner_serial_number = ?
     WHERE id = ? AND institution_id = ?`,
    [nextSerial, id, instId]
  );
  await assignLearnerSystemId(id, instId);
  return nextSerial;
}

async function backfillInstitutionLearnerLsi(institutionId) {
  const instId = Number(institutionId || 0);
  if (!instId) return { updated: 0, total: 0 };
  const rows = await query(
    `SELECT id, grade, form_name, stream, learner_serial_number, learner_system_id
     FROM learners
     WHERE institution_id = ?
     ORDER BY COALESCE(learner_serial_number, 2147483647) ASC, id ASC`,
    [instId]
  );
  let updated = 0;
  for (const row of rows) {
    const serial = Number(row.learner_serial_number || 0);
    if (!serial) continue;
    const lsi = buildLearnerSystemId(serial, row.grade, row.form_name, row.stream);
    if (!lsi || lsi === row.learner_system_id) continue;
    // eslint-disable-next-line no-await-in-loop
    await query(`UPDATE learners SET learner_system_id = ? WHERE id = ? AND institution_id = ?`, [lsi, row.id, instId]);
    updated += 1;
  }
  return { updated, total: rows.length };
}

async function backfillInstitutionSchoolIdentitySequence(institutionId, options = {}) {
  const instId = Number(institutionId || 0);
  if (!instId) return { assigned: 0, total: 0 };
  const gradeHighToLow = Boolean(options.gradeHighToLow);
  const orderSql = gradeHighToLow
    ? `ORDER BY
         CAST(REGEXP_SUBSTR(COALESCE(grade, form_name, ''), '[0-9]+') AS UNSIGNED) DESC,
         full_name ASC,
         id ASC`
    : `ORDER BY id ASC`;
  const rows = await query(
    `SELECT id, learner_serial_number, first_name, full_name
     FROM learners
     WHERE institution_id = ?
     ${orderSql}`,
    [instId]
  );
  let assigned = 0;
  let nextSerial = await nextLearnerSerialForInstitution(instId);
  const hasAnySerial = rows.some((row) => Number(row.learner_serial_number || 0) > 0);
  if (hasAnySerial && !options.forceReassign) {
    for (const row of rows) {
      if (Number(row.learner_serial_number || 0) > 0) continue;
      if (!learnerHasIdentityName(row)) continue;
      // eslint-disable-next-line no-await-in-loop
      await query(
        `UPDATE learners SET learner_serial_number = ? WHERE id = ? AND institution_id = ?`,
        [nextSerial, row.id, instId]
      );
      // eslint-disable-next-line no-await-in-loop
      await assignLearnerSystemId(row.id, instId);
      nextSerial += 1;
      assigned += 1;
    }
    return { assigned, total: rows.length, mode: "fill_missing" };
  }
  let serial = 1;
  for (const row of rows) {
    if (!learnerHasIdentityName(row)) continue;
    // eslint-disable-next-line no-await-in-loop
    await query(
      `UPDATE learners SET learner_serial_number = ? WHERE id = ? AND institution_id = ?`,
      [serial, row.id, instId]
    );
    // eslint-disable-next-line no-await-in-loop
    await assignLearnerSystemId(row.id, instId);
    serial += 1;
    assigned += 1;
  }
  return { assigned, total: rows.length, mode: options.forceReassign ? "reassign_all" : "sequential" };
}

module.exports = {
  extractGradePart,
  formatLearnerSchoolIdentity,
  parseLearnerSchoolIdentity,
  buildLearnerSystemId,
  nextLearnerSerialForInstitution,
  previewLearnerPersonalNumber,
  assignLearnerSystemId,
  assignLearnerSchoolIdentityIfMissing,
  backfillInstitutionLearnerLsi,
  backfillInstitutionSchoolIdentitySequence
};
