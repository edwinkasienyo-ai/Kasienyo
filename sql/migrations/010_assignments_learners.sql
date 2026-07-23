-- IMIS Assignments & Learner extensions (rev294)
-- Run against institution database after backup.

CREATE TABLE IF NOT EXISTS assignments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(255) NOT NULL,
  assignment_code VARCHAR(64) NULL,
  learning_area VARCHAR(120) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  teacher_name VARCHAR(160) NULL,
  assignment_type VARCHAR(40) NOT NULL DEFAULT 'homework',
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  week_number INT NULL,
  start_date DATE NULL,
  due_date DATE NULL,
  total_marks DECIMAL(8,2) DEFAULT 0,
  instructions TEXT NULL,
  content_json JSON NULL,
  resource_attachments_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  published_at DATETIME NULL,
  is_holiday_task TINYINT(1) DEFAULT 0,
  is_project TINYINT(1) DEFAULT 0,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_assignments_inst (institution_id),
  KEY idx_assignments_type (assignment_type),
  KEY idx_assignments_status (status),
  KEY idx_assignments_grade (grade, stream)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assignment_submissions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  assignment_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  learner_name VARCHAR(160) NULL,
  submission_type VARCHAR(40) DEFAULT 'upload',
  answer_text TEXT NULL,
  attachment_path VARCHAR(512) NULL,
  status VARCHAR(40) DEFAULT 'pending',
  score DECIMAL(8,2) NULL,
  feedback TEXT NULL,
  submitted_at DATETIME NULL,
  marked_at DATETIME NULL,
  marked_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_asgn_sub_inst (institution_id),
  KEY idx_asgn_sub_assignment (assignment_id),
  KEY idx_asgn_sub_learner (learner_id),
  KEY idx_asgn_sub_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assignment_notes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  topic VARCHAR(160) NULL,
  title VARCHAR(255) NOT NULL,
  note_body TEXT NULL,
  attachments_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_asgn_notes_inst (institution_id),
  KEY idx_asgn_notes_grade (grade, learning_area)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assignment_templates (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  template_name VARCHAR(160) NOT NULL,
  template_type VARCHAR(40) NOT NULL DEFAULT 'homework',
  body_html TEXT NULL,
  metadata_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_asgn_tpl_inst (institution_id),
  KEY idx_asgn_tpl_type (template_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assignment_audit (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  action VARCHAR(60) NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  detail_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_asgn_audit_inst (institution_id),
  KEY idx_asgn_audit_entity (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Learner biometric_status column (safe add)
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'learners' AND column_name = 'biometric_status'
);
SET @ddl := IF(@col_exists = 0, 'ALTER TABLE learners ADD COLUMN biometric_status VARCHAR(32) DEFAULT ''none''', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
