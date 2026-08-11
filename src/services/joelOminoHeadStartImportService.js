"use strict";

const { query } = require("../config/db");
const { filterRowByTableColumns } = require("../utils/tableColumns");
const { assignLearnerSystemId } = require("./learnerLsiService");
const { normalizeName, STREAM_ORDER } = require("./joelOminoPdfParser");
const { resolveInstitutionId } = require("./joelOminoExamImportService");
const { fillAbsentSubjects, isSpecialMarkCode } = require("./joelOminoLearningAreaGroups");
const { normalizeSparseSubjectMarks } = require("./joelOminoDocxParser");
const { buildParsedLearnerLookup, matchDbLearnerToParsed, matchParsedLearnerToDb, collapsedFirstOnly, firstNameToken, lastNameToken } = require("./joelOminoLearnerMatch");

const ACADEMIC_YEAR = "2026/2027";
const TERM = "Term 2";
const EXAM_SESSION = "Head Start";
const EXAM_TYPE = "Head Start";
const YEAR = 2026;
const GRADE_NUM = 9;

function cbcBandFromPercentage(percentage) {
  const p = Number(percentage || 0);
  if (p >= 75) return "EE";
  if (p >= 50) return "ME";
  if (p >= 25) return "AE";
  return "BE";
}

function gradeLabel() {
  return `Grade ${GRADE_NUM}`;
}

function batchNumberForHeadStart() {
  return `26-27-02-HS-${GRADE_NUM}-001`;
}

function streamSortIndex(stream) {
  return STREAM_ORDER[stream] || 9;
}

async function findLearnerId(institutionId, learner) {
  const name = normalizeName(learner.full_name);
  const rows = await query(
    `SELECT id, admission_number, full_name
     FROM learners
     WHERE institution_id = ?
       AND grade = ?
       AND stream = ?
       AND UPPER(REPLACE(full_name, '  ', ' ')) = ?
     LIMIT 1`,
    [institutionId, gradeLabel(), learner.stream, name]
  );
  if (rows.length) return { id: rows[0].id, admission_number: rows[0].admission_number, created: false };

  const streamRows = await query(
    `SELECT id, admission_number, full_name, stream
     FROM learners
     WHERE institution_id = ? AND grade = ? AND stream = ?`,
    [institutionId, gradeLabel(), learner.stream]
  );
  const dbHit = matchParsedLearnerToDb(learner, streamRows);
  if (dbHit) {
    return { id: dbHit.id, admission_number: dbHit.admission_number, created: false };
  }
  return null;
}

async function nextLearnerSerial(institutionId) {
  const rows = await query(
    `SELECT COALESCE(MAX(id), 0) + 1 AS next_serial FROM learners WHERE institution_id = ?`,
    [institutionId]
  );
  return Number(rows[0]?.next_serial || 1);
}

