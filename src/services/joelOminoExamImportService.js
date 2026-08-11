"use strict";

const { query } = require("../config/db");
const { filterRowByTableColumns } = require("../utils/tableColumns");
const { fillAbsentSubjects, isSpecialMarkCode } = require("./joelOminoLearningAreaGroups");
const { assignLearnerSystemId } = require("./learnerLsiService");
const { STREAM_ORDER, normalizeName } = require("./joelOminoPdfParser");
const { matchParsedLearnerToDb, buildParsedLearnerLookup, matchDbLearnerToParsed } = require("./joelOminoLearnerMatch");

const JOEL_OMINO_INSTITUTION_CODE = "042/CS/001";
const ACADEMIC_YEAR = "2026/2027";
const TERM = "Term 1";
const EXAM_SESSION = "End Term";
const EXAM_TYPE = "End Term";
const YEAR = 2026;

function cbcBandFromPercentage(percentage) {
  const p = Number(percentage || 0);
  if (p >= 75) return "EE";
  if (p >= 50) return "ME";
  if (p >= 25) return "AE";
  return "BE";
}

function gradeLabel(gradeNum) {
  return `Grade ${gradeNum}`;
}

const ET_ALL_BATCH_NUMBER = "26-27-01-ET-ALL-001";

function batchNumberForGrade() {
  return ET_ALL_BATCH_NUMBER;
}

function streamSortIndex(stream) {
  return STREAM_ORDER[stream] || 9;
}

async function resolveInstitutionId() {
  const rows = await query(
    `SELECT id FROM institutions WHERE institution_code = ? LIMIT 1`,
    [JOEL_OMINO_INSTITUTION_CODE]
  );
  if (!rows.length) throw new Error(`Institution not found: ${JOEL_OMINO_INSTITUTION_CODE}`);
  return Number(rows[0].id);
}

async function clearInstitutionAcademicData(institutionId) {
  const tables = [
    "exam_results_batch_marks",
    "exam_results_batch_events",
    "exam_results_batches",
    "exam_marks_records",
    "exam_merit_lists",
    "exam_moderation_batches",
    "exam_verification_records",
    "exam_candidate_registrations",
    "exam_nominal_roll",
    "exam_batch_numbers",
    "exam_assessment_mappings",
    "academic_marks",
    "learners"
  ];
  const counts = {};
  for (const table of tables) {
    try {
      const result = await query(`DELETE FROM ${table} WHERE institution_id = ?`, [institutionId]);
      counts[table] = Number(result?.affectedRows || 0);
    } catch (_) {
      counts[table] = 0;
    }
  }
  return counts;
}

