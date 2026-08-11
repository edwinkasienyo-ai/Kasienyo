-- Entry trail list performance (Phase 1 exam perf audit)
SET @idx_trail_inst_batch_created := (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'exam_marks_entry_trail'
    AND index_name = 'idx_trail_inst_batch_created'
);
SET @sql_trail_inst_batch_created := IF(
  @idx_trail_inst_batch_created = 0,
  'ALTER TABLE exam_marks_entry_trail ADD INDEX idx_trail_inst_batch_created (institution_id, batch_id, created_at)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_trail_inst_batch_created;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
