-- VPS single-node scale: composite indexes aligned to institution_id-first query patterns (safe re-run).

SET @idx_batch_inst_status_created := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'exam_batch_numbers' AND index_name = 'idx_batch_inst_status_created'
);
SET @sql_batch_inst_status_created := IF(
  @idx_batch_inst_status_created = 0,
  'ALTER TABLE exam_batch_numbers ADD INDEX idx_batch_inst_status_created (institution_id, status, created_at)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_batch_inst_status_created;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_learners_inst_status_grade := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'learners' AND index_name = 'idx_learners_inst_status_grade'
);
SET @sql_learners_inst_status_grade := IF(
  @idx_learners_inst_status_grade = 0,
  'ALTER TABLE learners ADD INDEX idx_learners_inst_status_grade (institution_id, status, grade, stream, full_name)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_learners_inst_status_grade;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_marks_inst_batch_la_learner := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'exam_marks_records' AND index_name = 'idx_marks_inst_batch_la_learner'
);
SET @sql_marks_inst_batch_la_learner := IF(
  @idx_marks_inst_batch_la_learner = 0,
  'ALTER TABLE exam_marks_records ADD INDEX idx_marks_inst_batch_la_learner (institution_id, batch_id, learning_area, learner_id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_marks_inst_batch_la_learner;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
