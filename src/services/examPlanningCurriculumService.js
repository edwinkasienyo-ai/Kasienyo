"use strict";

const { CBC_LEVELS } = require("../config/constants");

const LEVEL_COLORS = {
  "senior-secondary": { bg: "#7c2d12", fg: "#fff", border: "#fbbf24" },
  "junior-secondary": { bg: "#b45309", fg: "#fff", border: "#fde68a" },
  "upper-primary": { bg: "#a16207", fg: "#fff", border: "#fef08a" },
  "lower-primary": { bg: "#c2410c", fg: "#fff", border: "#fed7aa" },
  "pre-primary": { bg: "#92400e", fg: "#fff", border: "#fcd34d" }
};

const DISPLAY_LEVEL_ORDER = [
  "senior-secondary",
  "junior-secondary",
  "upper-primary",
  "lower-primary",
  "pre-primary"
];

function clean(v) {
  return v == null ? "" : String(v).trim();
}

function getLevelsPayload() {
  const byKey = {};
  CBC_LEVELS.forEach((l) => {
    const grades = [...(l.grades || [])];
    let learningAreas = [...(l.learningAreas || [])];
    if (l.pathways) {
      Object.values(l.pathways).forEach((areas) => {
        (areas || []).forEach((a) => {
          if (a && !learningAreas.includes(a)) learningAreas.push(a);
        });
      });
    }
    byKey[l.key] = {
      key: l.key,
      label: l.label,
      grades,
      learning_areas: learningAreas.sort(),
      colors: LEVEL_COLORS[l.key] || { bg: "#334155", fg: "#fff", border: "#cbd5e1" }
    };
  });
  const levels = DISPLAY_LEVEL_ORDER.filter((k) => byKey[k]).map((k) => byKey[k]);
  CBC_LEVELS.forEach((l) => {
    if (!DISPLAY_LEVEL_ORDER.includes(l.key) && !levels.find((x) => x.key === l.key)) {
      levels.push(byKey[l.key] || { key: l.key, label: l.label, grades: l.grades || [], learning_areas: [], colors: LEVEL_COLORS[l.key] });
    }
  });
  return { levels, level_order: DISPLAY_LEVEL_ORDER, colors: LEVEL_COLORS };
}

function resolveLevelForGrade(grade, formName) {
  const g = clean(grade);
  const f = clean(formName);
  for (const level of CBC_LEVELS) {
    if (g && (level.grades || []).includes(g)) return { key: level.key, label: level.label };
    if (f && (level.grades || []).some((gr) => gr.toLowerCase() === f.toLowerCase())) {
      return { key: level.key, label: level.label };
    }
  }
  return { key: "", label: "" };
}

function enrichEntryRow(row) {
  if (!row) return row;
  const lv = resolveLevelForGrade(row.grade, row.form_name);
  return {
    ...row,
    level_key: row.level_key || lv.key || "",
    level_label: row.level_label || lv.label || "",
    exam_registered: row.exam_registered == null ? 1 : row.exam_registered
  };
}

