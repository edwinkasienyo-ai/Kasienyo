-- Canonical permanent archive for processed/generated exams and marking schemes.
CREATE TABLE IF NOT EXISTS exam_database_archive (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  academic_exam_id BIGINT NULL,
  created_by_user_id BIGINT NULL,
  title VARCHAR(255) NOT NULL,
  subject VARCHAR(150) NULL,
  grade_level VARCHAR(60) NULL,
  stream VARCHAR(60) NULL,
  class_name VARCHAR(120) NULL,
  exam_body LONGTEXT NULL,
  exam_html LONGTEXT NULL,
  marking_scheme LONGTEXT NULL,
  section_allocation VARCHAR(512) NULL,
  metadata JSON NULL,
  source_event VARCHAR(40) NOT NULL DEFAULT 'process',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_exam_db_archive_inst_created (institution_id, created_at),
  INDEX idx_exam_db_archive_exam (institution_id, academic_exam_id),
  INDEX idx_exam_db_archive_filters (institution_id, grade_level, subject),
  CONSTRAINT fk_exam_db_archive_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
