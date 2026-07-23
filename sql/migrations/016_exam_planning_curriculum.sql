-- Exam Planning — Curriculum engine columns (Rev 307)

ALTER TABLE cbc_curriculum_entries
  ADD COLUMN level_key VARCHAR(40) NULL AFTER institution_id,
  ADD COLUMN level_label VARCHAR(80) NULL AFTER level_key,
  ADD COLUMN learning_resources TEXT NULL AFTER learning_experiences,
  ADD COLUMN exam_registered TINYINT(1) DEFAULT 1 AFTER learning_resources;

CREATE INDEX idx_cbc_curriculum_level ON cbc_curriculum_entries (institution_id, level_key, grade, learning_area);
