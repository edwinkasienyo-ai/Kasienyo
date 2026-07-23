-- rev253 — one active exam_config_sessions row per institution (safe dedupe first)
-- Skips cleanly if table missing or constraint already exists (run via migration runner).

-- Add updated_at when absent (008 schema omits it; config store orders by id as fallback)
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'exam_config_sessions' AND column_name = 'updated_at'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE exam_config_sessions ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Keep newest row per institution_id
DELETE e1 FROM exam_config_sessions e1
INNER JOIN exam_config_sessions e2
  ON e1.institution_id = e2.institution_id AND e1.id < e2.id;

SET @idx_exists := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'exam_config_sessions' AND index_name = 'uq_exam_config_inst'
);
SET @sql2 := IF(@idx_exists = 0,
  'ALTER TABLE exam_config_sessions ADD UNIQUE KEY uq_exam_config_inst (institution_id)',
  'SELECT 1');
PREPARE stmt2 FROM @sql2;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;
