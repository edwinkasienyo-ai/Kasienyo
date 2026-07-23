-- IMIS Exam & Academic Engine v2 — per-module table prefixes (rev251)
-- Foundation layer; APIs may still use file store until migration complete.

CREATE TABLE IF NOT EXISTS exam_module_registry (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  module_key VARCHAR(80) NOT NULL,
  engine ENUM('exam','academic') NOT NULL DEFAULT 'exam',
  workflow_state VARCHAR(40) DEFAULT 'Draft',
  config_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_mod_inst (institution_id, module_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_module_items (
  id VARCHAR(64) PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  module_key VARCHAR(80) NOT NULL,
  title VARCHAR(255) NOT NULL,
  status VARCHAR(40) DEFAULT 'Draft',
  grade VARCHAR(40) NULL,
  metadata_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_exam_items_inst_mod (institution_id, module_key),
  KEY idx_exam_items_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_module_audit (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  module_key VARCHAR(80) NOT NULL,
  entity_id VARCHAR(64) NULL,
  action VARCHAR(40) NOT NULL,
  mutation VARCHAR(60) NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  old_value_json JSON NULL,
  new_value_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_audit_inst_mod (institution_id, module_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS acad_module_registry LIKE exam_module_registry;
CREATE TABLE IF NOT EXISTS acad_module_items LIKE exam_module_items;
CREATE TABLE IF NOT EXISTS acad_module_audit LIKE exam_module_audit;

CREATE TABLE IF NOT EXISTS exam_dashboard_kpi (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(20) NULL,
  kpi_key VARCHAR(60) NOT NULL,
  kpi_value DECIMAL(14,2) DEFAULT 0,
  snapshot_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_dash_kpi (institution_id, academic_year, term)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_config_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_name VARCHAR(120) NOT NULL,
  session_type VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'draft',
  policy_json JSON NULL,
  published_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_config_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS acad_curric_master (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  grade VARCHAR(40) NOT NULL,
  learning_area VARCHAR(120) NOT NULL,
  strand VARCHAR(120) NULL,
  sub_strand VARCHAR(120) NULL,
  status VARCHAR(40) DEFAULT 'Draft',
  coverage_pct DECIMAL(5,2) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_acad_curric (institution_id, grade)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
