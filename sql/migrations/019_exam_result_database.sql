-- Permanent institution result database (synced from merit list generation)
CREATE TABLE IF NOT EXISTS exam_result_database (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NOT NULL,
  merit_list_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
  batch_number VARCHAR(80) DEFAULT NULL,
  academic_year VARCHAR(20) DEFAULT NULL,
  term VARCHAR(40) DEFAULT NULL,
  exam_session VARCHAR(80) DEFAULT NULL,
  grade VARCHAR(60) DEFAULT NULL,
  learner_count INT NOT NULL DEFAULT 0,
  class_mean DECIMAL(6,2) DEFAULT NULL,
  list_json JSON NOT NULL,
  synced_by BIGINT UNSIGNED DEFAULT NULL,
  synced_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exam_result_db_inst_batch (institution_id, batch_id),
  KEY idx_exam_result_db_inst_filters (institution_id, academic_year, term, grade),
  KEY idx_exam_result_db_merit (merit_list_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
