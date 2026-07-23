-- Tier 1.11 — exam marks integrity hardening (history, delete guard, moderation checksum)
-- Apply with mysql client or scripts/apply-migration-029.js (DELIMITER not supported in mysql2).

CREATE TABLE IF NOT EXISTS exam_marks_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  batch_id INT UNSIGNED NOT NULL,
  learner_id INT UNSIGNED NOT NULL,
  learning_area VARCHAR(255) NOT NULL,
  marks DECIMAL(6,2) NULL,
  special_code VARCHAR(8) NULL,
  entered_by INT UNSIGNED NULL,
  status VARCHAR(32) NULL,
  metadata_json JSON NULL,
  source_record_id BIGINT UNSIGNED NULL,
  archived_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  archived_by INT UNSIGNED NULL,
  archive_reason VARCHAR(64) NOT NULL DEFAULT 'delete_trigger',
  INDEX idx_marks_history_inst_batch (institution_id, batch_id),
  INDEX idx_marks_history_learner (institution_id, learner_id, learning_area)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE exam_moderation_batches
  ADD COLUMN moderation_checksum VARCHAR(64) NULL AFTER marks_json;

ALTER TABLE exam_moderation_batches
  ADD INDEX idx_exam_mod_checksum (institution_id, batch_id, moderation_checksum);
