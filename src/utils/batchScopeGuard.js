"use strict";

/**
 * Batch isolation guard — when a batch_number is selected, marks must come only
 * from exam_marks_records (and related workflow tables) scoped by batch_id.
 * Never merge academic_marks rows keyed only by exam_type + term across batches.
 */

function isBatchScoped(batchNumber) {
  return Boolean(String(batchNumber || "").trim());
}

function rejectCrossBatchAcademicMarksFallback(batchNumber, sourceLabel = "academic_marks") {
  if (isBatchScoped(batchNumber)) {
    return {
      blocked: true,
      reason: `Batch "${String(batchNumber).trim()}" requires workflow marks (batch_id); ${sourceLabel} fallback is disabled to prevent cross-batch contamination.`
    };
  }
  return { blocked: false };
}

module.exports = {
  isBatchScoped,
  rejectCrossBatchAcademicMarksFallback
};
