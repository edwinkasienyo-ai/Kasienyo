"use strict";

async function archiveExamMarks(query, { institutionId, batchId, learnerId, learningArea, reason, archivedBy }) {
  const clauses = ["COALESCE(is_archived,0)=0"];
  const whereParams = [];
  if (institutionId) {
    clauses.push("institution_id = ?");
    whereParams.push(institutionId);
  }
  if (batchId) {
    clauses.push("batch_id = ?");
    whereParams.push(batchId);
  }
  if (learnerId) {
    clauses.push("learner_id = ?");
    whereParams.push(learnerId);
  }
  if (learningArea) {
    clauses.push("learning_area = ?");
    whereParams.push(learningArea);
  }
  return query(
    `UPDATE exam_marks_records
     SET is_archived = 1,
         archived_reason = ?,
         archived_by = ?,
         archived_at = NOW()
     WHERE ${clauses.join(" AND ")}`,
    [reason || "Archived instead of delete", Number(archivedBy || 0) || null, ...whereParams]
  ).catch(() => null);
}

function activeMarksFilter(alias = "emr") {
  return `COALESCE(${alias}.is_archived, 0) = 0`;
}

module.exports = {
  archiveExamMarks,
  activeMarksFilter
};
