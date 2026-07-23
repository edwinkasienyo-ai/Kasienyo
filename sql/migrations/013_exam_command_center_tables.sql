-- IMIS Examination Command Center — operational tables (Rev 303)

CREATE TABLE IF NOT EXISTS exam_command_calendar_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  event_type VARCHAR(60) NOT NULL,
  title VARCHAR(255) NOT NULL,
  event_date DATE NOT NULL,
  end_date DATE NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'draft',
  published TINYINT(1) DEFAULT 0,
  source_module VARCHAR(80) NULL,
  metadata_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_exam_cal_inst_date (institution_id, event_date, event_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS teacher_assessment_submissions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  teacher_id BIGINT UNSIGNED NULL,
  teacher_name VARCHAR(255) NOT NULL,
  subject VARCHAR(120) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  assessment_type VARCHAR(80) NULL,
  due_date DATE NULL,
  submitted_at DATETIME NULL,
  status VARCHAR(40) DEFAULT 'pending',
  remarks TEXT NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_teacher_sub_inst (institution_id, status, grade)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assessment_submissions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  assessment_id BIGINT UNSIGNED NULL,
  assessment_type VARCHAR(80) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  submitted_at DATETIME NULL,
  due_date DATE NULL,
  status VARCHAR(40) DEFAULT 'pending',
  approval_status VARCHAR(40) DEFAULT 'pending',
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_assess_sub_inst (institution_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS grade_assessment_status (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  grade_label VARCHAR(40) NOT NULL,
  assigned INT DEFAULT 0,
  submitted INT DEFAULT 0,
  pending INT DEFAULT 0,
  overdue INT DEFAULT 0,
  completion_pct DECIMAL(5,2) DEFAULT 0,
  snapshot_date DATE NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_grade_status (institution_id, grade_label, snapshot_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_readiness_scores (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  metric_key VARCHAR(80) NOT NULL,
  metric_label VARCHAR(120) NOT NULL,
  score_pct DECIMAL(5,2) DEFAULT 0,
  source_module VARCHAR(80) NULL,
  computed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_readiness_inst (institution_id, metric_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_alerts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  severity VARCHAR(20) DEFAULT 'warning',
  alert_type VARCHAR(80) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NULL,
  source_module VARCHAR(80) NULL,
  target_module VARCHAR(80) NULL,
  status VARCHAR(40) DEFAULT 'open',
  assigned_to BIGINT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_alerts_inst (institution_id, status, severity)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_workflow_status (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  stage VARCHAR(60) NOT NULL,
  status VARCHAR(40) DEFAULT 'pending',
  approved_by BIGINT UNSIGNED NULL,
  approved_role VARCHAR(60) NULL,
  approved_at DATETIME NULL,
  remarks TEXT NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_wf_status_inst (institution_id, entity_type, stage)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
