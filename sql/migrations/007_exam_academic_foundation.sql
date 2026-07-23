-- rev248 — Examination & Academic Engine foundation tables (MySQL)
-- File-backed APIs also persist to data/exam-engine/{inst}/_foundation/

CREATE TABLE IF NOT EXISTS exam_event_bus_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  bus_name VARCHAR(64) NOT NULL DEFAULT 'examEventBus',
  event_type VARCHAR(128) NOT NULL,
  payload JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_exam_event_bus_inst (institution_id),
  INDEX idx_exam_event_bus_type (event_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_config_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  session_name VARCHAR(255) NOT NULL,
  session_type VARCHAR(64) NULL,
  term_weights JSON NULL,
  workflow_state VARCHAR(32) NOT NULL DEFAULT 'draft',
  version INT NOT NULL DEFAULT 1,
  published_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_config_inst_version (institution_id, version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_workflow_gates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  module_key VARCHAR(64) NOT NULL,
  state_from VARCHAR(64) NOT NULL,
  state_to VARCHAR(64) NOT NULL,
  required_role VARCHAR(64) NULL,
  timeout_hours INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_exam_wf_gates_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_approval_chains (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  assessment_type VARCHAR(64) NOT NULL,
  stage1_role VARCHAR(64) NULL,
  stage2_role VARCHAR(64) NULL,
  stage3_role VARCHAR(64) NULL,
  timeout_hours INT NULL DEFAULT 48,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_exam_approval_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS acad_calendar_terms (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  academic_year VARCHAR(32) NOT NULL,
  term_index TINYINT NOT NULL,
  term_name VARCHAR(32) NOT NULL,
  opens_on DATE NULL,
  closes_on DATE NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  holidays_note TEXT NULL,
  published_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_acad_cal_inst_year (institution_id, academic_year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