async function listEntries(query, institutionId, filters = {}) {
  const params = [institutionId];
  let sql = `SELECT id, institution_id, level_key, level_label, grade, form_name, learning_area, strand, sub_strand,
    specific_learning_outcomes, learning_experiences, learning_resources, exam_registered, term, year, created_at, updated_at
    FROM cbc_curriculum_entries WHERE institution_id = ?`;
  if (filters.level_key) {
    sql += ` AND (level_key = ? OR level_key IS NULL OR level_key = '')`;
    params.push(filters.level_key);
  }
  if (filters.grade) {
    sql += ` AND (grade = ? OR form_name = ?)`;
    params.push(filters.grade, filters.grade);
  }
  if (filters.learning_area) {
    sql += ` AND learning_area = ?`;
    params.push(filters.learning_area);
  }
  if (filters.exam_registered === "1" || filters.exam_registered === true) {
    sql += ` AND (exam_registered IS NULL OR exam_registered = 1)`;
  }
  sql += ` ORDER BY FIELD(level_key, 'senior-secondary','junior-secondary','upper-primary','lower-primary','pre-primary'), grade, learning_area, strand, sub_strand LIMIT 2000`;
  try {
    const rows = await query(sql, params);
    return rows.map(enrichEntryRow);
  } catch (_) {
    const fallbackParams = [institutionId];
    let fallback = `SELECT id, institution_id, grade, form_name, learning_area, strand, sub_strand,
      specific_learning_outcomes, learning_experiences, resources_reference AS learning_resources, term, year, created_at, updated_at
      FROM cbc_curriculum_entries WHERE institution_id = ?`;
    if (filters.grade) {
      fallback += ` AND (grade = ? OR form_name = ?)`;
      fallbackParams.push(filters.grade, filters.grade);
    }
    fallback += ` ORDER BY grade, learning_area LIMIT 2000`;
    const rows = await query(fallback, fallbackParams);
    return rows.map((r) => enrichEntryRow({ ...r, exam_registered: 1 }));
  }
}