async function insertLearner(institutionId, learner, serial) {
  const streamCode = String(learner.stream || "Blue").charAt(0).toUpperCase();
  const admissionNumber = `JOC/G${learner.grade_num}/${streamCode}/${String(serial).padStart(4, "0")}`;
  const base = {
    institution_id: institutionId,
    full_name: learner.full_name,
    first_name: learner.first_name,
    middle_name: learner.middle_name || null,
    last_name: learner.last_name,
    admission_number: admissionNumber,
    date_of_admission: "2026-01-06",
    grade: learner.grade,
    stream: learner.stream,
    birth_certificate_number: `BC/JOC/G${learner.grade_num}/${String(serial).padStart(5, "0")}`,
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
  const placeholders = cols.map(() => "?").join(", ");
  const result = await query(
    `INSERT INTO learners (${cols.join(", ")}) VALUES (${placeholders})`,
    cols.map((c) => insertRow[c])
  );
  const learnerId = result.insertId;
  await query(
    `UPDATE learners SET learner_serial_number = COALESCE(learner_serial_number, ?) WHERE id = ?`,
    [learnerId, learnerId]
  ).catch(() => null);
  await assignLearnerSystemId(learnerId, institutionId).catch(() => null);
  return { id: learnerId, admission_number: admissionNumber };
}

async function createExamBatch(institutionId, gradeNum, learningAreas, actorUserId = 1, existingBatch = null) {
  if (existingBatch?.batch_id) {
    return existingBatch;
  }
  const grade = "All";
  const batchNumber = ET_ALL_BATCH_NUMBER;
  const batchJson = {
    academic_year: ACADEMIC_YEAR,
    term: TERM,
    exam_session: EXAM_SESSION,
    exam_type: EXAM_TYPE,
    grade,
    grades_label: "Grade 1 — Grade 9",
    grade_memory: {
      streams: ["Blue", "Orange", "Violet", "Yellow"],
      learning_areas: learningAreas.map((la) => ({ learning_area: la }))
    },
    imported: true,
    source: "joel_omino_pdf_end_term_2026_term1",
    workflow: {
      marks_saved: true,
      moderation_processed: true,
      verification_done: true,
      merit_generated: true,
      workflow_closed: true
    }
  };

  const existing = await query(
    `SELECT id, mapping_id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [institutionId, batchNumber]
  );
  if (existing[0]?.id) {
    return {
      batch_id: existing[0].id,
      mapping_id: existing[0].mapping_id,
      batch_number: batchNumber,
      grade,
      reused: true
    };
  }

  const mappingResult = await query(
    `INSERT INTO exam_assessment_mappings
      (institution_id, academic_year, term, exam_session, grade, mapping_json, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
    [institutionId, ACADEMIC_YEAR, TERM, EXAM_SESSION, grade, JSON.stringify({ learning_areas: learningAreas, imported: true }), actorUserId]
  ).catch(async () => {
    const r = await query(
      `INSERT INTO exam_assessment_mappings
        (institution_id, academic_year, term, exam_session, grade, mapping_json, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [institutionId, ACADEMIC_YEAR, TERM, EXAM_SESSION, grade, JSON.stringify({ learning_areas: learningAreas, imported: true }), actorUserId]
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

async function importJoelOminoExamResults(parsedData, options = {}) {
  const institutionId = Number(options.institution_id || 0) || (await resolveInstitutionId());
  const actorUserId = Number(options.actor_user_id || 1);
  const clearFirst = options.clear_first !== false;

  const summary = {
    institution_id: institutionId,
    cleared: null,
    learners_created: 0,
    marks_created: 0,
    batches_created: 0,
    merit_lists_created: 0,
    by_grade: {}
  };

  if (clearFirst) {
    summary.cleared = await clearInstitutionAcademicData(institutionId);
  }

  const allLearners = [];
  Object.entries(parsedData.grades || {}).forEach(([gradeKey, payload]) => {
    const gradeNum = Number(gradeKey);
    (payload.learners || []).forEach((learner) => {
      allLearners.push({ ...learner, grade_num: gradeNum, grade: gradeLabel(gradeNum) });
    });
  });

  allLearners.sort((a, b) => {
    if (a.grade_num !== b.grade_num) return a.grade_num - b.grade_num;
    const s = streamSortIndex(a.stream) - streamSortIndex(b.stream);
    if (s) return s;
    return a.full_name.localeCompare(b.full_name);
  });

  const learnerIdByKey = new Map();
  let serial = 1;
  for (const learner of allLearners) {
    // eslint-disable-next-line no-await-in-loop
    const row = await insertLearner(institutionId, learner, serial);
    learnerIdByKey.set(`${learner.grade}|${learner.stream}|${learner.full_name}`, row.id);
    learner._db_id = row.id;
    learner._admission_number = row.admission_number;
    serial += 1;
    summary.learners_created += 1;
  }

  let sharedEtBatch = null;

  for (const [gradeKey, payload] of Object.entries(parsedData.grades || {})) {
    const gradeNum = Number(gradeKey);
    const gradeLearners = allLearners.filter((l) => l.grade_num === gradeNum);
    const learningAreas = new Set();
    gradeLearners.forEach((l) => {
      Object.keys(l.subject_marks || {}).forEach((s) => learningAreas.add(s));
    });
    const laList = learningAreas.size ? Array.from(learningAreas) : ["Mathematics", "English", "Kiswahili"];

    // eslint-disable-next-line no-await-in-loop
    const batch = await createExamBatch(institutionId, gradeNum, laList, actorUserId, sharedEtBatch);
    if (!sharedEtBatch) {
      sharedEtBatch = batch;
      summary.batches_created += batch.reused ? 0 : 1;
    }

    const marksJson = { learners: [], learning_areas: laList };
    const meritEntries = [];
    let resultsBatchId = null;

    try {
      // eslint-disable-next-line no-await-in-loop
      const rb = await query(
        `INSERT INTO exam_results_batches
          (institution_id, title, grade, exam_type, term, year, workflow_status, marks_count, mean_percentage, integrity_passed, processed_at, released_at, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, 'released', 0, NULL, 1, NOW(), NOW(), ?)`,
        [
          institutionId,
          `${EXAM_SESSION} — ${TERM} ${ACADEMIC_YEAR} (${gradeLabel(gradeNum)})`,
          gradeLabel(gradeNum),
          EXAM_TYPE,
          TERM,
          YEAR,
          String(actorUserId)
        ]
      );
      resultsBatchId = rb.insertId;
    } catch (_) {
      resultsBatchId = null;
    }

    let marksInBatch = 0;
    let percentageSum = 0;

    for (const learner of gradeLearners) {
      const learnerId = learner._db_id;
      const subjects = fillAbsentSubjects(learner.subject_marks || {}, learner.grade, "X");
      const subjectEntries = Object.entries(subjects);
      const learnerSubjectScores = {};

      for (const [subject, rawMark] of subjectEntries) {
        const code = isSpecialMarkCode(rawMark) ? String(rawMark).toUpperCase() : null;
        const marks = code ? null : Number(rawMark || 0);
        if (!code) {
          const percentage = marks;
          const band = cbcBandFromPercentage(percentage);
          const markBase = {
            institution_id: institutionId,
            learner_id: learnerId,
            learner_name: learner.full_name,
            grade: learner.grade,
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
        } else {
          learnerSubjectScores[subject] = { marks: null, special_code: code, display: code };
        }
        // eslint-disable-next-line no-await-in-loop
        await query(
          `INSERT INTO exam_marks_records
            (institution_id, batch_id, learner_id, learning_area, marks, special_code, entered_by, status)
           VALUES (?,?,?,?,?,?,?, 'verified')
           ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code), status='verified', updated_at=NOW()`,
          [institutionId, batch.batch_id, learnerId, subject, marks, code, actorUserId]
        ).catch(() => null);
      }

      const numericSubjects = subjectEntries.filter(([, v]) => !isSpecialMarkCode(v));
      const subjectCount = numericSubjects.length || 1;
      const total = Number(learner.total || 0) || numericSubjects.reduce((a, [, v]) => a + Number(v || 0), 0);
      const mean = learner.mean || Math.round((total / subjectCount) * 10) / 10;
      const meanPct = Math.round((mean) * 10) / 10;

      marksJson.learners.push({
        learner_id: learnerId,
        learner_name: learner.full_name,
        admission_number: learner._admission_number,
        grade: learner.grade,
        stream: learner.stream,
        position: learner.position,
        total,
        mean: meanPct,
        subjects: learnerSubjectScores
      });

      meritEntries.push({
        position: learner.position,
        learner_name: learner.full_name,
        grade: learner.grade,
        stream: learner.stream,
        mean: meanPct,
        total,
        subject_scores: Object.fromEntries(Object.entries(subjects).map(([k, v]) => [k, v]))
      });

      // eslint-disable-next-line no-await-in-loop
      await query(
        `INSERT INTO exam_candidate_registrations
          (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, registration_status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'registered', ?)`,
        [institutionId, batch.batch_id, learnerId, learner.full_name, learner._admission_number, learner.grade, learner.stream, actorUserId]
      ).catch(() => null);

      // eslint-disable-next-line no-await-in-loop
      await query(
        `INSERT INTO exam_nominal_roll
          (institution_id, batch_id, learner_id, learner_name, grade, stream, included, created_by)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
        [institutionId, batch.batch_id, learnerId, learner.full_name, learner.grade, learner.stream, actorUserId]
      ).catch(() => null);
    }

    if (resultsBatchId && marksInBatch) {
      const meanPercentage = Math.round((percentageSum / marksInBatch) * 100) / 100;
      // eslint-disable-next-line no-await-in-loop
      await query(
        `UPDATE exam_results_batches SET marks_count = ?, mean_percentage = ?, summary_json = ? WHERE id = ?`,
        [
          marksInBatch,
          meanPercentage,
          JSON.stringify({ learner_count: gradeLearners.length, learning_areas: laList }),
          resultsBatchId
        ]
      );
    }

    meritEntries.sort((a, b) => Number(a.position || 999) - Number(b.position || 999));
    const laMeans = {};
    laList.forEach((la) => {
      const vals = meritEntries
        .map((e) => Number(e.subject_scores?.[la] ?? NaN))
        .filter((v) => !Number.isNaN(v));
      laMeans[la] = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
    });
    const classVals = meritEntries.map((e) => Number(e.mean || 0)).filter((v) => v > 0);
    const classMean = classVals.length
      ? Math.round((classVals.reduce((a, b) => a + b, 0) / classVals.length) * 10) / 10
      : null;

    const listJson = {
      batch_id: batch.batch_id,
      batch_number: batch.batch_number,
      academic_year: ACADEMIC_YEAR,
      term: TERM,
      exam_session: EXAM_SESSION,
      learning_areas: laList,
      la_means: laMeans,
      class_means: { [gradeLabel(gradeNum)]: classMean },
      entries: meritEntries
    };

    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT INTO exam_moderation_batches (institution_id, batch_id, grade, marks_json, status, processed_by, processed_at)
       VALUES (?, ?, ?, ?, 'processed', ?, NOW())`,
      [institutionId, batch.batch_id, gradeLabel(gradeNum), JSON.stringify(marksJson), actorUserId]
    ).catch(() => null);

    // eslint-disable-next-line no-await-in-loop
    const wfSvc = require("./examWorkflowPipelineService");
    const meritResult = await wfSvc.generateMeritList(query, institutionId, batch.batch_id, actorUserId).catch(() => null);
    summary.merit_lists_created += 1;

    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT INTO exam_verification_records (institution_id, batch_id, status, verified_by, verified_at)
       VALUES (?, ?, 'verified', ?, NOW())`,
      [institutionId, batch.batch_id, actorUserId]
    ).catch(() => null);

    summary.by_grade[gradeNum] = {
      learners: gradeLearners.length,
      batch_number: batch.batch_number,
      batch_id: batch.batch_id,
      merit_id: meritResult?.merit_list_id || null,
      learning_areas: laList.length,
      marks_rows: marksInBatch
    };
  }

  return summary;
}

