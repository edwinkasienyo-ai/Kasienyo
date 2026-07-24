"use strict";

const { v4: uuidv4 } = require("uuid");
const { extractFromFile } = require("./extractionRouter");
const { matchLearners } = require("./learnerMatcher");
const { validateMarksAgainstSubjectConfig, resolveSubjectStructure } = require("./markValidation");
const { getOcrProviderInfo } = require("./cloudOcrProvider");
const wfSvc = require("../examWorkflowPipelineService");

function parseSelectedComponents(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [String(raw)];
  } catch (_) {
    return String(raw).split(",").map((s) => s.trim()).filter(Boolean);
  }
}

async function buildOcrUploadPreview(query, institutionId, file, body = {}) {
  const grade = body.grade || body.gradeId || "";
  const stream = body.stream || body.streamId || "All";
  const learningArea = body.learningArea || body.learningAreaId || "";
  const batchId = Number(body.batchId || body.batch_id || 0);
  const selectedComponents = parseSelectedComponents(body.selectedComponents);

  if (!grade || !learningArea || !batchId) {
    return { error: "grade, learningArea, and batchId are required.", status: 400 };
  }

  const options = { selectedComponents };
  const rawRows = await extractFromFile(file, options);
  if (!rawRows.length) {
    return { error: "No learner rows could be extracted from the file.", status: 422 };
  }

  const roster = await wfSvc.fetchLearnersForGrade(query, institutionId, grade, stream);
  const matchedRows = matchLearners(rawRows, roster);
  const validatedRows = validateMarksAgainstSubjectConfig(matchedRows, {
    learningArea,
    grade,
    selectedComponents
  });
  const structure = resolveSubjectStructure(learningArea, grade);

  return {
    previewId: uuidv4(),
    previewOnly: true,
    batchId,
    grade,
    stream,
    learningArea,
    selectedComponents,
    structure,
    ocr: getOcrProviderInfo(),
    extractedCount: rawRows.length,
    rosterCount: roster.length,
    preview: validatedRows
  };
}

function confirmedRowsToBulkItems(confirmedRows, ctx = {}) {
  const batchId = Number(ctx.batchId || ctx.batch_id || 0);
  const grade = ctx.grade || "";
  const stream = ctx.stream || "All";
  const parentLa = ctx.learningArea || ctx.parent_learning_area || "";
  const items = [];

  (confirmedRows || []).forEach((row) => {
    const learnerId = Number(row.matchedLearnerId || row.learner_id || 0);
    if (!learnerId) return;
    const learnerName = row.matchedLearnerName || row.learner_name || "";
    const rowGrade = row.grade || grade;
    const rowStream = row.stream || stream;
    const marks = Array.isArray(row.validatedMarks) ? row.validatedMarks : [];

    marks.forEach((m) => {
      if (!m.valid && !m.specialCode) return;
      items.push({
        batch_id: batchId,
        learner_id: learnerId,
        learner_name: learnerName,
        grade: rowGrade,
        stream: rowStream,
        learning_area: m.entryLa,
        parent_learning_area: row.parentLearningArea || parentLa,
        marks: m.specialCode ? null : m.normalizedValue,
        special_code: m.specialCode || null,
        metadata: { source: "ocr_upload", user_edited: true }
      });
    });

    if (!marks.length && row.extractedValues) {
      Object.entries(row.extractedValues).forEach(([key, val]) => {
        items.push({
          batch_id: batchId,
          learner_id: learnerId,
          learner_name: learnerName,
          grade: rowGrade,
          stream: rowStream,
          learning_area: parentLa,
          parent_learning_area: parentLa,
          marks: typeof val === "number" ? val : null,
          special_code: val === "X" || val === "Y" ? val : null,
          metadata: { source: "ocr_upload", user_edited: true, component: key }
        });
      });
    }
  });

  return items;
}

async function confirmOcrMarksUpload(query, institutionId, body, userId, userRole, trailMeta) {
  const batchId = Number(body.batchId || body.batch_id || 0);
  const confirmedRows = body.confirmedRows || body.preview || body.rows || [];
  if (!batchId) return { error: "batchId is required.", status: 400 };
  if (!Array.isArray(confirmedRows) || !confirmedRows.length) {
    return { error: "confirmedRows array is required.", status: 400 };
  }

  const flagged = confirmedRows.filter((r) => r.needsReview && !r.forceApprove);
  if (flagged.length) {
    return {
      error: `${flagged.length} row(s) still need review. Edit or assign learners before confirming.`,
      status: 422,
      flaggedCount: flagged.length
    };
  }

  const items = confirmedRowsToBulkItems(confirmedRows, body);
  if (!items.length) return { error: "No valid mark items to save.", status: 400 };

  const result = await wfSvc.saveMarksBulk(
    query,
    institutionId,
    {
      batch_id: batchId,
      items,
      idempotency_key: body.idempotency_key || body.idempotencyKey || `ocr-${uuidv4()}`,
      skip_moderation_sync: body.skip_moderation_sync !== false
    },
    userId,
    userRole,
    { ...(trailMeta || {}), source: "ocr_upload" }
  );

  return result;
}

module.exports = {
  buildOcrUploadPreview,
  confirmOcrMarksUpload,
  confirmedRowsToBulkItems
};
