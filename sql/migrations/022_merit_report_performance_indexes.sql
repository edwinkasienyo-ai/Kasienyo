-- Permanent merit report performance indexes (safe re-run).
SET @idx_marks_inst_batch_learner := (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'exam_marks_records'
    AND index_name = 'idx_inst_batch_learner'
);
SET @sql_marks_inst_batch_learner := IF(
  @idx_marks_inst_batch_learner = 0,
  'ALTER TABLE exam_marks_records ADD INDEX idx_inst_batch_learner (institution_id, batch_id, learner_id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_marks_inst_batch_learner;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_marks_inst_batch_la := (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'exam_marks_records'
    AND index_name = 'idx_inst_batch_la'
);
SET @sql_marks_inst_batch_la := IF(
  @idx_marks_inst_batch_la = 0,
  'ALTER TABLE exam_marks_records ADD INDEX idx_inst_batch_la (institution_id, batch_id, learning_area)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_marks_inst_batch_la;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_mod_inst_batch := (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'exam_moderation_batches'
    AND index_name = 'idx_inst_batch'
);
SET @sql_mod_inst_batch := IF(
  @idx_mod_inst_batch = 0,
  'ALTER TABLE exam_moderation_batches ADD INDEX idx_inst_batch (institution_id, batch_id)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_mod_inst_batch;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
