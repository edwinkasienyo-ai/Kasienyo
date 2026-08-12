/**
 * IMIS Dashboard API routes — institution & national aggregate endpoints (Rev 281).
 */
const REV = "rev639-dash-cache-unblock";
const DEFAULT_DISCIPLINE_OFFENCES_FALLBACK = [
  { code: "physical-fights", name: "Physical fights", severity: "major" },
  { code: "bullying", name: "Bullying of other learners", severity: "major" },
  { code: "stealing", name: "Stealing", severity: "major" },
  { code: "truancy", name: "Playing truancy", severity: "moderate" },
  { code: "exam-cheating", name: "Cheating in examinations", severity: "major" },
  { code: "abuse-authority", name: "Abusing teachers or other persons in authority", severity: "critical" },
  { code: "defiance", name: "Defiance of lawful instructions", severity: "moderate" },
  { code: "drugs-substance", name: "Drug trafficking or substance abuse", severity: "critical" },
  { code: "bom-indiscipline", name: "Conduct categorized as indiscipline by the Board of Management", severity: "major" },
  { code: "unlawful-demo", name: "Unlawful demonstration", severity: "major" },
  { code: "boycott-classes", name: "Boycott of classes", severity: "moderate" },
  { code: "boycott-meals", name: "Boycott of meals", severity: "moderate" },
  { code: "property-destruction", name: "Destruction of school property", severity: "major" },
  { code: "invasion", name: "Invasion of other institutions, shopping centres or homesteads", severity: "critical" },
  { code: "verbal-abuse", name: "Verbal abuse", severity: "moderate" },
  { code: "prohibited-items", name: "Possession of prohibited items", severity: "moderate" }
];
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { validateUploadedFiles } = require("../src/middleware/validateUploadedFiles");
const { DOCUMENT_MIME } = require("../src/services/uploadValidationService");
const { registerUploadRecord } = require("../src/services/uploadRegistryService");
const { formatEatDatetimeLocal, parseEatMs, eatNowMs } = require("../src/utils/kenyaTime");
const { sendSimplePdf, sendLetterheadDocumentPdf, formatPrintTimestamp } = require("../src/services/exportService");
const { loadInstitutionRegisterHeaderMeta, isSuperSystemDeveloperRole, normalizeRole } = require("../src/bootstrap/shared");
const { buildJoelMeritRow } = require("../src/services/joelOminoLearningAreaGroups");
const { standardizeGradeLabel } = require("../src/utils/gradeLabels");
const { isSpecialMarkCode, sqlMarkFilled, sqlMarkFilledNonEmpty } = require("../src/utils/examMarksSpecialCodes");
const {
  mergeStoredVoteHeads,
  groupVoteHeadsByAccount,
  flattenVoteHeadTemplate
} = require("../src/config/capitationVoteHeads");

function formatKeDateTime(value) {
  if (!value) return null;
  const local = formatEatDatetimeLocal(value);
  if (local) return local;
  const ms = parseEatMs(value);
  if (!Number.isFinite(ms)) return null;
  return formatEatDatetimeLocal(new Date(ms));
}

/** Resolve all batch row ids sharing the same batch_number (marks may sit on an older id). */
async function resolveBatchMarksScope(query, institutionId, batchRow) {
  const primaryId = Number(batchRow?.id || batchRow || 0);
  const batchNumber = batchRow?.batch_number ? String(batchRow.batch_number).trim() : "";
  if (!primaryId && !batchNumber) return { batchIds: [], batchNumber: "" };
  if (!batchNumber) return { batchIds: primaryId ? [primaryId] : [], batchNumber: "" };
  const rows = await safeQuery(
    query,
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=?`,
    [institutionId, batchNumber]
  );
  const batchIds = [...new Set([primaryId, ...rows.map((r) => Number(r.id))].filter(Boolean))];
  return { batchIds: batchIds.length ? batchIds : (primaryId ? [primaryId] : []), batchNumber };
}

function batchIdsInClause(batchIds = []) {
  const ids = [...new Set(batchIds.map((id) => Number(id)).filter(Boolean))];
  return { sql: ids.map(() => "?").join(","), params: ids };
}

/** Lower = preferred when ages equal. Newest batch always wins first. */
function examSessionSortPriority(session = "", batchNumber = "") {
  const s = String(session || "").toLowerCase();
  const bn = String(batchNumber || "");
  if (s.includes("end") || bn.includes("-ET-")) return 1;
  if (s.includes("mid") || bn.includes("-MT-")) return 2;
  if (s.includes("head") || bn.includes("-HS-")) return 3;
  return 50;
}

function batchUpdatedAtMs(row = {}) {
  const t = Date.parse(String(row.updated_at || row.created_at || ""));
  return Number.isFinite(t) ? t : 0;
}

/**
 * Newest generated batch first (id DESC supersedes older batches).
 * Session tie-break: End Term > Mid Term > Head Start.
 */
function sortActiveExamBatches(batches = []) {
  return [...batches].sort((a, b) => {
    const ida = Number(a.id) || 0;
    const idb = Number(b.id) || 0;
    if (ida !== idb) return idb - ida;
    const ta = batchUpdatedAtMs(a);
    const tb = batchUpdatedAtMs(b);
    if (ta !== tb) return tb - ta;
    const pa = examSessionSortPriority(a.exam_session, a.batch_number);
    const pb = examSessionSortPriority(b.exam_session, b.batch_number);
    if (pa !== pb) return pa - pb;
    return String(b.batch_number || "").localeCompare(String(a.batch_number || ""));
  });
}

/** Primary Exam Status / marks-entry batch: Term 2 ET-SEL first, then newest ET with marks. */
function pickPrimaryActiveBatch(batches = []) {
  const sorted = sortActiveExamBatches(batches);
  if (!sorted.length) return null;
  const etSelT2 = sorted.find((b) => /26-27-02-ET-SEL-001/i.test(String(b.batch_number || "")));
  if (etSelT2) return etSelT2;
  const etT2 = sorted.filter((b) => /-02-ET-/i.test(String(b.batch_number || "")));
  if (etT2.length) return etT2[0];
  const et = sorted.find((b) => /-ET-/i.test(String(b.batch_number || "")) || /end/i.test(String(b.exam_session || "")));
  return et || sorted[0];
}

/** Prefer ET-SEL / ET batches, but fall back to the active batch with the most marks entered. */
async function pickPrimaryActiveBatchWithMarks(query, institutionId, batches = []) {
  const sorted = sortActiveExamBatches(batches);
  if (!sorted.length) return null;
  const preferred = pickPrimaryActiveBatch(sorted);
  const tryOrder = preferred
    ? [preferred, ...sorted.filter((b) => Number(b.id) !== Number(preferred.id))]
    : sorted;
  for (const batch of tryOrder) {
    const row = await safeRow(
      query,
      `SELECT COUNT(DISTINCT learner_id) AS learners
       FROM exam_marks_records
       WHERE institution_id = ? AND batch_id = ?
         AND ${sqlMarkFilledNonEmpty("exam_marks_records")}`,
      [institutionId, batch.id]
    );
    if (toNum(row.learners) > 0) return batch;
  }
  return preferred || sorted[0] || null;
}

async function resolveBatchRosterRows(query, institutionId, batchRow) {
  let rosterRows = await loadBatchNominalRollOnly(query, institutionId, batchRow);
  if (!rosterRows.length) {
    rosterRows = await loadBatchDashboardRoster(query, institutionId, batchRow);
  }
  return rosterRows;
}

function moderationLearnerCount(modRow = {}) {
  if (!modRow?.marks_json) return 0;
  try {
    const json = typeof modRow.marks_json === "object"
      ? modRow.marks_json
      : JSON.parse(String(modRow.marks_json));
    return Array.isArray(json?.learners) ? json.learners.length : 0;
  } catch (_) {
    return 0;
  }
}

function mergeDashboardRosterRows(byId, rows) {
  (rows || []).forEach((r) => {
    const lid = Number(r.learner_id);
    if (!lid) return;
    if (!byId.has(lid)) {
      byId.set(lid, {
        learner_id: lid,
        grade: standardizeGradeLabel(r.grade) || r.grade || "—",
        stream: r.stream || "—"
      });
    }
  });
}

/** Active nominal roll only — used for dashboard on-roll and marks-entry denominators. */
async function loadBatchNominalRollOnly(query, institutionId, batchRow) {
  const scope = await resolveBatchMarksScope(query, institutionId, batchRow);
  const { batchIds } = scope;
  if (!batchIds.length) return [];
  const inMarks = batchIdsInClause(batchIds);
  const byId = new Map();

  mergeDashboardRosterRows(byId, await safeQuery(
    query,
    `SELECT nr.learner_id,
            COALESCE(NULLIF(TRIM(nr.grade), ''), l.grade, l.form_name) AS grade,
            COALESCE(NULLIF(TRIM(nr.stream), ''), l.stream) AS stream
     FROM exam_nominal_roll nr
     INNER JOIN learners l ON l.id = nr.learner_id AND l.institution_id = nr.institution_id
     WHERE nr.institution_id = ? AND nr.batch_id IN (${inMarks.sql}) AND COALESCE(nr.included, 1) = 1`,
    [institutionId, ...inMarks.params]
  ));

  if (!byId.size) {
    mergeDashboardRosterRows(byId, await safeQuery(
      query,
      `SELECT cr.learner_id,
              COALESCE(NULLIF(TRIM(cr.grade), ''), l.grade, l.form_name) AS grade,
              COALESCE(NULLIF(TRIM(cr.stream), ''), l.stream) AS stream
       FROM exam_candidate_registrations cr
       INNER JOIN learners l ON l.id = cr.learner_id AND l.institution_id = cr.institution_id
       WHERE cr.institution_id = ? AND cr.batch_id IN (${inMarks.sql})
         AND LOWER(TRIM(COALESCE(cr.status, ''))) IN ('registered', 'confirmed', 'active')`,
      [institutionId, ...inMarks.params]
    ));
  }

  return [...byId.values()];
}

/** Union registrations + nominal roll + learners with marks — resilient if a table is missing. */
async function loadBatchDashboardRoster(query, institutionId, batchRow) {
  const scope = await resolveBatchMarksScope(query, institutionId, batchRow);
  const { batchIds } = scope;
  if (!batchIds.length) return [];
  const inMarks = batchIdsInClause(batchIds);
  const byId = new Map();

  mergeDashboardRosterRows(byId, await safeQuery(
    query,
    `SELECT DISTINCT m.learner_id,
            COALESCE(NULLIF(TRIM(l.grade), ''), l.form_name) AS grade,
            l.stream AS stream
     FROM exam_marks_records m
     INNER JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id = ? AND m.batch_id IN (${inMarks.sql})
       AND ${sqlMarkFilled("m")}`,
    [institutionId, ...inMarks.params]
  ));

  mergeDashboardRosterRows(byId, await safeQuery(
    query,
    `SELECT cr.learner_id,
            COALESCE(NULLIF(TRIM(cr.grade), ''), l.grade, l.form_name) AS grade,
            COALESCE(NULLIF(TRIM(cr.stream), ''), l.stream) AS stream
     FROM exam_candidate_registrations cr
     INNER JOIN learners l ON l.id = cr.learner_id AND l.institution_id = cr.institution_id
     WHERE cr.institution_id = ? AND cr.batch_id IN (${inMarks.sql})
       AND LOWER(TRIM(COALESCE(cr.status, ''))) IN ('registered', 'confirmed', 'active')`,
    [institutionId, ...inMarks.params]
  ));

  mergeDashboardRosterRows(byId, await safeQuery(
    query,
    `SELECT nr.learner_id,
            COALESCE(NULLIF(TRIM(nr.grade), ''), l.grade, l.form_name) AS grade,
            COALESCE(NULLIF(TRIM(nr.stream), ''), l.stream) AS stream
     FROM exam_nominal_roll nr
     INNER JOIN learners l ON l.id = nr.learner_id AND l.institution_id = nr.institution_id
     WHERE nr.institution_id = ? AND nr.batch_id IN (${inMarks.sql}) AND COALESCE(nr.included, 1) = 1`,
    [institutionId, ...inMarks.params]
  ));

  return [...byId.values()];
}

async function buildBatchMarksBreakdown(query, institutionId, batchRow) {
  const scope = await resolveBatchMarksScope(query, institutionId, batchRow);
  const { batchIds } = scope;
  if (!batchIds.length) return [];
  const inMarks = batchIdsInClause(batchIds);
  const rosterRows = await resolveBatchRosterRows(query, institutionId, batchRow);
  const markRows = await safeQuery(
    query,
    `SELECT learner_id, marks, special_code FROM exam_marks_records
     WHERE institution_id=? AND batch_id IN (${inMarks.sql})`,
    [institutionId, ...inMarks.params]
  );
  const byLearner = new Map();
  markRows.forEach((r) => {
    const lid = Number(r.learner_id);
    if (!byLearner.has(lid)) byLearner.set(lid, { numeric: false, hasX: false, hasY: false });
    const bucket = byLearner.get(lid);
    const code = String(r.special_code || "").toUpperCase();
    if (code === "Y") bucket.hasY = true;
    else if (code === "X") bucket.hasX = true;
    else if (r.marks != null && r.marks !== "" && !Number.isNaN(Number(r.marks))) bucket.numeric = true;
  });
  const groups = new Map();
  rosterRows.forEach((n) => {
    const grade = standardizeGradeLabel(n.grade) || n.grade || "—";
    const stream = n.stream || "—";
    const key = `${grade}|${stream}`;
    if (!groups.has(key)) {
      groups.set(key, {
        grade,
        stream,
        total: 0,
        withMarks: 0,
        withX: 0,
        withY: 0,
        noMarks: 0
      });
    }
    const g = groups.get(key);
    g.total += 1;
    const st = byLearner.get(Number(n.learner_id));
    if (!st) {
      g.noMarks += 1;
      return;
    }
    if (st.numeric) g.withMarks += 1;
    else if (st.hasY) g.withY += 1;
    else if (st.hasX) g.withX += 1;
    else g.noMarks += 1;
  });
  return [...groups.values()]
    .map((g) => ({
      ...g,
      pctMarks: g.total ? Math.round((g.withMarks / g.total) * 1000) / 10 : 0,
      pctX: g.total ? Math.round((g.withX / g.total) * 1000) / 10 : 0,
      pctY: g.total ? Math.round((g.withY / g.total) * 1000) / 10 : 0,
      pctNoMarks: g.total ? Math.round((g.noMarks / g.total) * 1000) / 10 : 0
    }))
    .sort((a, b) => gradeNumFromLabel(b.grade) - gradeNumFromLabel(a.grade)
      || String(a.stream).localeCompare(String(b.stream)));
}

async function buildBatchExamSnapshot(query, institutionId, batchRow) {
  if (!batchRow?.id) return null;
  const batchId = Number(batchRow.id);
  const scope = await resolveBatchMarksScope(query, institutionId, batchRow);
  const batchNumber = String(batchRow.batch_number || "").trim();
  const [rosterRowsInitial, modRow, verRow, meritRow] = await Promise.all([
    resolveBatchRosterRows(query, institutionId, batchRow),
    batchNumber
      ? safeRow(
        query,
        `SELECT mb.status, mb.marks_json FROM exam_moderation_batches mb
         INNER JOIN exam_batch_numbers b ON b.id = mb.batch_id AND b.institution_id = mb.institution_id
         WHERE mb.institution_id=? AND b.batch_number=? ORDER BY mb.id DESC LIMIT 1`,
        [institutionId, batchNumber]
      )
      : safeRow(
        query,
        `SELECT status, marks_json FROM exam_moderation_batches
         WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
        [institutionId, batchId]
      ),
    batchNumber
      ? safeRow(
        query,
        `SELECT vr.status FROM exam_verification_records vr
         INNER JOIN exam_batch_numbers b ON b.id = vr.batch_id AND b.institution_id = vr.institution_id
         WHERE vr.institution_id=? AND b.batch_number=? LIMIT 1`,
        [institutionId, batchNumber]
      )
      : safeRow(
        query,
        `SELECT status FROM exam_verification_records
         WHERE institution_id=? AND batch_id=? LIMIT 1`,
        [institutionId, batchId]
      ),
    batchNumber
      ? safeRow(
        query,
        `SELECT ml.id FROM exam_merit_lists ml
         INNER JOIN exam_batch_numbers b ON b.id = ml.batch_id AND b.institution_id = ml.institution_id
         WHERE ml.institution_id=? AND b.batch_number=? LIMIT 1`,
        [institutionId, batchNumber]
      )
      : safeRow(
        query,
        `SELECT id FROM exam_merit_lists WHERE institution_id=? AND batch_id=? LIMIT 1`,
        [institutionId, batchId]
      )
  ]);
  let rosterRows = rosterRowsInitial;
  const marksBreakdown = await buildBatchMarksBreakdown(query, institutionId, batchRow);
  const withMarksFromBreakdown = marksBreakdown.reduce((a, g) => a + g.withMarks, 0);
  const modLearners = moderationLearnerCount(modRow);
  let registered = rosterRows.length;
  if (!registered && withMarksFromBreakdown) registered = withMarksFromBreakdown;
  const withMarks = withMarksFromBreakdown;
  const modComplete = String(modRow.status || "").toLowerCase() === "processed" || modLearners > 0;
  const verified = String(verRow.status || "").toLowerCase() === "verified";
  const meritGenerated = Boolean(meritRow.id);
  let moderationLabel = "Not started";
  if (meritGenerated && verified) moderationLabel = "Complete — final merit generated";
  else if (meritGenerated) moderationLabel = "Complete — provisional merit generated";
  else if (verified) moderationLabel = "Verified — merit pending";
  else if (modComplete) moderationLabel = modLearners > 0
    ? `Processed — ${modLearners} learner(s) in moderation`
    : "Processed — awaiting verification";
  else if (withMarks > 0) moderationLabel = "Pending";
  return {
    batchNumber: batchRow.batch_number,
    session: batchRow.exam_session,
    term: batchRow.term,
    year: batchRow.academic_year,
    grade: batchRow.grade,
    status: batchRow.status,
    nominalRegistered: registered,
    marksBreakdown,
    marksSummary: {
      totalOnRoll: registered,
      withMarks,
      pctWithMarks: registered ? Math.round((withMarks / registered) * 1000) / 10 : 0
    },
    moderation: {
      complete: modComplete,
      verificationDone: verified,
      meritGenerated,
      provisionalMerit: meritGenerated && !verified,
      finalMerit: meritGenerated && verified,
      label: moderationLabel,
      learnerCount: modLearners || withMarks
    },
    moderationLabel
  };
}

