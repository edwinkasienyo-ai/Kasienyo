-- Learner list + exam workflow performance indexes (safe re-run).
SET @idx_learners_inst_grade_stream_name := (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'learners'
    AND index_name = 'idx_learners_inst_grade_stream_name'
);
SET @sql_learners_inst_grade_stream_name := IF(
  @idx_learners_inst_grade_stream_name = 0,
  'ALTER TABLE learners ADD INDEX idx_learners_inst_grade_stream_name (institution_id, grade, stream, full_name)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_learners_inst_grade_stream_name;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_learners_inst_form_stream := (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'learners'
    AND index_name = 'idx_learners_inst_form_stream'
);
SET @sql_learners_inst_form_stream := IF(
  @idx_learners_inst_form_stream = 0,
  'ALTER TABLE learners ADD INDEX idx_learners_inst_form_stream (institution_id, form_name, stream)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_learners_inst_form_stream;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_nom_roll_inst_batch_grade := (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'exam_candidate_registrations'
    AND index_name = 'idx_nom_roll_inst_batch_grade'
);
SET @sql_nom_roll_inst_batch_grade := IF(
  @idx_nom_roll_inst_batch_grade = 0,
  'ALTER TABLE exam_candidate_registrations ADD INDEX idx_nom_roll_inst_batch_grade (institution_id, batch_id, grade, stream)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_nom_roll_inst_batch_grade;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_marks_inst_batch_status := (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'exam_marks_records'
    AND index_name = 'idx_marks_inst_batch_status'
);
SET @sql_marks_inst_batch_status := IF(
  @idx_marks_inst_batch_status = 0,
  'ALTER TABLE exam_marks_records ADD INDEX idx_marks_inst_batch_status (institution_id, batch_id, status)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_marks_inst_batch_status;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
