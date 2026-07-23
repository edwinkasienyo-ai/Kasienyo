"use strict";

const { query } = require("../config/db");
const { filterRowByTableColumns } = require("../utils/tableColumns");

const SKIP_INSTITUTION_COLS = new Set(["id", "created_at", "updated_at"]);
const SKIP_LEARNER_COLS = new Set(["id", "created_at", "updated_at"]);

function cleanRow(row, skip = new Set()) {
  const out = {};
  Object.entries(row || {}).forEach(([k, v]) => {
    if (skip.has(k)) return;
    if (v instanceof Date) {
      out[k] = v.toISOString().slice(0, 10);
    } else if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
      out[k] = v.slice(0, 10);
    } else {
      out[k] = v;
    }
  });
  return out;
}

async function upsertInstitutionByCode(remoteInstitution = {}) {
  const code = String(remoteInstitution.institution_code || "").trim();
  if (!code) throw new Error("Remote institution_code is required.");
  const existing = await query(
    `SELECT id FROM institutions WHERE institution_code = ? LIMIT 1`,
    [code]
  );
  const data = cleanRow(remoteInstitution, SKIP_INSTITUTION_COLS);
  if (existing.length) {
    const localId = Number(existing[0].id);
    const insertRow = await filterRowByTableColumns("institutions", {
      ...data,
      institution_code: code,
      is_active: data.is_active ?? 1
    });
    const cols = Object.keys(insertRow).filter((c) => c !== "institution_code");
    if (cols.length) {
      await query(
        `UPDATE institutions SET ${cols.map((c) => `${c} = ?`).join(", ")}, updated_at = NOW() WHERE id = ?`,
        [...cols.map((c) => insertRow[c]), localId]
      );
    }
    return { id: localId, created: false };
  }
  const insertRow = await filterRowByTableColumns("institutions", {
    ...data,
    institution_code: code,
    is_active: data.is_active ?? 1
  });
  const cols = Object.keys(insertRow);
  const result = await query(
    `INSERT INTO institutions (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    Object.values(insertRow)
  );
  return { id: Number(result.insertId), created: true };
}

async function upsertLearners(localInstitutionId, remoteLearners = []) {
  let created = 0;
  let updated = 0;
  let skipped = 0;
  for (const remote of remoteLearners) {
    const admission = String(remote.admission_number || "").trim();
    if (!admission) {
      skipped += 1;
      continue;
    }
    const data = cleanRow(remote, SKIP_LEARNER_COLS);
    delete data.institution_id;
    const existing = await query(
      `SELECT id FROM learners WHERE institution_id = ? AND admission_number = ? LIMIT 1`,
      [localInstitutionId, admission]
    );
    if (existing.length) {
      const insertRow = await filterRowByTableColumns("learners", {
        ...data,
        institution_id: localInstitutionId,
        admission_number: admission
      });
      const cols = Object.keys(insertRow).filter((c) => c !== "institution_id" && c !== "admission_number");
      if (cols.length) {
        await query(
          `UPDATE learners SET ${cols.map((c) => `${c} = ?`).join(", ")}, updated_at = NOW() WHERE id = ?`,
          [...cols.map((c) => insertRow[c]), existing[0].id]
        );
        updated += 1;
      } else {
        skipped += 1;
      }
      continue;
    }
    const insertRow = await filterRowByTableColumns("learners", {
      ...data,
      institution_id: localInstitutionId,
      admission_number: admission
    });
    const cols = Object.keys(insertRow);
    await query(
      `INSERT INTO learners (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
      Object.values(insertRow)
    );
    created += 1;
  }
  return { created, updated, skipped, total: remoteLearners.length };
}

async function importInstitutionPayload(payload = {}) {
  const institutionResult = await upsertInstitutionByCode(payload.institution || {});
  const learnerResult = await upsertLearners(institutionResult.id, payload.learners || []);
  return {
    institution_id: institutionResult.id,
    institution_created: institutionResult.created,
    institution_code: payload.institution?.institution_code || "",
    institution_name: payload.institution?.institution_name || "",
    learners: learnerResult,
    exported_at: payload.exported_at || null
  };
}

module.exports = { importInstitutionPayload, upsertInstitutionByCode, upsertLearners };