async function findLearnerIdForGrade(institutionId, learner) {
  const grade = learner.grade || gradeLabel(learner.grade_num);
  const name = normalizeName(learner.full_name);
  const rows = await query(
    `SELECT id, admission_number, full_name
     FROM learners WHERE institution_id = ? AND grade = ? AND stream = ?
       AND UPPER(REPLACE(full_name, '  ', ' ')) = ? LIMIT 1`,
    [institutionId, grade, learner.stream, name]
  );
  if (rows.length) return { id: rows[0].id, admission_number: rows[0].admission_number };

  const streamRows = await query(
    `SELECT id, admission_number, full_name, stream FROM learners
     WHERE institution_id = ? AND grade = ? AND stream = ?`,
    [institutionId, grade, learner.stream]
  );
  const dbHit = matchParsedLearnerToDb(learner, streamRows);
  if (dbHit) return { id: dbHit.id, admission_number: dbHit.admission_number };
  return null;
}

async function nextLearnerSerial(institutionId) {
  const rows = await query(
    `SELECT COALESCE(MAX(id), 0) + 1 AS next_serial FROM learners WHERE institution_id = ?`,
    [institutionId]
  );
  return Number(rows[0]?.next_serial || 1);
}

async function syncEndTermLearnerName(learnerId, parsed) {
  const paperName = normalizeName(parsed.full_name);
  await query(
    `UPDATE learners SET full_name = ?, first_name = ?, middle_name = ?, last_name = ?
     WHERE id = ? AND UPPER(REPLACE(full_name, '  ', ' ')) <> ?`,
    [
      paperName,
      parsed.first_name || paperName.split(" ")[0],
      parsed.middle_name || null,
      parsed.last_name || paperName.split(" ").slice(-1)[0],
      learnerId,
      paperName
    ]
  ).catch(() => null);
}