async function buildInstitutionExamStatus(query, institutionId) {
  const [activeBatchRow, previousBatchRow, learnerTotalRow] = await Promise.all([
    safeRow(
      query,
      `SELECT id, batch_number, grade, academic_year, term, exam_session, status, updated_at, batch_json
       FROM exam_batch_numbers
       WHERE institution_id = ? AND status = 'active'
       ORDER BY updated_at DESC LIMIT 1`,
      [institutionId]
    ),
    safeRow(
      query,
      `SELECT b.id, b.batch_number, b.grade, b.academic_year, b.term, b.exam_session, b.status
       FROM exam_batch_numbers b
       LEFT JOIN exam_merit_lists ml ON ml.batch_id = b.id AND ml.institution_id = b.institution_id
       LEFT JOIN exam_verification_records vr ON vr.batch_id = b.id AND vr.institution_id = b.institution_id
       WHERE b.institution_id = ?
         AND (b.status = 'archived' OR ml.id IS NOT NULL OR vr.status = 'verified')
       ORDER BY b.updated_at DESC LIMIT 1`,
      [institutionId]
    ),
    safeRow(
      query,
      `SELECT COUNT(*) AS total FROM learners WHERE institution_id = ? AND LOWER(COALESCE(status,'')) IN ('active','in session','continuing')`,
      [institutionId]
    )
  ]);

  const activeBatchesRaw = await safeQuery(
    query,
    `SELECT id, batch_number, grade, academic_year, term, exam_session, status, updated_at, batch_json
     FROM exam_batch_numbers
     WHERE institution_id = ? AND status = 'active'
     ORDER BY updated_at DESC`,
    [institutionId]
  );

  const activeBatches = sortActiveExamBatches(activeBatchesRaw);
  const batch = pickPrimaryActiveBatch(activeBatches) || (activeBatchRow?.id ? activeBatchRow : null);
  const batchId = batch?.id || 0;

  const [
    windowRow,
    entryAuthOpenRow,
    candidateRow,
    marksLearnerRow,
    modRow,
    verRow,
    meritRow
  ] = batchId
    ? await Promise.all([
        safeRow(
          query,
          `SELECT window_start, window_end, window_status
           FROM exam_registration_windows WHERE institution_id = ? AND batch_id = ? LIMIT 1`,
          [institutionId, batchId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS open_count
           FROM exam_entry_authorizations
           WHERE institution_id = ? AND batch_id = ?
             AND entry_start IS NOT NULL AND entry_end IS NOT NULL
             AND entry_start <= NOW() AND entry_end >= NOW()`,
          [institutionId, batchId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN status IN ('registered','confirmed') THEN 1 ELSE 0 END) AS registered
           FROM exam_candidate_registrations WHERE institution_id = ? AND batch_id = ?`,
          [institutionId, batchId]
        ),
        safeRow(
          query,
          `SELECT COUNT(DISTINCT m.learner_id) AS learners_with_marks,
                  COUNT(*) AS mark_rows
           FROM exam_marks_records m
           INNER JOIN exam_nominal_roll nr
             ON nr.learner_id = m.learner_id
            AND nr.institution_id = m.institution_id
            AND nr.batch_id IN (
              SELECT id FROM exam_batch_numbers
              WHERE institution_id = ? AND batch_number = (
                SELECT batch_number FROM exam_batch_numbers WHERE id = ? LIMIT 1
              )
            )
            AND COALESCE(nr.included, 1) = 1
           WHERE m.institution_id = ? AND m.batch_id IN (
             SELECT id FROM exam_batch_numbers
             WHERE institution_id = ? AND batch_number = (
               SELECT batch_number FROM exam_batch_numbers WHERE id = ? LIMIT 1
             )
           )
             AND m.marks IS NOT NULL AND m.marks <> ''`,
          [institutionId, batchId, institutionId, institutionId, batchId]
        ),
        safeRow(
          query,
          `SELECT status FROM exam_moderation_batches
           WHERE institution_id = ? AND batch_id = ? ORDER BY id DESC LIMIT 1`,
          [institutionId, batchId]
        ),
        safeRow(
          query,
          `SELECT status FROM exam_verification_records
           WHERE institution_id = ? AND batch_id = ? LIMIT 1`,
          [institutionId, batchId]
        ),
        safeRow(
          query,
          `SELECT id FROM exam_merit_lists WHERE institution_id = ? AND batch_id = ? LIMIT 1`,
          [institutionId, batchId]
        )
      ])
    : [{}, {}, { total: 0, registered: 0 }, { learners_with_marks: 0, mark_rows: 0 }, {}, {}, {}];

  let previousStats = null;
  if (previousBatchRow?.id && previousBatchRow.id !== batchId) {
    const [prevNom, prevMarks, prevMod] = await Promise.all([
      safeRow(
        query,
        `SELECT COUNT(*) AS registered FROM exam_candidate_registrations
         WHERE institution_id = ? AND batch_id = ? AND status IN ('registered','confirmed')`,
        [institutionId, previousBatchRow.id]
      ),
      safeRow(
        query,
        `SELECT COUNT(DISTINCT learner_id) AS learners_with_marks FROM exam_marks_records
         WHERE institution_id = ? AND batch_id = ? AND ${sqlMarkFilled()}`,
        [institutionId, previousBatchRow.id]
      ),
      safeRow(
        query,
        `SELECT status FROM exam_moderation_batches
         WHERE institution_id = ? AND batch_id = ? ORDER BY id DESC LIMIT 1`,
        [institutionId, previousBatchRow.id]
      )
    ]);
    const prevRegistered = toNum(prevNom.registered);
    const prevWithMarks = toNum(prevMarks.learners_with_marks);
    previousStats = {
      batchNumber: previousBatchRow.batch_number,
      session: previousBatchRow.exam_session,
      term: previousBatchRow.term,
      grade: previousBatchRow.grade,
      nominalRegistered: prevRegistered,
      marksPct: prevRegistered ? Math.round((prevWithMarks / prevRegistered) * 1000) / 10 : 0,
      moderationLabel: String(prevMod.status || "").toLowerCase() === "processed" ? "Complete" : "Pending"
    };
  }

  const registered = toNum(candidateRow.registered);
  const learnersWithMarks = toNum(marksLearnerRow.learners_with_marks);

  const batchSnapshots = await Promise.all(
    activeBatches.map((b) => buildBatchExamSnapshot(query, institutionId, b))
  );
  const validSnapshots = batchSnapshots.filter(Boolean);
  // Put primary (newest ET / superseding) batch first in the Exam Status list
  const primaryIdx = validSnapshots.findIndex((s) => s.batchNumber === batch?.batch_number);
  const orderedSnapshots = primaryIdx > 0
    ? [validSnapshots[primaryIdx], ...validSnapshots.filter((_, i) => i !== primaryIdx)]
    : validSnapshots;
  const primarySnapshot = orderedSnapshots[0]
    || validSnapshots.find((s) => s.batchNumber === batch?.batch_number)
    || null;

  const registeredOnRoll = primarySnapshot
    ? toNum(primarySnapshot.nominalRegistered)
    : registered;
  const primaryWithMarks = primarySnapshot
    ? toNum(primarySnapshot.marksSummary?.withMarks)
    : learnersWithMarks;
  const nominalTotal = registeredOnRoll;
  const marksPct = nominalTotal ? Math.round((primaryWithMarks / nominalTotal) * 1000) / 10 : 0;

  const marksBreakdown = validSnapshots.length > 1
    ? validSnapshots.flatMap((snap) =>
      (snap.marksBreakdown || []).map((g) => ({
        ...g,
        batchNumber: snap.batchNumber,
        batchSession: snap.session
      }))
    )
    : (primarySnapshot?.marksBreakdown
      || (batch ? await buildBatchMarksBreakdown(query, institutionId, batch) : []));

  const windowOpen = String(windowRow.window_status || "").toLowerCase() === "open"
    || toNum(entryAuthOpenRow.open_count) > 0;
  const authWindowRow = batchId
    ? await safeRow(
      query,
      `SELECT MIN(entry_start) AS window_start, MAX(entry_end) AS window_end,
              SUM(CASE WHEN entry_start IS NOT NULL AND entry_end IS NOT NULL THEN 1 ELSE 0 END) AS dated_count,
              SUM(CASE WHEN entry_start > NOW() AND entry_end >= NOW() THEN 1 ELSE 0 END) AS future_count
       FROM exam_entry_authorizations
       WHERE institution_id = ? AND batch_id = ?`,
      [institutionId, batchId]
    )
    : {};
  let batchJson = {};
  if (batch?.batch_json) {
    try {
      batchJson = typeof batch.batch_json === "object" ? batch.batch_json : JSON.parse(batch.batch_json);
    } catch (_) {
      batchJson = {};
    }
  }
  const batchEntryStart = batchJson?.entry_window?.start || null;
  const batchEntryEnd = batchJson?.entry_window?.end || null;
  const entryWindowActive = batchJson?.entry_window?.active === true;
  const entryStartRaw = authWindowRow.window_start || batchEntryStart || null;
  const entryEndRaw = authWindowRow.window_end || batchEntryEnd || null;
  const windowStart = entryStartRaw ? formatKeDateTime(entryStartRaw) : null;
  const windowEnd = entryEndRaw ? formatKeDateTime(entryEndRaw) : null;
  const nowMs = eatNowMs();
  const startMsParsed = parseEatMs(entryStartRaw);
  const endMsParsed = parseEatMs(entryEndRaw);
  const inTimeRange = Number.isFinite(startMsParsed) && Number.isFinite(endMsParsed)
    && startMsParsed <= nowMs && endMsParsed >= nowMs;
  const entryCurrentlyOpen = entryWindowActive && inTimeRange;
  const entryScheduled = entryWindowActive && !entryCurrentlyOpen
    && Number.isFinite(startMsParsed) && Number.isFinite(endMsParsed)
    && nowMs < startMsParsed && endMsParsed >= nowMs;
  const hasEntryDates = toNum(authWindowRow.dated_count) > 0 || Boolean(entryStartRaw && entryEndRaw);
  const entrySaved = !entryCurrentlyOpen
    && !entryScheduled
    && hasEntryDates;

  const modStatus = String(modRow.status || "").toLowerCase();
  const moderationComplete = modStatus === "processed";
  const verificationDone = String(verRow.status || "").toLowerCase() === "verified";
  const meritGenerated = Boolean(meritRow.id);

  let moderationLabel = "Not started";
  if (meritGenerated && verificationDone) moderationLabel = "Complete — final merit generated";
  else if (meritGenerated) moderationLabel = "Complete — provisional merit generated";
  else if (verificationDone) moderationLabel = "Verified — merit pending";
  else if (moderationComplete) moderationLabel = "Processed — awaiting verification";
  else if (learnersWithMarks > 0) moderationLabel = "Pending";
  else moderationLabel = "Not started";

  const activeBatchDetails = orderedSnapshots;

  return {
    activeBatch: batch
      ? {
          batchNumber: batch.batch_number,
          session: batch.exam_session,
          term: batch.term,
          year: batch.academic_year,
          grade: batch.grade,
          status: batch.status
        }
      : null,
    previousBatch: previousStats,
    activeBatches: activeBatchDetails.length
      ? activeBatchDetails
      : activeBatches.map((b) => ({
          batchNumber: b.batch_number,
          session: b.exam_session,
          term: b.term,
          year: b.academic_year,
          grade: b.grade,
          status: b.status
        })),
    examStatusByBatch: activeBatchDetails,
    registrationWindow: {
      open: windowOpen || registeredOnRoll > 0,
      learnersRegistered: registeredOnRoll,
      learnersTotal: registeredOnRoll,
      schoolPopulation: toNum(learnerTotalRow.total)
    },
    entryWindow: {
      open: entryCurrentlyOpen,
      scheduled: entryScheduled,
      saved: entrySaved,
      active: entryWindowActive,
      start: windowStart,
      end: windowEnd,
      batchNumber: batch?.batch_number || null
    },
    marksEntryProgress: {
      entered: primaryWithMarks,
      total: nominalTotal,
      pct: marksPct,
      markRows: toNum(marksLearnerRow.mark_rows),
      breakdown: marksBreakdown
    },
    moderation: primarySnapshot?.moderation || {
      status: modStatus || "none",
      complete: moderationComplete,
      label: moderationLabel,
      verificationDone,
      meritGenerated,
      provisionalMerit: meritGenerated && !verificationDone,
      finalMerit: meritGenerated && verificationDone
    },
    moderationPending: moderationComplete ? 0 : (primaryWithMarks > 0 ? 1 : 0),
    moderationLabel: primarySnapshot?.moderationLabel || moderationLabel,
    schoolPopulation: toNum(learnerTotalRow.total)
  };
}

function toNum(v) {
  return Number(v || 0);
}

function gradeNumFromLabel(grade = "") {
  const m = String(grade || "").match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function parseMarksJson(raw) {
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

function moderationLearnerSubjectMarks(l) {
  const subjectMarks = {};
  Object.entries(l.subjects || {}).forEach(([la, sub]) => {
    const code = String(sub?.special_code || "").trim().toUpperCase();
    if (isSpecialMarkCode(code)) {
      subjectMarks[la] = code;
      return;
    }
    let raw = sub?.marks;
    if (raw == null || raw === "") {
      const disp = sub?.display;
      if (disp != null && disp !== "" && disp !== "0"
        && String(disp).toUpperCase() !== "X" && String(disp).toUpperCase() !== "Y") {
        raw = disp;
      }
    }
    if (raw != null && raw !== "" && !Number.isNaN(Number(raw))) subjectMarks[la] = Number(raw);
  });
  return subjectMarks;
}

function scoreModerationLearner(l, isJoel) {
  if (isJoel) {
    const joelRow = buildJoelMeritRow(moderationLearnerSubjectMarks(l), l.grade);
    if (joelRow.meanPct === "X" || joelRow.meanPct === "Y") {
      return { score: null, total: joelRow.grandTotal, mean: joelRow.meanPct, joelRow };
    }
    const directMean = Number(l.mean_pct ?? l.percentage ?? l.mean ?? 0);
    const score = Number(joelRow.meanPct);
    const resolved = Number.isFinite(score) && score > 0 ? score
      : (Number.isFinite(directMean) && directMean > 0 ? directMean : null);
    return {
      score: resolved,
      total: joelRow.grandTotal,
      mean: resolved ?? joelRow.meanPct,
      joelRow
    };
  }
  const score = moderationLearnerScore(l);
  return { score: score > 0 ? score : null, total: l.total ?? 0, mean: score, joelRow: null };
}

function moderationLearnerScore(l) {
  const pct = Number(l.percentage ?? l.mean ?? 0);
  if (pct > 0) return pct;
  const total = Number(l.total ?? 0);
  const count = Object.values(l.subjects || {}).filter((s) => {
    const v = Number(s?.marks ?? s?.display ?? NaN);
    return !Number.isNaN(v) && v > 0;
  }).length;
  return count ? Math.round((total / count) * 10) / 10 : total;
}

const JOEL_OMINO_LAST_EXAM_BATCHES = Object.freeze([
  "26-27-01-ET-ALL-001",
  "26-27-02-HS-9-001"
]);
const JOEL_OMINO_ET_BATCH = "26-27-01-ET-ALL-001";
const JOEL_OMINO_HS_BATCH = "26-27-02-HS-9-001";

function formatGradeDisplay(grade) {
  const n = gradeNumFromLabel(grade);
  return n > 0 ? `Grade ${n}` : String(grade || "Unassigned").trim();
}

function gradeLabelsMatch(a, b) {
  const na = gradeNumFromLabel(a);
  const nb = gradeNumFromLabel(b);
  if (na > 0 && nb > 0) return na === nb;
  return clean(a).toLowerCase() === clean(b).toLowerCase();
}

function meanTrend(delta) {
  const d = Number(delta);
  if (!Number.isFinite(d)) return "flat";
  if (d > 0.05) return "up";
  if (d < -0.05) return "down";
  return "flat";
}

function normalizeStreamKey(label = "") {
  const parts = String(label).split(/\s*[·\-–—]\s*/);
  const grade = formatGradeDisplay(parts[0] || label);
  const stream = clean(parts.slice(1).join(" · ") || parts[0] || label).toLowerCase();
  return `${gradeNumFromLabel(grade)}|${stream}`;
}

function buildPerformanceFromMeritRow(selected) {
  const listJson = parseMarksJson(selected.list_json);
  const entries = listJson?.entries || [];
  if (!entries.length) return null;

  const byGradeMap = new Map();
  entries.forEach((e) => {
    const grade = String(e.grade || "Unassigned").trim();
    const mean = Number(e.mean ?? e.percentage ?? 0);
    if (!byGradeMap.has(grade)) byGradeMap.set(grade, []);
    if (mean > 0) byGradeMap.get(grade).push(mean);
  });

  const byGrade = [...byGradeMap.entries()]
    .sort((a, b) => gradeNumFromLabel(b[0]) - gradeNumFromLabel(a[0]))
    .map(([grade, means]) => ({
      grade: formatGradeDisplay(grade),
      mean: means.length
        ? Math.round((means.reduce((a, b) => a + b, 0) / means.length) * 10) / 10
        : 0,
      entries: means.length
    }));

  const allMeans = entries.map((e) => Number(e.mean ?? e.percentage ?? 0)).filter((v) => v > 0);
  const schoolMean = allMeans.length
    ? Math.round((allMeans.reduce((a, b) => a + b, 0) / allMeans.length) * 10) / 10
    : (listJson.institution_mean != null ? Number(listJson.institution_mean) : 0);

  const top3ByGrade = {};
  const byGradeEntries = new Map();
  const laMeansByGrade = {};
  const streamMeansByGrade = {};
  entries.forEach((e) => {
    const grade = String(e.grade || "Unassigned").trim();
    if (!byGradeEntries.has(grade)) byGradeEntries.set(grade, []);
    byGradeEntries.get(grade).push(e);
  });
  [...byGradeEntries.entries()]
    .sort((a, b) => gradeNumFromLabel(b[0]) - gradeNumFromLabel(a[0]))
    .forEach(([grade, list]) => {
      const sorted = list.slice().sort((a, b) => {
        const pa = Number(a.position) || 999;
        const pb = Number(b.position) || 999;
        if (pa !== pb) return pa - pb;
        return Number(b.mean ?? b.percentage ?? 0) - Number(a.mean ?? a.percentage ?? 0);
      });
      top3ByGrade[formatGradeDisplay(grade)] = sorted.slice(0, 3).map((e) => ({
        name: e.learner_name,
        stream: e.stream || "—",
        total: e.total ?? 0,
        mean: Number(e.mean ?? e.percentage ?? 0)
      }));

      const byStream = new Map();
      const laTotals = new Map();
      list.forEach((e) => {
        const st = e.stream || "—";
        const mean = Number(e.mean ?? e.percentage ?? 0);
        if (mean > 0) {
          if (!byStream.has(st)) byStream.set(st, []);
          byStream.get(st).push(mean);
        }
        Object.entries(e.subject_scores || {}).forEach(([la, val]) => {
          const code = String(val || "").trim().toUpperCase();
          if (code === "X" || code === "Y") return;
          const v = Number(val);
          if (Number.isFinite(v) && v > 0) {
            if (!laTotals.has(la)) laTotals.set(la, []);
            laTotals.get(la).push(v);
          }
        });
      });
      const gradeLabel = formatGradeDisplay(grade);
      streamMeansByGrade[gradeLabel] = [...byStream.entries()]
        .map(([stream, arr]) => ({
          label: `${gradeLabel} · ${stream}`,
          stream,
          mean: Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10
        }))
        .sort((a, b) => b.mean - a.mean);
      laMeansByGrade[gradeLabel] = [...laTotals.entries()]
        .map(([la, arr]) => ({
          la,
          mean: Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10
        }))
        .sort((a, b) => a.la.localeCompare(b.la));
    });

  let laMeans = [];
  if (listJson.la_means && typeof listJson.la_means === "object" && !Array.isArray(listJson.la_means)) {
    laMeans = Object.entries(listJson.la_means)
      .filter(([, v]) => v != null && !Number.isNaN(Number(v)))
      .map(([la, mean]) => ({ la, mean: Number(mean) }))
      .sort((a, b) => a.la.localeCompare(b.la));
  } else if (Array.isArray(listJson.learning_area_analysis)) {
    laMeans = listJson.learning_area_analysis
      .filter((r) => r.mean != null && !Number.isNaN(Number(r.mean)))
      .map((r) => ({ la: r.learning_area, mean: Number(r.mean) }))
      .sort((a, b) => a.la.localeCompare(b.la));
  }

  let streamMeans = [];
  if (listJson.stream_means && typeof listJson.stream_means === "object" && !Array.isArray(listJson.stream_means)) {
    streamMeans = Object.entries(listJson.stream_means)
      .filter(([, v]) => v != null && !Number.isNaN(Number(v)))
      .map(([label, mean]) => ({ label, mean: Number(mean) }))
      .sort((a, b) => b.mean - a.mean);
  } else if (Array.isArray(listJson.grade_stream_analysis)) {
    streamMeans = listJson.grade_stream_analysis
      .filter((r) => r.mean != null && !Number.isNaN(Number(r.mean)))
      .map((r) => ({
        label: `${formatGradeDisplay(r.grade)} · ${r.stream || "—"}`,
        mean: Number(r.mean)
      }))
      .sort((a, b) => b.mean - a.mean);
  } else {
    streamMeans = Object.values(streamMeansByGrade).flat();
  }

  return {
    schoolMean,
    byGrade,
    top3ByGrade,
    laMeans,
    streamMeans,
    laMeansByGrade,
    streamMeansByGrade,
    entries
  };
}

async function loadMeritPerformanceForBatch(query, institutionId, batchNumber) {
  const batch = await safeRow(
    query,
    `SELECT id, batch_number, exam_session, term, academic_year
     FROM exam_batch_numbers
     WHERE institution_id = ? AND batch_number = ?
     LIMIT 1`,
    [institutionId, batchNumber]
  );
  if (!batch?.id) return null;

  const meritRows = await safeQuery(
    query,
    `SELECT list_json, grade FROM exam_merit_lists
     WHERE institution_id = ? AND batch_id = ?
     ORDER BY id ASC`,
    [institutionId, batch.id]
  );

  const entries = [];
  meritRows.forEach((row) => {
    const listJson = parseMarksJson(row.list_json);
    (listJson?.entries || []).forEach((e) => entries.push(e));
  });

  if (!entries.length) {
    const rd = await safeRow(
      query,
      `SELECT payload_json FROM exam_result_database
       WHERE institution_id = ? AND batch_number = ?
       ORDER BY id DESC LIMIT 1`,
      [institutionId, batchNumber]
    );
    const payload = parseMarksJson(rd?.payload_json);
    if (payload?.entries?.length) {
      payload.entries.forEach((e) => entries.push(e));
    }
  }

  if (!entries.length) {
    const modRow = await safeRow(
      query,
      `SELECT marks_json FROM exam_moderation_batches
       WHERE institution_id = ? AND batch_id = ? LIMIT 1`,
      [institutionId, batch.id]
    );
    const learners = parseMarksJson(modRow?.marks_json)?.learners || [];
    learners.forEach((l) => {
      const scored = scoreModerationLearner(l, true);
      if (scored.score == null || scored.score <= 0) return;
      entries.push({
        grade: l.grade,
        stream: l.stream,
        learner_name: l.learner_name,
        mean: scored.score,
        percentage: scored.score,
        total: l.total,
        subject_scores: Object.fromEntries(
          Object.entries(l.subjects || {}).map(([la, sub]) => [la, sub?.marks ?? sub?.display ?? sub?.special_code ?? null])
        )
      });
    });
  }

  if (!entries.length) return null;

  const perf = buildPerformanceFromMeritRow({ list_json: JSON.stringify({ entries }) });
  if (!perf) return null;
  return {
    ...perf,
    batchNumber: batch.batch_number,
    session: batch.exam_session,
    term: batch.term,
    academicYear: batch.academic_year,
    source: "merit_list"
  };
}

async function buildJoelMergedPreviousExam(query, institutionId) {
  const et = await loadMeritPerformanceForBatch(query, institutionId, JOEL_OMINO_ET_BATCH);
  const hs = await loadMeritPerformanceForBatch(query, institutionId, JOEL_OMINO_HS_BATCH);
  if (!et && !hs) return null;

  const byGrade = [];
  const top3ByGrade = {};
  const streamMeans = [];
  const laMeansByGrade = {};
  const streamMeansByGrade = {};
  const gradeMeans = [];

  (et?.byGrade || []).forEach((g) => {
    const n = gradeNumFromLabel(g.grade);
    if (n === 9) return;
    if (n >= 1 && n <= 8) {
      byGrade.push({
        ...g,
        sourceBatch: JOEL_OMINO_ET_BATCH,
        sourceLabel: "End Term 1"
      });
      gradeMeans.push(g.mean);
      if (et.top3ByGrade?.[g.grade]) top3ByGrade[g.grade] = et.top3ByGrade[g.grade];
      if (et.laMeansByGrade?.[g.grade]) laMeansByGrade[g.grade] = et.laMeansByGrade[g.grade];
      if (et.streamMeansByGrade?.[g.grade]) {
        streamMeansByGrade[g.grade] = et.streamMeansByGrade[g.grade];
        streamMeans.push(...et.streamMeansByGrade[g.grade]);
      }
    }
  });

  const g9 = (hs?.byGrade || []).find((g) => gradeNumFromLabel(g.grade) === 9);
  if (g9) {
    const gradeLabel = formatGradeDisplay(g9.grade);
    byGrade.push({
      ...g9,
      grade: gradeLabel,
      sourceBatch: JOEL_OMINO_HS_BATCH,
      sourceLabel: "Head Start"
    });
    gradeMeans.push(g9.mean);
    if (hs.top3ByGrade?.[gradeLabel] || hs.top3ByGrade?.[g9.grade]) {
      top3ByGrade[gradeLabel] = hs.top3ByGrade[gradeLabel] || hs.top3ByGrade[g9.grade];
    }
    if (hs.laMeansByGrade?.[gradeLabel] || hs.laMeansByGrade?.[g9.grade]) {
      laMeansByGrade[gradeLabel] = hs.laMeansByGrade[gradeLabel] || hs.laMeansByGrade[g9.grade];
    }
    const hsStreams = hs.streamMeansByGrade?.[gradeLabel] || hs.streamMeansByGrade?.[g9.grade] || [];
    streamMeansByGrade[gradeLabel] = hsStreams;
    streamMeans.push(...hsStreams);
  }

  byGrade.sort((a, b) => gradeNumFromLabel(b.grade) - gradeNumFromLabel(a.grade));

  return {
    schoolMean: gradeMeans.length
      ? Math.round((gradeMeans.reduce((a, b) => a + b, 0) / gradeMeans.length) * 10) / 10
      : 0,
    byGrade,
    batchNumber: `ET Gr1–8 · HS Gr9`,
    session: et?.session || hs?.session || "",
    term: et?.term || hs?.term || "",
    academicYear: et?.academicYear || hs?.academicYear || "",
    source: "merit_list_merged",
    top3ByGrade,
    laMeans: [...(et?.laMeans || []), ...(hs?.laMeans || [])],
    streamMeans,
    laMeansByGrade,
    streamMeansByGrade,
    etPerformance: et,
    hsPerformance: hs
  };
}

function resolveJoelPreviousForGrade(grade, etPrev, hsPrev) {
  const n = gradeNumFromLabel(grade);
  if (n === 9) {
    return {
      perf: hsPrev,
      sourceLabel: "Head Start",
      sourceBatch: JOEL_OMINO_HS_BATCH
    };
  }
  return {
    perf: etPrev,
    sourceLabel: "End Term 1",
    sourceBatch: JOEL_OMINO_ET_BATCH
  };
}

async function buildCurrentExamPerformance(query, institutionId, opts = {}) {
  const isJoel = await isJoelOminoInstitution(query, institutionId);
  let batches;
  if (opts.batchId) {
    batches = await safeQuery(
      query,
      `SELECT id, batch_number, grade, exam_session, term, academic_year, status, updated_at
       FROM exam_batch_numbers WHERE institution_id = ? AND id = ?`,
      [institutionId, opts.batchId]
    );
  } else {
    const batchParams = [institutionId];
    let batchSql = `SELECT id, batch_number, grade, exam_session, term, academic_year, status, updated_at
       FROM exam_batch_numbers WHERE institution_id = ?`;
    if (opts.academicYear) batchSql += sqlAcademicYearMatch("academic_year", opts.academicYear, batchParams);
    if (opts.term) batchSql += sqlTermMatch("term", opts.term, batchParams);
    batchSql += " ORDER BY updated_at DESC LIMIT 30";
    batches = await safeQuery(query, batchSql, batchParams);
  }
  const activeOnly = batches.filter((b) => String(b.status || "").toLowerCase() === "active");
  const sorted = sortActiveExamBatches(activeOnly.length ? activeOnly : batches);
  const currentBatch = opts.batchId
    ? sorted[0]
    : await pickPrimaryActiveBatchWithMarks(query, institutionId, sorted);
  if (!currentBatch) return null;

  let learners = [];
  const modRow = await safeRow(
    query,
    `SELECT marks_json FROM exam_moderation_batches WHERE institution_id = ? AND batch_id = ? LIMIT 1`,
    [institutionId, currentBatch.id]
  );
  learners = parseMarksJson(modRow?.marks_json)?.learners || [];

  if (!learners.length) {
    const markRows = await safeQuery(
      query,
      `SELECT m.learner_id, m.learning_area, m.marks, m.special_code,
              COALESCE(c.learner_name, l.full_name) AS learner_name,
              COALESCE(NULLIF(TRIM(c.grade), ''), l.grade) AS grade,
              COALESCE(NULLIF(TRIM(c.stream), ''), l.stream) AS stream
       FROM exam_marks_records m
       INNER JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       LEFT JOIN exam_candidate_registrations c ON c.learner_id = m.learner_id AND c.batch_id = m.batch_id
       WHERE m.institution_id = ? AND m.batch_id = ?
         AND ${sqlMarkFilledNonEmpty("m")}`,
      [institutionId, currentBatch.id]
    );
    const byLearner = new Map();
    markRows.forEach((r) => {
      const lid = r.learner_id;
      if (!byLearner.has(lid)) {
        byLearner.set(lid, {
          learner_id: lid,
          learner_name: r.learner_name,
          grade: r.grade,
          stream: r.stream,
          subjects: {},
          total: 0
        });
      }
      const row = byLearner.get(lid);
      const code = String(r.special_code || "").toUpperCase();
      row.subjects[r.learning_area] = isSpecialMarkCode(code)
        ? { marks: null, display: code, special_code: code }
        : { marks: r.marks };
      if (r.marks != null && r.marks !== "" && !isSpecialMarkCode(code)) {
        row.total += Number(r.marks) || 0;
      }
    });
    learners = [...byLearner.values()];
  }

  if (!learners.length) {
    return {
      batchNumber: currentBatch.batch_number,
      session: currentBatch.exam_session,
      term: currentBatch.term,
      academicYear: currentBatch.academic_year,
      pending: true,
      pendingMessage: "Exam performance not yet available — marks entry or moderation pending.",
      schoolMean: null,
      byGrade: [],
      top3ByGrade: {},
      streamMeans: [],
      laMeans: [],
      laMeansByGrade: {},
      laMeansByStreamGrade: {},
      previousComparison: null,
      source: "pending"
    };
  }

  const byGrade = new Map();
  learners.forEach((l) => {
    const g = l.grade || "Unassigned";
    if (!byGrade.has(g)) byGrade.set(g, []);
    byGrade.get(g).push(l);
  });

  const byGradeOut = [];
  const top3ByGrade = {};
  const streamMeans = [];
  const laTotals = new Map();
  const laMeansByGrade = {};
  const laMeansByStreamGrade = {};

  [...byGrade.entries()]
    .sort((a, b) => gradeNumFromLabel(b[0]) - gradeNumFromLabel(a[0]))
    .forEach(([grade, list]) => {
      const scored = list.map((l) => {
        const scoredRow = scoreModerationLearner(l, isJoel);
        const directMean = Number(l.mean_pct ?? l.percentage ?? l.mean ?? 0);
        const score = scoredRow.score != null && scoredRow.score > 0
          ? scoredRow.score
          : (Number.isFinite(directMean) && directMean > 0 ? directMean : null);
        return { ...l, ...scoredRow, score };
      });
      const sorted = scored.slice().sort((a, b) =>
        (b.score ?? -1) - (a.score ?? -1)
        || Number(b.total || 0) - Number(a.total || 0)
      );
      const validScores = scored.map((l) => l.score).filter((v) => v != null && v > 0);
      byGradeOut.push({
        grade,
        mean: validScores.length
          ? Math.round((validScores.reduce((a, b) => a + b, 0) / validScores.length) * 10) / 10
          : 0,
        learners: list.length
      });
      top3ByGrade[grade] = sorted.filter((l) => l.score != null && l.score > 0).slice(0, 3).map((l) => ({
        name: l.learner_name,
        stream: l.stream || "—",
        total: l.total ?? 0,
        mean: l.score
      }));

      const gradeLaTotals = new Map();
      const byStream = new Map();
      scored.forEach((l) => {
        const sk = `${grade} · ${l.stream || "—"}`;
        if (!byStream.has(sk)) byStream.set(sk, []);
        if (l.score != null && l.score > 0) byStream.get(sk).push(l.score);

        const streamLaKey = sk;
        if (!laMeansByStreamGrade[streamLaKey]) laMeansByStreamGrade[streamLaKey] = new Map();

        if (isJoel) {
          (l.joelRow?.laTotals || []).forEach(({ la, value }) => {
            const v = Number(value);
            if (!Number.isFinite(v) || v <= 0) return;
            if (!laTotals.has(la)) laTotals.set(la, []);
            laTotals.get(la).push(v);
            if (!gradeLaTotals.has(la)) gradeLaTotals.set(la, []);
            gradeLaTotals.get(la).push(v);
            if (!laMeansByStreamGrade[streamLaKey].has(la)) laMeansByStreamGrade[streamLaKey].set(la, []);
            laMeansByStreamGrade[streamLaKey].get(la).push(v);
          });
        } else {
          Object.entries(l.subjects || {}).forEach(([la, sub]) => {
            const v = Number(sub?.marks ?? sub?.display ?? NaN);
            if (Number.isNaN(v) || v <= 0) return;
            if (!laTotals.has(la)) laTotals.set(la, []);
            laTotals.get(la).push(v);
            if (!gradeLaTotals.has(la)) gradeLaTotals.set(la, []);
            gradeLaTotals.get(la).push(v);
            if (!laMeansByStreamGrade[streamLaKey].has(la)) laMeansByStreamGrade[streamLaKey].set(la, []);
            laMeansByStreamGrade[streamLaKey].get(la).push(v);
          });
        }
      });
      byStream.forEach((arr, label) => {
        if (!arr.length) return;
        streamMeans.push({
          label,
          mean: Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10
        });
      });
      laMeansByGrade[grade] = [...gradeLaTotals.entries()]
        .map(([la, arr]) => ({
          la,
          mean: Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10
        }))
        .sort((a, b) => a.la.localeCompare(b.la));
    });

  const laMeans = [...laTotals.entries()]
    .map(([la, arr]) => ({
      la,
      mean: Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10
    }))
    .sort((a, b) => a.la.localeCompare(b.la));

  const laMeansByStreamGradeOut = {};
  Object.entries(laMeansByStreamGrade).forEach(([label, laMap]) => {
    laMeansByStreamGradeOut[label] = [...laMap.entries()]
      .map(([la, arr]) => ({
        la,
        mean: Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10
      }))
      .sort((a, b) => a.la.localeCompare(b.la));
  });

  const schoolMean = byGradeOut.length
    ? Math.round((byGradeOut.reduce((a, g) => a + g.mean, 0) / byGradeOut.length) * 10) / 10
    : 0;

  let etPrev = null;
  let hsPrev = null;
  let previousExam = null;
  if (!opts.skipPrevious) {
    if (isJoel) {
      etPrev = await loadMeritPerformanceForBatch(query, institutionId, JOEL_OMINO_ET_BATCH);
      hsPrev = await loadMeritPerformanceForBatch(query, institutionId, JOEL_OMINO_HS_BATCH);
      previousExam = await buildJoelMergedPreviousExam(query, institutionId);
    } else {
      previousExam = await buildLastExamPerformance(query, institutionId);
    }
  }

  let previousComparison = null;
  if (!opts.skipPrevious && (previousExam || etPrev || hsPrev)) {
    const prevSchoolMeans = [];
    if (isJoel) {
      (etPrev?.byGrade || []).forEach((g) => {
        const n = gradeNumFromLabel(g.grade);
        if (n >= 1 && n <= 8 && g.mean > 0) prevSchoolMeans.push(g.mean);
      });
      const g9 = (hsPrev?.byGrade || []).find((g) => gradeNumFromLabel(g.grade) === 9);
      if (g9?.mean > 0) prevSchoolMeans.push(g9.mean);
    } else if (previousExam?.schoolMean > 0) {
      prevSchoolMeans.push(previousExam.schoolMean);
    }
    const prevSchoolMean = prevSchoolMeans.length
      ? Math.round((prevSchoolMeans.reduce((a, b) => a + b, 0) / prevSchoolMeans.length) * 10) / 10
      : Number(previousExam?.schoolMean || 0);
    const schoolMeanDelta = Math.round((schoolMean - prevSchoolMean) * 10) / 10;

    previousComparison = {
      batchNumber: isJoel ? `ET Gr1–8 · HS Gr9` : previousExam?.batchNumber,
      schoolMeanDelta,
      schoolTrend: meanTrend(schoolMeanDelta),
      previousSchoolMean: prevSchoolMean,
      byGrade: Object.fromEntries(
        byGradeOut.map((g) => {
          const { perf, sourceLabel, sourceBatch } = isJoel
            ? resolveJoelPreviousForGrade(g.grade, etPrev, hsPrev)
            : { perf: previousExam, sourceLabel: previousExam?.session || "Previous", sourceBatch: previousExam?.batchNumber };
          const gradeLabel = formatGradeDisplay(g.grade);
          const prevGrade = (perf?.byGrade || []).find((pg) => gradeLabelsMatch(pg.grade, g.grade));
          const prevMean = Number(prevGrade?.mean || 0);
          const meanDelta = Math.round((g.mean - prevMean) * 10) / 10;
          return [g.grade, {
            meanDelta,
            previousMean: prevMean,
            trend: meanTrend(meanDelta),
            sourceLabel,
            sourceBatch
          }];
        })
      ),
      streamMeans: Object.fromEntries(
        streamMeans.map((s) => {
          const gradePart = String(s.label || "").split(/\s*[·\-–—]\s*/)[0] || "";
          const { perf } = isJoel
            ? resolveJoelPreviousForGrade(gradePart, etPrev, hsPrev)
            : { perf: previousExam };
          const gradeLabel = formatGradeDisplay(gradePart);
          const prevStreams = perf?.streamMeansByGrade?.[gradeLabel]
            || (perf?.streamMeans || []).filter((ps) => gradeLabelsMatch(String(ps.label).split(/\s*[·\-–—]\s*/)[0], gradePart));
          const prevStream = prevStreams.find((ps) => normalizeStreamKey(ps.label) === normalizeStreamKey(s.label))
            || prevStreams.find((ps) => clean(ps.stream).toLowerCase() === clean(String(s.label).split(/\s*[·\-–—]\s*/).slice(1).join(" · ")).toLowerCase());
          const prevMean = Number(prevStream?.mean || 0);
          const meanDelta = Math.round((s.mean - prevMean) * 10) / 10;
          return [s.label, {
            meanDelta,
            previousMean: prevMean,
            trend: meanTrend(meanDelta)
          }];
        })
      ),
      laMeans: Object.fromEntries(
        laMeans.map((l) => {
          let prevMean = 0;
          if (isJoel) {
            const fromEt = etPrev?.laMeans?.find((pl) => laKeysMatch(pl.la, l.la));
            const fromHs = hsPrev?.laMeans?.find((pl) => laKeysMatch(pl.la, l.la));
            prevMean = Number(fromEt?.mean || fromHs?.mean || 0);
          } else {
            prevMean = Number((previousExam?.laMeans || []).find((pl) => laKeysMatch(pl.la, l.la))?.mean || 0);
          }
          const meanDelta = Math.round((l.mean - prevMean) * 10) / 10;
          return [l.la, {
            meanDelta,
            previousMean: prevMean,
            trend: meanTrend(meanDelta)
          }];
        })
      ),
      laMeansByGrade: Object.fromEntries(
        byGradeOut.map((g) => {
          const gradeLas = laMeansByGrade[g.grade] || [];
          const { perf } = isJoel
            ? resolveJoelPreviousForGrade(g.grade, etPrev, hsPrev)
            : { perf: previousExam };
          const prevLas = perf?.laMeansByGrade?.[formatGradeDisplay(g.grade)] || [];
          return [g.grade, Object.fromEntries(
            gradeLas.map((l) => {
              const prevLa = prevLas.find((pl) => laKeysMatch(pl.la, l.la));
              const prevMean = Number(prevLa?.mean || 0);
              const meanDelta = Math.round((l.mean - prevMean) * 10) / 10;
              return [l.la, { meanDelta, previousMean: prevMean, trend: meanTrend(meanDelta) }];
            })
          )];
        })
      )
    };
  }

  const entryProgressRaw = await buildMarksEntryProgress(query, institutionId);
  const learnersAssessed = learners.filter((l) => {
    const scored = scoreModerationLearner(l, isJoel);
    return scored.score != null && scored.score > 0;
  }).length;

  return {
    batchNumber: currentBatch.batch_number,
    session: currentBatch.exam_session,
    term: currentBatch.term,
    academicYear: currentBatch.academic_year,
    schoolMean,
    byGrade: byGradeOut,
    top3ByGrade,
    streamMeans,
    laMeans,
    laMeansByGrade,
    laMeansByStreamGrade: laMeansByStreamGradeOut,
    previousComparison,
    entryProgress: {
      filled: entryProgressRaw.filled,
      expected: entryProgressRaw.expected,
      pct: entryProgressRaw.pct,
      teacherCount: entryProgressRaw.teacherCount
    },
    learnersAssessed,
    learnersTotal: learners.length,
    gradesWithMeans: byGradeOut.filter((g) => g.mean > 0).length
  };
}

function parseAuthJson(raw, fallback = []) {
  if (!raw) return fallback;
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

function gradeMatchesAuthScope(authGrades, grade) {
  const grades = authGrades || [];
  if (!grades.length || grades.some((g) => /^all$/i.test(String(g)))) return true;
  const g = clean(grade).toLowerCase();
  if (!g) return true;
  return grades.some((item) => {
    const a = clean(item).toLowerCase();
    return a === g || g.includes(a) || a.includes(g);
  });
}

function streamMatchesAuthScope(authStreams, stream) {
  const streams = authStreams || [];
  if (!streams.length || streams.some((s) => /^all$/i.test(String(s)))) return true;
  const s = clean(stream).toLowerCase();
  if (!s) return true;
  return streams.some((item) => clean(item).toLowerCase() === s);
}

async function isJoelOminoInstitution(query, institutionId) {
  if (Number(institutionId) === 3) return true;
  const row = await safeRow(
    query,
    `SELECT institution_name, institution_code FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  );
  const name = String(row.institution_name || "").toLowerCase();
  const code = String(row.institution_code || "");
  return name.includes("joel omino") || /042\/CS\/001/i.test(code);
}

async function buildLastExamPerformance(query, institutionId) {
  const isJoel = await isJoelOminoInstitution(query, institutionId);
  if (isJoel) {
    return buildJoelMergedPreviousExam(query, institutionId);
  }

  const meritRows = await safeQuery(
    query,
    `SELECT b.id, b.batch_number, b.exam_session, b.term, b.academic_year, ml.list_json, ml.generated_at
     FROM exam_merit_lists ml
     INNER JOIN exam_batch_numbers b ON b.id = ml.batch_id AND b.institution_id = ml.institution_id
     WHERE ml.institution_id = ?
     ORDER BY ml.generated_at DESC, ml.id DESC`,
    [institutionId]
  );
  if (!meritRows.length) return null;

  const selected = meritRows.find((r) => !/MT-ALL/i.test(String(r.batch_number || ""))) || meritRows[0];
  if (!selected) return null;

  const perf = buildPerformanceFromMeritRow(selected);
  if (!perf) return null;

  return {
    ...perf,
    batchNumber: selected.batch_number,
    session: selected.exam_session,
    term: selected.term,
    academicYear: selected.academic_year,
    source: "merit_list"
  };
}

async function resolveActiveMarksEntryBatch(query, institutionId) {
  const batches = await safeQuery(
    query,
    `SELECT id, batch_number, status, updated_at, exam_session, term, academic_year
     FROM exam_batch_numbers
     WHERE institution_id = ? AND status = 'active'
     ORDER BY updated_at DESC, id DESC`,
    [institutionId]
  );
  if (!batches.length) {
    return safeRow(
      query,
      `SELECT id, batch_number FROM exam_batch_numbers
       WHERE institution_id = ? ORDER BY updated_at DESC, id DESC LIMIT 1`,
      [institutionId]
    );
  }
  const sorted = sortActiveExamBatches(batches);
  return pickPrimaryActiveBatch(sorted) || sorted[0];
}

async function buildMarksEntryProgress(query, institutionId, scope = {}) {
  const { userId = 0, staffName = "" } = scope;
  const activeBatch = await resolveActiveMarksEntryBatch(query, institutionId);
  if (!activeBatch?.id) {
    return { batchNumber: null, expected: 0, filled: 0, pct: 0, teachers: [] };
  }

  const batchId = activeBatch.id;
  const rollRows = await safeQuery(
    query,
    `SELECT learner_id, grade, stream FROM exam_candidate_registrations
     WHERE institution_id = ? AND batch_id = ? AND status IN ('registered','confirmed')`,
    [institutionId, batchId]
  );

  const authRows = await safeQuery(
    query,
    `SELECT id, user_id, staff_name, role_type, grades_json, streams_json, learning_areas_json
     FROM exam_entry_authorizations
     WHERE institution_id = ? AND batch_id = ?
     ORDER BY staff_name ASC, id ASC`,
    [institutionId, batchId]
  );

  let filteredAuths = authRows.filter((a) => {
    const rtype = String(a.role_type || "").toLowerCase();
    if (rtype === "system" && !clean(a.staff_name)) return false;
    return Boolean(clean(a.staff_name)) || Number(a.user_id) > 0;
  });

  if (userId || staffName) {
    filteredAuths = filteredAuths.filter((a) => {
      if (userId && Number(a.user_id) === Number(userId)) return true;
      if (staffName && clean(a.staff_name).toLowerCase() === clean(staffName).toLowerCase()) return true;
      return false;
    });
  }

  const markRows = await safeQuery(
    query,
    `SELECT learner_id, learning_area, marks, special_code
     FROM exam_marks_records
     WHERE institution_id = ? AND batch_id = ?`,
    [institutionId, batchId]
  );

  const filledSet = new Set();
  markRows.forEach((m) => {
    const hasMark = m.marks != null && String(m.marks).trim() !== "";
    const hasCode = isSpecialMarkCode(m.special_code);
    if (hasMark || hasCode) {
      filledSet.add(`${m.learner_id}|${normalizeLaKey(m.learning_area)}`);
    }
  });

  const expectedSet = new Set();
  const teacherMap = new Map();

  filteredAuths.forEach((auth) => {
    const grades = parseAuthJson(auth.grades_json);
    const streams = parseAuthJson(auth.streams_json);
    const learningAreas = parseAuthJson(auth.learning_areas_json);
    const staffLabel = clean(auth.staff_name) || (Number(auth.user_id) > 0 ? `Staff #${Number(auth.user_id)}` : "—");

    let bucketRef = findTeacherBucket(teacherMap, auth);
    if (!bucketRef) {
      const staffKey = Number(auth.user_id) > 0
        ? `u:${Number(auth.user_id)}`
        : `n:${clean(auth.staff_name).toLowerCase()}`;
      teacherMap.set(staffKey, {
        staffName: staffLabel,
        expected: 0,
        filled: 0,
        learningAreas: new Set(),
        grades: new Set(),
        streams: new Set()
      });
      bucketRef = { key: staffKey, bucket: teacherMap.get(staffKey) };
    }
    const bucket = bucketRef.bucket;
    grades.forEach((g) => bucket.grades.add(clean(g)));
    streams.forEach((s) => bucket.streams.add(clean(s)));
    learningAreas.forEach((la) => bucket.learningAreas.add(clean(la)));

    if (!learningAreas.length) return;

    const matchingLearners = rollRows.filter(
      (l) => gradeMatchesAuthScope(grades, l.grade) && streamMatchesAuthScope(streams, l.stream)
    );

    matchingLearners.forEach((l) => {
      learningAreas.forEach((la) => {
        const key = `${l.learner_id}|${normalizeLaKey(la)}`;
        expectedSet.add(key);
        bucket.expected += 1;
        if (filledSetHas(filledSet, l.learner_id, la)) {
          bucket.filled += 1;
        }
      });
    });
  });

  const teachers = [...teacherMap.values()]
    .map((t) => ({
      staffName: t.staffName,
      expected: t.expected,
      filled: t.filled,
      pct: t.expected ? Math.round((t.filled / t.expected) * 1000) / 10 : 0,
      learningAreas: [...t.learningAreas],
      grades: [...t.grades],
      streams: [...t.streams]
    }))
    .sort((a, b) => String(a.staffName).localeCompare(String(b.staffName)));

  const expected = expectedSet.size;
  const filled = [...expectedSet].filter((k) => {
    const [learnerId, laKey] = k.split("|");
    return filledSetHas(filledSet, learnerId, laKey);
  }).length;

  return {
    batchNumber: activeBatch.batch_number,
    expected,
    filled,
    pct: expected ? Math.round((filled / expected) * 1000) / 10 : 0,
    teachers,
    teacherCount: teachers.length,
    refreshedAt: new Date().toISOString()
  };
}

function clean(v) {
  return v == null ? "" : String(v).trim();
}

function normalizeLaKey(name) {
  return clean(name).toLowerCase().replace(/\s+&\s+/g, " and ").replace(/\s+/g, " ").trim();
}

function laKeysMatch(a, b) {
  const na = normalizeLaKey(a);
  const nb = normalizeLaKey(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.includes(nb) || nb.includes(na)) return true;
  if (/(math|mathematics)/.test(na) && /(math|mathematics)/.test(nb)) return true;
  if (/english/.test(na) && /english/.test(nb)) return true;
  if (/kiswahili/.test(na) && /kiswahili/.test(nb)) return true;
  if (/integrated\s*science/.test(na) && /integrated\s*science/.test(nb)) return true;
  if (/social/.test(na) && /social/.test(nb)) return true;
  if (/agriculture/.test(na) && /agriculture/.test(nb)) return true;
  if (/religious|cre\b/.test(na) && /religious|cre\b/.test(nb)) return true;
  return false;
}

function staffNameTokens(name) {
  return clean(name).toLowerCase().split(/[\s\-–—/]+/).filter((t) => t.length > 1);
}

function staffNamesMatch(a, b) {
  const aa = clean(a).toLowerCase();
  const bb = clean(b).toLowerCase();
  if (!aa || !bb) return false;
  if (aa === bb) return true;
  const ta = staffNameTokens(a);
  const tb = staffNameTokens(b);
  if (!ta.length || !tb.length) return false;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  return short.every((t) => long.some((l) => l === t || l.startsWith(t) || t.startsWith(l)));
}

function filledSetHas(filledSet, learnerId, la) {
  const direct = `${learnerId}|${normalizeLaKey(la)}`;
  if (filledSet.has(direct)) return true;
  const prefix = `${learnerId}|`;
  for (const key of filledSet) {
    if (!key.startsWith(prefix)) continue;
    const filledLa = key.slice(prefix.length);
    if (laKeysMatch(filledLa, la)) return true;
  }
  return false;
}

function findTeacherBucket(teacherMap, auth) {
  const userId = Number(auth.user_id);
  if (userId > 0) {
    const key = `u:${userId}`;
    if (teacherMap.has(key)) return { key, bucket: teacherMap.get(key) };
  }
  const name = clean(auth.staff_name);
  const nameKey = `n:${name.toLowerCase()}`;
  if (name && teacherMap.has(nameKey)) return { key: nameKey, bucket: teacherMap.get(nameKey) };
  for (const [key, bucket] of teacherMap) {
    if (staffNamesMatch(bucket.staffName, name)) return { key, bucket };
  }
  return null;
}

function parseNationalDashboardFilters(req) {
  const institutionId = Number(req.query?.institution_id || 0) || null;
  const academicYear = clean(req.query?.academic_year || "");
  const term = clean(req.query?.term_name || req.query?.term || "");
  return { institutionId, academicYear, term };
}

function termNumberFromLabel(term = "") {
  const t = clean(term).toLowerCase();
  if (t.includes("one") || t.includes("1")) return "1";
  if (t.includes("two") || t.includes("2")) return "2";
  if (t.includes("three") || t.includes("3")) return "3";
  return "";
}

function sqlTermMatch(column, term, params) {
  if (!term) return "";
  const num = termNumberFromLabel(term);
  params.push(term);
  if (num) {
    params.push(`Term ${num}`, `Term ${num}`, `%term ${num}%`, `%term${num}%`);
    return ` AND (
      LOWER(TRIM(${column})) = LOWER(?)
      OR LOWER(TRIM(${column})) = LOWER(?)
      OR LOWER(TRIM(${column})) = LOWER(?)
      OR LOWER(TRIM(${column})) LIKE LOWER(?)
      OR LOWER(TRIM(${column})) LIKE LOWER(?)
    )`;
  }
  return ` AND LOWER(TRIM(${column})) = LOWER(?) `;
}

function sqlAcademicYearMatch(column, academicYear, params) {
  if (!academicYear) return "";
  params.push(academicYear);
  return ` AND ${column} = ? `;
}

function academicYearStartYear(academicYear = "") {
  const m = String(academicYear || "").match(/^(\d{4})/);
  return m ? Number(m[1]) : null;
}

const DASHBOARD_DATA_MIN_START_YEAR = 2026;

function dashboardYearHasData(academicYear = "") {
  const start = academicYearStartYear(academicYear);
  if (!start) return true;
  return start >= DASHBOARD_DATA_MIN_START_YEAR;
}

function buildExportPrintMeta(req) {
  const user = req.user || {};
  return {
    printed_by: clean(user.full_name || user.username || "System User"),
    printed_by_title: clean(user.job_title || user.designation || ""),
    printed_by_role: clean(user.role || ""),
    printed_at: formatPrintTimestamp(new Date())
  };
}

function clockPeriodLabel(period = {}) {
  const type = String(period.periodType || "day").toLowerCase();
  const start = period.startDate || "";
  const end = period.endDate || start;
  if (type === "day") return `Day · ${start}`;
  if (type === "week") return `Week · ${start} — ${end}`;
  if (type === "month") return `Month · ${start} — ${end}`;
  if (type === "term") return `Term · ${start} — ${end}`;
  if (type === "year") return `Year · ${start} — ${end}`;
  return `${start}${end !== start ? ` — ${end}` : ""}`;
}

function enumerateClockDays(startDate, endDate) {
  const days = [];
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return days;
  const cursor = new Date(start);
  while (cursor <= end) {
    days.push(formatIsoDateOnly(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function sqlLearnerTermJoinedMatch(term, params) {
  if (!term) return "";
  const num = termNumberFromLabel(term);
  params.push(term);
  if (num) {
    params.push(`Term ${num}`, `Term ${num}`, `%term ${num}%`, `%term${num}%`);
    return ` AND (
      LOWER(TRIM(l.term_joined)) = LOWER(?)
      OR LOWER(TRIM(l.term_joined)) = LOWER(?)
      OR LOWER(TRIM(l.term_joined)) LIKE LOWER(?)
      OR LOWER(TRIM(l.term_joined)) LIKE LOWER(?)
    )`;
  }
  return ` AND LOWER(TRIM(l.term_joined)) = LOWER(?) `;
}

/** Active learners only — excludes transferred, alumni, deceased, suspended, inactive. */
function sqlActiveLearnersClause(alias = "l") {
  return ` AND LOWER(COALESCE(${alias}.status,'active')) IN ('active','in session','continuing')
           AND LOWER(COALESCE(${alias}.conduct_status,'')) NOT IN ('transferred','expelled','suspended') `;
}

function sqlLearnerGradeExpr(alias = "l") {
  return `COALESCE(NULLIF(TRIM(${alias}.grade), ''), NULLIF(TRIM(${alias}.form_name), ''), 'Unassigned')`;
}

function sqlLearnerStreamExpr(alias = "l") {
  return `COALESCE(NULLIF(TRIM(${alias}.stream), ''), '—')`;
}

function sqlTeacherCategoryExpr(alias = "tp") {
  return `COALESCE(NULLIF(TRIM(${alias}.category), ''), 'General')`;
}

function sqlTeacherLaExpr(alias = "tp") {
  return `COALESCE(NULLIF(TRIM(${alias}.major_subject), ''), NULLIF(TRIM(${alias}.other_subject), ''), 'Unassigned')`;
}

function formatIsoDateOnly(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function parseClockPeriodRange(periodType = "day", startRaw = "", endRaw = "") {
  const type = String(periodType || "day").toLowerCase();
  let start = clean(startRaw);
  let end = clean(endRaw);
  if (type === "day") {
    if (!start) start = formatIsoDateOnly(new Date());
    end = start;
  } else if (type === "week") {
    if (!start) start = formatIsoDateOnly(new Date());
    const anchor = new Date(start);
    const dow = anchor.getDay();
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(anchor);
    monday.setDate(anchor.getDate() + mondayOffset);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    start = formatIsoDateOnly(monday);
    end = formatIsoDateOnly(sunday);
  } else {
    if (!start) start = formatIsoDateOnly(new Date());
    if (!end) end = start;
    if (start > end) {
      const tmp = start;
      start = end;
      end = tmp;
    }
  }
  return { periodType: type, startDate: start, endDate: end };
}

async function resolvePrincipalHoiName(query, institutionId) {
  if (!institutionId) return "Principal / HOI";
  const row = await safeRow(
    query,
    `SELECT full_name FROM users
     WHERE institution_id = ? AND is_active = 1
       AND (
         UPPER(COALESCE(role,'')) LIKE '%HEAD%'
         OR UPPER(COALESCE(role,'')) LIKE '%PRINCIPAL%'
         OR UPPER(COALESCE(role,'')) LIKE '%HOI%'
       )
     ORDER BY
       CASE WHEN UPPER(COALESCE(role,'')) LIKE '%HEAD_OF_INSTITUTION%' THEN 0 ELSE 1 END,
       id ASC
     LIMIT 1`,
    [institutionId]
  ).catch(() => null);
  return clean(row?.full_name) || "Principal / HOI";
}

async function resolveClassTeacherName(query, institutionId, grade, stream) {
  if (!institutionId || !grade) return "Class Teacher";
  const params = [institutionId, grade];
  let sql = `SELECT teacher_name FROM teacher_timetable
             WHERE institution_id = ? AND grade = ?`;
  if (stream) {
    sql += " AND (stream = ? OR stream IS NULL OR TRIM(stream) = '' OR stream = 'Main')";
    params.push(stream);
  }
  sql += " GROUP BY teacher_name ORDER BY COUNT(*) DESC LIMIT 1";
  const row = await safeRow(query, sql, params).catch(() => null);
  return clean(row?.teacher_name) || "Class Teacher";
}

function resolveNationalPrinterMeta(user = {}) {
  const role = normalizeRole(user.role || "");
  const name = clean(user.full_name || user.username || "System User");
  if (isSuperSystemDeveloperRole(role) || /SYSTEM_DEVELOPER|SUPER_SYSTEM/i.test(role)) {
    return { name, role: "Super System Developer" };
  }
  if (/MINISTRY|MOE|FDJSE/i.test(role)) {
    return { name, role: "Ministry of Education" };
  }
  if (/TSC|TEACHERS_SERVICE/i.test(role)) {
    return { name, role: "Teachers Service Commission" };
  }
  return null;
}

async function buildExportSignatory(req, query, institutionId, kind = "institution") {
  const principalName = await resolvePrincipalHoiName(query, institutionId);
  const national = resolveNationalPrinterMeta(req.user || {});
  const grade = clean(req.query?.grade || "");
  const stream = clean(req.query?.stream || "");

  if (kind === "misconduct") {
    if (national) {
      return {
        layout: "triple",
        leftName: principalName,
        leftRole: "Principal / Head of Institution",
        centerName: national.name,
        centerRole: national.role,
        rightLabel: "Institution Stamp"
      };
    }
    return {
      layout: "center-stamp",
      centerName: principalName,
      centerRole: "Principal / Head of Institution",
      rightLabel: "Institution Stamp"
    };
  }

  if (kind === "daily-register-class") {
    const classTeacher = await resolveClassTeacherName(query, institutionId, grade, stream);
    return {
      layout: "class-register",
      leftName: classTeacher,
      leftRole: "Class Teacher",
      centerName: principalName,
      centerRole: "Principal / Head of Institution",
      rightLabel: "Institution Stamp"
    };
  }

  if (kind === "daily-register-full") {
    return {
      layout: "hoi-stamp",
      leftName: principalName,
      leftRole: "Principal / Head of Institution",
      rightLabel: "Institution Stamp"
    };
  }

  if (national) {
    return {
      layout: "triple",
      leftName: principalName,
      leftRole: "Principal / Head of Institution",
      centerName: national.name,
      centerRole: national.role,
      rightLabel: "Institution Stamp"
    };
  }

  return {
    layout: "hoi-stamp",
    leftName: principalName,
    leftRole: "Principal / Head of Institution",
    rightLabel: "Institution Stamp"
  };
}

async function letterheadExport(res, req, query, institutionId, options = {}) {
  const signatoryKind = options.signatoryKind || "institution";
  const signatoryFooter = options.signatoryFooter || await buildExportSignatory(req, query, institutionId, signatoryKind);
  return sendLetterheadDocumentPdf(res, {
    ...options,
    signatoryFooter,
    printMeta: options.printMeta !== false ? (options.printMeta || buildExportPrintMeta(req)) : null
  });
}

/** staff_lesson_allocations column compatibility (teacher_key / teacher_profile_id). */
function sqlStaffLessonTeacherMatch(slaAlias, tpAlias) {
  return `(
    ${slaAlias}.teacher_profile_id = ${tpAlias}.id
    OR ${slaAlias}.teacher_key = CONCAT('tp:', ${tpAlias}.id)
    OR LOWER(TRIM(COALESCE(${slaAlias}.teacher_name, ''))) LIKE CONCAT('%', LOWER(TRIM(${tpAlias}.full_name)), '%')
    OR LOWER(TRIM(${tpAlias}.full_name)) LIKE CONCAT('%', LOWER(TRIM(COALESCE(${slaAlias}.teacher_name, ''))), '%')
  )`;
}

function sqlStaffLessonDayMatch(slaAlias, dayParam = "?") {
  return `LOWER(COALESCE(${slaAlias}.day_of_week, '')) = LOWER(${dayParam})`;
}

function sqlStaffLessonTeacherNameMatch(slaAlias, nameParam = "?") {
  return `(
    LOWER(TRIM(COALESCE(${slaAlias}.teacher_name, ''))) = LOWER(TRIM(${nameParam}))
    OR LOWER(TRIM(COALESCE(${slaAlias}.teacher_name, ''))) LIKE CONCAT('%', LOWER(TRIM(${nameParam})), '%')
    OR LOWER(TRIM(${nameParam})) LIKE CONCAT('%', LOWER(TRIM(COALESCE(${slaAlias}.teacher_name, ''))), '%')
  )`;
}

function sqlStaffLessonProfileMatch(slaAlias, profileIdParam = "?", keyParam = "?") {
  return `(
    ${slaAlias}.teacher_profile_id = ${profileIdParam}
    OR ${slaAlias}.teacher_key = ${keyParam}
  )`;
}

/** Junior Secondary learning areas (9 core — no Sign Language / Computer Science on dashboard). */
const JUNIOR_SECONDARY_LEARNING_AREAS = [
  "English",
  "Kiswahili",
  "Mathematics",
  "Integrated Science",
  "Social Studies",
  "Religious Education",
  "Creative Arts and Sports",
  "Pre-Technical Studies",
  "Agriculture"
];

const COMPREHENSIVE_ESTABLISHMENT_LEVELS = [
  { key: "play_group", label: "Play Group", match: /play\s*group|pre\s*primary|nursery/i },
  { key: "pp1", label: "PP1", match: /\bpp\s*1\b|\bpp1\b|pre\s*primary\s*1/i },
  { key: "pp2", label: "PP2", match: /\bpp\s*2\b|\bpp2\b|pre\s*primary\s*2/i },
  { key: "lower_primary", label: "Lower Primary", match: /lower\s*primary|grade\s*[1-3]\b|class\s*[1-3]\b/i },
  { key: "upper_primary", label: "Upper Primary", match: /upper\s*primary|grade\s*[4-6]\b|class\s*[4-6]\b/i },
  { key: "junior_secondary", label: "Junior Secondary", match: /junior\s*secondary|grade\s*[7-9]\b|jss|j\.?s\.?s/i },
  { key: "senior_secondary", label: "Senior Secondary", match: /senior\s*secondary|grade\s*1[0-2]\b|form\s*[1-4]\b|sss|s\.?s\.?s/i }
];

function mapTeacherToEstablishmentLevel(category = "", gradeBand = "") {
  const raw = `${category} ${gradeBand}`.trim();
  if (!raw) return "General";
  for (const lvl of COMPREHENSIVE_ESTABLISHMENT_LEVELS) {
    if (lvl.match.test(raw)) return lvl.label;
  }
  if (/lower\s*primary/i.test(raw)) return "Lower Primary";
  if (/upper\s*primary|^primary$/i.test(raw)) return "Upper Primary";
  if (/junior\s*secondary|jss|j\.?s\.?s/i.test(raw)) return "Junior Secondary";
  if (/senior\s*secondary|sss|s\.?s\.?s|form/i.test(raw)) return "Senior Secondary";
  if (/primary/i.test(raw)) return "Upper Primary";
  if (/secondary/i.test(raw)) return "Junior Secondary";
  if (/^teacher$|^general$|^staff$|^tsc$/i.test(String(category).trim())) return "Upper Primary";
  return "Upper Primary";
}

const STANDARD_LEAVE_TYPES = [
  "Annual Leave", "Maternity Leave", "Paternity Leave", "Sick Leave",
  "Study Leave", "Compassionate Leave", "Unpaid Leave", "Other Leave"
];

async function getInstitutionScopeMeta(query, institutionId) {
  if (!institutionId) return { isComprehensive: false, hasSeniorSecondary: true };
  if (await isJoelOminoInstitution(query, institutionId)) {
    return { isComprehensive: true, hasSeniorSecondary: false };
  }
  const row = await safeRow(
    query,
    `SELECT institution_name, category, institution_level FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  );
  const blob = `${row.category || ""} ${row.institution_level || ""} ${row.institution_name || ""}`.toLowerCase();
  const isComprehensive = /comprehensive|primary.*junior|pp1|pp2|play\s*group/i.test(blob)
    && !/senior\s*only|senior\s*secondary\s*only/i.test(blob);
  const hasSeniorSecondary = !isComprehensive
    && /senior\s*secondary|\bsss\b|form\s*[1-4]/i.test(blob);
  return { isComprehensive, hasSeniorSecondary };
}

async function loadStrategicPlanRow(query, institutionId, documentId) {
  await ensureInstitutionAssetTables(query);
  if (documentId) {
    const row = await safeRow(
      query,
      `SELECT id, institution_id, file_name, file_path, mime_type, uploaded_at
       FROM imis_institution_strategic_plans
       WHERE id = ? AND institution_id = ? LIMIT 1`,
      [documentId, institutionId]
    ).catch(() => null);
    if (row?.id) return row;
  }
  const latest = await safeRow(
    query,
    `SELECT id, institution_id, file_name, file_path, mime_type, uploaded_at
     FROM imis_institution_strategic_plans
     WHERE institution_id = ? ORDER BY uploaded_at DESC LIMIT 1`,
    [institutionId]
  ).catch(() => null);
  if (latest?.id) return latest;
  return safeRow(
    query,
    `SELECT id, institution_id, file_name, file_path, mime_type, uploaded_at
     FROM imis_institution_documents
     WHERE institution_id = ? AND LOWER(document_type) IN ('strategic_plan','strategic plan')
     ORDER BY uploaded_at DESC LIMIT 1`,
    [institutionId]
  ).catch(() => null);
}

async function ensureInstitutionAssetTables(query) {
  await query(
    `CREATE TABLE IF NOT EXISTS imis_institution_strategic_plans (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      file_name VARCHAR(255) NOT NULL,
      file_path VARCHAR(512) NOT NULL,
      mime_type VARCHAR(128) NULL,
      uploaded_by INT NULL,
      uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_inst_strategic (institution_id, uploaded_at)
    )`
  ).catch(() => null);
}

async function buildExamPerformanceFromMeritLists(query, institutionId) {
  const batchRows = await safeQuery(
    query,
    `SELECT DISTINCT b.id, b.batch_number, b.grade, b.exam_session, b.term, b.academic_year, b.updated_at
     FROM exam_merit_lists ml
     INNER JOIN exam_batch_numbers b ON b.id = ml.batch_id AND b.institution_id = ml.institution_id
     WHERE ml.institution_id = ?
     ORDER BY b.updated_at DESC, b.id DESC`,
    [institutionId]
  );
  if (!batchRows.length) return null;

  const gradeMap = new Map();
  const batchMeta = [];
  const mergedTop3 = {};
  const mergedStreamMeans = [];
  const mergedLaByGrade = {};
  let learnersAssessed = 0;

  for (const batch of batchRows) {
    const perf = await loadMeritPerformanceForBatch(query, institutionId, batch.batch_number);
    if (!perf?.byGrade?.length) continue;
    batchMeta.push({
      grade: batch.grade || "All",
      batch_number: batch.batch_number,
      session: batch.exam_session || perf.session,
      term: batch.term || perf.term,
      academic_year: batch.academic_year || perf.academicYear,
      learners_sat: perf.entries?.length || perf.byGrade.reduce((a, g) => a + (g.entries || g.learners || 0), 0)
    });
    perf.byGrade.forEach((g) => {
      const gn = gradeNumFromLabel(g.grade);
      const key = gn > 0 ? gn : String(g.grade || "").toLowerCase();
      if (!gradeMap.has(key)) {
        gradeMap.set(key, {
          ...g,
          grade: formatGradeDisplay(g.grade),
          sourceBatch: batch.batch_number,
          sourceLabel: batch.exam_session || batch.batch_number
        });
      }
      const gl = formatGradeDisplay(g.grade);
      if (perf.top3ByGrade?.[gl] || perf.top3ByGrade?.[g.grade]) {
        mergedTop3[gl] = perf.top3ByGrade[gl] || perf.top3ByGrade[g.grade];
      }
      if (perf.laMeansByGrade?.[gl] || perf.laMeansByGrade?.[g.grade]) {
        mergedLaByGrade[gl] = perf.laMeansByGrade[gl] || perf.laMeansByGrade[g.grade];
      }
      if (perf.streamMeansByGrade?.[gl] || perf.streamMeansByGrade?.[g.grade]) {
        mergedStreamMeans.push(...(perf.streamMeansByGrade[gl] || perf.streamMeansByGrade[g.grade] || []));
      }
    });
    learnersAssessed += perf.entries?.length || 0;
  }

  const mergedByGrade = [...gradeMap.values()].sort((a, b) => gradeNumFromLabel(b.grade) - gradeNumFromLabel(a.grade));
  if (!mergedByGrade.length) return null;

  const schoolMean = mergedByGrade.length
    ? Math.round((mergedByGrade.reduce((a, g) => a + g.mean, 0) / mergedByGrade.length) * 10) / 10
    : 0;

  return {
    hasData: true,
    batchNumber: batchMeta.map((b) => `${b.grade}: ${b.batch_number}`).join(" · "),
    session: [...new Set(batchMeta.map((b) => b.session).filter(Boolean))].join(" · "),
    term: batchMeta[0]?.term,
    academicYear: batchMeta[0]?.academic_year,
    schoolMean,
    byGrade: mergedByGrade,
    top3ByGrade: mergedTop3,
    streamMeans: mergedStreamMeans,
    laMeansByGrade: mergedLaByGrade,
    learnersAssessed,
    gradesWithMeans: mergedByGrade.filter((g) => g.mean > 0).length,
    batches: batchMeta,
    source: "Merit List Report (exam_merit_lists)",
    submodule: "merit-list-report"
  };
}

function sqlValidTscNumberClause(alias = "tp") {
  return ` AND ${alias}.tsc_number IS NOT NULL
           AND TRIM(${alias}.tsc_number) <> ''
           AND TRIM(${alias}.tsc_number) NOT IN ('0','N/A','NA') `;
}

/** TSC-employed teachers only — employer_entity from teacher registration. */
function sqlTscTeachersClause(alias = "tp") {
  return ` AND LOWER(COALESCE(${alias}.employer_entity,'TSC')) = 'tsc' `;
}

async function buildMoEExamPerformance(query, institutionId, filters = {}) {
  if (!institutionId) {
    return { hasData: false, message: "Select an institution to view exam performance." };
  }

  const meritPerf = await buildExamPerformanceFromMeritLists(query, institutionId);
  if (meritPerf?.hasData) {
    return {
      ...meritPerf,
      term: filters.term || meritPerf.term,
      academicYear: filters.academicYear || meritPerf.academicYear,
      filterMatched: true
    };
  }

  const params = [institutionId];
  let sql = `SELECT id, batch_number, grade, exam_session, term, academic_year, status, updated_at
             FROM exam_batch_numbers WHERE institution_id = ? AND LOWER(COALESCE(status,'')) = 'active'`;
  if (filters.academicYear) sql += sqlAcademicYearMatch("academic_year", filters.academicYear, params);
  if (filters.term) sql += sqlTermMatch("term", filters.term, params);
  sql += " ORDER BY updated_at DESC LIMIT 40";
  const batches = await safeQuery(query, sql, params);
  const active = sortActiveExamBatches(batches);
  const byGradeBatch = new Map();
  active.forEach((b) => {
    const g = standardizeGradeLabel(b.grade) || b.grade || "All";
    if (!byGradeBatch.has(g)) byGradeBatch.set(g, b);
  });

  if (!byGradeBatch.size) {
    const fallback = await buildCurrentExamPerformance(query, institutionId, {
      academicYear: filters.academicYear,
      term: filters.term,
      skipPrevious: true
    });
    if (!fallback || fallback.pending) {
      return {
        hasData: false,
        pending: true,
        pendingMessage: `No exam marks for ${filters.academicYear || "selected year"}, ${filters.term || "selected term"}.`,
        source: "Exam Workflow → Marks Entry",
        submodule: "exam-workflow-pipeline"
      };
    }
    return {
      ...fallback,
      hasData: true,
      source: "Exam Workflow → Marks Entry (exam_marks_records)",
      submodule: "exam-workflow-pipeline"
    };
  }

  const slices = [];
  for (const batch of byGradeBatch.values()) {
    const slice = await buildCurrentExamPerformance(query, institutionId, {
      batchId: batch.id,
      skipPrevious: true
    });
    if (slice && !slice.pending && slice.byGrade?.length) {
      slices.push({ batch, slice });
    }
  }

  if (!slices.length) {
    return {
      hasData: false,
      pending: true,
      pendingMessage: `No moderated marks for ${filters.academicYear || "—"}, ${filters.term || "—"}.`,
      batches: active.map((b) => ({
        grade: b.grade,
        batch_number: b.batch_number,
        session: b.exam_session,
        term: b.term,
        academic_year: b.academic_year
      })),
      source: "Exam Workflow → Marks Entry",
      submodule: "exam-workflow-pipeline"
    };
  }

  const mergedByGrade = [];
  const mergedStreamMeans = [];
  const mergedLaByGrade = {};
  const mergedLaByStream = {};
  const mergedLaTotals = new Map();
  let learnersAssessed = 0;
  const batchMeta = [];

  slices.forEach(({ batch, slice }) => {
    batchMeta.push({
      grade: batch.grade,
      batch_number: batch.batch_number,
      session: batch.exam_session,
      term: batch.term,
      academic_year: batch.academic_year,
      learners_sat: slice.learnersAssessed || slice.byGrade?.[0]?.learners || 0
    });
    mergedByGrade.push(...(slice.byGrade || []));
    mergedStreamMeans.push(...(slice.streamMeans || []));
    Object.assign(mergedLaByGrade, slice.laMeansByGrade || {});
    Object.assign(mergedLaByStream, slice.laMeansByStreamGrade || {});
    (slice.laMeans || []).forEach((l) => {
      if (!mergedLaTotals.has(l.la)) mergedLaTotals.set(l.la, []);
      mergedLaTotals.get(l.la).push(l.mean);
    });
    learnersAssessed += slice.learnersAssessed || 0;
  });

  mergedByGrade.sort((a, b) => gradeNumFromLabel(b.grade) - gradeNumFromLabel(a.grade));
  const laMeans = [...mergedLaTotals.entries()]
    .map(([la, arr]) => ({
      la,
      mean: Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10
    }))
    .sort((a, b) => a.la.localeCompare(b.la));
  const schoolMean = mergedByGrade.length
    ? Math.round((mergedByGrade.reduce((a, g) => a + g.mean, 0) / mergedByGrade.length) * 10) / 10
    : 0;

  return {
    hasData: true,
    batchNumber: batchMeta.map((b) => `${b.grade}: ${b.batch_number}`).join(" · "),
    session: [...new Set(batchMeta.map((b) => b.session).filter(Boolean))].join(" · "),
    term: filters.term || batchMeta[0]?.term,
    academicYear: filters.academicYear || batchMeta[0]?.academic_year,
    schoolMean,
    byGrade: mergedByGrade,
    streamMeans: mergedStreamMeans,
    laMeans,
    laMeansByGrade: mergedLaByGrade,
    laMeansByStreamGrade: mergedLaByStream,
    learnersAssessed,
    gradesWithMeans: mergedByGrade.filter((g) => g.mean > 0).length,
    batches: batchMeta,
    source: "Exam Workflow → Marks Entry (exam_marks_records)",
    submodule: "exam-workflow-pipeline",
    filterMatched: true
  };
}

async function resolveOptionalInstitution(deps, req) {
  const fromQuery = Number(req.query?.institution_id || 0);
  const fromUser = Number(req.user?.institution_id || 0);
  const requested = fromQuery > 0 ? fromQuery : fromUser;
  if (!requested) return null;
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, requested);
  }
  return requested;
}

async function resolveInstitution(deps, req, opts = {}) {
  const mutating = Boolean(opts.mutating);
  const requested = mutating
    ? null
    : (req.query?.institution_id || req.body?.institution_id);
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, requested);
  }
  const fromQuery = Number(req.query?.institution_id || 0);
  if (mutating) return Number(req.user?.institution_id || 0) || null;
  return fromQuery || Number(req.user?.institution_id || 0) || null;
}

async function requireInstitution(deps, req, res, opts = {}) {
  const institutionId = await resolveInstitution(deps, req, opts);
  if (!institutionId) {
    res.status(400).json({ error: "Institution scope required.", rev: REV });
    return null;
  }
  return institutionId;
}

async function safeQuery(query, sql, params = []) {
  try {
    const rows = await query(sql, params);
    return Array.isArray(rows) ? rows : [];
  } catch (_) {
    return [];
  }
}

async function safeRow(query, sql, params = []) {
  const rows = await safeQuery(query, sql, params);
  return rows[0] || {};
}

function trendDays(req, fallback = 14) {
  const days = toNum(req.query?.days || fallback);
  return Math.min(Math.max(days, 7), 90);
}

function instFilter(institutionId, alias = "tp") {
  return institutionId ? `WHERE ${alias}.institution_id = ?` : "";
}

function mountDashboardApiRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, enforceModuleAccess, MODULE_KEYS } = deps;
  if (!app || !auth || !query) return;

  const apiCache = new Map();
  const CACHE_TTL_MS = Number(process.env.DASHBOARD_API_CACHE_TTL_MS || 60000);

  function dashboardCacheAfterAuth(req, res, next) {
    if (req.method !== "GET") return next();
    if (String(req.query?.fresh || "") === "1") return next();
    const key = `${req.originalUrl}|u:${req.user?.id || 0}|i:${req.user?.institution_id || 0}`;
    const hit = apiCache.get(key);
    if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
      res.set("Cache-Control", "private, max-age=60");
      res.set("X-Cache", "HIT");
      return res.json(hit.body);
    }
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      apiCache.set(key, { ts: Date.now(), body });
      res.set("Cache-Control", "private, max-age=60");
      res.set("X-Cache", "MISS");
      return originalJson(body);
    };
    return next();
  }

  const moduleGuard = enforceModuleAccess && MODULE_KEYS?.DASHBOARD
    ? enforceModuleAccess(MODULE_KEYS.DASHBOARD)
    : null;
  const guard = [auth, moduleGuard, dashboardCacheAfterAuth].filter(Boolean);

  const strategicUploadRoot = path.join(process.cwd(), "uploads", "strategic-plans");
  const strategicUpload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => {
        const instId = Number(req.user?.institution_id || 0);
        const dir = path.join(strategicUploadRoot, String(instId || "unknown"));
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      },
      filename: (req, file, cb) => {
        const safe = String(file.originalname || "strategic-plan").replace(/[^\w.-]+/g, "_");
        cb(null, `${Date.now()}-${safe}`);
      }
    }),
    limits: { fileSize: 25 * 1024 * 1024 }
  });

  // ── Institution-scoped dashboard endpoints ──────────────────────────────

  app.get(
    "/api/dashboard/learners/stats",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const [totalRow, gradeRows, pwdRow, dupRow] = await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN LOWER(TRIM(COALESCE(gender,''))) IN ('male','m','boy','boys') THEN 1 ELSE 0 END) AS boys,
                  SUM(CASE WHEN LOWER(TRIM(COALESCE(gender,''))) IN ('female','f','girl','girls') THEN 1 ELSE 0 END) AS girls,
                  SUM(CASE WHEN LOWER(COALESCE(status,'')) IN ('active','in session','continuing') OR status IS NULL OR TRIM(status) = '' THEN 1 ELSE 0 END) AS active
           FROM learners WHERE institution_id = ?
             AND LOWER(COALESCE(status,'')) NOT IN ('archived','deleted','inactive','withdrawn','transferred')`,
          [institutionId]
        ),
        safeQuery(
          query,
          `SELECT grade,
                  COUNT(*) AS total,
                  SUM(CASE WHEN LOWER(TRIM(COALESCE(gender,''))) IN ('male','m','boy','boys') THEN 1 ELSE 0 END) AS boys,
                  SUM(CASE WHEN LOWER(TRIM(COALESCE(gender,''))) IN ('female','f','girl','girls') THEN 1 ELSE 0 END) AS girls
           FROM learners WHERE institution_id = ?
             AND LOWER(COALESCE(status,'')) NOT IN ('archived','deleted','inactive','withdrawn','transferred')
           GROUP BY grade ORDER BY grade`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS pwd
           FROM learners
           WHERE institution_id = ?
             AND (
               LOWER(COALESCE(learner_condition, '')) IN ('yes', 'with disability')
               OR LOWER(COALESCE(special_needs, '')) NOT IN ('', 'none', 'no')
               OR TRIM(COALESCE(disability_type, '')) <> ''
             )`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS duplicate_rows FROM (
             SELECT admission_number FROM learners
             WHERE institution_id = ? AND TRIM(COALESCE(admission_number,'')) <> ''
             GROUP BY admission_number HAVING COUNT(*) > 1
           ) d`,
          [institutionId]
        )
      ]);

      res.json({
        rev: REV,
        institution_id: institutionId,
        total: toNum(totalRow.total),
        boys: toNum(totalRow.boys),
        girls: toNum(totalRow.girls),
        active: toNum(totalRow.active),
        pwd: toNum(pwdRow.pwd),
        duplicateAdmissionNumbers: toNum(dupRow.duplicate_rows),
        byGrade: gradeRows.map((r) => ({
          grade: r.grade,
          total: toNum(r.total),
          boys: toNum(r.boys),
          girls: toNum(r.girls)
        }))
      });
    })
  );

  app.get(
    "/api/dashboard/attendance/learners/today",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const [statusRow, enrolledRow] = await Promise.all([
        safeRow(
          query,
          `SELECT
             SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
             SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
             SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late,
             SUM(CASE WHEN LOWER(COALESCE(status,'')) LIKE '%excus%' THEN 1 ELSE 0 END) AS excused,
             SUM(CASE WHEN LOWER(COALESCE(status,'')) LIKE '%sick%' THEN 1 ELSE 0 END) AS sick,
             COUNT(*) AS recorded
           FROM attendance_records
           WHERE institution_id = ? AND attendance_type = 'Learner'
             AND DATE(COALESCE(attendance_date, recorded_at)) = CURDATE()`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM learners WHERE institution_id = ?`,
          [institutionId]
        )
      ]);

      let present = toNum(statusRow.present);
      let absent = toNum(statusRow.absent);
      let late = toNum(statusRow.late);
      let excused = toNum(statusRow.excused);
      let sick = toNum(statusRow.sick);
      let recorded = toNum(statusRow.recorded);
      let source = "attendance_records";

      if (!recorded) {
        const classRow = await safeRow(
          query,
          `SELECT
             SUM(CASE WHEN status IN ('Present','Late') THEN 1 ELSE 0 END) AS present,
             SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
             SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late,
             COUNT(*) AS recorded
           FROM imis_attendance_class_register
           WHERE institution_id = ? AND register_date = CURDATE() AND deleted_at IS NULL`,
          [institutionId]
        );
        if (toNum(classRow.recorded)) {
          present = toNum(classRow.present);
          absent = toNum(classRow.absent);
          late = toNum(classRow.late);
          recorded = toNum(classRow.recorded);
          source = "imis_attendance_class_register";
        }
      }

      const enrolled = toNum(enrolledRow.total);

      res.json({
        rev: REV,
        institution_id: institutionId,
        date: new Date().toISOString().slice(0, 10),
        source,
        present,
        absent,
        late,
        excused,
        sick,
        recorded,
        enrolled,
        rate: recorded ? Math.round((present / recorded) * 1000) / 10 : 0,
        enrollmentRate: enrolled ? Math.round((present / enrolled) * 1000) / 10 : 0
      });
    })
  );

  app.get(
    "/api/dashboard/attendance/learners/trend",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;
      const days = trendDays(req);

      const rows = await safeQuery(
        query,
        `SELECT DATE(COALESCE(attendance_date, recorded_at)) AS day,
                SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
                SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
                COUNT(*) AS total
         FROM attendance_records
         WHERE institution_id = ? AND attendance_type = 'Learner'
           AND DATE(COALESCE(attendance_date, recorded_at)) >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
         GROUP BY day ORDER BY day`,
        [institutionId, days - 1]
      );

      res.json({
        rev: REV,
        institution_id: institutionId,
        days,
        labels: rows.map((r) => String(r.day || "").slice(5)),
        present: rows.map((r) => toNum(r.present)),
        absent: rows.map((r) => toNum(r.absent)),
        rate: rows.map((r) => {
          const t = toNum(r.total);
          return t ? Math.round((toNum(r.present) / t) * 1000) / 10 : 0;
        })
      });
    })
  );

  app.get(
    "/api/dashboard/staff/stats",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const [teacherRow, supportRow, adminRow, genderRow, leaveRow] = await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN LOWER(COALESCE(gender,'')) = 'male' THEN 1 ELSE 0 END) AS male,
                  SUM(CASE WHEN LOWER(COALESCE(gender,'')) = 'female' THEN 1 ELSE 0 END) AS female
           FROM teacher_profiles WHERE institution_id = ?`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM non_teaching_staff_profiles WHERE institution_id = ?`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM non_teaching_staff_profiles
           WHERE institution_id = ?
             AND (
               LOWER(COALESCE(job_title, '')) LIKE '%admin%'
               OR LOWER(COALESCE(department, '')) LIKE '%admin%'
             )`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT
             SUM(CASE WHEN LOWER(COALESCE(gender,'')) = 'male' THEN 1 ELSE 0 END) AS male,
             SUM(CASE WHEN LOWER(COALESCE(gender,'')) = 'female' THEN 1 ELSE 0 END) AS female
           FROM non_teaching_staff_profiles WHERE institution_id = ?`,
          [institutionId]
        ).catch(() => ({ male: 0, female: 0 })),
        safeRow(
          query,
          `SELECT COUNT(*) AS on_leave
           FROM hr_leave_requests
           WHERE institution_id = ?
             AND LOWER(COALESCE(status,'')) IN ('approved','active')
             AND CURDATE() BETWEEN COALESCE(start_date, created_at) AND COALESCE(end_date, created_at)`,
          [institutionId]
        ).catch(() => ({ on_leave: 0 }))
      ]);

      const teachers = toNum(teacherRow.total);
      const support = toNum(supportRow.total);

      res.json({
        rev: REV,
        institution_id: institutionId,
        total: teachers + support,
        teachers,
        supportStaff: support,
        totalTeachers: teachers,
        totalSupport: support,
        totalAll: teachers + support,
        administrative: toNum(adminRow.total),
        maleTeachers: toNum(teacherRow.male),
        femaleTeachers: toNum(teacherRow.female),
        maleSupport: toNum(genderRow.male),
        femaleSupport: toNum(genderRow.female),
        onLeaveToday: toNum(leaveRow.on_leave)
      });
    })
  );

  app.get(
    "/api/dashboard/attendance/staff/today",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const [teacherRow, supportRow] = await Promise.all([
        safeRow(
          query,
          `SELECT
             SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
             SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
             SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late,
             COUNT(*) AS recorded
           FROM attendance_records
           WHERE institution_id = ? AND attendance_type = 'Teacher'
             AND DATE(COALESCE(attendance_date, recorded_at)) = CURDATE()`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT
             SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
             SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
             COUNT(*) AS recorded
           FROM attendance_records
           WHERE institution_id = ? AND attendance_type = 'Support Staff'
             AND DATE(COALESCE(attendance_date, recorded_at)) = CURDATE()`,
          [institutionId]
        )
      ]);

      let teacherPresent = toNum(teacherRow.present);
      let teacherAbsent = toNum(teacherRow.absent);
      let teacherLate = toNum(teacherRow.late);
      let teacherRecorded = toNum(teacherRow.recorded);
      let supportPresent = toNum(supportRow.present);
      let supportAbsent = toNum(supportRow.absent);
      let supportRecorded = toNum(supportRow.recorded);
      let source = "attendance_records";

      if (!teacherRecorded && !supportRecorded) {
        const swfRows = await safeQuery(
          query,
          `SELECT staff_category,
                  SUM(CASE WHEN status IN ('Present','Late') THEN 1 ELSE 0 END) AS present,
                  SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
                  SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late,
                  COUNT(*) AS recorded
           FROM imis_swf_attendance_daily
           WHERE institution_id = ? AND attendance_date = CURDATE() AND deleted_at IS NULL
           GROUP BY staff_category`,
          [institutionId]
        );
        if (swfRows.length) {
          source = "imis_swf_attendance_daily";
          swfRows.forEach((r) => {
            const cat = String(r.staff_category || "").toLowerCase();
            if (cat.includes("support")) {
              supportPresent = toNum(r.present);
              supportAbsent = toNum(r.absent);
              supportRecorded = toNum(r.recorded);
            } else {
              teacherPresent = toNum(r.present);
              teacherAbsent = toNum(r.absent);
              teacherLate = toNum(r.late);
              teacherRecorded = toNum(r.recorded);
            }
          });
        }
      }

      const present = teacherPresent + supportPresent;
      const absent = teacherAbsent + supportAbsent;
      const recorded = teacherRecorded + supportRecorded;

      res.json({
        rev: REV,
        institution_id: institutionId,
        date: new Date().toISOString().slice(0, 10),
        source,
        present,
        absent,
        recorded,
        percentage: recorded ? Math.round((present / recorded) * 1000) / 10 : 0,
        teachers: {
          present: teacherPresent,
          absent: teacherAbsent,
          late: teacherLate,
          recorded: teacherRecorded,
          rate: teacherRecorded
            ? Math.round((teacherPresent / teacherRecorded) * 1000) / 10
            : 0
        },
        supportStaff: {
          present: supportPresent,
          absent: supportAbsent,
          recorded: supportRecorded,
          rate: supportRecorded
            ? Math.round((supportPresent / supportRecorded) * 1000) / 10
            : 0
        }
      });
    })
  );

  app.get(
    "/api/dashboard/attendance/staff/trend",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;
      const days = trendDays(req);

      const rows = await safeQuery(
        query,
        `SELECT DATE(COALESCE(attendance_date, recorded_at)) AS day,
                attendance_type AS type,
                SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
                COUNT(*) AS total
         FROM attendance_records
         WHERE institution_id = ?
           AND attendance_type IN ('Teacher', 'Support Staff')
           AND DATE(COALESCE(attendance_date, recorded_at)) >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
         GROUP BY day, attendance_type ORDER BY day, attendance_type`,
        [institutionId, days - 1]
      );

      const byDay = {};
      rows.forEach((r) => {
        const key = String(r.day || "");
        if (!byDay[key]) byDay[key] = { teacherRate: 0, supportRate: 0 };
        const t = toNum(r.total);
        const rate = t ? Math.round((toNum(r.present) / t) * 1000) / 10 : 0;
        if (String(r.type) === "Teacher") byDay[key].teacherRate = rate;
        else byDay[key].supportRate = rate;
      });

      const labels = Object.keys(byDay).sort();

      res.json({
        rev: REV,
        institution_id: institutionId,
        days,
        labels: labels.map((d) => d.slice(5)),
        teacherRate: labels.map((d) => byDay[d].teacherRate),
        supportRate: labels.map((d) => byDay[d].supportRate)
      });
    })
  );

  app.get(
    "/api/dashboard/exam/status",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;
      const payload = await buildInstitutionExamStatus(query, institutionId);
      res.json({ rev: REV, institution_id: institutionId, ...payload });
    })
  );

  app.get(
    "/api/dashboard/exam/performance",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const [lastFromMerit, currentExam] = await Promise.all([
        buildLastExamPerformance(query, institutionId),
        buildCurrentExamPerformance(query, institutionId)
      ]);
      const batchRows = await safeQuery(
        query,
        `SELECT batch_number, grade, exam_session, term, academic_year, status
         FROM exam_batch_numbers WHERE institution_id = ? ORDER BY updated_at DESC LIMIT 20`,
        [institutionId]
      );

      const hasMerit = Boolean(lastFromMerit?.byGrade?.length);
      const hasCurrent = Boolean(currentExam?.byGrade?.length) && !currentExam?.pending;
      if (!hasMerit && !hasCurrent) {
        return res.json({
          rev: REV,
          institution_id: institutionId,
          pending: true,
          pendingMessage: "Exam performance not yet available — marks entry or moderation pending.",
          schoolMean: null,
          source: "pending",
          byGrade: [],
          batches: batchRows,
          lastExam: null,
          currentExam: currentExam?.pending ? currentExam : null
        });
      }

      const lastExam = hasMerit
        ? lastFromMerit
        : { ...currentExam, source: currentExam.source || "exam_marks_records" };

      res.json({
        rev: REV,
        institution_id: institutionId,
        schoolMean: lastExam.schoolMean ?? null,
        source: lastExam.source || "merit_list",
        byGrade: lastExam.byGrade || [],
        batches: batchRows,
        lastExam,
        currentExam
      });
    })
  );

  app.get(
    "/api/dashboard/exam/marks-entry-progress",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const role = clean(req.user?.role).toUpperCase().replace(/[\s/\-]+/g, "_");
      const teacherRoles = new Set([
        "TEACHER", "CLASS_TEACHER", "SENIOR_TEACHER", "HEAD_OF_DEPARTMENT", "DIRECTOR_OF_STUDIES"
      ]);
      const adminRoles = new Set([
        "ADMIN", "HEAD_OF_INSTITUTION", "HEAD_OF_INSTITUTION_2", "DEPUTY_HEAD_OF_INSTITUTION",
        "SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "SYSTEM_ADMINISTRATOR", "ICT_MANAGER"
      ]);
      const isTeacherScope = teacherRoles.has(role) && !adminRoles.has(role);

      const scope = isTeacherScope
        ? { userId: Number(req.user?.id || 0), staffName: clean(req.user?.full_name || "") }
        : {};

      const payload = await buildMarksEntryProgress(query, institutionId, scope);
      res.json({ rev: REV, institution_id: institutionId, ...payload });
    })
  );

  app.get(
    "/api/dashboard/exam/class-means",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const meritPerf = await buildExamPerformanceFromMeritLists(query, institutionId);
      if (meritPerf?.hasData && meritPerf.byGrade?.length) {
        const schoolMean = meritPerf.schoolMean;
        const classes = (meritPerf.streamMeans || []).slice(0, 20).map((s) => {
          const parts = String(s.label || "").split("·");
          const grade = clean(parts[0]);
          const stream = clean(parts.slice(1).join("·")) || "—";
          return {
            grade,
            stream,
            la: "Merit list",
            mean: s.mean,
            schoolMean,
            entryDue: false
          };
        });
        if (!classes.length) {
          meritPerf.byGrade.forEach((g) => {
            classes.push({
              grade: g.grade,
              stream: "All",
              la: "Merit list",
              mean: g.mean,
              schoolMean,
              entryDue: false
            });
          });
        }
        return res.json({
          rev: REV,
          institution_id: institutionId,
          hasData: true,
          source: "Merit List Report",
          schoolMean,
          items: meritPerf.byGrade.map((g) => ({ grade: g.grade, stream: "All", meanScore: g.mean })),
          classes
        });
      }

      const examRows = await safeQuery(
        query,
        `SELECT COALESCE(NULLIF(TRIM(grade), ''), 'Unassigned') AS grade,
                COALESCE(NULLIF(TRIM(stream), ''), 'Unassigned') AS stream,
                ROUND(AVG(CAST(marks AS DECIMAL(10,2))), 1) AS mean_score,
                COUNT(*) AS entries,
                COUNT(DISTINCT learner_id) AS learners
         FROM exam_marks_records
         WHERE institution_id = ? AND marks IS NOT NULL AND marks <> ''
         GROUP BY grade, stream ORDER BY grade, stream`,
        [institutionId]
      );

      let items = examRows.map((r) => ({
        grade: r.grade,
        stream: r.stream,
        meanScore: toNum(r.mean_score),
        entries: toNum(r.entries),
        learners: toNum(r.learners)
      }));

      if (!items.length) {
        return res.json({
          rev: REV,
          institution_id: institutionId,
          pending: true,
          pendingMessage: "Class means not yet available — marks entry or moderation pending.",
          items: [],
          classes: []
        });
      }

      const schoolMean = items.length
        ? Math.round((items.reduce((a, g) => a + g.meanScore, 0) / items.length) * 10) / 10
        : 0;
      const classes = items.map((r) => ({
        grade: r.grade,
        stream: r.stream,
        la: "All subjects",
        mean: r.meanScore,
        schoolMean,
        entryDue: false
      }));

      res.json({ rev: REV, institution_id: institutionId, items, classes });
    })
  );

  app.get(
    "/api/dashboard/teacher/overview",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;
      const fullName = clean(req.user?.full_name || "");
      const userId = Number(req.user?.id || 0);

      const { lookupTeacherProfile } = require("../src/utils/teacherProfileLookup");
      const tpRow = await lookupTeacherProfile(query, {
        institutionId,
        userId,
        fullName,
        email: req.user?.email,
        username: req.user?.username
      });
      const tscNumber = clean(tpRow?.tsc_number || "") || null;

      const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const today = dayNames[new Date().getDay()];
      const ttRows = fullName
        ? await safeQuery(
          query,
          `SELECT grade, stream, learning_area, start_time, end_time
           FROM teacher_timetable
           WHERE institution_id = ? AND LOWER(COALESCE(day_of_week,'')) = LOWER(?)
             AND LOWER(TRIM(COALESCE(teacher_name,''))) = LOWER(TRIM(?))
           ORDER BY start_time`,
          [institutionId, today, fullName]
        )
        : [];
      let ttFinal = ttRows;
      if (!ttFinal.length && (fullName || tpRow?.id)) {
        const profileParams = [institutionId, today];
        let profileSql = `SELECT grade, stream, learning_area, start_time, end_time
           FROM staff_lesson_allocations
           WHERE institution_id = ? AND ${sqlStaffLessonDayMatch("staff_lesson_allocations")}`;
        if (tpRow?.id) {
          profileSql += ` AND ${sqlStaffLessonProfileMatch("staff_lesson_allocations", "?", "?")}`;
          profileParams.push(tpRow.id, `tp:${tpRow.id}`);
        } else if (fullName) {
          profileSql += ` AND ${sqlStaffLessonTeacherNameMatch("staff_lesson_allocations")}`;
          profileParams.push(fullName);
        }
        profileSql += " ORDER BY start_time";
        ttFinal = await safeQuery(query, profileSql, profileParams).catch(() => []);
      }

      const classKeys = new Set(ttFinal.map((r) => `${r.grade}|${r.stream || ""}`));

      const authRows = fullName
        ? await safeQuery(
          query,
          `SELECT ea.entry_start, ea.entry_end, ea.learning_areas_json, ea.grades_json, b.batch_number, b.exam_session
           FROM exam_entry_authorizations ea
           LEFT JOIN exam_batch_numbers b ON b.id = ea.batch_id AND b.institution_id = ea.institution_id
           WHERE ea.institution_id = ? AND LOWER(TRIM(ea.staff_name)) = LOWER(TRIM(?))
             AND ea.learning_areas_json IS NOT NULL
             AND ea.learning_areas_json <> '[]'
           ORDER BY ea.entry_end DESC LIMIT 10`,
          [institutionId, fullName]
        ).catch(() => [])
        : [];

      let marksEntryDue = 0;
      let marksEntryClose = null;
      const now = Date.now();
      authRows.forEach((row) => {
        const endMs = row.entry_end ? new Date(String(row.entry_end).replace(" ", "T")).getTime() : NaN;
        if (Number.isFinite(endMs) && endMs >= now) {
          marksEntryDue += 1;
          if (!marksEntryClose || endMs < new Date(marksEntryClose).getTime()) {
            marksEntryClose = row.entry_end;
          }
        }
      });

      res.json({
        rev: REV,
        institution_id: institutionId,
        full_name: fullName,
        tsc_number: tscNumber,
        lessonsToday: ttFinal.length,
        classesTaught: classKeys.size,
        marksEntryDue,
        marksEntryClose,
        timetable: ttFinal
      });
    })
  );

  app.get(
    "/api/dashboard/teacher/extras",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const fullName = clean(req.user?.full_name || req.query.staffName || "");
      const today = new Date().toISOString().slice(0, 10);

      const classRows = await safeQuery(
        query,
        `SELECT grade, stream,
                SUM(CASE WHEN status IN ('Present','Late') THEN 1 ELSE 0 END) AS present,
                SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
                COUNT(*) AS total
         FROM imis_attendance_class_register
         WHERE institution_id = ? AND register_date = ? AND deleted_at IS NULL
         GROUP BY grade, stream
         ORDER BY grade, stream
         LIMIT 12`,
        [institutionId, today]
      );

      const disciplineRows = fullName
        ? await safeQuery(
          query,
          `SELECT learner_name, offence_name, incident_date, status, grade, stream
           FROM misconduct_incidents
           WHERE institution_id = ?
             AND incident_date >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
           ORDER BY incident_date DESC LIMIT 8`,
          [institutionId]
        )
        : await safeQuery(
          query,
          `SELECT learner_name, offence_name, incident_date, status, grade, stream
           FROM misconduct_incidents
           WHERE institution_id = ?
             AND incident_date >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
           ORDER BY incident_date DESC LIMIT 8`,
          [institutionId]
        );

      const prodocRows = fullName
        ? await safeQuery(
          query,
          `SELECT id, title, output_type, status, version, updated_at, teacher_name
           FROM imis_pd_documents
           WHERE institution_id = ? AND deleted_at IS NULL
             AND LOWER(TRIM(COALESCE(teacher_name,''))) = LOWER(TRIM(?))
           ORDER BY updated_at DESC LIMIT 8`,
          [institutionId, fullName]
        )
        : await safeQuery(
          query,
          `SELECT id, title, output_type, status, version, updated_at, teacher_name
           FROM imis_pd_documents
           WHERE institution_id = ? AND deleted_at IS NULL
           ORDER BY updated_at DESC LIMIT 8`,
          [institutionId]
        );

      const { lookupTeacherProfile } = require("../src/utils/teacherProfileLookup");
      const tpRow = await lookupTeacherProfile(query, {
        institutionId,
        userId: Number(req.user?.id || 0),
        fullName,
        email: req.user?.email,
        username: req.user?.username
      }).catch(() => null);
      const teacherId = Number(tpRow?.id || 0);

      res.json({
        rev: REV,
        institution_id: institutionId,
        teacher_id: teacherId || null,
        classAttendance: classRows.map((r) => ({
          grade: r.grade,
          stream: r.stream || "",
          present: toNum(r.present),
          absent: toNum(r.absent),
          total: toNum(r.total),
          rate: toNum(r.total) ? Math.round((toNum(r.present) / toNum(r.total)) * 1000) / 10 : 0
        })),
        discipline: disciplineRows.map((r) => ({
          learner: r.learner_name,
          offence: r.offence_name,
          date: r.incident_date,
          status: r.status,
          grade: r.grade,
          stream: r.stream
        })),
        prodocs: prodocRows.map((r) => ({
          id: r.id,
          title: r.title,
          type: r.output_type,
          status: ["Approved", "Published", "Submitted", "approved"].includes(String(r.status || "")) ? "Uploaded" : (r.status || "Draft"),
          version: r.version,
          updatedAt: r.updated_at,
          downloadUrl: teacherId
            ? `/api/tsc/dashboard/teacher-document?teacher_id=${teacherId}&document_id=${r.id}`
            : `/api/professional-documents/documents/${r.id}/export`,
          printUrl: teacherId
            ? `/api/tsc/dashboard/teacher-document?teacher_id=${teacherId}&document_id=${r.id}&print=1`
            : `/api/professional-documents/documents/${r.id}/export?print=1`
        }))
      });
    })
  );

  app.get(
    "/api/dashboard/finance/summary",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const [todayRow, monthRow, yearRow, requiredRow, outstandingRow, procurementRow, capRow] = await Promise.all([
        safeRow(
          query,
          `SELECT COALESCE(SUM(amount_paid), 0) AS collected, COUNT(*) AS payments
           FROM finance_fee_payments
           WHERE institution_id = ? AND DATE(payment_date) = CURDATE()`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COALESCE(SUM(amount_paid), 0) AS collected
           FROM finance_fee_payments
           WHERE institution_id = ?
             AND YEAR(payment_date) = YEAR(CURDATE()) AND MONTH(payment_date) = MONTH(CURDATE())`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COALESCE(SUM(amount_paid), 0) AS collected
           FROM finance_fee_payments
           WHERE institution_id = ? AND YEAR(payment_date) = YEAR(CURDATE())`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COALESCE(SUM(amount_required), 0) AS expected
           FROM finance_fee_structures
           WHERE institution_id = ? AND year = YEAR(CURDATE())`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS defaulters
           FROM finance_fee_balances
           WHERE institution_id = ? AND balance > 0`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS pending
           FROM imis_lab_procurement_queue
           WHERE institution_id = ? AND deleted_at IS NULL AND status IN ('Queued','Ordered','Pending')`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COALESCE(SUM(capitation_received), 0) AS total
           FROM finance_session_sync
           WHERE institution_id = ? AND YEAR(COALESCE(updated_at, created_at)) = YEAR(CURDATE())`,
          [institutionId]
        ).catch(() => ({ total: 0 }))
      ]);

      const expected = toNum(requiredRow.expected);
      const collectedYear = toNum(yearRow.collected);
      const capitationReceived = toNum(capRow.total);

      res.json({
        rev: REV,
        institution_id: institutionId,
        collectedToday: toNum(todayRow.collected),
        paymentsToday: toNum(todayRow.payments),
        collectedMonth: toNum(monthRow.collected),
        collectedYear,
        expectedYear: expected,
        outstanding: Math.max(0, expected - collectedYear),
        collectionRatePct: expected ? Math.round((collectedYear / expected) * 1000) / 10 : 0,
        defaulters: toNum(outstandingRow.defaulters),
        pendingProcurement: toNum(procurementRow.pending),
        feeExpected: expected,
        feeCollected: collectedYear,
        feeOutstanding: Math.max(0, expected - collectedYear),
        defaulterCount: toNum(outstandingRow.defaulters),
        capitationReceived,
        capitationDisbursed: capitationReceived
      });
    })
  );

  app.get(
    "/api/dashboard/finance/trend",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;
      const months = Math.min(Math.max(toNum(req.query?.months || 12), 3), 24);

      const rows = await safeQuery(
        query,
        `SELECT DATE_FORMAT(payment_date, '%Y-%m') AS month,
                COALESCE(SUM(amount_paid), 0) AS collected,
                COUNT(*) AS payments
         FROM finance_fee_payments
         WHERE institution_id = ?
           AND payment_date >= DATE_SUB(CURDATE(), INTERVAL ? MONTH)
         GROUP BY month ORDER BY month`,
        [institutionId, months]
      );

      res.json({
        rev: REV,
        institution_id: institutionId,
        months,
        labels: rows.map((r) => r.month),
        collected: rows.map((r) => toNum(r.collected)),
        payments: rows.map((r) => toNum(r.payments))
      });
    })
  );

  app.get(
    "/api/dashboard/admissions/alerts",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const [pendingRow, recentRow, capacityRow, approvedRow, rejectedRow] = await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(*) AS pending
           FROM online_admission_requests
           WHERE institution_id = ?
             AND UPPER(COALESCE(status,'')) IN ('PENDING','SUBMITTED','UNDER_REVIEW','NEW')`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS recent
           FROM online_admission_requests
           WHERE institution_id = ?
             AND created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS learners FROM learners WHERE institution_id = ?`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS approved
           FROM online_admission_requests
           WHERE institution_id = ? AND UPPER(COALESCE(status,'')) IN ('APPROVED','ADMITTED','ENROLLED')`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS rejected
           FROM online_admission_requests
           WHERE institution_id = ? AND UPPER(COALESCE(status,'')) IN ('REJECTED','DECLINED')`,
          [institutionId]
        )
      ]);

      const alerts = [];
      const pending = toNum(pendingRow.pending);
      const recent = toNum(recentRow.recent);
      const enrolled = toNum(capacityRow.learners);
      const capacityTarget = Math.max(enrolled, Math.ceil(enrolled * 1.05));
      if (pending > 0) {
        alerts.push({
          severity: pending > 10 ? "warning" : "info",
          title: "Pending admissions",
          message: `${pending} application(s) awaiting review.`,
          count: pending
        });
      }
      if (recent > 0) {
        alerts.push({
          severity: "info",
          title: "New applications",
          message: `${recent} application(s) received in the last 7 days.`,
          count: recent
        });
      }

      res.json({
        rev: REV,
        institution_id: institutionId,
        pendingApplications: pending,
        recentApplications: recent,
        approvedApplications: toNum(approvedRow.approved),
        rejectedApplications: toNum(rejectedRow.rejected),
        enrolledLearners: enrolled,
        availableCapacity: Math.max(0, capacityTarget - enrolled),
        alerts
      });
    })
  );

  app.get(
    "/api/dashboard/hr/summary",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const [staffRow, leaveRow, leavePendingRow, appraisalRow, contractRow, vacancyRow, disciplineRow, malpracticeRow] = await Promise.all([
        safeRow(
          query,
          `SELECT
             (SELECT COUNT(*) FROM teacher_profiles WHERE institution_id = ?) AS teachers,
             (SELECT COUNT(*) FROM non_teaching_staff_profiles WHERE institution_id = ?) AS support`,
          [institutionId, institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS on_leave
           FROM hr_leave_requests
           WHERE institution_id = ?
             AND LOWER(COALESCE(status,'')) IN ('approved','active')
             AND CURDATE() BETWEEN COALESCE(start_date, created_at) AND COALESCE(end_date, created_at)`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS pending
           FROM hr_leave_requests
           WHERE institution_id = ? AND LOWER(COALESCE(status,'')) IN ('pending','submitted')`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS pending
           FROM hr_appraisals
           WHERE institution_id = ?
             AND LOWER(COALESCE(status,'')) IN ('pending','submitted','draft')`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS expiring
           FROM non_teaching_staff_profiles
           WHERE institution_id = ?
             AND contract_end_date IS NOT NULL
             AND contract_end_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS open FROM hr_vacancies
           WHERE institution_id = ? AND LOWER(COALESCE(status,'')) IN ('open','published','active')`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS cases FROM misconduct_incidents WHERE institution_id = ? AND LOWER(COALESCE(status,'')) IN ('open','active','investigation','pending')`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS cases FROM exam_malpractice_records WHERE institution_id = ? AND LOWER(COALESCE(status,'')) IN ('open','investigation','pending','reported')`,
          [institutionId]
        )
      ]);

      const teachers = toNum(staffRow.teachers);
      const support = toNum(staffRow.support);

      res.json({
        rev: REV,
        institution_id: institutionId,
        totalEmployees: teachers + support,
        teachers,
        supportStaff: support,
        onLeaveToday: toNum(leaveRow.on_leave),
        leavePending: toNum(leavePendingRow.pending),
        pendingAppraisals: toNum(appraisalRow.pending),
        staffDueAppraisal: toNum(appraisalRow.pending),
        vacanciesOpen: toNum(vacancyRow.open),
        disciplineCases: toNum(disciplineRow.cases) + toNum(malpracticeRow.cases),
        disciplinePending: toNum(disciplineRow.cases),
        contractsExpiringSoon: toNum(contractRow.expiring)
      });
    })
  );

  app.get(
    "/api/dashboard/timetable/today",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const today = dayNames[new Date().getDay()];
      const teacherName = clean(req.query.staffName || req.query.teacher || req.user?.full_name || "");
      const { lookupTeacherProfile } = require("../src/utils/teacherProfileLookup");
      const tpRow = teacherName || req.user?.id
        ? await lookupTeacherProfile(query, {
          institutionId,
          userId: Number(req.user?.id || 0),
          fullName: teacherName || req.user?.full_name,
          email: req.user?.email,
          username: req.user?.username
        }).catch(() => null)
        : null;
      const teacherFilter = teacherName
        ? ` AND LOWER(TRIM(COALESCE(teacher_name,''))) = LOWER(TRIM(?))`
        : "";
      const params = teacherName ? [institutionId, today, teacherName] : [institutionId, today];

      const rows = await safeQuery(
        query,
        `SELECT id, teacher_name, grade, stream, learning_area,
                start_time, end_time, day_of_week, timetable_category
         FROM teacher_timetable
         WHERE institution_id = ?
           AND LOWER(COALESCE(day_of_week,'')) = LOWER(?)
           ${teacherFilter}
         ORDER BY start_time, grade, stream`,
        params
      );

      let allocRows = [];
      if (!rows.length && (teacherName || tpRow?.id)) {
        const allocParams = [institutionId, today];
        let allocSql = `SELECT teacher_name, grade, stream, learning_area,
                  start_time, end_time, day_of_week
           FROM staff_lesson_allocations
           WHERE institution_id = ?
             AND ${sqlStaffLessonDayMatch("staff_lesson_allocations")}`;
        if (tpRow?.id) {
          allocSql += ` AND ${sqlStaffLessonProfileMatch("staff_lesson_allocations", "?", "?")}`;
          allocParams.push(tpRow.id, `tp:${tpRow.id}`);
        } else if (teacherName) {
          allocSql += ` AND ${sqlStaffLessonTeacherNameMatch("staff_lesson_allocations")}`;
          allocParams.push(teacherName);
        }
        allocSql += " ORDER BY start_time, id";
        allocRows = await safeQuery(query, allocSql, allocParams).catch(() => []);
      }

      const sourceRows = rows.length ? rows : allocRows;

      const now = new Date();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const parseMins = (t) => {
        if (!t) return null;
        const parts = String(t).trim().match(/(\d{1,2}):(\d{2})/);
        if (!parts) return null;
        return Number(parts[1]) * 60 + Number(parts[2]);
      };

      const lessons = sourceRows.map((r) => {
        const startMins = parseMins(r.start_time);
        const endMins = parseMins(r.end_time);
        const current = startMins != null && endMins != null && nowMins >= startMins && nowMins <= endMins;
        return {
          id: r.id,
          teacher: r.teacher_name,
          grade: r.grade,
          stream: r.stream,
          la: r.learning_area,
          learningArea: r.learning_area,
          startTime: r.start_time,
          endTime: r.end_time,
          room: "",
          current,
          category: r.timetable_category
        };
      });

      const classKeys = new Set(lessons.map((l) => `${l.grade}|${l.stream || ""}`));

      res.json({
        rev: REV,
        institution_id: institutionId,
        day: today,
        total: lessons.length,
        lessons,
        items: lessons,
        classesTaught: classKeys.size
      });
    })
  );

  app.get(
    "/api/dashboard/timetable/coverage",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const teacherName = clean(req.query.staffName || req.query.teacher || req.user?.full_name || "");

      const [planRow, conductedRow, ttRows] = await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(*) AS planned,
                  SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
                  SUM(CASE WHEN status IN ('submitted','pending') THEN 1 ELSE 0 END) AS submitted
           FROM lesson_plans WHERE institution_id = ?`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS conducted
           FROM records_of_work WHERE institution_id = ?`,
          [institutionId]
        ),
        teacherName
          ? safeQuery(
            query,
            `SELECT grade, stream, learning_area, COUNT(*) AS slots
             FROM teacher_timetable
             WHERE institution_id = ? AND LOWER(TRIM(COALESCE(teacher_name,''))) = LOWER(TRIM(?))
             GROUP BY grade, stream, learning_area ORDER BY grade, stream`,
            [institutionId, teacherName]
          )
          : safeQuery(
            query,
            `SELECT grade, stream, learning_area, COUNT(*) AS slots
             FROM teacher_timetable WHERE institution_id = ?
             GROUP BY grade, stream, learning_area ORDER BY grade, stream LIMIT 50`,
            [institutionId]
          )
      ]);

      const planned = toNum(planRow.planned);
      const approved = toNum(planRow.approved);
      const conducted = toNum(conductedRow.conducted);
      const coveragePct = planned ? Math.round((conducted / planned) * 1000) / 10 : 0;
      const scheduledTotal = (ttRows || []).reduce((sum, r) => sum + toNum(r.slots), 0);
      const deliveredTotal = conducted || scheduledTotal;
      const remainingLessons = Math.max(0, planned - conducted);

      res.json({
        rev: REV,
        institution_id: institutionId,
        lessonPlans: {
          planned,
          approved,
          submitted: toNum(planRow.submitted),
          approvalPct: planned ? Math.round((approved / planned) * 1000) / 10 : 0
        },
        conducted,
        coveragePct,
        termCoveragePct: coveragePct,
        weekCoveragePct: coveragePct,
        totalLessonsTerm: planned || scheduledTotal,
        lessonsTaught: deliveredTotal,
        remainingLessons,
        byClass: (ttRows || []).map((r) => ({
          grade: r.grade,
          stream: r.stream || "",
          la: r.learning_area,
          scheduled: toNum(r.slots),
          delivered: toNum(r.slots),
          pct: 100
        }))
      });
    })
  );

  app.get(
    "/api/dashboard/parent/learners",
    ...guard,
    asyncHandler(async (req, res) => {
      const parentIdNumber = clean(req.user?.parent_id_number || "");
      let linked = [];

      if (parentIdNumber) {
        linked = await safeQuery(
          query,
          `SELECT id,
                  TRIM(CONCAT(COALESCE(first_name,''), ' ', COALESCE(last_name,''))) AS name,
                  grade, stream, institution_id
           FROM learners
           WHERE parent_id_number = ? AND is_active = 1
           ORDER BY grade, stream, last_name, first_name`,
          [parentIdNumber]
        );
      }

      if (!linked.length && Number(req.user?.learner_id || 0)) {
        linked = await safeQuery(
          query,
          `SELECT id,
                  TRIM(CONCAT(COALESCE(first_name,''), ' ', COALESCE(last_name,''))) AS name,
                  grade, stream, institution_id
           FROM learners WHERE id = ? AND is_active = 1`,
          [Number(req.user.learner_id)]
        );
      }

      if (!linked.length) {
        const parentUserId = Number(req.user?.id || 0);
        linked = await safeQuery(
          query,
          `SELECT l.id,
                  TRIM(CONCAT(COALESCE(l.first_name,''), ' ', COALESCE(l.last_name,''))) AS name,
                  l.grade, l.stream, l.institution_id
           FROM parent_learner_links pll
           JOIN learners l ON l.id = pll.learner_id
           WHERE pll.parent_user_id = ? OR pll.user_id = ?`,
          [parentUserId, parentUserId]
        );
      }

      res.json({
        rev: REV,
        learners: linked.map((r) => ({
          id: r.id,
          name: r.name,
          grade: r.grade,
          stream: r.stream,
          institution_id: r.institution_id
        }))
      });
    })
  );

  app.get(
    "/api/dashboard/parent/learner-report",
    ...guard,
    asyncHandler(async (req, res) => {
      const learnerId = Number(req.query?.learner_id || 0);
      if (!learnerId) {
        return res.status(400).json({ error: "learner_id is required.", rev: REV });
      }

      const [learnerRow, attRow, meanRow, assignRow, discRow, feeRow, subjectRows] = await Promise.all([
        safeRow(
          query,
          `SELECT id, first_name, last_name, grade, stream, institution_id, admission_number
           FROM learners WHERE id = ? AND LOWER(COALESCE(status,'active')) IN ('active','in session','continuing')`,
          [learnerId]
        ),
        safeRow(
          query,
          `SELECT ROUND(100 * SUM(status='Present') / NULLIF(COUNT(*),0), 1) AS rate,
                  SUM(status='Present') AS present_days,
                  SUM(status IN ('Absent','ABSENT')) AS absent_days
           FROM attendance_records
           WHERE learner_id = ? AND attendance_type = 'Learner'`,
          [learnerId]
        ),
        safeRow(
          query,
          `SELECT ROUND(AVG(CAST(marks AS DECIMAL(10,2))), 1) AS mean_score
           FROM exam_marks_records
           WHERE learner_id = ? AND marks IS NOT NULL AND marks <> ''`,
          [learnerId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN LOWER(COALESCE(status,'')) IN ('submitted','done','completed') THEN 1 ELSE 0 END) AS done,
                  SUM(CASE WHEN LOWER(COALESCE(status,'')) IN ('pending','open') THEN 1 ELSE 0 END) AS pending
           FROM learner_assignments WHERE learner_id = ?`,
          [learnerId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS cases FROM misconduct_records WHERE learner_id = ?`,
          [learnerId]
        ),
        safeRow(
          query,
          `SELECT COALESCE(SUM(balance), 0) AS balance
           FROM finance_fee_balances WHERE learner_id = ? AND balance > 0`,
          [learnerId]
        ).catch(() => ({ balance: 0 })),
        safeRow(
          query,
          `SELECT COUNT(*) AS cnt FROM exam_marks_records WHERE learner_id = ? AND marks IS NOT NULL AND marks <> '' LIMIT 1`,
          [learnerId]
        ).catch(() => ({ cnt: 0 }))
      ]);

      if (!learnerRow?.id) {
        return res.status(404).json({ error: "Learner not found.", rev: REV });
      }

      const instId = Number(learnerRow.institution_id || 0);
      const verifiedBatch = instId ? await safeRow(
        query,
        `SELECT vr.batch_id, vr.status, b.batch_number
         FROM exam_verification_records vr
         JOIN exam_batch_numbers b ON b.id = vr.batch_id AND b.institution_id = vr.institution_id
         WHERE vr.institution_id = ? AND vr.status = 'verified'
         ORDER BY vr.verified_at DESC LIMIT 1`,
        [instId]
      ) : null;
      const resultsEmbargoed = !verifiedBatch?.batch_id;

      let subjectMarks = [];
      if (!resultsEmbargoed && toNum(subjectRows.cnt) > 0) {
        subjectMarks = await safeQuery(
          query,
          `SELECT COALESCE(NULLIF(TRIM(learning_area), ''), NULLIF(TRIM(subject), ''), 'Subject') AS la,
                  ROUND(AVG(CAST(marks AS DECIMAL(10,2))), 1) AS score
           FROM exam_marks_records
           WHERE learner_id = ? AND marks IS NOT NULL AND marks <> ''
           GROUP BY la ORDER BY la LIMIT 20`,
          [learnerId]
        ).catch(() => []);
      }

      const learnerName = `${clean(learnerRow.first_name)} ${clean(learnerRow.last_name)}`.trim();
      const meanScore = resultsEmbargoed ? null : (meanRow.mean_score != null ? toNum(meanRow.mean_score) : null);

      res.json({
        rev: REV,
        results_pending: resultsEmbargoed,
        exam_results_message: resultsEmbargoed
          ? "Exam results are pending moderation approval and will appear here once published."
          : null,
        name: learnerName,
        grade: learnerRow.grade,
        stream: learnerRow.stream,
        admissionNo: learnerRow.admission_number || null,
        feeBalance: toNum(feeRow.balance),
        learner: {
          id: learnerRow.id,
          name: learnerName,
          grade: learnerRow.grade,
          stream: learnerRow.stream,
          institution_id: learnerRow.institution_id
        },
        attendance: {
          ratePct: toNum(attRow.rate),
          termPct: toNum(attRow.rate),
          presentDays: toNum(attRow.present_days),
          absentDays: toNum(attRow.absent_days)
        },
        meanScore,
        lastExam: meanScore != null ? {
          mean: meanScore,
          subjects: subjectMarks.map((r) => ({ la: r.la, score: toNum(r.score) }))
        } : null,
        assignments: {
          total: toNum(assignRow.total),
          completed: toNum(assignRow.done),
          pending: toNum(assignRow.pending)
        },
        disciplineCases: toNum(discRow.cases)
      });
    })
  );

  app.get(
    "/api/dashboard/learner/assignments-due",
    ...guard,
    asyncHandler(async (req, res) => {
      const learnerId = Number(req.user?.learner_id || req.query?.learner_id || 0);
      if (!learnerId) {
        return res.json({ rev: REV, items: [] });
      }

      const rows = await safeQuery(
        query,
        `SELECT id, title, subject, due_date, status
         FROM learner_assignments
         WHERE learner_id = ?
           AND LOWER(COALESCE(status,'')) IN ('pending','open','assigned')
           AND (due_date IS NULL OR due_date >= CURDATE())
         ORDER BY due_date ASC
         LIMIT 20`,
        [learnerId]
      );

      res.json({
        rev: REV,
        learner_id: learnerId,
        items: rows.map((r) => ({
          id: r.id,
          title: r.title || "",
          subject: r.subject || "",
          due: r.due_date,
          status: r.status || "pending"
        }))
      });
    })
  );

  app.get(
    "/api/dashboard/bom/summary",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;

      const [instRow, learnerRow, financeRow, complianceRow] = await Promise.all([
        safeRow(
          query,
          `SELECT institution_name, county, institution_level FROM institutions WHERE id = ?`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM learners WHERE institution_id = ?`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COALESCE(SUM(amount_paid), 0) AS collected
           FROM finance_fee_payments
           WHERE institution_id = ? AND YEAR(payment_date) = YEAR(CURDATE())`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COALESCE(SUM(amount_required), 0) AS expected
           FROM finance_fee_structures
           WHERE institution_id = ? AND year = YEAR(CURDATE())`,
          [institutionId]
        )
      ]);

      const expected = toNum(complianceRow.expected);
      const collected = toNum(financeRow.collected);

      res.json({
        rev: REV,
        institution_id: institutionId,
        institutionName: instRow.institution_name || "",
        county: instRow.county || "",
        level: instRow.institution_level || "",
        enrollment: toNum(learnerRow.total),
        feeCollectionPct: expected ? Math.round((collected / expected) * 1000) / 10 : 0,
        collectedYear: collected,
        expectedYear: expected
      });
    })
  );

  app.get(
    "/api/dashboard/service-provider/summary",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const providerTokenId = String(req.user?.id || "");
      const providerId = providerTokenId.startsWith("SERVICE_PROVIDER-")
        ? Number(providerTokenId.slice("SERVICE_PROVIDER-".length))
        : Number(req.user?.provider_id || 0);

      const tenderWhere = institutionId ? "WHERE institution_id = ?" : "";
      const tenderParams = institutionId ? [institutionId] : [];

      const [activeRow, appRow] = await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(*) AS active FROM service_provider_tenders
           ${tenderWhere}${tenderWhere ? " AND" : "WHERE"} status IN ('published','closing')`,
          tenderParams
        ),
        providerId
          ? safeRow(
              query,
              `SELECT COUNT(*) AS total,
                      SUM(CASE WHEN status IN ('submitted','under_review','pending') THEN 1 ELSE 0 END) AS pending,
                      SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved
               FROM service_provider_tender_applications WHERE provider_id = ?`,
              [providerId]
            )
          : Promise.resolve({ total: 0, pending: 0, approved: 0 })
      ]);

      res.json({
        rev: REV,
        institution_id: institutionId || null,
        provider_id: providerId || null,
        activeTenders: toNum(activeRow.active),
        applications: {
          total: toNum(appRow.total),
          pending: toNum(appRow.pending),
          approved: toNum(appRow.approved)
        }
      });
    })
  );

  app.get(
    "/api/dashboard/institution/operations",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await requireInstitution(deps, req, res);
      if (!institutionId) return;
      const today = new Date().toISOString().slice(0, 10);

      const [visitorsRow, ttRows, announceRow, eventRow, bomRow, policyRow] = await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN LOWER(COALESCE(status,'')) LIKE '%in%' THEN 1 ELSE 0 END) AS checked_in
           FROM imis_attendance_visitors
           WHERE institution_id = ? AND visit_date = ? AND deleted_at IS NULL`,
          [institutionId, today]
        ),
        safeQuery(
          query,
          `SELECT teacher_name, grade, stream, learning_area, start_time, end_time, day_of_week
           FROM teacher_timetable
           WHERE institution_id = ? AND LOWER(COALESCE(day_of_week,'')) = LOWER(DATE_FORMAT(CURDATE(), '%W'))
           ORDER BY start_time`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS unread FROM communication_announcements
           WHERE (institution_id = ? OR institution_id IS NULL OR institution_id = 0)
             AND created_at >= DATE_SUB(CURDATE(), INTERVAL 14 DAY)`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS upcoming FROM institution_events
           WHERE institution_id = ? AND event_date >= CURDATE() AND event_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS due FROM governance_meetings
           WHERE institution_id = ? AND meeting_date >= CURDATE() AND meeting_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS due FROM policy_documents
           WHERE institution_id = ? AND review_due_date IS NOT NULL AND review_due_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`,
          [institutionId]
        )
      ]);

      let timetableClashes = 0;
      const slots = ttRows || [];
      for (let i = 0; i < slots.length; i += 1) {
        for (let j = i + 1; j < slots.length; j += 1) {
          if (slots[i].teacher_name === slots[j].teacher_name
            && slots[i].start_time < slots[j].end_time
            && slots[j].start_time < slots[i].end_time) {
            timetableClashes += 1;
          }
        }
      }

      res.json({
        rev: REV,
        institution_id: institutionId,
        visitorsToday: toNum(visitorsRow.total),
        visitorsCheckedIn: toNum(visitorsRow.checked_in),
        timetableClashes,
        unreadAnnouncements: toNum(announceRow.unread),
        unreadNotifications: toNum(announceRow.unread),
        pendingCirculars: toNum(announceRow.unread),
        upcomingEvents: toNum(eventRow.upcoming),
        bomMeetingsDue: toNum(bomRow.due),
        paMeetingsDue: toNum(bomRow.due),
        policyReviewsDue: toNum(policyRow.due)
      });
    })
  );

  app.get(
    "/api/dashboard/announcements",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      const limit = Math.min(Math.max(toNum(req.query?.limit || 20), 1), 100);

      const params = [];
      let sql = `SELECT id, title, body, audience, priority, created_at
                 FROM communication_announcements WHERE 1=1`;
      if (institutionId) {
        sql += " AND (institution_id = ? OR institution_id IS NULL OR institution_id = 0)";
        params.push(institutionId);
      }
      sql += " ORDER BY created_at DESC LIMIT ?";
      params.push(limit);

      const rows = await safeQuery(query, sql, params);

      res.json({
        rev: REV,
        institution_id: institutionId || null,
        items: rows.map((r) => ({
          id: r.id,
          title: r.title,
          body: r.body,
          audience: r.audience,
          priority: r.priority,
          createdAt: r.created_at
        }))
      });
    })
  );

  // ── TSC national dashboard endpoints ────────────────────────────────────

  app.get(
    "/api/tsc/dashboard/stats",
    ...guard,
    asyncHandler(async (req, res) => {
      const filters = parseNationalDashboardFilters(req);
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const tscWhere = institutionId ? "WHERE tp.institution_id = ?" : "WHERE 1=1";
      const params = institutionId ? [institutionId] : [];
      const tscFilter = `${tscWhere}${sqlTscTeachersClause("tp")}`;
      const planParams = [];
      let planSql = `SELECT COUNT(*) AS planned,
                            SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved
                     FROM lesson_plans WHERE 1=1`;
      if (institutionId) {
        planSql += " AND institution_id = ?";
        planParams.push(institutionId);
      }
      if (filters.academicYear) {
        planSql += " AND academic_year = ?";
        planParams.push(filters.academicYear);
      }
      if (filters.term) {
        planSql += sqlTermMatch("term", filters.term, planParams);
      }

      const [teacherRow, genderRow, absentRow, leaveRow, planRow, vacancyRow, categoryRows, learnerRow, missingTscRow, countyRows, instRows, subjectRows] = await Promise.all([
        safeRow(query, `SELECT COUNT(*) AS total FROM teacher_profiles tp ${tscFilter}`, params),
        safeRow(
          query,
          `SELECT 0 AS male, 0 AS female
           FROM teacher_profiles tp ${tscFilter} LIMIT 1`,
          params
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS absent
           FROM attendance_records ar
           INNER JOIN teacher_profiles tp ON tp.institution_id = ar.institution_id
             AND LOWER(TRIM(COALESCE(tp.full_name,''))) = LOWER(TRIM(COALESCE(ar.staff_name,'')))
           WHERE ar.attendance_type = 'Teacher'
             AND DATE(COALESCE(ar.attendance_date, ar.recorded_at)) = CURDATE()
             AND ar.status IN ('Absent','ABSENT')
             ${institutionId ? "AND ar.institution_id = ?" : ""}
             ${sqlTscTeachersClause("tp")}`,
          institutionId ? [institutionId] : []
        ).catch(() => ({ absent: 0 })),
        safeRow(
          query,
          `SELECT COUNT(DISTINCT lr.staff_id) AS on_leave
           FROM hr_leave_requests lr
           INNER JOIN teacher_profiles tp ON tp.id = lr.staff_id AND tp.institution_id = lr.institution_id
           WHERE LOWER(COALESCE(lr.status,'')) IN ('approved','active')
             AND CURDATE() BETWEEN COALESCE(lr.start_date, lr.created_at) AND COALESCE(lr.end_date, lr.created_at)
             ${institutionId ? "AND lr.institution_id = ?" : ""}
             ${sqlTscTeachersClause("tp")}`,
          institutionId ? [institutionId] : []
        ).catch(() => ({ on_leave: 0 })),
        safeRow(query, planSql, planParams),
        safeRow(
          query,
          `SELECT COUNT(*) AS open FROM hr_vacancies
           WHERE status IN ('open','active','published')
             ${institutionId ? "AND institution_id = ?" : ""}`,
          institutionId ? [institutionId] : []
        ),
        safeQuery(
          query,
          `SELECT ${sqlTeacherCategoryExpr("tp")} AS label,
                  COUNT(*) AS count
           FROM teacher_profiles tp ${tscFilter}
           GROUP BY ${sqlTeacherCategoryExpr("tp")} ORDER BY count DESC LIMIT 8`,
          params
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM learners lp
           ${institutionId ? "INNER JOIN institutions i ON i.id = lp.institution_id WHERE lp.institution_id = ? AND i.is_active = 1" : "INNER JOIN institutions i ON i.id = lp.institution_id WHERE i.is_active = 1"}
           ${sqlActiveLearnersClause("lp")}`,
          institutionId ? [institutionId] : []
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS missing FROM teacher_profiles tp
           ${tscFilter} AND
           (tp.tsc_number IS NULL OR TRIM(tp.tsc_number) = '' OR TRIM(tp.tsc_number) IN ('0','N/A','NA'))`,
          params
        ),
        safeQuery(
          query,
          `SELECT COALESCE(NULLIF(TRIM(i.county), ''), 'Unspecified') AS label,
                  COUNT(DISTINCT tp.id) AS count
           FROM teacher_profiles tp
           INNER JOIN institutions i ON i.id = tp.institution_id
           ${institutionId ? "WHERE tp.institution_id = ?" : "WHERE 1=1"}
           ${sqlTscTeachersClause("tp")}
           GROUP BY label ORDER BY count DESC LIMIT 12`,
          institutionId ? [institutionId] : []
        ),
        safeQuery(
          query,
          `SELECT COALESCE(NULLIF(TRIM(i.name), ''), 'Institution') AS label,
                  COUNT(DISTINCT tp.id) AS count
           FROM teacher_profiles tp
           INNER JOIN institutions i ON i.id = tp.institution_id
           ${institutionId ? "WHERE tp.institution_id = ?" : "WHERE 1=1"}
           ${sqlTscTeachersClause("tp")}
           GROUP BY tp.institution_id, label ORDER BY count DESC LIMIT 12`,
          institutionId ? [institutionId] : []
        ),
        safeQuery(
          query,
          `SELECT ${sqlTeacherLaExpr("tp")} AS label,
                  COUNT(*) AS count
           FROM teacher_profiles tp ${tscFilter}
           GROUP BY ${sqlTeacherLaExpr("tp")} ORDER BY count DESC LIMIT 12`,
          params
        )
      ]);

      const total = toNum(teacherRow.total);
      const absent = toNum(absentRow.absent);
      const onLeave = toNum(leaveRow.on_leave);
      const planned = toNum(planRow.planned);
      const approved = toNum(planRow.approved);
      const present = Math.max(0, total - absent - onLeave);
      const avgAttendance = total ? Math.round((present / total) * 1000) / 10 : 0;
      const learners = toNum(learnerRow.total);
      const teacherLearnerRatio = total ? Math.round((learners / total) * 10) / 10 : 0;
      const missingTsc = toNum(missingTscRow.missing);
      const byCounty = (countyRows || []).map((r) => ({ label: r.label, count: toNum(r.count) }));
      const byInstitution = (instRows || []).map((r) => ({ label: r.label, count: toNum(r.count) }));
      const bySubject = (subjectRows || []).map((r) => ({ label: r.label, count: toNum(r.count) }));
      const vacanciesOpen = toNum(vacancyRow.open);

      res.json({
        rev: REV,
        scope: "tsc",
        institution_id: institutionId || null,
        academic_year: filters.academicYear || null,
        term: filters.term || null,
        hasData: total > 0 || planned > 0,
        totalTeachers: total,
        activeTeachers: present,
        male: toNum(genderRow.male),
        female: toNum(genderRow.female),
        onDutyToday: present,
        absentToday: absent,
        onLeave,
        absentUnexcused: absent,
        avgAttendance,
        lessonCoverage: planned ? Math.round((approved / planned) * 1000) / 10 : 0,
        lessonCompliancePct: planned ? Math.round((approved / planned) * 1000) / 10 : 0,
        vacanciesOpen,
        teacherLearnerRatio,
        learners,
        missingTsc,
        subjectShortages: vacanciesOpen,
        byCategory: categoryRows.map((r) => ({ label: r.label, count: toNum(r.count) })),
        byCounty,
        byInstitution,
        bySubject
      });
    })
  );

  app.get(
    "/api/tsc/dashboard/attendance-by-type",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const params = [];
      let sql = `SELECT COALESCE(NULLIF(TRIM(i.institution_type), ''), 'General') AS type,
                        COUNT(*) AS total,
                        SUM(CASE WHEN ar.status IN ('Present','PRESENT') THEN 1 ELSE 0 END) AS present
                 FROM attendance_records ar
                 LEFT JOIN institutions i ON i.id = ar.institution_id
                 INNER JOIN teacher_profiles tp ON tp.institution_id = ar.institution_id
                   AND LOWER(TRIM(COALESCE(tp.full_name,''))) = LOWER(TRIM(COALESCE(ar.staff_name,'')))
                 WHERE ar.attendance_type = 'Teacher'
                   AND DATE(COALESCE(ar.attendance_date, ar.recorded_at)) = CURDATE()
                   ${sqlTscTeachersClause("tp")}`;
      if (institutionId) {
        sql += " AND ar.institution_id = ?";
        params.push(institutionId);
      }
      sql += " GROUP BY type ORDER BY total DESC";

      const rows = await safeQuery(query, sql, params);

      res.json({
        rev: REV,
        scope: "tsc",
        institution_id: institutionId || null,
        hasData: rows.length > 0,
        items: rows.map((r) => ({ status: r.type || "Unknown", total: toNum(r.total) })),
        types: rows.map((r) => {
          const total = toNum(r.total);
          const present = toNum(r.present);
          return {
            type: r.type || "General",
            total,
            present,
            pct: total ? Math.round((present / total) * 1000) / 10 : 0
          };
        })
      });
    })
  );

  app.get(
    "/api/tsc/dashboard/lesson-coverage",
    ...guard,
    asyncHandler(async (req, res) => {
      const filters = parseNationalDashboardFilters(req);
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const params = [];
      let instClause = "WHERE 1=1";
      if (institutionId) {
        instClause = "WHERE tp.institution_id = ?";
        params.push(institutionId);
      }
      instClause += sqlTscTeachersClause("tp");

      const planParams = [];
      let planSql = `SELECT COUNT(*) AS planned,
                            SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
                            SUM(CASE WHEN status IN ('submitted','pending') THEN 1 ELSE 0 END) AS submitted
                     FROM lesson_plans WHERE 1=1`;
      if (institutionId) {
        planSql += " AND institution_id = ?";
        planParams.push(institutionId);
      }
      if (filters.academicYear) {
        planSql += " AND academic_year = ?";
        planParams.push(filters.academicYear);
      }
      if (filters.term) {
        planSql += sqlTermMatch("term", filters.term, planParams);
      }

      const [planRow, areaRows] = await Promise.all([
        safeRow(query, planSql, planParams),
        safeQuery(
          query,
          `SELECT ${sqlTeacherLaExpr("tp")} AS name,
                  COUNT(DISTINCT tp.id) AS teachers
           FROM teacher_profiles tp ${instClause}
           GROUP BY ${sqlTeacherLaExpr("tp")} ORDER BY teachers DESC LIMIT 12`,
          params
        )
      ]);

      const planned = toNum(planRow.planned);
      const approved = toNum(planRow.approved);
      const coveragePct = planned ? Math.round((approved / planned) * 1000) / 10 : 0;

      res.json({
        rev: REV,
        scope: "tsc",
        institution_id: institutionId || null,
        academic_year: filters.academicYear || null,
        term: filters.term || null,
        hasData: planned > 0 || areaRows.length > 0,
        planned,
        approved,
        submitted: toNum(planRow.submitted),
        coveragePct,
        byLearningArea: areaRows.map((r) => ({ label: r.name, teachers: toNum(r.teachers) })),
        las: areaRows.map((r) => ({
          name: r.name,
          teachers: toNum(r.teachers),
          pct: coveragePct
        }))
      });
    })
  );

  app.get(
    "/api/tsc/dashboard/enrollment",
    ...guard,
    asyncHandler(async (req, res) => {
      const filters = parseNationalDashboardFilters(req);
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const scopeParams = institutionId ? [institutionId] : [];
      const instClause = institutionId ? " AND i.id = ? " : "";

      const gradeRows = await safeQuery(
        query,
        `SELECT ${sqlLearnerGradeExpr("l")} AS grade,
                ${sqlLearnerStreamExpr("l")} AS stream,
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(COALESCE(l.gender,'')) = 'male' THEN 1 ELSE 0 END) AS male,
                SUM(CASE WHEN LOWER(COALESCE(l.gender,'')) = 'female' THEN 1 ELSE 0 END) AS female
         FROM learners l
         INNER JOIN institutions i ON i.id = l.institution_id
         WHERE i.is_active = 1${instClause}${sqlActiveLearnersClause("l")}
         GROUP BY ${sqlLearnerGradeExpr("l")}, ${sqlLearnerStreamExpr("l")}
         ORDER BY grade, stream`,
        scopeParams
      );

      res.json({
        rev: REV,
        scope: "tsc",
        institution_id: institutionId || null,
        academic_year: filters.academicYear || null,
        term: filters.term || null,
        hasData: gradeRows.length > 0,
        gradeStreamGrid: gradeRows.map((r) => ({
          grade: r.grade,
          stream: r.stream,
          total: toNum(r.total),
          male: toNum(r.male),
          female: toNum(r.female)
        }))
      });
    })
  );

  app.get(
    "/api/tsc/dashboard/exam-performance",
    ...guard,
    asyncHandler(async (req, res) => {
      const filters = parseNationalDashboardFilters(req);
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      if (!institutionId) {
        return res.json({
          rev: REV,
          scope: "tsc",
          hasData: false,
          message: "Select an institution to view learner exam performance."
        });
      }
      const payload = await buildMoEExamPerformance(query, institutionId, filters);
      if (!payload.hasData && (filters.academicYear || filters.term)) {
        const fallback = await buildMoEExamPerformance(query, institutionId, {
          academicYear: null,
          term: null
        });
        if (fallback?.hasData) {
          return res.json({ rev: REV, scope: "tsc", institution_id: institutionId, ...fallback });
        }
      }
      res.json({ rev: REV, scope: "tsc", institution_id: institutionId, ...payload });
    })
  );

  app.get(
    "/api/tsc/dashboard/leave",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const params = [];
      let sql = `SELECT tp.full_name, tp.tsc_number, lr.leave_type, lr.start_date, lr.end_date, lr.status,
                        COALESCE(NULLIF(TRIM(i.institution_name), ''), 'Institution') AS institution_name
                 FROM hr_leave_requests lr
                 INNER JOIN teacher_profiles tp ON tp.id = lr.staff_id AND tp.institution_id = lr.institution_id
                 LEFT JOIN institutions i ON i.id = tp.institution_id
                 WHERE LOWER(COALESCE(lr.status,'')) IN ('approved','active','pending','submitted')`;
      if (!institutionId) sql += sqlTscTeachersClause("tp");
      if (institutionId) {
        sql += " AND lr.institution_id = ?";
        params.push(institutionId);
      }
      sql += " ORDER BY lr.start_date DESC LIMIT 40";

      const rows = await safeQuery(query, sql, params).catch(() => []);
      const onLeaveToday = rows.filter((r) => {
        const st = String(r.status || "").toLowerCase();
        if (!["approved", "active"].includes(st)) return false;
        const start = r.start_date ? new Date(r.start_date) : null;
        const end = r.end_date ? new Date(r.end_date) : null;
        const now = new Date();
        return start && end && now >= start && now <= end;
      });

      const byType = new Map();
      rows.forEach((r) => {
        const t = clean(r.leave_type) || "Other Leave";
        byType.set(t, (byType.get(t) || 0) + 1);
      });
      const leaveTypeBreakdown = STANDARD_LEAVE_TYPES.map((type) => ({
        type,
        count: byType.get(type) || 0
      }));
      byType.forEach((count, type) => {
        if (!STANDARD_LEAVE_TYPES.includes(type)) {
          leaveTypeBreakdown.push({ type, count });
        }
      });

      res.json({
        rev: REV,
        scope: "tsc",
        institution_id: institutionId || null,
        hasData: true,
        onLeaveToday: onLeaveToday.length,
        leaveTypeBreakdown,
        recoveryPlanModule: "HR Leave Management → Lesson Recovery Plan",
        source: "HR Leave Management (hr_leave_requests)",
        items: rows.map((r) => ({
          name: r.full_name,
          tscNumber: r.tsc_number,
          leaveType: r.leave_type,
          startDate: r.start_date,
          endDate: r.end_date,
          status: r.status,
          institution: r.institution_name
        }))
      });
    })
  );

  app.get(
    "/api/tsc/dashboard/staff-clock-register",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const period = parseClockPeriodRange(
        req.query?.period_type || "day",
        req.query?.start_date || req.query?.date || "",
        req.query?.end_date || ""
      );
      const params = [period.startDate, period.endDate];
      let sql = `SELECT DATE(COALESCE(ar.attendance_date, ar.recorded_at)) AS att_day,
                        COALESCE(tp.full_name, ar.staff_name, 'Staff') AS full_name,
                        COALESCE(tp.tsc_number, '') AS tsc_number,
                        TIME_FORMAT(ar.time_in, '%H:%i:%s') AS time_in,
                        TIME_FORMAT(ar.time_out, '%H:%i:%s') AS time_out,
                        ar.remarks AS principal_comment,
                        ar.status
                 FROM attendance_records ar
                 LEFT JOIN teacher_profiles tp ON tp.institution_id = ar.institution_id
                   AND (tp.id = ar.staff_id OR LOWER(TRIM(COALESCE(tp.full_name,''))) = LOWER(TRIM(COALESCE(ar.staff_name,''))))
                 WHERE ar.attendance_type = 'Teacher'
                   AND DATE(COALESCE(ar.attendance_date, ar.recorded_at)) BETWEEN ? AND ?`;
      if (institutionId) {
        sql += " AND ar.institution_id = ?";
        params.push(institutionId);
      }
      sql += " ORDER BY att_day ASC, full_name ASC LIMIT 800";
      const rows = await safeQuery(query, sql, params).catch(() => []);
      const principalName = institutionId ? await resolvePrincipalHoiName(query, institutionId) : "Principal / HOI";
      const dayMap = new Map();
      rows.forEach((r) => {
        const dayKey = String(r.att_day || "").slice(0, 10);
        if (!dayKey) return;
        if (!dayMap.has(dayKey)) {
          const d = new Date(dayKey);
          const label = d.toLocaleDateString("en-GB", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
          });
          dayMap.set(dayKey, { date: dayKey, dateLabel: label, rows: [] });
        }
        dayMap.get(dayKey).rows.push({
          name: r.full_name,
          tscNumber: r.tsc_number || "—",
          timeIn: r.time_in || "—",
          timeOut: r.time_out || "—",
          signature: "",
          principalComment: r.principal_comment || "",
          status: r.status || "—"
        });
      });
      if (period.periodType === "week" || period.periodType === "day") {
        const rangeStart = period.startDate;
        const rangeEnd = period.periodType === "day" ? period.startDate : period.endDate;
        enumerateClockDays(rangeStart, rangeEnd).forEach((dayKey) => {
          if (dayMap.has(dayKey)) return;
          const d = new Date(dayKey);
          const label = d.toLocaleDateString("en-GB", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
          });
          dayMap.set(dayKey, { date: dayKey, dateLabel: label, rows: [] });
        });
      }
      const days = [...dayMap.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const flatRows = rows.map((r) => ({
        name: r.full_name,
        tscNumber: r.tsc_number || "—",
        timeIn: r.time_in || "—",
        timeOut: r.time_out || "—",
        status: r.status || "—",
        date: String(r.att_day || "").slice(0, 10)
      }));
      const totals = flatRows.reduce(
        (acc, r) => {
          const st = String(r.status || "").toLowerCase();
          if (st.includes("present") || st.includes("late")) acc.present += 1;
          else if (st.includes("permission") || st.includes("excused")) acc.absent_with_permission += 1;
          else if (st.includes("duty")) acc.on_official_duty += 1;
          else acc.absent_without_permission += 1;
          return acc;
        },
        { present: 0, absent_with_permission: 0, absent_without_permission: 0, on_official_duty: 0 }
      );
      res.json({
        rev: REV,
        scope: "tsc",
        institution_id: institutionId || null,
        periodType: period.periodType,
        startDate: period.startDate,
        endDate: period.endDate,
        periodLabel: clockPeriodLabel(period),
        principalName,
        hasData: flatRows.length > 0,
        source: "Staff Attendance → attendance_records",
        totals,
        days,
        message: flatRows.length ? null : `No teacher clock-in/out records for ${period.startDate}${period.endDate !== period.startDate ? ` — ${period.endDate}` : ""}.`,
        rows: flatRows
      });
    })
  );

  app.get(
    "/api/tsc/dashboard/la-ratio",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const scopeMeta = await getInstitutionScopeMeta(query, institutionId);
      const params = [];
      let sql = `SELECT ${sqlTeacherLaExpr("tp")} AS la,
                        ${sqlTeacherCategoryExpr("tp")} AS level,
                        COUNT(*) AS teachers
                 FROM teacher_profiles tp
                 WHERE (tp.is_deleted IS NULL OR tp.is_deleted = 0)`;
      if (institutionId) {
        sql += " AND tp.institution_id = ?";
        params.push(institutionId);
      } else {
        sql += sqlTscTeachersClause("tp");
      }
      sql += ` GROUP BY ${sqlTeacherLaExpr("tp")}, ${sqlTeacherCategoryExpr("tp")} ORDER BY teachers DESC LIMIT 60`;

      const rows = await safeQuery(query, sql, params);
      const jssCountMap = new Map();
      rows.forEach((r) => {
        const laRaw = String(r.la || "").trim();
        const level = String(r.level || "").trim();
        if (!/junior|secondary|primary|general|pre/i.test(level) && level && !/junior/i.test(laRaw)) return;
        JUNIOR_SECONDARY_LEARNING_AREAS.forEach((canonical) => {
          const key = canonical.toLowerCase();
          const raw = laRaw.toLowerCase();
          if (raw === key || raw.startsWith(key.split(" ")[0]) || key.includes(raw) || raw.includes(key.split(" ")[0])) {
            jssCountMap.set(canonical, (jssCountMap.get(canonical) || 0) + toNum(r.teachers));
          }
        });
      });

      const levelTeacherCounts = new Map();
      rows.forEach((r) => {
        const mapped = mapTeacherToEstablishmentLevel(r.level, r.la || "");
        levelTeacherCounts.set(mapped, (levelTeacherCounts.get(mapped) || 0) + toNum(r.teachers));
      });

      const learnerParams = institutionId ? [institutionId] : [];
      const learnerRow = await safeRow(
        query,
        `SELECT COUNT(*) AS total FROM learners l
         INNER JOIN institutions i ON i.id = l.institution_id
         WHERE i.is_active = 1${institutionId ? " AND l.institution_id = ?" : ""}${sqlActiveLearnersClause("l")}`,
        learnerParams
      );
      const learners = toNum(learnerRow.total);

      const playTeachers = levelTeacherCounts.get("Play Group") || 0;
      const lowerPrimaryTeachers = levelTeacherCounts.get("Lower Primary") || 0;
      const upperPrimaryTeachers = levelTeacherCounts.get("Upper Primary") || 0;
      const juniorTeachers = levelTeacherCounts.get("Junior Secondary") || 0;

      const coverageSections = [
        {
          level: "Play Group / Pre-Primary",
          mode: "ALL learning areas",
          teachers: playTeachers + (levelTeacherCounts.get("PP1") || 0) + (levelTeacherCounts.get("PP2") || 0),
          items: [{ la: "ALL", teachers: playTeachers + (levelTeacherCounts.get("PP1") || 0) + (levelTeacherCounts.get("PP2") || 0) }]
        },
        {
          level: "Lower Primary",
          mode: "ALL learning areas",
          teachers: lowerPrimaryTeachers,
          items: [{ la: "ALL", teachers: lowerPrimaryTeachers }]
        },
        {
          level: "Upper Primary",
          mode: "ALL learning areas",
          teachers: upperPrimaryTeachers,
          items: [{ la: "ALL", teachers: upperPrimaryTeachers }]
        },
        {
          level: "Junior Secondary",
          mode: "Specialization per LA",
          teachers: juniorTeachers,
          items: JUNIOR_SECONDARY_LEARNING_AREAS.map((la) => ({
            la,
            teachers: jssCountMap.get(la) || 0
          }))
        }
      ].filter((section) => scopeMeta.hasSeniorSecondary || !/senior\s*secondary/i.test(section.level));

      const grid = coverageSections.flatMap((section) =>
        section.items.map((item) => ({
          la: item.la,
          level: section.level,
          teachers: item.teachers,
          ratio: item.teachers ? Math.round((learners / item.teachers) * 10) / 10 : null,
          mode: section.mode
        }))
      );
      const teacherTotal = [...levelTeacherCounts.values()].reduce((a, b) => a + b, 0);

      res.json({
        rev: REV,
        scope: "tsc",
        institution_id: institutionId || null,
        isComprehensive: scopeMeta.isComprehensive,
        hasSeniorSecondary: scopeMeta.hasSeniorSecondary,
        hasData: true,
        title: "Learning Areas Coverage",
        learners,
        teachers: teacherTotal,
        teacherLearnerRatio: teacherTotal ? Math.round((learners / teacherTotal) * 10) / 10 : 0,
        coverageSections,
        grid
      });
    })
  );

  app.get(
    "/api/tsc/dashboard/teachers",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const params = [];
      let sql = `SELECT tp.id, tp.full_name, tp.tsc_number, tp.category AS teacher_category,
                        tp.major_subject, tp.other_subject, tp.employment_status,
                        COALESCE(NULLIF(TRIM(i.institution_name), ''), 'Institution') AS institution_name
                 FROM teacher_profiles tp
                 LEFT JOIN institutions i ON i.id = tp.institution_id
                 WHERE (tp.is_deleted IS NULL OR tp.is_deleted = 0)`;
      if (institutionId) {
        sql += " AND tp.institution_id = ?";
        params.push(institutionId);
      } else {
        sql += sqlTscTeachersClause("tp") + sqlValidTscNumberClause("tp");
      }
      sql += " ORDER BY tp.full_name LIMIT 500";

      const rows = await safeQuery(query, sql, params).catch(() => []);
      const staffUsers = institutionId
        ? await safeQuery(
          query,
          `SELECT tp.id, tp.full_name, tp.tsc_number, tp.category AS teacher_category,
                  tp.major_subject, tp.other_subject, tp.employment_status,
                  COALESCE(NULLIF(TRIM(i.institution_name), ''), 'Institution') AS institution_name
           FROM teacher_profiles tp
           LEFT JOIN institutions i ON i.id = tp.institution_id
           INNER JOIN users u ON u.id = tp.user_id AND u.institution_id = tp.institution_id
           WHERE tp.institution_id = ? AND u.is_active = 1
             AND (tp.is_deleted IS NULL OR tp.is_deleted = 0)
             ${sqlValidTscNumberClause("tp")}
             AND (
               UPPER(COALESCE(u.role,'')) LIKE '%HEAD%'
               OR UPPER(COALESCE(u.role,'')) LIKE '%PRINCIPAL%'
               OR UPPER(COALESCE(u.role,'')) LIKE '%HOI%'
             )
           ORDER BY tp.full_name LIMIT 20`,
          [institutionId]
        ).catch(() => [])
        : [];
      const teacherMap = new Map(rows.map((r) => [String(r.tsc_number || "").trim(), r]));
      staffUsers.forEach((u) => {
        const tsc = String(u.tsc_number || "").trim();
        if (!tsc || teacherMap.has(tsc)) return;
        teacherMap.set(tsc, u);
      });
      const merged = [...teacherMap.values()];
      res.json({
        rev: REV,
        scope: "tsc",
        institution_id: institutionId || null,
        hasData: merged.length > 0,
        requiresTscNumber: true,
        teachers: merged.map((r) => ({
          id: r.id,
          name: r.full_name,
          tscNumber: r.tsc_number,
          gender: r.gender || null,
          category: r.teacher_category,
          majorSubject: r.major_subject,
          learningArea: r.learning_area || r.major_subject || r.other_subject,
          status: r.employment_status,
          institution: r.institution_name
        }))
      });
    })
  );

  app.get(
    "/api/tsc/dashboard/teacher-detail",
    ...guard,
    asyncHandler(async (req, res) => {
      const rawId = String(req.query?.teacher_id || "").trim();
      if (!rawId) {
        return res.status(400).json({ error: "teacher_id is required.", rev: REV });
      }

      let teacher = null;
      let teacherId = 0;
      let staffKey = "";
      if (rawId.startsWith("user-")) {
        const userId = Number(rawId.slice(5));
        if (!userId) return res.status(400).json({ error: "Invalid teacher_id.", rev: REV });
        const userRow = await safeRow(
          query,
          `SELECT u.id, u.full_name, u.tsc_number, u.gender, u.role, u.institution_id,
                  COALESCE(NULLIF(TRIM(i.institution_name), ''), 'Institution') AS institution_name
           FROM users u
           LEFT JOIN institutions i ON i.id = u.institution_id
           WHERE u.id = ? AND u.is_active = 1`,
          [userId]
        );
        if (!userRow?.id) {
          return res.status(404).json({ error: "Teacher not found.", rev: REV });
        }
        teacher = {
          id: rawId,
          full_name: userRow.full_name,
          tsc_number: userRow.tsc_number,
          gender: userRow.gender,
          teacher_category: userRow.role,
          learning_area: null,
          major_subject: null,
          employment_status: "Active",
          institution_id: userRow.institution_id,
          institution_name: userRow.institution_name
        };
        staffKey = `user:${userId}`;
      } else {
        teacherId = Number(rawId);
        if (!teacherId) {
          return res.status(400).json({ error: "teacher_id is required.", rev: REV });
        }
        teacher = await safeRow(
          query,
          `SELECT tp.*, COALESCE(NULLIF(TRIM(i.institution_name), ''), 'Institution') AS institution_name
           FROM teacher_profiles tp
           LEFT JOIN institutions i ON i.id = tp.institution_id
           WHERE tp.id = ?`,
          [teacherId]
        );
        if (!teacher?.id) {
          return res.status(404).json({ error: "Teacher not found.", rev: REV });
        }
        staffKey = `tp:${teacherId}`;
      }

      const instId = Number(teacher.institution_id || 0);
      const profileId = rawId.startsWith("user-") ? 0 : Number(teacher.id || teacherId || 0);
      const [timetableRows, allocationRows, attTrend, pdRows, leaveRow] = await Promise.all([
        safeQuery(
          query,
          `SELECT day_of_week, COALESCE(lesson_order, period_number, id) AS period_number, start_time, end_time,
                  learning_area, grade, stream
           FROM teacher_timetable
           WHERE institution_id = ?
             AND (
               teacher_profile_id = ?
               OR LOWER(TRIM(COALESCE(teacher_name,''))) = LOWER(TRIM(?))
             )
           ORDER BY FIELD(day_of_week,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), period_number, start_time
           LIMIT 40`,
          [instId, profileId, teacher.full_name]
        ).catch(() => []),
        safeQuery(
          query,
          `SELECT day_of_week, COALESCE(slot_label, id) AS period_number,
                  start_time, end_time, learning_area, grade, stream
           FROM staff_lesson_allocations
           WHERE institution_id = ?
             AND (
               teacher_profile_id = ?
               OR teacher_key = ?
               OR teacher_key = CONCAT('tp:', ?)
               OR ${sqlStaffLessonTeacherNameMatch("staff_lesson_allocations")}
             )
           ORDER BY FIELD(day_of_week,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), id
           LIMIT 40`,
          [instId, profileId, staffKey, profileId, teacher.full_name]
        ).catch(() => []),
        safeQuery(
          query,
          `SELECT DATE(COALESCE(attendance_date, recorded_at)) AS day,
                  SUM(CASE WHEN status IN ('Present','PRESENT','Late') THEN 1 ELSE 0 END) AS present,
                  COUNT(*) AS total
           FROM attendance_records
           WHERE institution_id = ? AND attendance_type = 'Teacher'
             AND LOWER(TRIM(COALESCE(staff_name,''))) = LOWER(TRIM(?))
             AND DATE(COALESCE(attendance_date, recorded_at)) >= DATE_SUB(CURDATE(), INTERVAL 14 DAY)
           GROUP BY day ORDER BY day`,
          [instId, teacher.full_name]
        ).catch(() => []),
        safeQuery(
          query,
          `SELECT id, output_type AS document_type, title, status, updated_at, teacher_name
           FROM imis_pd_documents
           WHERE institution_id = ? AND deleted_at IS NULL
             AND (
               CAST(teacher_id AS CHAR) = ?
               OR LOWER(TRIM(COALESCE(teacher_name,''))) = LOWER(TRIM(?))
             )
           ORDER BY updated_at DESC LIMIT 12`,
          [instId, String(teacherId), teacher.full_name]
        ).catch(() => []),
        safeRow(
          query,
          `SELECT leave_type, start_date, end_date, status
           FROM hr_leave_requests
           WHERE institution_id = ? AND staff_id = ?
             AND LOWER(COALESCE(status,'')) IN ('approved','active','pending')
           ORDER BY start_date DESC LIMIT 1`,
          [instId, teacherId]
        ).catch(() => null)
      ]);

      const lessonRows = timetableRows.length ? timetableRows : allocationRows;

      res.json({
        rev: REV,
        teacher: {
          id: teacher.id,
          name: teacher.full_name,
          tscNumber: teacher.tsc_number,
          idNumber: teacher.id_number,
          gender: teacher.gender,
          category: teacher.teacher_category,
          learningArea: teacher.learning_area || teacher.major_subject,
          institution: teacher.institution_name,
          status: teacher.employment_status
        },
        timetable: lessonRows.map((r) => ({
          day: r.day_of_week,
          period: r.period_number,
          start: r.start_time,
          end: r.end_time,
          la: r.learning_area,
          grade: r.grade,
          stream: r.stream
        })),
        timetableSource: timetableRows.length ? "teacher_timetable" : (allocationRows.length ? "staff_lesson_allocations" : "none"),
        attendanceTrend: attTrend.map((r) => ({
          day: r.day,
          pct: toNum(r.total) ? Math.round((toNum(r.present) / toNum(r.total)) * 1000) / 10 : 0
        })),
        professionalDocs: pdRows.map((r) => ({
          id: r.id,
          type: r.document_type || r.output_type,
          title: r.title,
          status: ["Approved", "Published", "Submitted"].includes(String(r.status || "")) ? "Uploaded" : (r.status || "Draft"),
          updatedAt: r.updated_at,
          downloadUrl: `/api/tsc/dashboard/teacher-document?teacher_id=${teacherId}&document_id=${r.id}`,
          printUrl: `/api/tsc/dashboard/teacher-document?teacher_id=${teacherId}&document_id=${r.id}&print=1`
        })),
        currentLeave: leaveRow || null,
        hasData: true
      });
    })
  );

  app.get(
    "/api/tsc/dashboard/teacher-document",
    ...guard,
    asyncHandler(async (req, res) => {
      const teacherId = Number(req.query?.teacher_id || 0);
      const documentId = Number(req.query?.document_id || 0);
      const print = String(req.query?.print || "") === "1";
      if (!teacherId || !documentId) {
        return res.status(400).json({ error: "teacher_id and document_id required.", rev: REV });
      }
      const teacher = await safeRow(
        query,
        `SELECT id, institution_id, full_name FROM teacher_profiles WHERE id = ? LIMIT 1`,
        [teacherId]
      );
      if (!teacher?.id) return res.status(404).json({ error: "Teacher not found.", rev: REV });
      const doc = await safeRow(
        query,
        `SELECT id, title, content_html, output_type, teacher_name
         FROM imis_pd_documents
         WHERE id = ? AND institution_id = ? AND deleted_at IS NULL
           AND (CAST(teacher_id AS CHAR) = ? OR LOWER(TRIM(COALESCE(teacher_name,''))) = LOWER(TRIM(?)))
         LIMIT 1`,
        [documentId, teacher.institution_id, String(teacherId), teacher.full_name]
      );
      if (!doc?.id) {
        return res.status(404).json({ error: "No document uploaded for this teacher.", rev: REV });
      }
      const safeName = String(doc.title || "document").replace(/[^\w.-]+/g, "_");
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Content-Disposition", print
        ? `inline; filename="${safeName}.html"`
        : `attachment; filename="${safeName}.html"`);
      return res.send(doc.content_html || `<html><body><h1>${doc.title}</h1><p>No content uploaded.</p></body></html>`);
    })
  );

  app.get(
    "/api/tsc/dashboard/establishment",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const scopeMeta = await getInstitutionScopeMeta(query, institutionId);
      const params = [];
      let sql = `SELECT ${sqlTeacherCategoryExpr("tp")} AS level,
                        COUNT(*) AS total,
                        SUM(CASE WHEN LOWER(COALESCE(tp.gender,'')) = 'male' THEN 1 ELSE 0 END) AS male,
                        SUM(CASE WHEN LOWER(COALESCE(tp.gender,'')) = 'female' THEN 1 ELSE 0 END) AS female
                 FROM teacher_profiles tp
                 WHERE (tp.is_deleted IS NULL OR tp.is_deleted = 0)`;
      if (institutionId) {
        sql += " AND tp.institution_id = ?";
        params.push(institutionId);
      } else {
        sql += sqlTscTeachersClause("tp");
      }
      sql += ` GROUP BY ${sqlTeacherCategoryExpr("tp")}`;

      const rawRows = await safeQuery(query, sql, params);
      const allowedLevels = COMPREHENSIVE_ESTABLISHMENT_LEVELS.filter((lvl) =>
        scopeMeta.hasSeniorSecondary || lvl.key !== "senior_secondary"
      );
      const levelMap = new Map();
      allowedLevels.forEach((lvl) => {
        levelMap.set(lvl.label, { level: lvl.label, male: 0, female: 0, total: 0 });
      });
      rawRows.forEach((r) => {
        const mapped = mapTeacherToEstablishmentLevel(r.level, "");
        if (!levelMap.has(mapped) && scopeMeta.hasSeniorSecondary) {
          levelMap.set(mapped, { level: mapped, male: 0, female: 0, total: 0 });
        }
        if (!levelMap.has(mapped)) return;
        const bucket = levelMap.get(mapped);
        bucket.total += toNum(r.total);
        bucket.male += toNum(r.male);
        bucket.female += toNum(r.female);
      });
      const rows = allowedLevels.map((lvl) => levelMap.get(lvl.label) || { level: lvl.label, male: 0, female: 0, total: 0 });
      const hasTotals = rows.some((r) => toNum(r.total) > 0);
      res.json({
        rev: REV,
        scope: "tsc",
        institution_id: institutionId || null,
        hasData: hasTotals,
        rows: rows.map((r) => ({
          level: r.level,
          male: toNum(r.male),
          female: toNum(r.female),
          total: toNum(r.total)
        }))
      });
    })
  );

  app.patch(
    "/api/tsc/dashboard/teacher-gender",
    ...guard,
    asyncHandler(async (req, res) => {
      const teacherId = Number(req.body?.teacher_id || 0);
      const gender = clean(req.body?.gender || "");
      if (!teacherId || !["male", "female"].includes(gender.toLowerCase())) {
        return res.status(400).json({ error: "teacher_id and gender (male|female) required.", rev: REV });
      }
      const result = await query(
        `UPDATE teacher_profiles SET gender = ? WHERE id = ?${sqlTscTeachersClause("tp").replace(/tp\./g, "")}`,
        [gender.toLowerCase(), teacherId]
      ).catch(() => null);
      if (!result) {
        return res.status(500).json({ error: "Update failed.", rev: REV });
      }
      res.json({ rev: REV, ok: true, teacher_id: teacherId, gender: gender.toLowerCase() });
    })
  );

  // ── MoE national dashboard endpoints ────────────────────────────────────

  app.get(
    "/api/moe/dashboard/stats",
    ...guard,
    asyncHandler(async (req, res) => {
      const filters = parseNationalDashboardFilters(req);
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const countyFilter = clean(req.query?.county || "");
      const instJoin = institutionId ? " AND i.id = ? " : "";
      const countyClause = countyFilter ? " AND LOWER(TRIM(i.county)) = LOWER(?) " : "";
      const baseParams = [];
      if (institutionId) baseParams.push(institutionId);
      if (countyFilter) baseParams.push(countyFilter);

      const capParams = [...baseParams];
      let capSql = `SELECT COALESCE(SUM(f.capitation_received), 0) AS total
                    FROM finance_session_sync f
                    INNER JOIN institutions i ON i.id = f.institution_id
                    WHERE i.is_active = 1`;
      if (institutionId) capSql += " AND f.institution_id = ?";
      if (countyFilter) capSql += countyClause.replace(/i\./g, "i.");
      if (filters.academicYear) capSql += sqlAcademicYearMatch("f.academic_year_label", filters.academicYear, capParams);
      if (filters.term) capSql += sqlTermMatch("f.term_name", filters.term, capParams);

      const examParams = [...baseParams];
      let examSql = `SELECT ROUND(AVG(CAST(em.marks AS DECIMAL(10,2))), 1) AS mean_score, COUNT(*) AS entries
                     FROM exam_marks_records em
                     INNER JOIN institutions i ON i.id = em.institution_id
                     INNER JOIN exam_batch_numbers eb ON eb.id = em.batch_id
                     WHERE em.marks IS NOT NULL AND em.marks <> '' AND i.is_active = 1`;
      if (institutionId) examSql += instJoin;
      if (countyFilter) examSql += countyClause;
      if (filters.academicYear) examSql += sqlAcademicYearMatch("eb.academic_year", filters.academicYear, examParams);
      if (filters.term) examSql += sqlTermMatch("eb.term", filters.term, examParams);

      const discParams = institutionId ? [institutionId] : [];
      let discSql = `SELECT COUNT(*) AS total FROM misconduct_incidents mi
                     ${institutionId ? "WHERE mi.institution_id = ?" : ""}`;

      const [instRow, learnerRow, teacherRow, dropoutRow, attRow, capRow, examRow, discRow, enrollTermRow, enrollCurRow, enrollPrevRow, notReportingRow, disabilityRow, teacherAttRow] =
        await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active
           FROM institutions i WHERE 1=1${instJoin}${countyClause}`,
          baseParams
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN LOWER(COALESCE(l.gender,'')) = 'male' THEN 1 ELSE 0 END) AS boys,
                  SUM(CASE WHEN LOWER(COALESCE(l.gender,'')) = 'female' THEN 1 ELSE 0 END) AS girls
           FROM learners l
           INNER JOIN institutions i ON i.id = l.institution_id
           WHERE i.is_active = 1${instJoin}${countyClause}${sqlActiveLearnersClause("l")}`,
          baseParams
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total
           FROM teacher_profiles tp
           INNER JOIN institutions i ON i.id = tp.institution_id
           WHERE i.is_active = 1${instJoin}${countyClause}`,
          baseParams
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total
           FROM learners l
           INNER JOIN institutions i ON i.id = l.institution_id
           WHERE LOWER(COALESCE(l.status,'')) LIKE '%drop%'${instJoin}${countyClause}`,
          baseParams
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS present
           FROM attendance_records ar
           INNER JOIN institutions i ON i.id = ar.institution_id
           WHERE ar.attendance_type = 'Learner'
             AND DATE(COALESCE(ar.attendance_date, ar.recorded_at)) = CURDATE()
             AND ar.status IN ('Present','PRESENT')${instJoin}${countyClause}`,
          baseParams
        ),
        safeRow(query, capSql, capParams),
        safeRow(query, examSql, examParams),
        safeRow(query, discSql, discParams),
        (async () => {
          const p = [...baseParams];
          let sql = `SELECT COUNT(*) AS total FROM learners l
                     INNER JOIN institutions i ON i.id = l.institution_id
                     WHERE i.is_active = 1${instJoin}${countyClause}${sqlActiveLearnersClause("l")}`;
          const startYear = academicYearStartYear(filters.academicYear);
          if (startYear) {
            sql += " AND l.year_joined = ?";
            p.push(startYear);
          }
          if (filters.term) sql += sqlLearnerTermJoinedMatch(filters.term, p);
          return safeRow(query, sql, p);
        })(),
        (async () => {
          const p = [...baseParams];
          let sql = `SELECT COUNT(*) AS total FROM learners l
                     INNER JOIN institutions i ON i.id = l.institution_id
                     WHERE i.is_active = 1${instJoin}${countyClause}${sqlActiveLearnersClause("l")}`;
          const startYear = academicYearStartYear(filters.academicYear);
          if (startYear) {
            sql += " AND l.year_joined = ?";
            p.push(startYear);
          }
          return safeRow(query, sql, p);
        })(),
        (async () => {
          const p = [...baseParams];
          let sql = `SELECT COUNT(*) AS total FROM learners l
                     INNER JOIN institutions i ON i.id = l.institution_id
                     WHERE i.is_active = 1${instJoin}${countyClause}${sqlActiveLearnersClause("l")}`;
          const startYear = academicYearStartYear(filters.academicYear);
          if (startYear) {
            sql += " AND l.year_joined = ?";
            p.push(startYear - 1);
          }
          return safeRow(query, sql, p);
        })(),
        institutionId
          ? safeRow(query, `SELECT 0 AS total`, [])
          : safeRow(
            query,
            `SELECT COUNT(*) AS total FROM institutions i
             WHERE i.is_active = 1${countyClause}
               AND NOT EXISTS (
                 SELECT 1 FROM attendance_records ar
                 WHERE ar.institution_id = i.id AND ar.attendance_type = 'Learner'
                   AND DATE(COALESCE(ar.attendance_date, ar.recorded_at)) = CURDATE()
               )`,
            countyFilter ? [countyFilter] : []
          ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN LOWER(COALESCE(l.gender,'')) = 'male' THEN 1 ELSE 0 END) AS male,
                  SUM(CASE WHEN LOWER(COALESCE(l.gender,'')) = 'female' THEN 1 ELSE 0 END) AS female
           FROM learners l
           INNER JOIN institutions i ON i.id = l.institution_id
           WHERE i.is_active = 1${instJoin}${countyClause}${sqlActiveLearnersClause("l")}
             AND LOWER(TRIM(COALESCE(l.learner_condition,''))) = 'yes'`,
          baseParams
        ),
        safeRow(
          query,
          `SELECT
             SUM(CASE WHEN ar.status IN ('Present','PRESENT','Late','LATE') THEN 1 ELSE 0 END) AS present,
             SUM(CASE WHEN LOWER(ar.status) LIKE '%permission%' OR LOWER(ar.status) LIKE '%excused%' THEN 1 ELSE 0 END) AS absent_with_permission,
             SUM(CASE WHEN LOWER(ar.status) LIKE '%official%duty%' OR LOWER(ar.status) LIKE '%on duty%' THEN 1 ELSE 0 END) AS on_official_duty,
             SUM(CASE WHEN ar.status IN ('Absent','ABSENT') AND LOWER(ar.status) NOT LIKE '%permission%' AND LOWER(ar.status) NOT LIKE '%excused%' AND LOWER(ar.status) NOT LIKE '%official%' THEN 1 ELSE 0 END) AS absent_without_permission,
             COUNT(*) AS recorded
           FROM attendance_records ar
           INNER JOIN institutions i ON i.id = ar.institution_id
           WHERE ar.attendance_type = 'Teacher'
             AND DATE(COALESCE(ar.attendance_date, ar.recorded_at)) = CURDATE()${instJoin}${countyClause}`,
          baseParams
        ).catch(() => ({ present: 0, absent_with_permission: 0, on_official_duty: 0, absent_without_permission: 0, recorded: 0 }))
      ]);

      const learners = toNum(learnerRow.total);
      const boys = toNum(learnerRow.boys);
      const girls = toNum(learnerRow.girls);
      const dropout = toNum(dropoutRow.total);
      const present = toNum(attRow.present);
      const nationalMean = toNum(examRow.mean_score);
      const examEntries = toNum(examRow.entries);
      const capitation = toNum(capRow.total);
      const enrollmentThisTerm = toNum(enrollTermRow.total);
      const enrollmentCurrentYear = toNum(enrollCurRow.total);
      const enrollmentLastYearRaw = toNum(enrollPrevRow.total);
      const enrollmentLastYear = enrollmentLastYearRaw || enrollmentCurrentYear;
      const enrollmentTrend = enrollmentLastYearRaw
        ? enrollmentCurrentYear - enrollmentLastYearRaw
        : 0;
      const attTotalRow = await safeRow(
        query,
        `SELECT COUNT(*) AS total FROM attendance_records ar
         INNER JOIN institutions i ON i.id = ar.institution_id
         WHERE ar.attendance_type = 'Learner'
           AND DATE(COALESCE(ar.attendance_date, ar.recorded_at)) = CURDATE()${instJoin}${countyClause}`,
        baseParams
      ).catch(() => ({ total: 0 }));
      const attRecorded = toNum(attTotalRow.total);
      const attendanceRate = attRecorded ? Math.round((present / attRecorded) * 1000) / 10 : 0;
      const registerUpdatedToday = attRecorded > 0;

      res.json({
        rev: REV,
        scope: "moe",
        institution_id: institutionId || null,
        isNationalView: !institutionId,
        academic_year: filters.academicYear || null,
        term: filters.term || null,
        county: countyFilter || null,
        hasData: learners > 0 || examEntries > 0 || capitation > 0,
        yearScopedHasData: !filters.academicYear || capitation > 0 || examEntries > 0 || enrollmentThisTerm > 0,
        institutions: { total: toNum(instRow.total), active: toNum(instRow.active) },
        learners: { total: learners, boys, girls },
        teachers: toNum(teacherRow.total),
        genderParityIndex: boys && girls ? Math.round((girls / boys) * 1000) / 1000 : null,
        dropoutRatePct: learners ? Math.round((dropout / learners) * 1000) / 10 : 0,
        highDropoutInstitutions: dropout > 0 && institutionId ? 1 : 0,
        totalLearners: learners,
        male: boys,
        female: girls,
        newThisTerm: enrollmentThisTerm,
        enrollmentThisTerm,
        enrollmentCurrentYear,
        enrollmentLastYear,
        enrollmentYoY: `${enrollmentCurrentYear}/${enrollmentLastYear}`,
        enrollmentTrend,
        enrollmentTrendLabel:
          enrollmentTrend > 0
            ? `Post. ${enrollmentTrend}`
            : enrollmentTrend < 0
              ? `Neg. ${Math.abs(enrollmentTrend)}`
              : "Constant",
        attendanceRate,
        registerUpdatedToday,
        chronicAbsenteeism: Math.max(0, attRecorded - present),
        institutionsNotReporting: toNum(notReportingRow.total),
        underperformingInstitutions: nationalMean > 0 && nationalMean < 50 ? 1 : 0,
        capitationDisbursed: capitation,
        disciplineCases: toNum(discRow.total),
        nationalMean,
        examEntries,
        learnersWithDisabilities: toNum(disabilityRow.total),
        disabilityMale: toNum(disabilityRow.male),
        disabilityFemale: toNum(disabilityRow.female),
        disabilityTypes: institutionId
          ? (await safeQuery(
            query,
            `SELECT COALESCE(NULLIF(TRIM(disability_type), ''), 'Unspecified') AS type, COUNT(*) AS count
             FROM learners l
             WHERE l.institution_id = ? AND LOWER(TRIM(COALESCE(l.learner_condition,''))) = 'yes'
             GROUP BY type ORDER BY count DESC LIMIT 12`,
            [institutionId]
          ).catch(() => [])).map((r) => ({ type: r.type, count: toNum(r.count) }))
          : [],
        teacherAttendanceToday: {
          present: toNum(teacherAttRow.present),
          absentWithPermission: toNum(teacherAttRow.absent_with_permission),
          onOfficialDuty: toNum(teacherAttRow.on_official_duty),
          absentWithoutPermission: toNum(teacherAttRow.absent_without_permission),
          recorded: toNum(teacherAttRow.recorded)
        }
      });
    })
  );

  app.get(
    "/api/moe/dashboard/enrollment",
    ...guard,
    asyncHandler(async (req, res) => {
      const filters = parseNationalDashboardFilters(req);
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const scopeParams = institutionId ? [institutionId] : [];
      const instClause = institutionId ? " AND i.id = ? " : "";

      const countyRows = institutionId
        ? []
        : await safeQuery(
          query,
          `SELECT COALESCE(NULLIF(TRIM(i.county), ''), 'Unassigned') AS county,
                  COUNT(l.id) AS learners,
                  COUNT(DISTINCT i.id) AS institutions
           FROM institutions i
           LEFT JOIN learners l ON l.institution_id = i.id
           WHERE i.is_active = 1
           GROUP BY county ORDER BY learners DESC LIMIT 47`
        );

      const gradeRows = await safeQuery(
        query,
        `SELECT ${sqlLearnerGradeExpr("l")} AS grade,
                ${sqlLearnerStreamExpr("l")} AS stream,
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(COALESCE(l.gender,'')) = 'male' THEN 1 ELSE 0 END) AS male,
                SUM(CASE WHEN LOWER(COALESCE(l.gender,'')) = 'female' THEN 1 ELSE 0 END) AS female
         FROM learners l
         INNER JOIN institutions i ON i.id = l.institution_id
         WHERE i.is_active = 1${instClause}${sqlActiveLearnersClause("l")}
         GROUP BY ${sqlLearnerGradeExpr("l")}, ${sqlLearnerStreamExpr("l")}
         ORDER BY grade, stream`,
        scopeParams
      );

      const levels = gradeRows.map((r) => ({ level: r.grade, count: toNum(r.total) }));
      const gradeStreamGrid = gradeRows.map((r) => ({
        grade: r.grade,
        stream: r.stream,
        total: toNum(r.total),
        male: toNum(r.male),
        female: toNum(r.female)
      }));
      const grades = [...new Set(gradeRows.map((r) => r.grade))];

      res.json({
        rev: REV,
        scope: "moe",
        institution_id: institutionId || null,
        academic_year: filters.academicYear || null,
        term: filters.term || null,
        hasData: levels.length > 0 || countyRows.length > 0,
        yearScopedHasData: !filters.academicYear || gradeRows.length > 0,
        byCounty: countyRows.map((r) => ({
          county: r.county,
          learners: toNum(r.learners),
          institutions: toNum(r.institutions)
        })),
        byGrade: gradeRows.map((r) => ({ grade: r.grade, stream: r.stream, total: toNum(r.total) })),
        gradeStreamGrid,
        grades,
        levels
      });
    })
  );

  app.get(
    "/api/moe/dashboard/attendance-grid",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const instClause = institutionId ? " AND institution_id = ? " : "";
      const params = institutionId ? [institutionId] : [];
      const sourceMeta = {
        source: "Learner Attendance Management → Daily Register",
        submodule: "learner-attendance-management",
        submodule_path: "Daily Register (daily-register)",
        legacy_fallback: "attendance_records"
      };

      const lamCheck = await safeRow(
        query,
        `SELECT COUNT(*) AS total FROM imis_lam_daily_register
         WHERE deleted_at IS NULL AND register_date = CURDATE()${instClause}`,
        params
      ).catch(() => ({ total: 0 }));

      if (toNum(lamCheck.total) > 0) {
        const rows = await safeQuery(
          query,
          `SELECT COALESCE(NULLIF(TRIM(grade), ''), 'Unassigned') AS grade,
                  COALESCE(NULLIF(TRIM(stream), ''), '—') AS stream,
                  SUM(CASE WHEN status IN ('Present','Late') THEN 1 ELSE 0 END) AS present,
                  SUM(CASE WHEN status = 'Absent' AND (LOWER(COALESCE(remarks,'')) LIKE '%permission%' OR LOWER(COALESCE(remarks,'')) LIKE '%excused%') THEN 1 ELSE 0 END) AS absent_with_permission,
                  SUM(CASE WHEN status = 'Absent' AND LOWER(COALESCE(remarks,'')) NOT LIKE '%permission%' AND LOWER(COALESCE(remarks,'')) NOT LIKE '%excused%' THEN 1 ELSE 0 END) AS absent_without_permission,
                  COUNT(*) AS recorded
           FROM imis_lam_daily_register
           WHERE deleted_at IS NULL AND register_date = CURDATE()${instClause}
           GROUP BY grade, stream ORDER BY grade, stream`,
          params
        ).catch(() => []);
        const totals = rows.reduce(
          (acc, r) => {
            acc.present += toNum(r.present);
            acc.absent_with_permission += toNum(r.absent_with_permission);
            acc.absent_without_permission += toNum(r.absent_without_permission);
            acc.recorded += toNum(r.recorded);
            return acc;
          },
          { present: 0, absent_with_permission: 0, absent_without_permission: 0, recorded: 0 }
        );
        const enrollMap = institutionId
          ? new Map(
            (await safeQuery(
              query,
              `SELECT ${sqlLearnerGradeExpr("l")} AS grade,
                      ${sqlLearnerStreamExpr("l")} AS stream,
                      COUNT(*) AS enrolled
               FROM learners l
               WHERE l.institution_id = ?${sqlActiveLearnersClause("l")}
               GROUP BY ${sqlLearnerGradeExpr("l")}, ${sqlLearnerStreamExpr("l")}`,
              [institutionId]
            ).catch(() => [])).map((e) => [`${e.grade}|${e.stream}`, toNum(e.enrolled)])
          )
          : new Map();
        return res.json({
          rev: REV,
          registerUpdated: true,
          hasData: true,
          ...sourceMeta,
          classTeacherRemarks: "",
          principalRemarks: "",
          totals,
          rows: rows.map((r) => ({
            grade: r.grade,
            stream: r.stream,
            present: toNum(r.present),
            absent_with_permission: toNum(r.absent_with_permission),
            absent_without_permission: toNum(r.absent_without_permission),
            recorded: toNum(r.recorded),
            enrolled: enrollMap.get(`${r.grade}|${r.stream}`) || 0,
            present_pct: toNum(r.recorded)
              ? Math.round((toNum(r.present) / toNum(r.recorded)) * 1000) / 10
              : 0
          }))
        });
      }

      const enrollSkeleton = institutionId
        ? await safeQuery(
          query,
          `SELECT COALESCE(NULLIF(TRIM(l.grade), ''), 'Unassigned') AS grade,
                  COALESCE(NULLIF(TRIM(l.stream), ''), '—') AS stream,
                  COUNT(*) AS enrolled
           FROM learners l
           WHERE l.institution_id = ?${sqlActiveLearnersClause("l")}
           GROUP BY grade, stream ORDER BY grade, stream`,
          [institutionId]
        ).catch(() => [])
        : [];

      const todayCheck = await safeRow(
        query,
        `SELECT COUNT(*) AS total FROM attendance_records ar
         WHERE ar.attendance_type = 'Learner'
           AND DATE(COALESCE(ar.attendance_date, ar.recorded_at)) = CURDATE()${institutionId ? " AND ar.institution_id = ? " : ""}`,
        params
      );
      const registerUpdated = toNum(todayCheck.total) > 0;
      if (!registerUpdated && !enrollSkeleton.length) {
        return res.json({
          rev: REV,
          registerUpdated: false,
          hasData: false,
          ...sourceMeta,
          totals: { present: 0, absent_with_permission: 0, absent_without_permission: 0, recorded: 0 },
          message: "Daily learner register has not been updated for today. Update via Learner Attendance Management → Daily Register.",
          rows: []
        });
      }
      if (!registerUpdated && enrollSkeleton.length) {
        const skeletonRows = enrollSkeleton.map((r) => ({
          grade: r.grade,
          stream: r.stream,
          present: 0,
          absent_with_permission: 0,
          absent_without_permission: 0,
          recorded: 0,
          enrolled: toNum(r.enrolled),
          present_pct: 0
        }));
        return res.json({
          rev: REV,
          registerUpdated: false,
          hasData: true,
          skeleton: true,
          ...sourceMeta,
          totals: { present: 0, absent_with_permission: 0, absent_without_permission: 0, recorded: 0 },
          message: "Register not updated today — showing grade/stream layout with zero counts until Daily Register is submitted.",
          classTeacherRemarks: "",
          principalRemarks: "",
          rows: skeletonRows
        });
      }
      const rows = await safeQuery(
        query,
        `SELECT COALESCE(NULLIF(TRIM(ar.grade), ''), 'Unassigned') AS grade,
                COALESCE(NULLIF(TRIM(ar.stream), ''), '—') AS stream,
                SUM(CASE WHEN ar.status IN ('Present','PRESENT','Late','LATE') THEN 1 ELSE 0 END) AS present,
                SUM(CASE WHEN LOWER(ar.status) LIKE '%permission%' OR LOWER(ar.status) LIKE '%excused%' THEN 1 ELSE 0 END) AS absent_with_permission,
                SUM(CASE WHEN ar.status IN ('Absent','ABSENT') AND LOWER(ar.status) NOT LIKE '%permission%' THEN 1 ELSE 0 END) AS absent_without_permission,
                COUNT(*) AS recorded
         FROM attendance_records ar
         WHERE ar.attendance_type = 'Learner'
           AND DATE(COALESCE(ar.attendance_date, ar.recorded_at)) = CURDATE()${institutionId ? " AND ar.institution_id = ? " : ""}
         GROUP BY grade, stream ORDER BY grade, stream`,
        params
      );
      const totals = rows.reduce(
        (acc, r) => {
          acc.present += toNum(r.present);
          acc.absent_with_permission += toNum(r.absent_with_permission);
          acc.absent_without_permission += toNum(r.absent_without_permission);
          acc.recorded += toNum(r.recorded);
          return acc;
        },
        { present: 0, absent_with_permission: 0, absent_without_permission: 0, recorded: 0 }
      );
      res.json({
        rev: REV,
        registerUpdated: true,
        hasData: rows.length > 0,
        ...sourceMeta,
        data_from: "legacy attendance_records (migrate to LAM Daily Register)",
        totals,
        rows: rows.map((r) => ({
          grade: r.grade,
          stream: r.stream,
          present: toNum(r.present),
          absent_with_permission: toNum(r.absent_with_permission),
          absent_without_permission: toNum(r.absent_without_permission),
          recorded: toNum(r.recorded),
          present_pct: toNum(r.recorded)
            ? Math.round((toNum(r.present) / toNum(r.recorded)) * 1000) / 10
            : 0
        }))
      });
    })
  );

  app.get(
    "/api/moe/dashboard/discipline",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const catalogue = institutionId
        ? await safeQuery(
          query,
          `SELECT offence_code, offence_name, severity, sort_order
           FROM misconduct_offences
           WHERE is_active = 1 AND (institution_id IS NULL OR institution_id = ?)
           ORDER BY sort_order ASC, offence_name ASC`,
          [institutionId]
        ).catch(() => [])
        : await safeQuery(
          query,
          `SELECT offence_code, offence_name, severity, sort_order
           FROM misconduct_offences
           WHERE is_active = 1 AND institution_id IS NULL
           ORDER BY sort_order ASC, offence_name ASC`,
          []
        ).catch(() => []);

      const countsByName = new Map();
      let rows = [];
      if (institutionId) {
        rows = await safeQuery(
          query,
          `SELECT id, learner_name, grade, stream, offence_name, action_taken, report_method, reported_to,
                  incident_date, location, severity, status, description, witnesses, parent_notified,
                  investigated, investigation_outcome
           FROM misconduct_incidents
           WHERE institution_id = ?
           ORDER BY incident_date DESC, id DESC LIMIT 200`,
          [institutionId]
        ).catch(() => []);
        const countRows = await safeQuery(
          query,
          `SELECT offence_name, COUNT(*) AS total
           FROM misconduct_incidents
           WHERE institution_id = ?
           GROUP BY offence_name`,
          [institutionId]
        ).catch(() => []);
        countRows.forEach((r) => countsByName.set(String(r.offence_name || '').trim(), toNum(r.total)));
      }

      const offenceSummary = (catalogue.length ? catalogue : DEFAULT_DISCIPLINE_OFFENCES_FALLBACK).map((item) => ({
        offence_code: item.offence_code || item.code,
        offence_name: item.offence_name || item.name,
        severity: item.severity,
        count: countsByName.get(String(item.offence_name || item.name || '').trim()) || 0
      }));

      const byGradeStream = new Map();
      rows.forEach((r) => {
        const grade = clean(r.grade) || "Unassigned";
        const stream = clean(r.stream) || "—";
        const key = `${grade}|${stream}`;
        if (!byGradeStream.has(key)) {
          byGradeStream.set(key, { grade, stream, count: 0, cases: [] });
        }
        const bucket = byGradeStream.get(key);
        bucket.count += 1;
        bucket.cases.push({
          id: r.id,
          learner_name: r.learner_name,
          offence_name: r.offence_name,
          action_taken: r.action_taken,
          report_method: r.report_method,
          reported_to: r.reported_to,
          incident_date: r.incident_date,
          severity: r.severity,
          status: r.status,
          description: r.description,
          witnesses: r.witnesses,
          parent_notified: r.parent_notified
        });
      });

      const gradeStreamSummary = [...byGradeStream.values()].sort((a, b) => {
        const ga = gradeNumFromLabel(a.grade);
        const gb = gradeNumFromLabel(b.grade);
        if (ga !== gb) return ga - gb;
        return String(a.stream).localeCompare(String(b.stream));
      });

      res.json({
        rev: REV,
        hasData: offenceSummary.length > 0,
        rows,
        offenceSummary,
        gradeStreamSummary,
        source: "Assessment & Academic → Misconduct & Indiscipline",
        submodule: "misconduct-discipline",
        submodule_path: "Misconduct Register",
        message: institutionId
          ? null
          : "Select an institution for institution-specific offence counts (catalogue shows zero until scoped)."
      });
    })
  );

  app.get(
    "/api/moe/dashboard/finance-records",
    ...guard,
    asyncHandler(async (req, res) => {
      const filters = parseNationalDashboardFilters(req);
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const templateHeads = flattenVoteHeadTemplate();
      if (filters.academicYear && !dashboardYearHasData(filters.academicYear)) {
        return res.json({
          rev: REV,
          hasData: false,
          yearScopedHasData: false,
          noDataMessage: `No capitation data for ${filters.academicYear}. Records in this system begin from 2026/2027.`,
          institution_id: institutionId,
          academic_year_label: filters.academicYear,
          term_name: filters.term || null,
          capitation_received: 0,
          accounts: [],
          voteHeads: [],
          source: "finance_session_sync"
        });
      }
      if (!institutionId) {
        return res.json({
          rev: REV,
          hasData: false,
          academic_year_label: filters.academicYear || null,
          term_name: filters.term || null,
          capitation_received: 0,
          accounts: groupVoteHeadsByAccount(templateHeads),
          voteHeads: templateHeads,
          message: "Select an institution to view finance records."
        });
      }
      const params = [institutionId];
      let sql = `SELECT academic_year_label, term_name, capitation_received, fee_paid, grant_other,
                          available_balance, outstanding_balance, liabilities, vote_heads_json
                   FROM finance_session_sync
                   WHERE institution_id = ?`;
      if (filters.academicYear) sql += sqlAcademicYearMatch("academic_year_label", filters.academicYear, params);
      if (filters.term) sql += sqlTermMatch("term_name", filters.term, params);
      sql += " ORDER BY id DESC LIMIT 1";
      const row = await safeRow(query, sql, params).catch(() => null);
      let stored = [];
      if (row?.vote_heads_json) {
        try {
          stored = JSON.parse(String(row.vote_heads_json));
        } catch (_) {
          stored = [];
        }
      }
      const voteHeads = mergeStoredVoteHeads(stored);
      const accounts = groupVoteHeadsByAccount(voteHeads);
      const hasStoredData = Boolean(row) && (toNum(row?.capitation_received) > 0 || voteHeads.some((vh) => Number(vh.amount) > 0));
      const selectedYear = filters.academicYear || row?.academic_year_label || null;
      const selectedTerm = filters.term || row?.term_name || null;
      const yearStart = academicYearStartYear(selectedYear);
      let noDataMessage = null;
      if (selectedYear && !hasStoredData) {
        if (yearStart && yearStart < 2026) {
          noDataMessage = `No capitation data for ${selectedYear}. Records before 2026/2027 have not been uploaded. Enter historical data via Finance & Procurement → Capitation Upload to make previous years visible.`;
        } else {
          noDataMessage = `No capitation records for ${selectedYear}${selectedTerm ? ` · ${selectedTerm}` : ""}. Upload data via Finance & Procurement → Capitation Upload.`;
        }
      }
      res.json({
        rev: REV,
        hasData: hasStoredData,
        noDataMessage,
        institution_id: institutionId,
        academic_year_label: row?.academic_year_label || filters.academicYear || null,
        term_name: row?.term_name || filters.term || null,
        capitation_received: hasStoredData ? toNum(row?.capitation_received) : 0,
        fee_paid: hasStoredData ? toNum(row?.fee_paid) : 0,
        grant_other: hasStoredData ? toNum(row?.grant_other) : 0,
        accounts: hasStoredData ? accounts : [],
        voteHeads: hasStoredData ? voteHeads : [],
        source: "finance_session_sync",
        entryModule: "Finance & Procurement → Capitation Upload"
      });
    })
  );

  app.get(
    "/api/moe/dashboard/assets",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const instClause = institutionId ? " WHERE institution_id = ? " : "";
      const params = institutionId ? [institutionId] : [];
      const ictRows = await safeQuery(
        query,
        `SELECT asset_tag AS code, description AS name, location, status, created_at,
                'ICT Asset' AS category, NULL AS qty_available, NULL AS condition_status
         FROM imis_ict_assets ${instClause} ORDER BY description ASC, asset_tag ASC LIMIT 200`,
        params
      ).catch(() => []);
      const labRows = await safeQuery(
        query,
        `SELECT resource_code AS code, resource_name AS name, storage_location AS location,
                COALESCE(condition_status, status) AS status, date_received AS created_at,
                category, quantity_available AS qty_available, condition_status
         FROM imis_lab_resources ${instClause} ORDER BY resource_name ASC LIMIT 200`,
        params
      ).catch(() => []);
      const rows = [...labRows, ...ictRows].map((r) => ({
        code: r.code || "—",
        name: r.name || "—",
        category: r.category || "General",
        location: r.location || "—",
        status: r.status || "—",
        qty_available: r.qty_available != null ? toNum(r.qty_available) : null,
        condition: r.condition_status || r.status || "—",
        registered: r.created_at ? String(r.created_at).slice(0, 10) : "—"
      }));

      const strategicPlan = institutionId
        ? await loadStrategicPlanRow(query, institutionId, null)
        : null;

      const INSTITUTIONAL_REGISTER_TYPES = [
        "Registration certificate of the institution",
        "Institutions' books of accounts",
        "Registers of the institutions' movable and immovable assets",
        "Admissions registers",
        "Parents register",
        "Visitors books",
        "Daily attendance registers for learners",
        "Learners progress reports",
        "Register of learners' transfers, drop-out and completion",
        "School title deed / land allotment letter",
        "Register of disciplinary action taken against learners",
        "Inventory of instructional materials, stationery, equipment and assistive devices",
        "Syllabi",
        "Approved list of text books and other instructional material",
        "Other records recommended by the Education Standards Quality Assurance Council"
      ];

      let registerTypes = INSTITUTIONAL_REGISTER_TYPES.map((label) => ({ label, register_type: label, count: 0, latest: null }));
      if (institutionId) {
        const regRows = await safeQuery(
          query,
          `SELECT id, register_type, title, file_name, file_path, created_at
           FROM institutional_registers WHERE institution_id = ?
           ORDER BY register_type ASC, id DESC`,
          [institutionId]
        ).catch(() => []);
        const byType = new Map();
        regRows.forEach((r) => {
          const key = String(r.register_type || "").trim();
          if (!byType.has(key)) byType.set(key, { count: 0, latest: null });
          const bucket = byType.get(key);
          bucket.count += 1;
          if (!bucket.latest) bucket.latest = r;
        });
        registerTypes = INSTITUTIONAL_REGISTER_TYPES.map((label) => {
          const hit = byType.get(label);
          return {
            label,
            register_type: label,
            count: hit ? hit.count : 0,
            latest: hit?.latest || null
          };
        });
      }

      res.json({
        rev: REV,
        hasData: rows.length > 0 || Boolean(strategicPlan?.id) || registerTypes.some((r) => r.count > 0),
        rows,
        registerTypes,
        strategicPlan: strategicPlan?.id
          ? {
            id: strategicPlan.id,
            fileName: strategicPlan.file_name,
            uploadedAt: strategicPlan.uploaded_at,
            downloadUrl: `/api/moe/dashboard/strategic-plan?institution_id=${institutionId}&document_id=${strategicPlan.id}`,
            printUrl: `/api/moe/dashboard/strategic-plan?institution_id=${institutionId}&document_id=${strategicPlan.id}&print=1`,
            uploadModule: "Institution Asset Register & Records Hub → Strategic Plan Upload"
          }
          : null,
        uploadModule: "Institution Asset Register & Records Hub → Strategic Plan Upload",
        uploadUrl: institutionId ? `/api/moe/dashboard/strategic-plan/upload` : null,
        source: "Institution Asset Register (Lab Resources + ICT Assets)",
        submodule: "institution-asset-register",
        message: rows.length || strategicPlan?.id
          ? null
          : "No assets registered — add records in Institution Asset Register / Lab Resources."
      });
    })
  );

  async function resolveExportInstitutionId(req) {
    return (await resolveOptionalInstitution(deps, req)) || Number(req.user?.institution_id || 0) || null;
  }

  async function loadInstitutionName(queryFn, institutionId) {
    const row = await safeRow(queryFn, "SELECT institution_name FROM institutions WHERE id = ? LIMIT 1", [institutionId]).catch(() => null);
    return row?.institution_name || "Institution";
  }

  function sortBomPaMembers(list = []) {
    const rank = (p) => {
      const s = String(p || "").toLowerCase();
      if (s.includes("chair") && !s.includes("vice")) return 0;
      if (s.includes("vice")) return 1;
      if (s.includes("secretary")) return 2;
      if (s.includes("treasurer")) return 3;
      if (s.includes("member")) return 4;
      if (s.includes("co-opt") || s.includes("coopt")) return 5;
      return 6;
    };
    return [...list].sort(
      (a, b) =>
        rank(a.position || a.role) - rank(b.position || b.role)
        || String(a.full_name || a.name || "").localeCompare(String(b.full_name || b.name || ""))
    );
  }

  async function buildDashboardExportHeaderMeta(institutionId, queryMeta = {}) {
    const serialPrefix = String(queryMeta.serial_prefix || "DOC").replace(/[^\w-]+/g, "");
    const serialNo = clean(queryMeta.serial_no || "") || `${serialPrefix}-${institutionId}-${Date.now()}`;
    return loadInstitutionRegisterHeaderMeta(institutionId, {
      ...queryMeta,
      serial_no: serialNo,
      document_title: clean(queryMeta.document_title || queryMeta.title || "Institution Document")
    });
  }

  function formatCapitationKes(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return "KES 0";
    return `KES ${n.toLocaleString("en-KE")}`;
  }

  function academicYearStartYear(label = "") {
    const m = String(label || "").match(/^(\d{4})/);
    return m ? Number(m[1]) : null;
  }

  app.get(
    "/api/moe/dashboard/export/bom/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "Select an institution." });
      const [bomUsers, paUsers, bomProfiles, paProfiles] = await Promise.all([
        safeQuery(query, `SELECT full_name, role, phone, email_address FROM users WHERE institution_id = ? AND is_active = 1 AND role LIKE '%BOM%' ORDER BY full_name`, [institutionId]).catch(() => []),
        safeQuery(query, `SELECT full_name, role, phone, email_address FROM users WHERE institution_id = ? AND is_active = 1 AND (role LIKE '%PA%' OR role LIKE '%PARENT%ASSOC%') ORDER BY full_name`, [institutionId]).catch(() => []),
        safeQuery(query, `SELECT full_name, position, phone_number AS phone, email_address FROM bom_profiles WHERE institution_id = ? ORDER BY full_name`, [institutionId]).catch(() => []),
        safeQuery(query, `SELECT full_name, role AS position, phone_number AS phone, email_address FROM pa_profiles WHERE institution_id = ? ORDER BY full_name`, [institutionId]).catch(() => [])
      ]);
      const bomList = sortBomPaMembers([...bomProfiles, ...bomUsers].slice(0, 100));
      const paList = sortBomPaMembers([...paProfiles, ...paUsers].slice(0, 100));
      const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
        document_title: "Board of Management & Parents Association Members",
        serial_prefix: "BOM"
      });
      const inline = String(req.query?.print || "") === "1";
      const bomRows = bomList.length
        ? bomList.map((m, i) => [
          String(i + 1),
          m.full_name || m.name || "—",
          m.position || m.role || "—",
          m.phone || "—",
          m.email_address || m.email || "—"
        ])
        : [["—", "No BoM members registered", "—", "—", "—"]];
      const paRows = paList.length
        ? paList.map((m, i) => [
          String(i + 1),
          m.full_name || m.name || "—",
          m.position || m.role || "—",
          m.phone || "—",
          m.email_address || m.email || "—"
        ])
        : [["—", "No PA members registered", "—", "—", "—"]];
      return letterheadExport(res, req, query, institutionId, {
        fileBaseName: "bom-pa-members",
        inline,
        headerMeta,
        sections: [
          {
            title: "BOARD OF MANAGEMENT (BoM) MEMBERS",
            subtitle: "Source: User Registration · bom_profiles",
            headers: ["S/No.", "Name", "Position", "Mobile", "Email"],
            rows: bomRows
          },
          {
            title: "PARENTS ASSOCIATION (PA) MEMBERS",
            subtitle: "Source: User Registration · pa_profiles",
            headers: ["S/No.", "Name", "Position", "Mobile", "Email"],
            rows: paRows
          }
        ]
      });
    })
  );

  app.get(
    "/api/moe/dashboard/export/bom-only/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "Select an institution." });
      const [bomUsers, bomProfiles] = await Promise.all([
        safeQuery(query, `SELECT full_name, role, phone, email_address FROM users WHERE institution_id = ? AND is_active = 1 AND role LIKE '%BOM%' ORDER BY full_name`, [institutionId]).catch(() => []),
        safeQuery(query, `SELECT full_name, position, phone_number AS phone, email_address FROM bom_profiles WHERE institution_id = ? ORDER BY full_name`, [institutionId]).catch(() => [])
      ]);
      const bomList = sortBomPaMembers([...bomProfiles, ...bomUsers].slice(0, 100));
      const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
        document_title: "Board of Management Members",
        serial_prefix: "BOM"
      });
      const inline = String(req.query?.print || "") === "1";
      const bomRows = bomList.length
        ? bomList.map((m, i) => [String(i + 1), m.full_name || m.name || "—", m.position || m.role || "—", m.phone || "—", m.email_address || m.email || "—"])
        : [["—", "No BoM members registered", "—", "—", "—"]];
      return letterheadExport(res, req, query, institutionId, {
        fileBaseName: "bom-members",
        inline,
        headerMeta,
        sections: [{
          title: "BOARD OF MANAGEMENT (BoM) MEMBERS",
          subtitle: "Source: User Registration · bom_profiles",
          headers: ["S/No.", "Name", "Position", "Mobile", "Email"],
          rows: bomRows
        }]
      });
    })
  );

  app.get(
    "/api/moe/dashboard/export/pa-only/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "Select an institution." });
      const [paUsers, paProfiles] = await Promise.all([
        safeQuery(query, `SELECT full_name, role, phone, email_address FROM users WHERE institution_id = ? AND is_active = 1 AND (role LIKE '%PA%' OR role LIKE '%PARENT%ASSOC%') ORDER BY full_name`, [institutionId]).catch(() => []),
        safeQuery(query, `SELECT full_name, role AS position, phone_number AS phone, email_address FROM pa_profiles WHERE institution_id = ? ORDER BY full_name`, [institutionId]).catch(() => [])
      ]);
      const paList = sortBomPaMembers([...paProfiles, ...paUsers].slice(0, 100));
      const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
        document_title: "Parents Association Members",
        serial_prefix: "PA"
      });
      const inline = String(req.query?.print || "") === "1";
      const paRows = paList.length
        ? paList.map((m, i) => [String(i + 1), m.full_name || m.name || "—", m.position || m.role || "—", m.phone || "—", m.email_address || m.email || "—"])
        : [["—", "No PA members registered", "—", "—", "—"]];
      return letterheadExport(res, req, query, institutionId, {
        fileBaseName: "pa-members",
        inline,
        headerMeta,
        sections: [{
          title: "PARENTS ASSOCIATION (PA) MEMBERS",
          subtitle: "Source: User Registration · pa_profiles",
          headers: ["S/No.", "Name", "Position", "Mobile", "Email"],
          rows: paRows
        }]
      });
    })
  );

  app.get(
    "/api/moe/dashboard/export/discipline/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "Select an institution." });
      const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
        document_title: "Misconduct & Indiscipline Register",
        serial_prefix: "DISC"
      });
      const inline = String(req.query?.print || "") === "1";
      const incidents = await safeQuery(
        query,
        `SELECT learner_name, grade, stream, offence_name, incident_date, location, reported_to,
                severity, status, investigation_outcome, action_taken, investigated
         FROM misconduct_incidents
         WHERE institution_id = ?
         ORDER BY incident_date DESC, id DESC LIMIT 200`,
        [institutionId]
      ).catch(() => []);
      const rows = incidents.length
        ? incidents.map((r, i) => [
          String(i + 1),
          r.learner_name || "—",
          [r.grade, r.stream].filter(Boolean).join(" / ") || "—",
          r.offence_name || "—",
          String(r.incident_date || "—").slice(0, 10),
          r.location || "—",
          r.reported_to || "—",
          r.severity || "—",
          r.status || "—",
          r.investigation_outcome || r.action_taken || (r.investigated ? "Pending verdict" : "—")
        ])
        : [["—", "No misconduct incidents recorded", "—", "—", "—", "—", "—", "—", "—", "—"]];
      return letterheadExport(res, req, query, institutionId, {
        fileBaseName: "misconduct-register",
        inline,
        headerMeta,
        signatoryKind: "misconduct",
        sections: [{
          title: "MISCONDUCT & INDISCIPLINE REGISTER",
          headers: ["S/No.", "Learner", "Grade/Stream", "Offence", "Date", "Place", "Reported To", "Severity", "Status", "Verdict"],
          rows
        }]
      });
    })
  );

  app.get(
    "/api/tsc/dashboard/export/staff-clock-register/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "Select an institution." });
      const period = parseClockPeriodRange(
        req.query?.period_type || "day",
        req.query?.start_date || req.query?.date || "",
        req.query?.end_date || ""
      );
      const inline = String(req.query?.print || "") === "1";
      const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
        document_title: "Teachers Daily Clock-In / Clock-Out Register",
        serial_prefix: "CLK",
        academic_year: clean(req.query?.academic_year || ""),
        term: clean(req.query?.term_name || req.query?.term || "")
      });
      const params = [period.startDate, period.endDate, institutionId];
      const sql = `SELECT DATE(COALESCE(ar.attendance_date, ar.recorded_at)) AS att_day,
                          COALESCE(tp.full_name, ar.staff_name, 'Staff') AS full_name,
                          COALESCE(tp.tsc_number, '') AS tsc_number,
                          TIME_FORMAT(ar.time_in, '%H:%i:%s') AS time_in,
                          TIME_FORMAT(ar.time_out, '%H:%i:%s') AS time_out,
                          ar.remarks AS principal_comment
                   FROM attendance_records ar
                   LEFT JOIN teacher_profiles tp ON tp.institution_id = ar.institution_id
                     AND (tp.id = ar.staff_id OR LOWER(TRIM(COALESCE(tp.full_name,''))) = LOWER(TRIM(COALESCE(ar.staff_name,''))))
                   WHERE ar.attendance_type = 'Teacher'
                     AND DATE(COALESCE(ar.attendance_date, ar.recorded_at)) BETWEEN ? AND ?
                     AND ar.institution_id = ?
                   ORDER BY att_day ASC, full_name ASC LIMIT 800`;
      const rows = await safeQuery(query, sql, params).catch(() => []);
      const dayMap = new Map();
      rows.forEach((r) => {
        const dayKey = String(r.att_day || "").slice(0, 10);
        if (!dayKey) return;
        if (!dayMap.has(dayKey)) {
          const d = new Date(dayKey);
          dayMap.set(dayKey, {
            label: d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
            rows: []
          });
        }
        dayMap.get(dayKey).rows.push(r);
      });
      const sections = [];
      if (!dayMap.size) {
        sections.push({
          title: "TEACHERS DAILY CLOCK-IN / CLOCK-OUT REGISTER",
          subtitle: `${period.startDate}${period.endDate !== period.startDate ? ` — ${period.endDate}` : ""}`,
          headers: ["S/No.", "Teacher", "TSC No.", "Time In", "Time Out", "Signature", "Principal/HOI Comment"],
          rows: [["—", "No clock records in selected period", "—", "—", "—", "", ""]]
        });
      } else {
        dayMap.forEach((bucket) => {
          sections.push({
            title: bucket.label,
            headers: ["S/No.", "Teacher", "TSC No.", "Time In", "Time Out", "Signature", "Principal/HOI Comment"],
            rows: bucket.rows.map((r, i) => [
              String(i + 1),
              r.full_name || "—",
              r.tsc_number || "—",
              r.time_in || "—",
              r.time_out || "—",
              "",
              r.principal_comment || ""
            ])
          });
        });
      }
      return letterheadExport(res, req, query, institutionId, {
        fileBaseName: "staff-clock-register",
        inline,
        headerMeta,
        sections
      });
    })
  );

  app.get(
    "/api/moe/dashboard/export/daily-register/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "Select an institution." });
      const grade = clean(req.query?.grade || "");
      const stream = clean(req.query?.stream || "");
      const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
        academic_year: clean(req.query?.academic_year || ""),
        term: clean(req.query?.term_name || req.query?.term || ""),
        document_title: "Daily Learner Attendance Register — Today",
        serial_prefix: "DRG",
        total_count: 0
      });
      const inline = String(req.query?.print || "") === "1";
      let sql = `SELECT learner_name, grade, stream, status, remarks
                 FROM imis_lam_daily_register
                 WHERE institution_id = ? AND deleted_at IS NULL AND register_date = CURDATE()`;
      const params = [institutionId];
      if (grade) { sql += " AND grade = ?"; params.push(grade); }
      if (stream) { sql += " AND stream = ?"; params.push(stream); }
      sql += " ORDER BY grade, stream, learner_name";
      const rows = await safeQuery(query, sql, params).catch(() => []);
      headerMeta.total_count = rows.length;
      const tableRows = rows.length
        ? rows.map((r, i) => [
          String(i + 1),
          r.learner_name || "—",
          r.grade || "—",
          r.stream || "—",
          r.status || "—",
          r.remarks || "—"
        ])
        : [["—", "No register entries for today", "—", "—", "—", "—"]];
      return letterheadExport(res, req, query, institutionId, {
        fileBaseName: "daily-attendance-register",
        inline,
        headerMeta,
        signatoryKind: grade ? "daily-register-class" : "daily-register-full",
        sections: [{
          title: `DAILY REGISTER — ${new Date().toLocaleDateString("en-KE")}`,
          subtitle: [grade ? `Grade ${grade}` : "", stream ? `Stream ${stream}` : ""].filter(Boolean).join(" · ") || "All grades / streams",
          headers: ["S/No.", "Learner", "Grade", "Stream", "Status", "Remarks"],
          rows: tableRows
        }]
      });
    })
  );

  app.get(
    "/api/moe/dashboard/export/inst-register/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      const registerType = clean(req.query?.register_type || "");
      if (!institutionId || !registerType) {
        return res.status(400).json({ error: "institution_id and register_type required." });
      }
      const row = await safeRow(
        query,
        `SELECT id, register_type, title, file_name, file_path, created_at
         FROM institutional_registers
         WHERE institution_id = ? AND register_type = ?
         ORDER BY id DESC LIMIT 1`,
        [institutionId, registerType]
      );
      if (!row?.file_path) {
        const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
          document_title: registerType,
          serial_prefix: "REG"
        });
        const inline = String(req.query?.print || "") === "1";
        return letterheadExport(res, req, query, institutionId, {
          fileBaseName: "institution-register-empty",
          inline,
          headerMeta,
          sections: [{
            title: registerType.toUpperCase(),
            lines: [
              "No document has been uploaded for this register type.",
              "Upload via Institution Assets & Strategic Plan → Institution Register & Records."
            ]
          }]
        });
      }
      const absPath = path.isAbsolute(row.file_path)
        ? row.file_path
        : path.join(process.cwd(), String(row.file_path).replace(/^\//, ""));
      if (!fs.existsSync(absPath)) {
        return res.status(404).json({ error: "Register file missing on server." });
      }
      const safeName = String(row.file_name || "register").replace(/[^\w.-]+/g, "_");
      const print = String(req.query?.print || "") === "1";
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("Content-Disposition", print ? `inline; filename="${safeName}"` : `attachment; filename="${safeName}"`);
      return res.sendFile(absPath);
    })
  );

  app.get(
    "/api/moe/dashboard/export/leave/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "Select an institution." });
      const rows = await safeQuery(
        query,
        `SELECT staff_name, leave_type, start_date, end_date, status
         FROM hr_leave_requests WHERE institution_id = ?
         ORDER BY start_date DESC LIMIT 100`,
        [institutionId]
      ).catch(() => []);
      const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
        document_title: "Teachers on Leave — Leave Management",
        serial_prefix: "LVE"
      });
      const inline = String(req.query?.print || "") === "1";
      const tableRows = rows.length
        ? rows.map((r, i) => [
          String(i + 1),
          r.staff_name || "—",
          r.leave_type || "Leave",
          r.start_date || "—",
          r.end_date || "—",
          r.status || "—"
        ])
        : [["—", "No leave records", "—", "—", "—", "—"]];
      return letterheadExport(res, req, query, institutionId, {
        fileBaseName: "teachers-on-leave",
        inline,
        headerMeta,
        sections: [{
          title: "TEACHERS ON LEAVE (LEAVE MANAGEMENT)",
          headers: ["S/No.", "Staff Name", "Leave Type", "Start", "End", "Status"],
          rows: tableRows
        }]
      });
    })
  );

  app.get(
    "/api/moe/dashboard/export/establishment/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "Select an institution." });
      const rows = await safeQuery(
        query,
        `SELECT level_category AS level,
                SUM(CASE WHEN LOWER(TRIM(COALESCE(gender,''))) IN ('male','m') THEN 1 ELSE 0 END) AS male,
                SUM(CASE WHEN LOWER(TRIM(COALESCE(gender,''))) IN ('female','f') THEN 1 ELSE 0 END) AS female,
                COUNT(*) AS total
         FROM teacher_profiles WHERE institution_id = ? AND is_active = 1
         GROUP BY level_category ORDER BY level_category`,
        [institutionId]
      ).catch(() => []);
      const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
        document_title: "Teacher Establishment by Level & Gender",
        serial_prefix: "EST"
      });
      const inline = String(req.query?.print || "") === "1";
      const tableRows = rows.length
        ? rows.map((r, i) => [
          String(i + 1),
          r.level || "—",
          String(r.male || 0),
          String(r.female || 0),
          String(r.total || 0)
        ])
        : [["—", "No establishment data", "0", "0", "0"]];
      return letterheadExport(res, req, query, institutionId, {
        fileBaseName: "teacher-establishment",
        inline,
        headerMeta,
        sections: [{
          title: "TEACHER ESTABLISHMENT BY LEVEL & GENDER",
          headers: ["S/No.", "Level", "Male", "Female", "Total"],
          rows: tableRows
        }]
      });
    })
  );

  app.get(
    "/api/moe/dashboard/export/la-ratio/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "Select an institution." });
      const instName = await loadInstitutionName(query, institutionId);
      const rows = await safeQuery(
        query,
        `SELECT learning_area AS la, COUNT(*) AS teachers
         FROM teacher_lesson_allocations WHERE institution_id = ?
         GROUP BY learning_area ORDER BY learning_area`,
        [institutionId]
      ).catch(() => []);
      const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
        document_title: "Teacher Learning Area Ratio",
        serial_prefix: "LAR"
      });
      const inline = String(req.query?.print || "") === "1";
      const tableRows = rows.length
        ? rows.map((r, i) => [String(i + 1), r.la || "—", String(r.teachers || 0)])
        : [["—", "No learning area allocation data", "0"]];
      return letterheadExport(res, req, query, institutionId, {
        fileBaseName: "la-ratio",
        inline,
        headerMeta,
        sections: [{
          title: "TEACHER LEARNING AREA RATIO",
          headers: ["S/No.", "Learning Area", "Teachers"],
          rows: tableRows
        }]
      });
    })
  );

  app.get(
    "/api/moe/dashboard/export/teachers/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "Select an institution." });
      const rows = await safeQuery(
        query,
        `SELECT full_name, tsc_number, phone_number AS phone, email, level_category AS level, gender, is_active
         FROM teacher_profiles WHERE institution_id = ? ORDER BY full_name ASC LIMIT 500`,
        [institutionId]
      ).catch(() => []);
      const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
        document_title: "Teachers Register",
        serial_prefix: "TCH",
        total_count: rows.length
      });
      const inline = String(req.query?.print || "") === "1";
      const tableRows = rows.length
        ? rows.map((r, i) => [
          String(i + 1),
          r.full_name || "—",
          r.tsc_number || "—",
          r.level || "—",
          r.gender || "—",
          r.phone || r.email || "—"
        ])
        : [["—", "No teachers registered", "—", "—", "—", "—"]];
      return letterheadExport(res, req, query, institutionId, {
        fileBaseName: "teachers-register",
        inline,
        headerMeta,
        layout: "landscape",
        sections: [{
          title: "TEACHERS REGISTER",
          headers: ["S/No.", "Name", "TSC No.", "Level", "Gender", "Contact"],
          rows: tableRows
        }]
      });
    })
  );

  app.get(
    "/api/moe/dashboard/export/capitation/pdf",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveExportInstitutionId(req);
      if (!institutionId) return res.status(400).json({ error: "Select an institution." });
      const academicYear = clean(req.query?.academic_year || "");
      const termRaw = clean(req.query?.term_name || req.query?.term || "");
      const wholeYear = /whole/i.test(termRaw) || termRaw === "all";
      const inline = String(req.query?.print || "") === "1";
      if (academicYear && !dashboardYearHasData(academicYear)) {
        const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
          academic_year: academicYear,
          term: wholeYear ? "Whole Academic Year" : termRaw,
          document_title: "Capitation & Vote Heads — MoE FDJSE",
          serial_prefix: "CAP"
        });
        return letterheadExport(res, req, query, institutionId, {
          fileBaseName: "capitation-vote-heads",
          inline,
          headerMeta,
          printMeta: buildExportPrintMeta(req),
          sections: [{
            title: "CAPITATION & VOTE HEADS",
            lines: [
              `No capitation data for ${academicYear}. Records in this system begin from 2026/2027.`,
              "Select academic year 2026/2027 or later, or upload historical data via Finance & Procurement → Capitation Upload."
            ]
          }]
        });
      }
      const headerMeta = await buildDashboardExportHeaderMeta(institutionId, {
        academic_year: academicYear,
        term: wholeYear ? "Whole Academic Year" : termRaw,
        document_title: "Capitation & Vote Heads — MoE FDJSE",
        serial_prefix: "CAP"
      });

      const loadTermAccounts = async (termName) => {
        const params = [institutionId];
        let sql = `SELECT academic_year_label, term_name, capitation_received, vote_heads_json
                   FROM finance_session_sync WHERE institution_id = ?`;
        if (academicYear) sql += sqlAcademicYearMatch("academic_year_label", academicYear, params);
        if (termName) sql += sqlTermMatch("term_name", termName, params);
        sql += " ORDER BY id DESC LIMIT 1";
        const row = await safeRow(query, sql, params).catch(() => null);
        let stored = [];
        if (row?.vote_heads_json) {
          try { stored = JSON.parse(String(row.vote_heads_json)); } catch (_) { stored = []; }
        }
        return {
          term_name: row?.term_name || termName || "—",
          capitation_received: toNum(row?.capitation_received),
          accounts: groupVoteHeadsByAccount(mergeStoredVoteHeads(stored))
        };
      };

      const termList = wholeYear
        ? ["Term One", "Term Two", "Term Three"]
        : [termRaw || "Term Three"];
      const sections = [];
      for (const termName of termList) {
        const block = await loadTermAccounts(termName);
        sections.push({
          title: `${block.term_name}${academicYear ? ` · ${academicYear}` : ""}`,
          subtitle: `Total Capitation Received: ${formatCapitationKes(block.capitation_received)}`,
          lines: block.accounts.length ? [] : ["No capitation data uploaded for this term."]
        });
        block.accounts.forEach((acct) => {
          sections.push({
            title: acct.account_label,
            subtitle: acct.description || "",
            headers: ["S/No.", "Item Description", "Disbursed to School (KES)"],
            rows: (acct.items || []).map((vh) => [
              String(vh.sno || ""),
              vh.label || vh.name || "—",
              formatCapitationKes(vh.amount)
            ])
          });
          sections.push({
            lines: [`Account Total: ${formatCapitationKes(acct.total)}`]
          });
        });
      }
      if (!sections.length) {
        sections.push({
          title: "CAPITATION & VOTE HEADS",
          lines: [
            academicYear
              ? `No capitation records for ${academicYear}${termRaw ? ` · ${termRaw}` : ""}.`
              : "Select an academic year and term to export capitation records.",
            "Upload data via Finance & Procurement → Capitation Upload."
          ]
        });
      }
      return letterheadExport(res, req, query, institutionId, {
        fileBaseName: "capitation-vote-heads",
        inline,
        headerMeta,
        printMeta: buildExportPrintMeta(req),
        layout: "landscape",
        sections
      });
    })
  );

  app.get(
    "/api/moe/dashboard/strategic-plan",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.query?.institution_id || 0);
      const documentId = Number(req.query?.document_id || 0);
      const print = String(req.query?.print || "") === "1";
      if (!institutionId) {
        return res.status(400).json({
          error: "No data uploaded",
          message: "No strategic plan uploaded — upload via Institution Asset Register & Records Hub."
        });
      }
      const plan = await loadStrategicPlanRow(query, institutionId, documentId || null);
      if (!plan?.file_path) {
        return res.status(404).json({
          error: "No data uploaded",
          message: "No strategic plan uploaded — upload via Institution Asset Register & Records Hub."
        });
      }
      const absPath = path.isAbsolute(plan.file_path)
        ? plan.file_path
        : path.join(process.cwd(), String(plan.file_path).replace(/^\//, ""));
      if (!fs.existsSync(absPath)) {
        return res.status(404).json({
          error: "No data uploaded",
          message: "Strategic plan file missing on server — re-upload via Institution Asset Register & Records Hub."
        });
      }
      const safeName = String(plan.file_name || "strategic-plan").replace(/[^\w.-]+/g, "_");
      const mime = plan.mime_type || "application/octet-stream";
      res.setHeader("Content-Type", mime);
      res.setHeader("Content-Disposition", print
        ? `inline; filename="${safeName}"`
        : `attachment; filename="${safeName}"`);
      return res.sendFile(absPath);
    })
  );

  app.post(
    "/api/moe/dashboard/strategic-plan/upload",
    ...guard,
    strategicUpload.single("file"),
    validateUploadedFiles({
      allowedMime: DOCUMENT_MIME,
      undetectedMime: "application/pdf",
      maxBytes: 25 * 1024 * 1024
    }),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      if (!institutionId) {
        return res.status(400).json({ error: "Institution scope required.", rev: REV });
      }
      if (!req.file) {
        return res.status(400).json({ error: "file required.", rev: REV });
      }
      await ensureInstitutionAssetTables(query);
      const relPath = `/uploads/strategic-plans/${institutionId}/${req.file.filename}`;
      const result = await query(
        `INSERT INTO imis_institution_strategic_plans
         (institution_id, file_name, file_path, mime_type, uploaded_by)
         VALUES (?, ?, ?, ?, ?)`,
        [
          institutionId,
          req.file.originalname || req.file.filename,
          relPath,
          req.file.mimetype || "application/octet-stream",
          Number(req.user?.id || 0) || null
        ]
      );
      const id = result?.insertId || result?.[0]?.insertId;
      res.json({
        rev: REV,
        ok: true,
        id,
        fileName: req.file.originalname || req.file.filename,
        downloadUrl: `/api/moe/dashboard/strategic-plan?institution_id=${institutionId}&document_id=${id}`,
        message: "Strategic plan uploaded successfully."
      });
    })
  );

  app.get(
    "/api/moe/dashboard/exam-performance",
    ...guard,
    asyncHandler(async (req, res) => {
      const filters = parseNationalDashboardFilters(req);
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      if (!institutionId) {
        return res.json({
          rev: REV,
          hasData: false,
          message: "Select an institution to view exam performance detail.",
          pending: true
        });
      }
      const payload = await buildMoEExamPerformance(query, institutionId, filters);
      if (!payload.hasData && (filters.academicYear || filters.term)) {
        const fallback = await buildMoEExamPerformance(query, institutionId, {
          academicYear: null,
          term: null
        });
        if (fallback?.hasData) {
          return res.json({ rev: REV, institution_id: institutionId, academic_year: filters.academicYear, term: filters.term, ...fallback });
        }
      }
      res.json({ rev: REV, institution_id: institutionId, academic_year: filters.academicYear, term: filters.term, ...payload });
    })
  );

  app.get(
    "/api/moe/dashboard/performance-county",
    ...guard,
    asyncHandler(async (req, res) => {
      const filters = parseNationalDashboardFilters(req);
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const examParams = institutionId ? [institutionId] : [];
      let examSql = `SELECT COALESCE(NULLIF(TRIM(i.county), ''), 'Unassigned') AS county,
                            ROUND(AVG(CAST(em.marks AS DECIMAL(10,2))), 1) AS mean_score,
                            COUNT(*) AS entries
                     FROM exam_marks_records em
                     INNER JOIN institutions i ON i.id = em.institution_id
                     INNER JOIN exam_batch_numbers eb ON eb.id = em.batch_id
                     WHERE em.marks IS NOT NULL AND em.marks <> '' AND i.is_active = 1`;
      if (institutionId) examSql += " AND i.id = ?";
      if (filters.academicYear) examSql += sqlAcademicYearMatch("eb.academic_year", filters.academicYear, examParams);
      if (filters.term) examSql += sqlTermMatch("eb.term", filters.term, examParams);
      examSql += institutionId ? " GROUP BY i.id, i.institution_name, county ORDER BY mean_score DESC LIMIT 1"
        : " GROUP BY county ORDER BY mean_score DESC";

      const examRows = await safeQuery(query, examSql, examParams);

      let items = examRows.map((r) => ({
        county: institutionId ? (r.county || "Institution") : r.county,
        mean: toNum(r.mean_score),
        meanScore: toNum(r.mean_score),
        entries: toNum(r.entries)
      }));

      if (!items.length) {
        return res.json({
          rev: REV,
          scope: "moe",
          institution_id: institutionId || null,
          academic_year: filters.academicYear || null,
          term: filters.term || null,
          pending: true,
          pendingMessage: "County performance not yet available — exam marks pending moderation.",
          hasData: false,
          yearScopedHasData: false,
          items: [],
          counties: []
        });
      }

      res.json({
        rev: REV,
        scope: "moe",
        institution_id: institutionId || null,
        academic_year: filters.academicYear || null,
        term: filters.term || null,
        yearScopedHasData: items.length > 0,
        hasData: items.length > 0,
        items,
        counties: items
      });
    })
  );

  app.get(
    "/api/moe/dashboard/bom-compliance",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const instClause = institutionId ? " AND i.id = ? " : "";
      const params = institutionId ? [institutionId] : [];

      const [bomRow, instRow, paRow, facilityRow, bomUsers, paUsers, bomProfiles, paProfiles] = await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(DISTINCT u.institution_id) AS bom_active, COUNT(*) AS bom_members
           FROM users u
           INNER JOIN institutions i ON i.id = u.institution_id
           WHERE u.role LIKE '%BOM%' AND u.is_active = 1 AND i.is_active = 1${instClause}`,
          params
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS institutions FROM institutions i WHERE is_active = 1${instClause}`,
          params
        ),
        safeRow(
          query,
          `SELECT COUNT(DISTINCT u.institution_id) AS pa_active, COUNT(*) AS pa_members
           FROM users u
           INNER JOIN institutions i ON i.id = u.institution_id
           WHERE (u.role LIKE '%PA%' OR u.role LIKE '%PARENT%ASSOC%') AND u.is_active = 1 AND i.is_active = 1${instClause}`,
          params
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS gaps FROM infrastructure_gaps ig
           INNER JOIN institutions i ON i.id = ig.institution_id
           WHERE i.is_active = 1${instClause}`,
          params
        ),
        institutionId
          ? safeQuery(
            query,
            `SELECT full_name, role, phone, email FROM users
             WHERE institution_id = ? AND is_active = 1 AND role LIKE '%BOM%'
             ORDER BY full_name ASC LIMIT 100`,
            [institutionId]
          ).catch(() => [])
          : safeQuery(
            query,
            `SELECT u.full_name, u.role, i.institution_name, u.phone, u.email
             FROM users u INNER JOIN institutions i ON i.id = u.institution_id
             WHERE u.is_active = 1 AND u.role LIKE '%BOM%' AND i.is_active = 1${instClause}
             ORDER BY i.institution_name, u.full_name LIMIT 200`,
            params
          ).catch(() => []),
        institutionId
          ? safeQuery(
            query,
            `SELECT full_name, role, phone, email FROM users
             WHERE institution_id = ? AND is_active = 1 AND (role LIKE '%PA%' OR role LIKE '%PARENT%ASSOC%')
             ORDER BY full_name ASC LIMIT 100`,
            [institutionId]
          ).catch(() => [])
          : safeQuery(
            query,
            `SELECT u.full_name, u.role, i.institution_name, u.phone, u.email
             FROM users u INNER JOIN institutions i ON i.id = u.institution_id
             WHERE u.is_active = 1 AND (u.role LIKE '%PA%' OR u.role LIKE '%PARENT%ASSOC%') AND i.is_active = 1${instClause}
             ORDER BY i.institution_name, u.full_name LIMIT 200`,
            params
          ).catch(() => []),
        institutionId
          ? safeQuery(
            query,
            `SELECT full_name, position, phone_number, email_address
             FROM bom_profiles WHERE institution_id = ? ORDER BY full_name ASC LIMIT 100`,
            [institutionId]
          ).catch(() => [])
          : safeQuery(
            query,
            `SELECT bp.full_name, bp.position, bp.phone_number, bp.email_address, i.institution_name
             FROM bom_profiles bp INNER JOIN institutions i ON i.id = bp.institution_id
             WHERE i.is_active = 1${instClause.replace(/i\.id/g, "bp.institution_id")}
             ORDER BY i.institution_name, bp.full_name LIMIT 200`,
            params
          ).catch(() => []),
        institutionId
          ? safeQuery(
            query,
            `SELECT full_name, position, phone_number, email_address
             FROM pa_profiles WHERE institution_id = ? ORDER BY full_name ASC LIMIT 100`,
            [institutionId]
          ).catch(() => [])
          : safeQuery(
            query,
            `SELECT pp.full_name, pp.position, pp.phone_number, pp.email_address, i.institution_name
             FROM pa_profiles pp INNER JOIN institutions i ON i.id = pp.institution_id
             WHERE i.is_active = 1${instClause.replace(/i\.id/g, "pp.institution_id")}
             ORDER BY i.institution_name, pp.full_name LIMIT 200`,
            params
          ).catch(() => [])
      ]);

      const bomMemberList = [
        ...(bomProfiles || []).map((m) => ({
          name: m.full_name || "—",
          role: m.position || "BoM Member",
          position: m.position || "BoM Member",
          phone: m.phone_number || "—",
          email: m.email_address || "—",
          institution: m.institution_name || null
        })),
        ...(bomUsers || []).map((m) => ({
          name: m.full_name || "—",
          role: m.role || "BoM",
          position: m.role || "BoM",
          phone: m.phone || "—",
          email: m.email || "—",
          institution: m.institution_name || null
        }))
      ];
      const paMemberList = [
        ...(paProfiles || []).map((m) => ({
          name: m.full_name || "—",
          role: m.position || "PA Member",
          position: m.position || "PA Member",
          phone: m.phone_number || "—",
          email: m.email_address || "—",
          institution: m.institution_name || null
        })),
        ...(paUsers || []).map((m) => ({
          name: m.full_name || "—",
          role: m.role || "PA",
          position: m.role || "PA",
          phone: m.phone || "—",
          email: m.email || "—",
          institution: m.institution_name || null
        }))
      ];
      const bomTotal = bomMemberList.length || toNum(bomRow.bom_members);
      const paTotal = paMemberList.length || toNum(paRow.pa_members);
      const institutions = toNum(instRow.institutions);
      const bomActive = bomMemberList.length ? (institutionId ? 1 : toNum(bomRow.bom_active)) : toNum(bomRow.bom_active);
      const paActive = paMemberList.length ? (institutionId ? 1 : toNum(paRow.pa_active)) : toNum(paRow.pa_active);
      const bomActivePct = institutions ? Math.round((bomActive / institutions) * 1000) / 10 : 0;
      const paActivePct = institutions ? Math.round((paActive / institutions) * 1000) / 10 : 0;

      res.json({
        rev: REV,
        scope: "moe",
        institution_id: institutionId || null,
        hasData: institutions > 0 || bomTotal > 0 || paTotal > 0,
        source: "BoM / PA Registration (bom_profiles, pa_profiles, users)",
        submodule: "system-register",
        activeInstitutions: institutions,
        bomMembers: bomTotal,
        bomActive,
        bomActivePct,
        paMembers: paTotal,
        paActive,
        paActivePct,
        bomMemberList,
        paMemberList,
        facilityGaps: toNum(facilityRow?.gaps),
        capitationApplied: bomActive,
        capitationAppliedPct: bomActivePct,
        inclusiveSchools: 0,
        avgBomPerInstitution: institutions ? Math.round((bomTotal / institutions) * 10) / 10 : 0,
        complianceNote: bomMemberList.length || paMemberList.length
          ? "BoM/PA members from governance registration profiles."
          : "No BoM/PA members registered — add records in User Registration / BoM & PA profiles."
      });
    })
  );

  // ── Enterprise dashboard endpoints ────────────────────────────────────────

  app.get(
    "/api/enterprise/dashboard/stats",
    ...guard,
    asyncHandler(async (_req, res) => {
      const [
        instRow,
        learnerRow,
        teacherRow,
        userRow,
        staffRow,
        newInstRow,
        onlineRow,
        parentRow,
        spRow,
        discRow,
        examBatchRow
      ] = await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active
           FROM institutions`
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN LOWER(COALESCE(l.gender,'')) = 'male' THEN 1 ELSE 0 END) AS boys,
                  SUM(CASE WHEN LOWER(COALESCE(l.gender,'')) = 'female' THEN 1 ELSE 0 END) AS girls
           FROM learners l INNER JOIN institutions i ON i.id = l.institution_id
           WHERE i.is_active = 1${sqlActiveLearnersClause("l")}`
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total
           FROM teacher_profiles tp INNER JOIN institutions i ON i.id = tp.institution_id
           WHERE i.is_active = 1`
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active
           FROM users`
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM non_teaching_staff_profiles`
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM institutions
           WHERE created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')`
        ).catch(() => ({ total: 0 })),
        safeRow(
          query,
          `SELECT COUNT(DISTINCT user_id) AS total FROM login_sessions
           WHERE revoked_at IS NULL AND last_seen >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)`
        ).catch(() => ({ total: 0 })),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM users
           WHERE is_active = 1 AND UPPER(role) IN ('PARENT','GUARDIAN')`
        ).catch(() => ({ total: 0 })),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM users
           WHERE is_active = 1 AND UPPER(role) = 'SERVICE_PROVIDER'`
        ).catch(() => ({ total: 0 })),
        safeRow(query, `SELECT COUNT(*) AS total FROM misconduct_incidents`).catch(() => ({ total: 0 })),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM exam_batch_numbers WHERE LOWER(COALESCE(status,'')) = 'active'`
        ).catch(() => ({ total: 0 }))
      ]);

      res.json({
        rev: REV,
        scope: "enterprise",
        institutions: { total: toNum(instRow.total), active: toNum(instRow.active) },
        learners: toNum(learnerRow.total),
        learnersMale: toNum(learnerRow.boys),
        learnersFemale: toNum(learnerRow.girls),
        teachers: toNum(teacherRow.total),
        supportStaff: toNum(staffRow.total),
        users: { total: toNum(userRow.total), active: toNum(userRow.active) },
        newInstitutionsThisMonth: toNum(newInstRow.total),
        onlineNow: toNum(onlineRow.total),
        parents: toNum(parentRow.total),
        serviceProviders: toNum(spRow.total),
        disciplineCases: toNum(discRow.total),
        activeExamBatches: toNum(examBatchRow.total)
      });
    })
  );

  app.get(
    "/api/enterprise/institutions",
    ...guard,
    asyncHandler(async (req, res) => {
      const county = clean(req.query?.county || "");
      const q = clean(req.query?.q || "");
      const limit = Math.min(Math.max(toNum(req.query?.limit || 50), 1), 200);
      const params = [];
      let sql = `SELECT i.id,
                        i.institution_name,
                        i.institution_code,
                        i.county, i.institution_level, i.is_active,
                        (SELECT COUNT(*) FROM learners l WHERE l.institution_id = i.id) AS learners,
                        (SELECT COUNT(*) FROM teacher_profiles tp WHERE tp.institution_id = i.id) AS teachers
                 FROM institutions i WHERE 1=1`;
      if (county) {
        sql += " AND LOWER(TRIM(i.county)) = LOWER(?)";
        params.push(county);
      }
      if (q) {
        sql += ` AND (
          i.institution_name LIKE ?
          OR i.institution_code LIKE ?
          OR CAST(i.id AS CHAR) LIKE ?
          OR LOWER(COALESCE(i.county,'')) LIKE LOWER(?)
        )`;
        params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
      }
      sql += " ORDER BY i.institution_name LIMIT ?";
      params.push(limit);

      const rows = await safeQuery(query, sql, params);

      res.json({
        rev: REV,
        scope: "enterprise",
        county: county || null,
        q: q || null,
        items: rows.map((r) => ({
          id: r.id,
          name: r.institution_name || '',
          code: r.institution_code || '',
          county: r.county,
          level: r.institution_level,
          isActive: Boolean(r.is_active),
          learners: toNum(r.learners),
          teachers: toNum(r.teachers)
        }))
      });
    })
  );

  app.get(
    "/api/enterprise/institution-drilldown",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.query?.institution_id || 0);
      if (!institutionId) {
        return res.status(400).json({ error: "institution_id is required.", rev: REV });
      }

      const [instRow, learnerRow, teacherRow, financeRow, attRow] = await Promise.all([
        safeRow(query, `SELECT * FROM institutions WHERE id = ?`, [institutionId]),
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN LOWER(COALESCE(gender,'')) = 'male' THEN 1 ELSE 0 END) AS boys,
                  SUM(CASE WHEN LOWER(COALESCE(gender,'')) = 'female' THEN 1 ELSE 0 END) AS girls
           FROM learners WHERE institution_id = ?`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM teacher_profiles WHERE institution_id = ?`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT COALESCE(SUM(amount_paid), 0) AS collected
           FROM finance_fee_payments
           WHERE institution_id = ? AND YEAR(payment_date) = YEAR(CURDATE())`,
          [institutionId]
        ),
        safeRow(
          query,
          `SELECT ROUND(100 * SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) AS rate
           FROM attendance_records
           WHERE institution_id = ? AND attendance_type = 'Learner'
             AND DATE(COALESCE(attendance_date, recorded_at)) = CURDATE()`,
          [institutionId]
        )
      ]);

      if (!instRow.id) {
        return res.status(404).json({ error: "Institution not found.", rev: REV });
      }

      res.json({
        rev: REV,
        scope: "enterprise",
        institution: {
          id: instRow.id,
          name: instRow.institution_name || '',
          code: instRow.institution_code || '',
          county: instRow.county,
          level: instRow.institution_level,
          isActive: Boolean(instRow.is_active)
        },
        learners: {
          total: toNum(learnerRow.total),
          boys: toNum(learnerRow.boys),
          girls: toNum(learnerRow.girls)
        },
        teachers: toNum(teacherRow.total),
        feeCollectedYear: toNum(financeRow.collected),
        learnerAttendanceTodayPct: toNum(attRow.rate)
      });
    })
  );

  app.get(
    "/api/enterprise/system-health",
    ...guard,
    asyncHandler(async (_req, res) => {
      const tables = [
        "learners",
        "teacher_profiles",
        "non_teaching_staff_profiles",
        "institutions",
        "users",
        "attendance_records",
        "exam_marks_records",
        "finance_fee_payments"
      ];

      const checks = await Promise.all(
        tables.map(async (table) => {
          const row = await safeRow(
            query,
            `SELECT COUNT(*) AS rows_count
             FROM information_schema.tables
             WHERE table_schema = DATABASE() AND table_name = ?`,
            [table]
          );
          const exists = toNum(row.rows_count) > 0;
          let count = 0;
          if (exists) {
            const countRow = await safeRow(query, `SELECT COUNT(*) AS c FROM \`${table}\``);
            count = toNum(countRow.c);
          }
          return { table, exists, count };
        })
      );

      const allPresent = checks.every((c) => c.exists);

      const sessionHourRows = await safeQuery(
        query,
        `SELECT HOUR(created_at) AS hr, COUNT(*) AS c
         FROM activity_logs
         WHERE action IN ('LOGIN_SUCCESS','SESSION_REFRESH')
           AND created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
         GROUP BY HOUR(created_at)`
      ).catch(() => []);
      const sessionsByHour = Array.from({ length: 24 }, () => 0);
      sessionHourRows.forEach((row) => {
        const h = Number(row.hr);
        if (h >= 0 && h < 24) sessionsByHour[h] = toNum(row.c);
      });
      const onlineRow = await safeRow(
        query,
        `SELECT COUNT(DISTINCT user_id) AS total FROM login_sessions
         WHERE revoked_at IS NULL AND last_seen >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)`
      ).catch(() => ({ total: 0 }));

      res.json({
        rev: REV,
        scope: "enterprise",
        status: allPresent ? "ok" : "degraded",
        database: "connected",
        cpu_pct: null,
        ram_pct: null,
        storage_pct: null,
        network_mbps: null,
        host_metrics_available: false,
        sms_gateway_status: process.env.SMS_API_KEY || process.env.AT_USERNAME ? "OK" : "Not configured",
        email_gateway_status: process.env.SENDGRID_API_KEY ? "OK" : "Not configured",
        ai_service_status: process.env.OPENAI_API_KEY ? "OK" : "Not configured",
        backup_status: "Unknown",
        last_backup_time: null,
        online_sessions: toNum(onlineRow.total),
        sessions_by_hour: sessionsByHour,
        tables: checks,
        checks,
        checkedAt: new Date().toISOString()
      });
    })
  );

  app.get(
    "/api/dashboard/cockpit",
    ...guard,
    asyncHandler(async (req, res) => {
      const scope = clean(req.query?.scope || "institution");
      const institutionId = (await resolveOptionalInstitution(deps, req)) || null;
      const instClause = institutionId ? " AND institution_id = ? " : "";
      const instParams = institutionId ? [institutionId] : [];

      const [attRow, financeRow, admissionRow, examRow] = await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN status IN ('Present','PRESENT') THEN 1 ELSE 0 END) AS present
           FROM attendance_records
           WHERE attendance_type = 'Learner'
             AND DATE(COALESCE(attendance_date, recorded_at)) = CURDATE()${instClause}`,
          instParams
        ),
        institutionId
          ? safeRow(query, `SELECT COALESCE(SUM(amount_paid),0) AS collected FROM finance_fee_payments WHERE institution_id = ? AND YEAR(payment_date)=YEAR(CURDATE())`, [institutionId])
          : safeRow(query, `SELECT COALESCE(SUM(amount_paid),0) AS collected FROM finance_fee_payments WHERE YEAR(payment_date)=YEAR(CURDATE())`),
        (async () => {
          const rows = await safeQuery(
            query,
            `SELECT COUNT(*) AS pending FROM admission_requests
             WHERE LOWER(COALESCE(status,'')) LIKE '%pending%'${instClause}`,
            instParams
          );
          return rows[0] || { pending: 0 };
        })(),
        institutionId
          ? safeRow(query, `SELECT COUNT(*) AS open FROM exam_registration_windows WHERE institution_id = ? AND window_status = 'open'`, [institutionId])
          : safeRow(query, `SELECT COUNT(*) AS open FROM exam_registration_windows WHERE window_status = 'open'`)
      ]);

      const attTotal = toNum(attRow.total);
      const attPct = attTotal ? Math.round((toNum(attRow.present) / attTotal) * 1000) / 10 : 0;
      const red = [];
      const amber = [];
      const green = [];
      if (attPct > 0 && attPct < 75) red.push({ text: `Learner attendance at ${attPct}% (below 75%)`, time: 'Today' });
      if (toNum(admissionRow.pending) > 0) amber.push({ text: `${toNum(admissionRow.pending)} pending admission applications`, time: '' });
      if (toNum(examRow.open) > 0) amber.push({ text: `${toNum(examRow.open)} exam registration window(s) open`, time: '' });
      if (attPct >= 90) green.push({ text: `Attendance at ${attPct}% — on target`, time: '' });
      green.push({ text: 'Database connected', time: '' });
      if (scope === 'enterprise') {
        amber.push({ text: 'Review pending institution registrations', time: '' });
        green.push({ text: 'Platform APIs operational', time: '' });
      }

      const priorities = [
        { text: 'Review attendance anomalies', module: 'attendance-learners' },
        { text: 'Process pending admissions', module: 'admissions-hub' },
        { text: 'Complete marks entry', module: 'exam-marks-entry' },
        { text: 'Fee collection follow-up', module: 'finance-fee-payments' },
        { text: 'Staff leave approvals', module: 'hr-leave' }
      ];

      res.json({ rev: REV, scope, institution_id: institutionId, red, amber, green, priorities });
    })
  );

  app.get(
    "/api/dashboard/risk-scores",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = (await resolveOptionalInstitution(deps, req)) || Number(req.user?.institution_id || 0) || null;
      const params = institutionId ? [institutionId] : [];
      const instClause = institutionId ? " AND institution_id = ? " : "";

      const [attRow, financeRow, discRow] = await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(*) AS total, SUM(CASE WHEN status IN ('Absent','ABSENT') THEN 1 ELSE 0 END) AS absent
           FROM attendance_records WHERE attendance_type = 'Learner'
             AND DATE(COALESCE(attendance_date, recorded_at)) = CURDATE()${instClause}`,
          params
        ),
        institutionId
          ? safeRow(query, `SELECT COALESCE(SUM(balance),0) AS outstanding FROM finance_fee_balances WHERE institution_id = ?`, [institutionId])
          : safeRow(query, `SELECT COALESCE(SUM(balance),0) AS outstanding FROM finance_fee_balances`),
        safeRow(query, `SELECT COUNT(*) AS cases FROM misconduct_incidents WHERE 1=1${instClause}`, params)
      ]);

      const attRisk = attRow.total ? Math.min(100, Math.round((toNum(attRow.absent) / toNum(attRow.total)) * 200)) : 25;
      const financial = Math.min(100, Math.round(toNum(financeRow.outstanding) / 10000));
      const academic = 35;
      const operational = 30;
      const governance = 20;
      const security = 15;
      const discipline = Math.min(100, toNum(discRow.cases) * 5);

      res.json({
        rev: REV,
        institution_id: institutionId,
        academic: Math.max(academic, discipline),
        financial,
        attendance: attRisk,
        operational,
        governance,
        security,
        dimensions: {
          labels: ['Academic', 'Financial', 'Attendance', 'Operational', 'Governance', 'Security'],
          values: [Math.max(academic, discipline), financial, attRisk, operational, governance, security]
        }
      });
    })
  );

  app.get(
    "/api/enterprise/security-summary",
    ...guard,
    asyncHandler(async (_req, res) => {
      const [failedRow, lockedRow, resetRow] = await Promise.all([
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM activity_logs
           WHERE action = 'LOGIN_FAILED' AND created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)`
        ).catch(() => ({ total: 0 })),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM users
           WHERE is_active = 1 AND (
             (locked_until IS NOT NULL AND locked_until > NOW())
             OR COALESCE(failed_login_attempts, 0) >= 5
           )`
        ).catch(() => ({ total: 0 })),
        safeRow(
          query,
          `SELECT COUNT(*) AS total FROM activity_logs
           WHERE action LIKE '%PASSWORD%' AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`
        ).catch(() => ({ total: 0 }))
      ]);
      const trendRows = await safeQuery(
        query,
        `SELECT DATE(created_at) AS d, COUNT(*) AS c FROM activity_logs
         WHERE action = 'LOGIN_FAILED' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
         GROUP BY DATE(created_at) ORDER BY d ASC`
      ).catch(() => []);
      const labels = [];
      const values = [];
      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        labels.push(d.toLocaleDateString("en-KE", { weekday: "short" }));
        const hit = trendRows.find((r) => String(r.d).slice(0, 10) === key);
        values.push(toNum(hit?.c));
      }
      res.json({
        rev: REV,
        failed_logins_24h: toNum(failedRow.total),
        locked_accounts: toNum(lockedRow.total),
        password_resets_7d: toNum(resetRow.total),
        suspicious_sessions: 0,
        trend: { labels, values }
      });
    })
  );

  app.get(
    "/api/enterprise/national-analytics",
    ...guard,
    asyncHandler(async (_req, res) => {
      const countyRows = await safeQuery(
        query,
        `SELECT COALESCE(NULLIF(TRIM(i.county), ''), 'Unknown') AS county,
                COUNT(DISTINCT i.id) AS institutions,
                COUNT(l.id) AS learners
         FROM institutions i
         LEFT JOIN learners l ON l.institution_id = i.id
         WHERE i.is_active = 1
         GROUP BY COALESCE(NULLIF(TRIM(i.county), ''), 'Unknown')
         ORDER BY learners DESC
         LIMIT 12`
      ).catch(() => []);
      const enrollRow = await safeRow(
        query,
        `SELECT COUNT(*) AS current_year FROM learners l
         INNER JOIN institutions i ON i.id = l.institution_id
         WHERE i.is_active = 1 AND YEAR(COALESCE(l.date_of_admission, l.created_at)) = YEAR(CURDATE())`
      ).catch(() => ({ current_year: 0 }));
      const lastYearRow = await safeRow(
        query,
        `SELECT COUNT(*) AS last_year FROM learners l
         INNER JOIN institutions i ON i.id = l.institution_id
         WHERE i.is_active = 1 AND YEAR(COALESCE(l.date_of_admission, l.created_at)) = YEAR(CURDATE()) - 1`
      ).catch(() => ({ last_year: 0 }));
      const attRow = await safeRow(
        query,
        `SELECT ROUND(100 * SUM(CASE WHEN status IN ('Present','PRESENT') THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) AS rate
         FROM attendance_records
         WHERE attendance_type = 'Learner'
           AND DATE(COALESCE(attendance_date, recorded_at)) >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)`
      ).catch(() => ({ rate: 0 }));
      const current = toNum(enrollRow.current_year);
      const last = toNum(lastYearRow.last_year);
      res.json({
        rev: REV,
        counties: countyRows.map((r) => ({
          county: r.county,
          institutions: toNum(r.institutions),
          learners: toNum(r.learners)
        })),
        enrollment: { current, last_year: last, trend: current - last },
        attendance_rate_7d: toNum(attRow.rate)
      });
    })
  );

  app.get(
    "/api/enterprise/priorities",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json({
        rev: REV,
        items: [
          { text: 'Approve pending institutions', module: 'system-register' },
          { text: 'Review security alerts', module: 'access-issues' },
          { text: 'Monitor platform health', module: 'dashboard-enterprise' },
          { text: 'Billing renewals due', module: 'enterprise-billing' }
        ]
      });
    })
  );

  app.get(
    "/api/enterprise/pending-approvals",
    ...guard,
    asyncHandler(async (_req, res) => {
      const rows = await safeQuery(
        query,
        `SELECT id, institution_name, created_at FROM institutions
         WHERE is_active = 0 OR COALESCE(is_suspended,0) = 1 ORDER BY created_at DESC LIMIT 10`
      );
      res.json({ rev: REV, items: rows.map((r) => ({ id: r.id, name: r.institution_name, date: r.created_at })) });
    })
  );

  app.get(
    "/api/enterprise/pending-users",
    ...guard,
    asyncHandler(async (_req, res) => {
      const rows = await safeQuery(
        query,
        `SELECT u.id, u.username, u.full_name, u.role, i.institution_name, u.created_at
         FROM users u LEFT JOIN institutions i ON i.id = u.institution_id
         WHERE u.is_active = 0 ORDER BY u.created_at DESC LIMIT 10`
      );
      res.json({ rev: REV, items: rows });
    })
  );

  app.get(
    "/api/enterprise/billing-actions",
    ...guard,
    asyncHandler(async (_req, res) => res.json({ rev: REV, items: [] }))
  );

  app.get(
    "/api/enterprise/support-tickets",
    ...guard,
    asyncHandler(async (_req, res) => res.json({ rev: REV, items: [] }))
  );

  app.get(
    "/api/enterprise/recovery-requests",
    ...guard,
    asyncHandler(async (_req, res) => res.json({ rev: REV, items: [] }))
  );

  app.get(
    "/api/ai/predictions/:role",
    ...guard,
    asyncHandler(async (req, res) => {
      const role = clean(req.params.role || "institution");
      res.json({
        rev: REV,
        role,
        tiles: [
          { label: 'Dropout Risk', value: '— learners', icon: 'fa-user-xmark' },
          { label: 'Fee Defaulters', value: '— predicted', icon: 'fa-coins' },
          { label: 'Absenteeism', value: '— % next week', icon: 'fa-calendar-xmark' },
          { label: 'Performance Risk', value: '— learners', icon: 'fa-chart-line' }
        ],
        recommendations: [
          { text: 'Focus fee reminders on Grade 8 defaulters', priority: 'High' },
          { text: 'Schedule parent meeting for chronic absentees', priority: 'Medium' },
          { text: 'Review exam entry completion by department', priority: 'Medium' }
        ]
      });
    })
  );
}

module.exports = { mountDashboardApiRoutes, REV };
