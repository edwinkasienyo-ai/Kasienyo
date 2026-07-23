-- Tier 1 remediation: exam_merit_lists uniqueness + marks-save idempotency trail column
-- Run scripts/tier1-duplicate-orphan-check.js BEFORE applying in production.

-- 1.3 Dedupe exam_merit_lists on (institution_id, batch_id, grade) — keep newest row
DELETE t1 FROM exam_merit_lists t1
INNER JOIN exam_merit_lists t2
  ON t1.institution_id = t2.institution_id
 AND t1.batch_id = t2.batch_id
 AND (t1.grade <=> t2.grade)
 AND (
   t1.generated_at < t2.generated_at
   OR (t1.generated_at = t2.generated_at AND t1.id < t2.id)
 );

-- 1.3 UNIQUE guarantee (matches exam_moderation_batches / exam_marks_records pattern)
ALTER TABLE exam_merit_lists
  ADD UNIQUE KEY uq_exam_merit_inst_batch_grade (institution_id, batch_id, grade);

-- 1.6 Idempotency key on marks-entry trail (shared per save action for bulk)
ALTER TABLE exam_marks_entry_trail
  ADD COLUMN idempotency_key VARCHAR(64) NULL AFTER institution_id,
  ADD INDEX idx_marks_trail_idempotency (institution_id, idempotency_key, created_at);