async function saveEntry(query, institutionId, body = {}, userId = null) {
  const grade = clean(body.grade);
  const formName = clean(body.form_name);
  const learningArea = clean(body.learning_area);
  const strand = clean(body.strand) || "—";
  const resolvedGrade = grade || formName;
  if (!resolvedGrade || !learningArea) {
    throw new Error("Grade or form and learning area are required.");
  }
  const isForm = /^form/i.test(resolvedGrade);
  const lv = body.level_key
    ? { key: clean(body.level_key), label: clean(body.level_label) }
    : resolveLevelForGrade(grade || resolvedGrade, formName || (isForm ? resolvedGrade : ""));
  const payload = {
    level_key: lv.key,
    level_label: lv.label || clean(body.level_label),
    grade: resolvedGrade,
    form_name: isForm ? resolvedGrade : (formName || null),
    learning_area: learningArea,
    strand,
    sub_strand: clean(body.sub_strand) || null,
    specific_learning_outcomes: clean(body.specific_learning_outcomes) || clean(body.learning_outcome) || null,
    learning_experiences: clean(body.learning_experiences) || null,
    learning_resources: clean(body.learning_resources) || clean(body.resources_reference) || null,
    exam_registered: body.exam_registered === false || body.exam_registered === 0 ? 0 : 1,
    term: clean(body.term) || null,
    year: clean(body.year) || null,
    notes: clean(body.notes) || null
  };
  const id = Number(body.id || 0);
  if (id) {
    await query(
      `UPDATE cbc_curriculum_entries SET level_key=?, level_label=?, grade=?, form_name=?, learning_area=?, strand=?, sub_strand=?,
       specific_learning_outcomes=?, learning_experiences=?, learning_resources=?, exam_registered=?, term=?, year=?, notes=?, updated_at=NOW()
       WHERE id=? AND institution_id=?`,
      [
        payload.level_key, payload.level_label, payload.grade, payload.form_name, payload.learning_area,
        payload.strand, payload.sub_strand, payload.specific_learning_outcomes, payload.learning_experiences,
        payload.learning_resources, payload.exam_registered, payload.term, payload.year, payload.notes,
        id, institutionId
      ]
    );
    return { id, ...payload };
  }
  const result = await query(
    `INSERT INTO cbc_curriculum_entries
     (institution_id, level_key, level_label, grade, form_name, learning_area, strand, sub_strand,
      specific_learning_outcomes, learning_experiences, learning_resources, exam_registered, term, year, notes, created_by_user_id)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      institutionId, payload.level_key, payload.level_label, payload.grade, payload.form_name,
      payload.learning_area, payload.strand, payload.sub_strand, payload.specific_learning_outcomes,
      payload.learning_experiences, payload.learning_resources, payload.exam_registered,
      payload.term, payload.year, payload.notes, userId
    ]
  );
  return { id: result.insertId, ...payload };
}

async function deleteEntry(query, institutionId, id) {
  await query(`DELETE FROM cbc_curriculum_entries WHERE id = ? AND institution_id = ?`, [id, institutionId]);
  return { ok: true };
}

async function importCatalog(query, institutionId, userId, limit = 500) {
  let catalogEntries = [];
  try {
    const cat = require("./cbcCurriculumCatalogService");
    if (cat.loadOrBuildCatalog) {
      const loaded = cat.loadOrBuildCatalog();
      catalogEntries = loaded?.entries || loaded?.items || [];
    } else if (cat.buildFullCurriculumCatalog) {
      catalogEntries = cat.buildFullCurriculumCatalog().entries || [];
    }
  } catch (_) {
    catalogEntries = [];
  }
  if (!catalogEntries.length) return { imported: 0, message: "Catalog empty." };
  let imported = 0;
  for (const e of catalogEntries.slice(0, limit)) {
    try {
      const existing = await query(
        `SELECT id FROM cbc_curriculum_entries WHERE institution_id=? AND grade=? AND learning_area=? AND strand=? AND sub_strand=? LIMIT 1`,
        [institutionId, e.grade, e.learning_area, e.strand, e.sub_strand]
      );
      if (existing.length) continue;
      await saveEntry(
        query,
        institutionId,
        {
          level_key: e.level_key,
          level_label: e.level_label,
          grade: e.grade || e.form_name,
          form_name: e.form_name,
          learning_area: e.learning_area,
          strand: e.strand,
          sub_strand: e.sub_strand,
          specific_learning_outcomes: e.specific_learning_outcomes,
          learning_experiences: e.learning_experiences,
          learning_resources: e.assessment_rubric || "",
          exam_registered: 1
        },
        userId
      );
      imported += 1;
    } catch (_) { /* skip row */ }
  }
  return { imported, total_catalog: catalogEntries.length };
}

async function syncSystemEntries(query, institutionId, userId) {
  const { levels } = getLevelsPayload();
  let imported = 0;
  let skipped = 0;

  async function ensureRow(row) {
    const grade = clean(row.grade);
    const formName = clean(row.form_name);
    const la = clean(row.learning_area);
    if ((!grade && !formName) || !la) return;
    try {
      const dup = await query(
        `SELECT id FROM cbc_curriculum_entries
         WHERE institution_id = ? AND learning_area = ?
           AND ((grade IS NOT NULL AND grade = ?) OR (form_name IS NOT NULL AND form_name = ?))
         LIMIT 1`,
        [institutionId, la, grade || "", formName || ""]
      );
      if (dup.length) {
        skipped += 1;
        return;
      }
      await saveEntry(query, institutionId, {
        level_key: row.level_key,
        level_label: row.level_label,
        grade: grade || null,
        form_name: formName || null,
        learning_area: la,
        strand: clean(row.strand) || "—",
        sub_strand: clean(row.sub_strand) || null,
        specific_learning_outcomes: clean(row.specific_learning_outcomes) || null,
        learning_experiences: clean(row.learning_experiences) || null,
        learning_resources: clean(row.learning_resources) || null,
        exam_registered: 1
      }, userId);
      imported += 1;
    } catch (_) {
      skipped += 1;
    }
  }

  for (const lv of levels) {
    for (const g of lv.grades || []) {
      const isForm = /^form/i.test(g);
      for (const la of lv.learning_areas || []) {
        await ensureRow({
          level_key: lv.key,
          level_label: lv.label,
          grade: g,
          form_name: isForm ? g : null,
          learning_area: la
        });
      }
    }
  }

  const learnerQueries = [
    `SELECT DISTINCT grade, NULL AS form_name FROM learners WHERE institution_id = ? AND grade IS NOT NULL AND grade != ''`,
    `SELECT DISTINCT NULL AS grade, form AS form_name FROM learners WHERE institution_id = ? AND form IS NOT NULL AND form != ''`
  ];
  for (const sql of learnerQueries) {
    try {
      const rows = await query(sql, [institutionId]);
      for (const r of rows) {
        const lv = resolveLevelForGrade(r.grade, r.form_name);
        await ensureRow({
          level_key: lv.key,
          level_label: lv.label,
          grade: r.grade,
          form_name: r.form_name,
          learning_area: "General"
        });
      }
    } catch (_) { /* learners table column variance */ }
  }

  try {
    const staff = await query(
      `SELECT DISTINCT major_learning_area AS learning_area FROM staff_applications
       WHERE institution_id = ? AND major_learning_area IS NOT NULL AND major_learning_area != ''`,
      [institutionId]
    );
    for (const s of staff) {
      await ensureRow({
        level_key: "junior-secondary",
        level_label: "Junior Secondary",
        grade: "Grade 7",
        learning_area: s.learning_area
      });
    }
  } catch (_) { /* optional */ }

  try {
    const exams = await query(
      `SELECT DISTINCT grade, learning_area FROM exam_papers WHERE institution_id = ? AND learning_area IS NOT NULL LIMIT 500`,
      [institutionId]
    );
    for (const e of exams) {
      const lv = resolveLevelForGrade(e.grade, null);
      await ensureRow({
        level_key: lv.key,
        level_label: lv.label,
        grade: e.grade,
        learning_area: e.learning_area
      });
    }
  } catch (_) { /* optional table */ }

  return { imported, skipped, total: imported + skipped };
}

async function getEntry(query, institutionId, id) {
  const rows = await query(
    `SELECT id, institution_id, level_key, level_label, grade, form_name, learning_area, strand, sub_strand,
      specific_learning_outcomes, learning_experiences, learning_resources, exam_registered, term, year, created_at, updated_at
     FROM cbc_curriculum_entries WHERE id = ? AND institution_id = ? LIMIT 1`,
    [id, institutionId]
  );
  return rows[0] || null;
}

async function backfillMissingLevelKeys(query, institutionId) {
  try {
    const rows = await query(
      `SELECT id, grade, form_name FROM cbc_curriculum_entries
       WHERE institution_id = ? AND (level_key IS NULL OR level_key = '') LIMIT 500`,
      [institutionId]
    );
    for (const row of rows) {
      const lv = resolveLevelForGrade(row.grade, row.form_name);
      if (!lv.key) continue;
      await query(
        `UPDATE cbc_curriculum_entries SET level_key = ?, level_label = ?, updated_at = NOW()
         WHERE id = ? AND institution_id = ?`,
        [lv.key, lv.label, row.id, institutionId]
      );
    }
    return rows.length;
  } catch (_) {
    return 0;
  }
}

async function getRegisteredLearningAreas(query, institutionId, grade, levelKey) {
  const params = [institutionId];
  let sql = `SELECT DISTINCT learning_area, grade, level_key, level_label FROM cbc_curriculum_entries
    WHERE institution_id = ? AND (exam_registered IS NULL OR exam_registered = 1)`;
  if (grade) {
    sql += ` AND (grade = ? OR form_name = ?)`;
    params.push(grade, grade);
  }
  if (levelKey) {
    sql += ` AND (level_key = ? OR level_key IS NULL OR level_key = '')`;
    params.push(levelKey);
  }
  sql += ` ORDER BY learning_area`;
  try {
    return await query(sql, params);
  } catch (_) {
    const rows = await query(
      `SELECT DISTINCT learning_area, grade FROM cbc_curriculum_entries WHERE institution_id = ? ORDER BY learning_area`,
      [institutionId]
    );
    return rows.map((r) => ({ ...r, level_key: resolveLevelForGrade(r.grade).key }));
  }
}

module.exports = {
  LEVEL_COLORS,
  DISPLAY_LEVEL_ORDER,
  getLevelsPayload,
  resolveLevelForGrade,
  enrichEntryRow,
  listEntries,
  saveEntry,
  deleteEntry,
  importCatalog,
  syncSystemEntries,
  backfillMissingLevelKeys,
  getEntry,
  getRegisteredLearningAreas
};