async function insertLearner(institutionId, learner, serial) {
  const streamCode = String(learner.stream || "Blue").charAt(0).toUpperCase();
  const admissionNumber = `JOC/G${GRADE_NUM}/${streamCode}/${String(serial).padStart(4, "0")}`;
  const base = {
    institution_id: institutionId,
    full_name: learner.full_name,
    first_name: learner.first_name,
    middle_name: learner.middle_name || null,
    last_name: learner.last_name,
    admission_number: admissionNumber,
    date_of_admission: "2026-04-28",
    grade: gradeLabel(),
    stream: learner.stream,
    birth_certificate_number: `BC/JOC/G${GRADE_NUM}/${String(serial).padStart(5, "0")}`,
    assessment_number: `ASM/JOC/G${GRADE_NUM}/${String(serial).padStart(5, "0")}`,
    nationality: "Kenyan",
    county: "Kisumu",
    sub_county: "Kisumu Central",
    location: "Nyalenda",
    year_joined: 2026,
    term_joined: TERM,
    status: "Active"
  };
  const insertRow = await filterRowByTableColumns("learners", base);
  const cols = Object.keys(insertRow);
  const result = await query(
    `INSERT INTO learners (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => insertRow[c])
  );
  const learnerId = result.insertId;
  await query(
    `UPDATE learners SET learner_serial_number = COALESCE(learner_serial_number, ?) WHERE id = ?`,
    [learnerId, learnerId]
  ).catch(() => null);
  await assignLearnerSystemId(learnerId, institutionId).catch(() => null);
  return { id: learnerId, admission_number: admissionNumber, created: true };
}

async function createExamBatch(institutionId, learningAreas, actorUserId = 1) {
  const grade = gradeLabel();
  const batchNumber = batchNumberForHeadStart();
  const batchJson = {
    academic_year: ACADEMIC_YEAR,
    term: TERM,
    exam_session: EXAM_SESSION,
    grade,
    grade_memory: {
      streams: ["Blue", "Orange", "Violet", "Yellow"],
      learning_areas: learningAreas.map((la) => ({ learning_area: la }))
    },
    imported: true,
    source: "joel_omino_pdf_headstart_2026_term2_grade9"
  };
  const mappingResult = await query(
    `INSERT INTO exam_assessment_mappings
      (institution_id, academic_year, term, exam_session, grade, mapping_json, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
    [
      institutionId,
      ACADEMIC_YEAR,
      TERM,
      EXAM_SESSION,
      grade,
      JSON.stringify({ learning_areas: learningAreas, imported: true }),
      actorUserId
    ]
  ).catch(async () => {
    const r = await query(
      `INSERT INTO exam_assessment_mappings
        (institution_id, academic_year, term, exam_session, grade, mapping_json, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        institutionId,
        ACADEMIC_YEAR,
        TERM,
        EXAM_SESSION,
        grade,
        JSON.stringify({ learning_areas: learningAreas, imported: true }),
        actorUserId
      ]
    );
    return r;
  });

  const batchResult = await query(
    `INSERT INTO exam_batch_numbers
      (institution_id, mapping_id, batch_number, grade, academic_year, term, exam_session, batch_json, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    [
      institutionId,
      mappingResult.insertId,
      batchNumber,
      grade,
      ACADEMIC_YEAR,
      TERM,
      EXAM_SESSION,
      JSON.stringify(batchJson),
      actorUserId
    ]
  );
  return { batch_id: batchResult.insertId, mapping_id: mappingResult.insertId, batch_number: batchNumber, grade };
}

async function importJoelOminoHeadStartGrade9(parsedData, options = {}) {
  const institutionId = Number(options.institution_id || 0) || (await resolveInstitutionId());
  if (options.resync_existing_batch) {
    return resyncHeadStartToExistingBatch(parsedData, institutionId, options);
  }
  const actorUserId = Number(options.actor_user_id || 1);
  const gradePayload = parsedData.grades?.[GRADE_NUM] || parsedData.grades?.[String(GRADE_NUM)];
  if (!gradePayload?.learners?.length) {
    throw new Error("No Grade 9 Head Start learners found in parsed data.");
  }

  const learners = [...gradePayload.learners].sort((a, b) => {
    const s = streamSortIndex(a.stream) - streamSortIndex(b.stream);
    if (s) return s;
    return a.full_name.localeCompare(b.full_name);
  });

  const summary = {
    institution_id: institutionId,
    exam_session: EXAM_SESSION,
    term: TERM,
    academic_year: ACADEMIC_YEAR,
    batch_number: batchNumberForHeadStart(),
    learners_matched: 0,
    learners_created: 0,
    marks_created: 0,
    skipped_unparsed: 0
  };

  let serial = await nextLearnerSerial(institutionId);
  const resolved = [];

  for (const learner of learners) {
    if (!learner.parsed && !Object.keys(learner.subject_marks || {}).length) {
      summary.skipped_unparsed += 1;
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    let row = await findLearnerId(institutionId, learner);
    if (!row) {
      // eslint-disable-next-line no-await-in-loop
      row = await insertLearner(institutionId, learner, serial);
      serial += 1;
      summary.learners_created += 1;
    } else {
      summary.learners_matched += 1;
    }
    resolved.push({ ...learner, _db_id: row.id, _admission_number: row.admission_number });
  }

  const learningAreas = new Set();
  resolved.forEach((l) => Object.keys(l.subject_marks || {}).forEach((s) => learningAreas.add(s)));
  const laList = learningAreas.size ? Array.from(learningAreas) : [];

  const batch = await createExamBatch(institutionId, laList, actorUserId);
  summary.batch_id = batch.batch_id;

  let resultsBatchId = null;
  try {
    const rb = await query(
      `INSERT INTO exam_results_batches
        (institution_id, title, grade, exam_type, term, year, workflow_status, marks_count, mean_percentage, integrity_passed, processed_at, released_at, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, 'released', 0, NULL, 1, NOW(), NOW(), ?)`,
      [
        institutionId,
        `${EXAM_SESSION} — ${TERM} ${ACADEMIC_YEAR} (${gradeLabel()})`,
        gradeLabel(),
        EXAM_TYPE,
        TERM,
        YEAR,
        String(actorUserId)
      ]
    );
    resultsBatchId = rb.insertId;
    summary.results_batch_id = resultsBatchId;
  } catch (_) {
    resultsBatchId = null;
  }

  const marksJson = { learners: [], learning_areas: laList };
  const meritEntries = [];
  let marksInBatch = 0;
  let percentageSum = 0;

  for (const learner of resolved) {
    const learnerId = learner._db_id;
    const subjects = learner.subject_marks || {};
    const learnerSubjectScores = {};

    for (const [subject, rawMark] of Object.entries(subjects)) {
      const marks = Number(rawMark || 0);
      const percentage = marks;
      const band = cbcBandFromPercentage(percentage);
      const markBase = {
        institution_id: institutionId,
        learner_id: learnerId,
        learner_name: learner.full_name,
        grade: gradeLabel(),
        stream: learner.stream,
        exam_type: EXAM_TYPE,
        subject,
        marks,
        percentage,
        cbc_grade_band: band,
        term: TERM,
        year: YEAR,
        workflow_status: "released",
        results_batch_id: resultsBatchId
      };
      // eslint-disable-next-line no-await-in-loop
      const insertRow = await filterRowByTableColumns("academic_marks", markBase);
      const cols = Object.keys(insertRow);
      // eslint-disable-next-line no-await-in-loop
      const markRes = await query(
        `INSERT INTO academic_marks (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        cols.map((c) => insertRow[c])
      );
      if (resultsBatchId) {
        // eslint-disable-next-line no-await-in-loop
        await query(
          `INSERT INTO exam_results_batch_marks (institution_id, batch_id, mark_id) VALUES (?, ?, ?)`,
          [institutionId, resultsBatchId, markRes.insertId]
        ).catch(() => null);
      }
      summary.marks_created += 1;
      marksInBatch += 1;
      percentageSum += percentage;
      learnerSubjectScores[subject] = { marks, percentage, cbc_grade_band: band };
    }

    const subjectCount = Object.keys(subjects).length || 1;
    const total = Number(learner.total || 0) || Object.values(subjects).reduce((a, b) => a + Number(b || 0), 0);
    const mean = learner.mean || Math.round((total / subjectCount) * 10) / 10;

    marksJson.learners.push({
      learner_id: learnerId,
      learner_name: learner.full_name,
      admission_number: learner._admission_number,
      grade: gradeLabel(),
      stream: learner.stream,
      position: learner.position,
      total,
      mean,
      subjects: learnerSubjectScores
    });

    meritEntries.push({
      position: learner.position,
      learner_name: learner.full_name,
      grade: gradeLabel(),
      stream: learner.stream,
      mean,
      total,
      subject_scores: subjects
    });

    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT INTO exam_candidate_registrations
        (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, registration_status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'registered', ?)`,
      [
        institutionId,
        batch.batch_id,
        learnerId,
        learner.full_name,
        learner._admission_number,
        gradeLabel(),
        learner.stream,
        actorUserId
      ]
    ).catch(() => null);

    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT INTO exam_nominal_roll
        (institution_id, batch_id, learner_id, learner_name, grade, stream, included, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      [institutionId, batch.batch_id, learnerId, learner.full_name, gradeLabel(), learner.stream, actorUserId]
    ).catch(() => null);
  }

  const laMeans = {};
  laList.forEach((la) => {
    const vals = meritEntries.map((e) => Number(e.subject_scores?.[la] ?? NaN)).filter((v) => !Number.isNaN(v));
    laMeans[la] = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
  });
  const classVals = meritEntries.map((e) => Number(e.mean || 0)).filter((v) => v > 0);
  const classMean = classVals.length
    ? Math.round((classVals.reduce((a, b) => a + b, 0) / classVals.length) * 10) / 10
    : null;

  summary.class_mean = classMean;
  summary.la_means = laMeans;
  summary.learner_count = resolved.length;

  if (resultsBatchId && marksInBatch) {
    const meanPercentage = Math.round((percentageSum / marksInBatch) * 100) / 100;
    await query(
      `UPDATE exam_results_batches SET marks_count = ?, mean_percentage = ?, summary_json = ? WHERE id = ?`,
      [
        marksInBatch,
        meanPercentage,
        JSON.stringify({
          learner_count: resolved.length,
          learning_areas: laList,
          la_means: laMeans,
          class_mean: classMean,
          batch_number: batch.batch_number
        }),
        resultsBatchId
      ]
    );
    summary.mean_percentage = meanPercentage;
  }

  meritEntries.sort((a, b) => Number(a.position || 999) - Number(b.position || 999));
  const listJson = {
    batch_id: batch.batch_id,
    batch_number: batch.batch_number,
    academic_year: ACADEMIC_YEAR,
    term: TERM,
    exam_session: EXAM_SESSION,
    learning_areas: laList,
    la_means: laMeans,
    class_means: { [gradeLabel()]: classMean },
    entries: meritEntries
  };

  await query(
    `INSERT INTO exam_moderation_batches (institution_id, batch_id, grade, marks_json, status, processed_by, processed_at)
     VALUES (?, ?, ?, ?, 'processed', ?, NOW())`,
    [institutionId, batch.batch_id, gradeLabel(), JSON.stringify(marksJson), actorUserId]
  ).catch(() => null);

  const wfSvc = require("./examWorkflowPipelineService");
  await wfSvc.generateMeritList(query, institutionId, batch.batch_id, actorUserId).catch(() => null);

  await query(
    `INSERT INTO exam_verification_records (institution_id, batch_id, status, verified_by, verified_at)
     VALUES (?, ?, 'verified', ?, NOW())`,
    [institutionId, batch.batch_id, actorUserId]
  ).catch(() => null);

  return summary;
}

async function syncLearnerNameFromPaper(learnerId, parsedLearner) {
  const paperName = normalizeName(parsedLearner.full_name);
  const parts = {
    full_name: paperName,
    first_name: parsedLearner.first_name || paperName.split(" ")[0],
    middle_name: parsedLearner.middle_name || null,
    last_name: parsedLearner.last_name || paperName.split(" ").slice(-1)[0]
  };
  await query(
    `UPDATE learners SET full_name = ?, first_name = ?, middle_name = ?, last_name = ?
     WHERE id = ? AND UPPER(REPLACE(full_name, '  ', ' ')) <> ?`,
    [parts.full_name, parts.first_name, parts.middle_name, parts.last_name, learnerId, paperName]
  ).catch(() => null);
}

async function upsertBatchRegistration(institutionId, batchId, learnerId, learner, admissionNumber, actorUserId) {
  await query(
    `INSERT INTO exam_candidate_registrations
      (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, registration_status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'registered', ?)
     ON DUPLICATE KEY UPDATE learner_name=VALUES(learner_name), admission_number=VALUES(admission_number),
       stream=VALUES(stream), registration_status='registered', updated_at=NOW()`,
    [institutionId, batchId, learnerId, learner.full_name, admissionNumber, gradeLabel(), learner.stream, actorUserId]
  ).catch(() => null);
  await query(
    `INSERT INTO exam_nominal_roll
      (institution_id, batch_id, learner_id, learner_name, grade, stream, included, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)
     ON DUPLICATE KEY UPDATE learner_name=VALUES(learner_name), stream=VALUES(stream), included=1, updated_at=NOW()`,
    [institutionId, batchId, learnerId, learner.full_name, gradeLabel(), learner.stream, actorUserId]
  ).catch(() => null);
}

async function resolveOrCreateLearnerForParsed(institutionId, parsed, dbLearners, serialRef, summary) {
  let row = await findLearnerId(institutionId, parsed);
  if (!row) {
    const dbHit = matchParsedLearnerToDb(parsed, dbLearners);
    if (dbHit) {
      row = { id: dbHit.id, admission_number: dbHit.admission_number, created: false };
    }
  }
  if (row) {
    const prev = dbLearners.find((d) => d.id === row.id);
    const prevNorm = normalizeName(prev?.full_name || "");
    const parsedNorm = normalizeName(parsed.full_name);
    if (prev && prevNorm !== parsedNorm) {
      await syncLearnerNameFromPaper(row.id, parsed);
      summary.names_corrected = (summary.names_corrected || 0) + 1;
      summary.name_corrections = summary.name_corrections || [];
      if (prev) summary.name_corrections.push({ id: row.id, from: prev.full_name, to: parsed.full_name });
      const idx = dbLearners.findIndex((d) => d.id === row.id);
      if (idx >= 0) dbLearners[idx] = { ...dbLearners[idx], full_name: parsed.full_name };
    }
  }
  if (!row) {
    row = await insertLearner(institutionId, parsed, serialRef.value);
    serialRef.value += 1;
    summary.learners_created = (summary.learners_created || 0) + 1;
    dbLearners.push({ id: row.id, full_name: parsed.full_name, stream: parsed.stream, admission_number: row.admission_number });
  }
  return row;
}

async function writeLearnerBatchMarks(institutionId, batchId, learnerId, learner, subjectMarks, actorUserId, summary) {
  const normalized = normalizeSparseSubjectMarks(subjectMarks || {});
  const filled = fillAbsentSubjects(normalized, gradeLabel(), "X");
  for (const [subject, rawMark] of Object.entries(filled)) {
    const code = isSpecialMarkCode(rawMark) ? String(rawMark).toUpperCase() : null;
    const marks = code ? null : Number(rawMark);
    if (!code) {
      const band = cbcBandFromPercentage(marks);
      const markBase = {
        institution_id: institutionId,
        learner_id: learnerId,
        learner_name: learner.full_name,
        grade: gradeLabel(),
        stream: learner.stream,
        exam_type: EXAM_TYPE,
        subject,
        marks,
        percentage: marks,
        cbc_grade_band: band,
        term: TERM,
        year: YEAR,
        workflow_status: "verified",
        created_by_user_id: String(actorUserId)
      };
      // eslint-disable-next-line no-await-in-loop
      const insertRow = await filterRowByTableColumns("academic_marks", markBase);
      const cols = Object.keys(insertRow);
      // eslint-disable-next-line no-await-in-loop
      await query(
        `INSERT INTO academic_marks (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        cols.map((c) => insertRow[c])
      );
      summary.marks_resynced += 1;
    }
    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT INTO exam_marks_records
        (institution_id, batch_id, learner_id, learning_area, marks, special_code, entered_by, status)
       VALUES (?,?,?,?,?,?,?, 'verified')
       ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code), status='verified', updated_at=NOW()`,
      [institutionId, batchId, learnerId, subject, marks, code, actorUserId]
    );
    summary.exam_rows_resynced += 1;
  }
}

async function syncAuthoritativeMeritPositions(institutionId, batchId, parsedLearners, actorUserId) {
  const lookup = buildParsedLearnerLookup(parsedLearners);
  const modRows = await query(
    `SELECT id, marks_json FROM exam_moderation_batches WHERE institution_id = ? AND batch_id = ? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  );
  if (modRows[0]?.marks_json?.learners) {
    const marksJson = typeof modRows[0].marks_json === "string"
      ? JSON.parse(modRows[0].marks_json)
      : modRows[0].marks_json;
    marksJson.learners = (marksJson.learners || []).map((learner) => {
      const hit = matchDbLearnerToParsed(
        { stream: learner.stream, full_name: learner.learner_name },
        lookup
      );
      if (!hit?.position) return learner;
      return { ...learner, position: hit.position };
    });
    await query(
      `UPDATE exam_moderation_batches SET marks_json = ?, updated_at = NOW() WHERE id = ?`,
      [JSON.stringify(marksJson), modRows[0].id]
    );
  }

  const meritRows = await query(
    `SELECT id, list_json FROM exam_merit_lists WHERE institution_id = ? AND batch_id = ? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  );
  if (!meritRows.length) return;
  const listJson = typeof meritRows[0].list_json === "string"
    ? JSON.parse(meritRows[0].list_json)
    : meritRows[0].list_json;
  listJson.entries = (listJson.entries || []).map((entry) => {
    const hit = matchDbLearnerToParsed(
      { stream: entry.stream, full_name: entry.learner_name },
      lookup
    );
    if (!hit?.position) return entry;
    return {
      ...entry,
      learner_name: hit.full_name,
      position: hit.position,
      total: hit.total ?? entry.total
    };
  });
  await query(
    `UPDATE exam_merit_lists SET list_json = ?, generated_at = NOW(), generated_by = ? WHERE id = ?`,
    [JSON.stringify(listJson), actorUserId, meritRows[0].id]
  );
}

async function resyncHeadStartToExistingBatch(parsedData, institutionIdArg, options = {}) {
  const actorUserId = Number(options.actor_user_id || 1);
  const institutionId = Number(institutionIdArg || options.institution_id || 0) || (await resolveInstitutionId());
  const gradePayload = parsedData.grades?.[GRADE_NUM] || parsedData.grades?.[String(GRADE_NUM)];
  if (!gradePayload?.learners?.length) {
    throw new Error("No Grade 9 Head Start learners found in parsed data.");
  }
  const batchRows = await query(
    `SELECT id, batch_number FROM exam_batch_numbers
     WHERE institution_id = ?
       AND (batch_number = ? OR batch_number LIKE ? OR id = ?)
     ORDER BY id DESC LIMIT 1`,
    [institutionId, batchNumberForHeadStart(), "%HS-G9%", 32]
  );
  if (!batchRows.length) throw new Error(`Batch ${batchNumberForHeadStart()} not found — run full import first.`);
  const batchId = batchRows[0].id;

  await query(
    `DELETE FROM academic_marks WHERE institution_id = ? AND exam_type = ? AND term = ?`,
    [institutionId, EXAM_TYPE, TERM]
  );
  await query(
    `DELETE FROM exam_marks_records WHERE institution_id = ? AND batch_id = ?`,
    [institutionId, batchId]
  );

  const summary = {
    institution_id: institutionId,
    batch_id: batchId,
    batch_number: batchNumberForHeadStart(),
    paper_count: gradePayload.learners.length,
    marks_resynced: 0,
    exam_rows_resynced: 0,
    learners_resynced: 0,
    learners_created: 0,
    names_corrected: 0,
    name_corrections: [],
    skipped_unparsed: 0
  };

  const dbLearners = await query(
    `SELECT id, full_name, stream, admission_number
     FROM learners
     WHERE institution_id = ? AND grade = ?
       AND (status IS NULL OR status = '' OR LOWER(status) IN ('active','in session','in_session'))`,
    [institutionId, gradeLabel()]
  );

  const serialRef = { value: await nextLearnerSerial(institutionId) };
  const seenLearnerIds = new Set();

  for (const parsed of gradePayload.learners) {
    if (!parsed.parsed && !Object.keys(parsed.subject_marks || {}).length) {
      summary.skipped_unparsed += 1;
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    const row = await resolveOrCreateLearnerForParsed(institutionId, parsed, dbLearners, serialRef, summary);
    if (seenLearnerIds.has(row.id)) continue;
    seenLearnerIds.add(row.id);
    // eslint-disable-next-line no-await-in-loop
    await upsertBatchRegistration(institutionId, batchId, row.id, parsed, row.admission_number, actorUserId);
    // eslint-disable-next-line no-await-in-loop
    await writeLearnerBatchMarks(
      institutionId,
      batchId,
      row.id,
      parsed,
      parsed.subject_marks || {},
      actorUserId,
      summary
    );
    summary.learners_resynced += 1;
  }

  const { processModeration, generateMeritList } = require("./examWorkflowPipelineService");
  await processModeration(query, institutionId, batchId, {}, actorUserId).catch(() => null);
  await generateMeritList(query, institutionId, batchId, actorUserId).catch(() => null);
  await syncAuthoritativeMeritPositions(
    institutionId,
    batchId,
    gradePayload.learners,
    actorUserId
  );
  return summary;
}

module.exports = {
  importJoelOminoHeadStartGrade9,
  resyncHeadStartToExistingBatch,
  batchNumberForHeadStart,
  ACADEMIC_YEAR,
  TERM,
  EXAM_SESSION
};
