"use strict";

const { getTableColumns } = require("../utils/tableColumns");

function clean(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function parseJson(value, fallback = {}) {
  if (value == null || value === "") return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch (_) {
    return fallback;
  }
}

function jsonStr(value) {
  return JSON.stringify(value ?? {});
}

async function tableHasColumns(query, tableName, columns = []) {
  const cols = await getTableColumns(tableName).catch(() => new Set());
  return columns.every((c) => cols.has(c));
}

async function tableExists(query, tableName) {
  const rows = await query(
    `SELECT 1 AS ok
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
     LIMIT 1`,
    [tableName]
  ).catch(() => []);
  return Boolean(rows[0]?.ok);
}

async function safeUpdate(query, sql, params) {
  try {
    const result = await query(sql, params);
    return Number(result?.affectedRows || 0);
  } catch (_) {
    return 0;
  }
}

async function safeDelete(query, sql, params) {
  try {
    const result = await query(sql, params);
    return Number(result?.affectedRows || 0);
  } catch (_) {
    return 0;
  }
}

const LEARNER_DEPENDENCY_PURGE_TABLES = [
  "exam_marks_records",
  "exam_malpractice_records",
  "academic_marks",
  "competency_evidence_uploads",
  "finance_fee_payments",
  "graduation_decisions",
  "promotion_decisions",
  "exam_nominal_roll",
  "exam_candidate_registrations",
  "exam_registrations",
  "assignment_submissions",
  "attendance_records",
  "misconduct_incidents",
  "learner_assignments",
  "lex_records"
];

const LEARNER_DEPENDENCY_REQUIRED_PURGE_TABLES = new Set([
  "academic_marks",
  "competency_evidence_uploads",
  "finance_fee_payments",
  "graduation_decisions",
  "promotion_decisions"
]);

async function purgeLearnerDependencyRows(query, institutionId, learnerId) {
  const lid = Number(learnerId || 0);
  const iid = Number(institutionId || 0);
  if (!lid) return { deleted: 0, tables: {} };

  let deleted = 0;
  const tables = {};

  for (const tableName of LEARNER_DEPENDENCY_PURGE_TABLES) {
    let count = 0;
    try {
      if (LEARNER_DEPENDENCY_REQUIRED_PURGE_TABLES.has(tableName)) {
        const result = await query(`DELETE FROM ${tableName} WHERE learner_id = ?`, [lid]);
        count = Number(result?.affectedRows || 0);
        if (!count && iid) {
          const scoped = await query(
            `DELETE FROM ${tableName} WHERE institution_id = ? AND learner_id = ?`,
            [iid, lid]
          );
          count = Number(scoped?.affectedRows || 0);
        }
      } else {
        count = await safeDelete(query, `DELETE FROM ${tableName} WHERE learner_id = ?`, [lid]);
        if (!count && iid) {
          count = await safeDelete(
            query,
            `DELETE FROM ${tableName} WHERE institution_id = ? AND learner_id = ?`,
            [iid, lid]
          );
        }
      }
    } catch (_) {
      if (LEARNER_DEPENDENCY_REQUIRED_PURGE_TABLES.has(tableName)) {
        throw _;
      }
    }
    if (count > 0) {
      deleted += count;
      tables[tableName] = count;
    }
  }

  return { deleted, tables, learner_id: lid };
}

function resolveGrade(learner = {}) {
  return clean(learner.grade || learner.form_name || "");
}

function buildIdentityPatch(previous = {}, updates = {}) {
  const fullName = Object.prototype.hasOwnProperty.call(updates, "full_name")
    ? clean(updates.full_name)
    : clean(previous.full_name);
  const grade = Object.prototype.hasOwnProperty.call(updates, "grade")
    ? clean(updates.grade)
    : resolveGrade(previous);
  const stream = Object.prototype.hasOwnProperty.call(updates, "stream")
    ? clean(updates.stream)
    : clean(previous.stream);
  const admissionNumber = Object.prototype.hasOwnProperty.call(updates, "admission_number")
    ? clean(updates.admission_number)
    : clean(previous.admission_number);
  return {
    full_name: fullName,
    grade,
    stream,
    admission_number: admissionNumber,
    old_name: clean(previous.full_name),
    old_grade: resolveGrade(previous),
    old_stream: clean(previous.stream)
  };
}

function learnerMatchesEntry(entry = {}, learnerId, patch = {}) {
  if (Number(entry.learner_id || 0) === Number(learnerId)) return true;
  const entryName = clean(entry.learner_name);
  const oldName = clean(patch.old_name);
  if (!entryName || !oldName) return false;
  if (entryName.toLowerCase() !== oldName.toLowerCase()) return false;
  const entryGrade = clean(entry.grade || "");
  const entryStream = clean(entry.stream || "");
  if (patch.old_grade && entryGrade && entryGrade.toLowerCase() !== patch.old_grade.toLowerCase()) return false;
  if (patch.old_stream && entryStream && entryStream.toLowerCase() !== patch.old_stream.toLowerCase()) return false;
  return true;
}

function patchLearnerEntry(entry = {}, learnerId, patch = {}) {
  const next = { ...entry, learner_id: Number(entry.learner_id || learnerId) || learnerId };
  if (patch.full_name) next.learner_name = patch.full_name;
  if (patch.grade) next.grade = patch.grade;
  if (patch.stream) next.stream = patch.stream;
  return next;
}

function patchJsonLearnerCollections(json = {}, learnerId, patch = {}) {
  let changed = false;
  const out = { ...json };

  if (Array.isArray(out.learners)) {
    const learners = out.learners.map((entry) => {
      if (!learnerMatchesEntry(entry, learnerId, patch)) return entry;
      changed = true;
      return patchLearnerEntry(entry, learnerId, patch);
    });
    out.learners = learners;
  }

  if (Array.isArray(out.entries)) {
    const entries = out.entries.map((entry) => {
      if (!learnerMatchesEntry(entry, learnerId, patch)) return entry;
      changed = true;
      return patchLearnerEntry(entry, learnerId, patch);
    });
    out.entries = entries;
  }

  if (Array.isArray(out.grade_stream_analysis)) {
    out.grade_stream_analysis = out.grade_stream_analysis.map((row) => {
      const top = clean(row.top_learner || "");
      if (!top || !patch.old_name || top.toLowerCase() !== patch.old_name.toLowerCase()) return row;
      changed = true;
      return { ...row, top_learner: patch.full_name || top };
    });
  }

  return { json: out, changed };
}

async function propagateDenormalizedLearnerIdentity(query, institutionId, {
  learnerId,
  previous = {},
  updates = {}
}) {
  const lid = Number(learnerId || 0);
  const iid = Number(institutionId || 0);
  if (!lid || !iid) return { updated: 0 };

  const patch = buildIdentityPatch(previous, updates);
  if (!patch.full_name) return { updated: 0 };

  let updated = 0;
  const columnTables = [
    {
      table: "exam_candidate_registrations",
      columns: [
        { name: "learner_name", value: patch.full_name },
        { name: "grade", value: patch.grade || null },
        { name: "stream", value: patch.stream || null },
        { name: "admission_number", value: patch.admission_number || null }
      ]
    },
    {
      table: "exam_nominal_roll",
      columns: [
        { name: "learner_name", value: patch.full_name },
        { name: "grade", value: patch.grade || null },
        { name: "stream", value: patch.stream || null }
      ]
    },
    {
      table: "exam_registrations",
      columns: [
        { name: "learner_name", value: patch.full_name },
        { name: "grade", value: patch.grade || null },
        { name: "stream", value: patch.stream || null },
        { name: "admission_number", value: patch.admission_number || null }
      ]
    },
    {
      table: "academic_marks",
      columns: [
        { name: "learner_name", value: patch.full_name },
        { name: "grade", value: patch.grade || null },
        { name: "stream", value: patch.stream || null }
      ]
    },
    {
      table: "finance_fee_payments",
      columns: [
        { name: "learner_name", value: patch.full_name },
        { name: "grade", value: patch.grade || null },
        { name: "stream", value: patch.stream || null },
        { name: "admission_number", value: patch.admission_number || null }
      ]
    },
    {
      table: "exam_malpractice_records",
      columns: [
        { name: "learner_name", value: patch.full_name },
        { name: "grade", value: patch.grade || null }
      ]
    },
    {
      table: "assignment_submissions",
      columns: [{ name: "learner_name", value: patch.full_name }]
    },
    {
      table: "misconduct_incidents",
      columns: [
        { name: "learner_name", value: patch.full_name },
        { name: "grade", value: patch.grade || null },
        { name: "stream", value: patch.stream || null }
      ]
    }
  ];

  for (const spec of columnTables) {
    if (!(await tableExists(query, spec.table))) continue;
    if (!(await tableHasColumns(query, spec.table, ["learner_id", "institution_id"]))) continue;
    const activeCols = [];
    const values = [];
    for (const col of spec.columns) {
      if (!(await tableHasColumns(query, spec.table, [col.name]))) continue;
      activeCols.push(`${col.name} = ?`);
      values.push(col.value);
    }
    if (!activeCols.length) continue;
    const hasUpdatedAt = await tableHasColumns(query, spec.table, ["updated_at"]);
    updated += await safeUpdate(
      query,
      `UPDATE ${spec.table}
       SET ${activeCols.join(", ")}${hasUpdatedAt ? ", updated_at = NOW()" : ""}
       WHERE institution_id = ? AND learner_id = ?`,
      [...values, iid, lid]
    );
  }

  const jsonTables = [
    { table: "exam_moderation_batches", column: "marks_json" },
    { table: "exam_merit_lists", column: "list_json" },
    { table: "exam_result_database", column: "list_json" }
  ];

  for (const spec of jsonTables) {
    if (!(await tableExists(query, spec.table))) continue;
    if (!(await tableHasColumns(query, spec.table, [spec.column, "institution_id"]))) continue;
    const rows = await query(
      `SELECT id, ${spec.column} AS payload
       FROM ${spec.table}
       WHERE institution_id = ?`,
      [iid]
    ).catch(() => []);
    for (const row of rows) {
      const parsed = parseJson(row.payload, {});
      const { json, changed } = patchJsonLearnerCollections(parsed, lid, patch);
      if (!changed) continue;
      const hasUpdatedAt = await tableHasColumns(query, spec.table, ["updated_at"]);
      updated += await safeUpdate(
        query,
        hasUpdatedAt
          ? `UPDATE ${spec.table}
             SET ${spec.column} = ?, updated_at = NOW()
             WHERE id = ? AND institution_id = ?`
          : `UPDATE ${spec.table}
             SET ${spec.column} = ?
             WHERE id = ? AND institution_id = ?`,
        [jsonStr(json), row.id, iid]
      );
    }
  }

  return { updated, learner_id: lid, full_name: patch.full_name };
}

async function handleLearnerDeletedFromDownstream(query, institutionId, { learnerId }) {
  const lid = Number(learnerId || 0);
  const iid = Number(institutionId || 0);
  if (!lid) return { updated: 0 };

  const purged = await purgeLearnerDependencyRows(query, iid, lid);
  let updated = Number(purged.deleted || 0);

  const jsonTables = [
    { table: "exam_moderation_batches", column: "marks_json", key: "learners" },
    { table: "exam_merit_lists", column: "list_json", key: "entries" },
    { table: "exam_result_database", column: "list_json", key: "entries" }
  ];

  for (const spec of jsonTables) {
    if (!(await tableExists(query, spec.table))) continue;
    if (!(await tableHasColumns(query, spec.table, [spec.column, "institution_id"]))) continue;
    const rows = await query(
      `SELECT id, ${spec.column} AS payload
       FROM ${spec.table}
       WHERE institution_id = ?`,
      [iid]
    ).catch(() => []);
    for (const row of rows) {
      const parsed = parseJson(row.payload, {});
      const collection = parsed[spec.key];
      if (!Array.isArray(collection)) continue;
      const filtered = collection.filter((entry) => Number(entry.learner_id || 0) !== lid);
      if (filtered.length === collection.length) continue;
      parsed[spec.key] = filtered;
      const hasUpdatedAt = await tableHasColumns(query, spec.table, ["updated_at"]);
      updated += await safeUpdate(
        query,
        hasUpdatedAt
          ? `UPDATE ${spec.table}
             SET ${spec.column} = ?, updated_at = NOW()
             WHERE id = ? AND institution_id = ?`
          : `UPDATE ${spec.table}
             SET ${spec.column} = ?
             WHERE id = ? AND institution_id = ?`,
        [jsonStr(parsed), row.id, iid]
      );
    }
  }

  return { updated, learner_id: lid, status: "deleted", purged };
}

async function syncFromLearnerRegistry(query, institutionId, { learnerId, previous = {}, updates = {} }) {
  const identityTouched =
    Object.prototype.hasOwnProperty.call(updates, "full_name") ||
    Object.prototype.hasOwnProperty.call(updates, "first_name") ||
    Object.prototype.hasOwnProperty.call(updates, "last_name") ||
    Object.prototype.hasOwnProperty.call(updates, "middle_name") ||
    Object.prototype.hasOwnProperty.call(updates, "other_names") ||
    Object.prototype.hasOwnProperty.call(updates, "grade") ||
    Object.prototype.hasOwnProperty.call(updates, "form_name") ||
    Object.prototype.hasOwnProperty.call(updates, "stream") ||
    Object.prototype.hasOwnProperty.call(updates, "admission_number");

  if (!identityTouched) return { synced: false, reason: "identity_not_touched" };

  const merged = { ...previous, ...updates };
  if (!clean(merged.full_name) && (updates.first_name || updates.last_name)) {
    merged.full_name = [
      clean(updates.first_name ?? previous.first_name),
      clean(updates.middle_name ?? previous.middle_name),
      clean(updates.last_name ?? previous.last_name),
      clean(updates.other_names ?? previous.other_names)
    ].filter(Boolean).join(" ");
  }

  const result = await propagateDenormalizedLearnerIdentity(query, institutionId, {
    learnerId,
    previous,
    updates: merged
  });
  return { synced: true, ...result };
}

module.exports = {
  propagateDenormalizedLearnerIdentity,
  purgeLearnerDependencyRows,
  handleLearnerDeletedFromDownstream,
  syncFromLearnerRegistry
};