async function writeEndTermLearnerMarks(institutionId, batchId, learnerId, learner, subjectMarks, actorUserId, summary) {
  const grade = learner.grade || gradeLabel(learner.grade_num);
  const filled = fillAbsentSubjects(subjectMarks || {}, grade, "X");
  for (const [subject, rawMark] of Object.entries(filled)) {
    const code = isSpecialMarkCode(rawMark) ? String(rawMark).toUpperCase() : null;
    const marks = code ? null : Number(rawMark);
    if (!code) {
      const band = cbcBandFromPercentage(marks);
      const markBase = {
        institution_id: institutionId,
        learner_id: learnerId,
        learner_name: learner.full_name,
        grade,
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

async function upsertEndTermRegistration(institutionId, batchId, learnerId, learner, admissionNumber, actorUserId) {
  const grade = learner.grade || gradeLabel(learner.grade_num);
  await query(
    `INSERT INTO exam_candidate_registrations
      (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, registration_status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'registered', ?)
     ON DUPLICATE KEY UPDATE learner_name=VALUES(learner_name), registration_status='registered', updated_at=NOW()`,
    [institutionId, batchId, learnerId, learner.full_name, admissionNumber, grade, learner.stream, actorUserId]
  ).catch(() => null);
  await query(
    `INSERT INTO exam_nominal_roll
      (institution_id, batch_id, learner_id, learner_name, grade, stream, included, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)
     ON DUPLICATE KEY UPDATE learner_name=VALUES(learner_name), included=1, updated_at=NOW()`,
    [institutionId, batchId, learnerId, learner.full_name, grade, learner.stream, actorUserId]
  ).catch(() => null);
}

async function resyncEndTermToExistingBatch(parsedData, options = {}) {
  const institutionId = Number(options.institution_id || 0) || (await resolveInstitutionId());
  const actorUserId = Number(options.actor_user_id || 1);
  let batchId = Number(options.batch_id || 0) || 0;
  let batchNumber = options.batch_number || ET_ALL_BATCH_NUMBER;
  if (!batchId) {
    const batchRows = await query(
      `SELECT id, batch_number FROM exam_batch_numbers
       WHERE institution_id = ?
         AND (batch_number = ? OR batch_number LIKE ? OR id = ?)
       ORDER BY id DESC LIMIT 1`,
      [institutionId, batchNumber, "%ET-ALL%", 57]
    );
    if (!batchRows.length) throw new Error(`Batch ${batchNumber} not found.`);
    batchId = batchRows[0].id;
    batchNumber = batchRows[0].batch_number || batchNumber;
  }

  await query(
    `DELETE FROM academic_marks WHERE institution_id = ? AND exam_type = ? AND term = ?`,
    [institutionId, EXAM_TYPE, TERM]
  );
  await query(`DELETE FROM exam_marks_records WHERE institution_id = ? AND batch_id = ?`, [institutionId, batchId]);

  const summary = {
    institution_id: institutionId,
    batch_id: batchId,
    batch_number: batchNumber,
    marks_resynced: 0,
    exam_rows_resynced: 0,
    learners_resynced: 0,
    learners_created: 0,
    names_corrected: 0,
    name_corrections: [],
    by_grade: {}
  };

  let serial = await nextLearnerSerial(institutionId);
  const seenIds = new Set();

  for (const [gradeKey, payload] of Object.entries(parsedData.grades || {})) {
    const gradeNum = Number(gradeKey);
    const grade = gradeLabel(gradeNum);
    const dbLearners = await query(
      `SELECT id, full_name, stream, admission_number FROM learners
       WHERE institution_id = ? AND grade = ?
         AND (status IS NULL OR status = '' OR LOWER(status) IN ('active','in session','in_session'))`,
      [institutionId, grade]
    );
    const gradeSummary = {
      paper_count: (payload.learners || []).length,
      learners_resynced: 0,
      learners_created: 0,
      names_corrected: 0
    };

    for (const parsed of payload.learners || []) {
      if (!parsed.full_name) continue;
      let row = await findLearnerIdForGrade(institutionId, { ...parsed, grade_num: gradeNum, grade });
      if (!row) {
        const dbHit = matchParsedLearnerToDb(parsed, dbLearners);
        if (dbHit) row = { id: dbHit.id, admission_number: dbHit.admission_number };
      }
      if (row) {
        const prev = dbLearners.find((d) => d.id === row.id);
        const prevNorm = normalizeName(prev?.full_name || "");
        const parsedNorm = normalizeName(parsed.full_name);
        const truncatedMatch = prev && prevNorm.split(" ").length === 2
          && require("./joelOminoLearnerMatch").collapsedFirstOnly(prev.full_name)
          === require("./joelOminoLearnerMatch").collapsedFirstOnly(parsed.full_name);
        if (prev && prevNorm !== parsedNorm && (prevNorm === parsedNorm || truncatedMatch)) {
          await syncEndTermLearnerName(row.id, parsed);
          gradeSummary.names_corrected += 1;
          summary.names_corrected += 1;
          summary.name_corrections.push({ grade, from: prev.full_name, to: parsed.full_name });
        }
      } else {
        row = await insertLearner(institutionId, { ...parsed, grade_num: gradeNum }, serial);
        serial += 1;
        gradeSummary.learners_created += 1;
        summary.learners_created += 1;
        dbLearners.push({ id: row.id, full_name: parsed.full_name, stream: parsed.stream, admission_number: row.admission_number });
      }
      if (seenIds.has(row.id)) continue;
      seenIds.add(row.id);
      // eslint-disable-next-line no-await-in-loop
      await upsertEndTermRegistration(institutionId, batchId, row.id, { ...parsed, grade_num: gradeNum, grade }, row.admission_number, actorUserId);
      // eslint-disable-next-line no-await-in-loop
      await writeEndTermLearnerMarks(
        institutionId,
        batchId,
        row.id,
        { ...parsed, grade_num: gradeNum, grade },
        parsed.subject_marks || {},
        actorUserId,
        summary
      );
      gradeSummary.learners_resynced += 1;
      summary.learners_resynced += 1;
    }
    summary.by_grade[gradeNum] = gradeSummary;
  }

  const { processModeration, generateMeritList } = require("./examWorkflowPipelineService");
  await processModeration(query, institutionId, batchId, {}, actorUserId).catch(() => null);
  await generateMeritList(query, institutionId, batchId, actorUserId).catch(() => null);
  return summary;
}

async function importJoelOminoExamResultsWithOptions(parsedData, options = {}) {
  if (options.resync_existing_batch) {
    return resyncEndTermToExistingBatch(parsedData, options);
  }
  return importJoelOminoExamResults(parsedData, options);
}

module.exports = {
  JOEL_OMINO_INSTITUTION_CODE,
  importJoelOminoExamResults,
  importJoelOminoExamResultsWithOptions,
  resyncEndTermToExistingBatch,
  clearInstitutionAcademicData,
  resolveInstitutionId,
  batchNumberForGrade,
  ET_ALL_BATCH_NUMBER
};
