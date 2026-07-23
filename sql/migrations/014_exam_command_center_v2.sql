-- IMIS Examination Command Center v2 — operational metrics tables (Rev 305)

CREATE TABLE IF NOT EXISTS exam_command_center_metrics (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  metric_key VARCHAR(80) NOT NULL,
  metric_label VARCHAR(120) NOT NULL,
  metric_value DECIMAL(12,2) DEFAULT 0,
  metric_unit VARCHAR(20) NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  source_module VARCHAR(80) NULL,
  computed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cc_metrics_inst (institution_id, metric_key, academic_year, term)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_pipeline_status (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  stage_key VARCHAR(60) NOT NULL,
  stage_label VARCHAR(120) NOT NULL,
  stage_order INT DEFAULT 0,
  item_count INT DEFAULT 0,
  status VARCHAR(40) DEFAULT 'pending',
  target_module VARCHAR(80) NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pipeline_stage (institution_id, stage_key, academic_year, term)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_submission_tracker (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  teacher_id BIGINT UNSIGNED NULL,
  teacher_name VARCHAR(255) NOT NULL,
  subject VARCHAR(120) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  assessment_type VARCHAR(80) NULL,
  due_date DATE NULL,
  submitted_at DATETIME NULL,
  status VARCHAR(40) DEFAULT 'pending',
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_sub_track_inst (institution_id, status, grade, term)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_approval_queue (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  entity_label VARCHAR(255) NULL,
  approval_role VARCHAR(60) NOT NULL,
  approval_stage VARCHAR(60) NOT NULL,
  status VARCHAR(40) DEFAULT 'pending',
  submitted_by VARCHAR(255) NULL,
  submitted_at DATETIME NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  grade VARCHAR(40) NULL,
  target_module VARCHAR(80) NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_appr_queue_inst (institution_id, approval_role, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_security_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  incident_type VARCHAR(60) NOT NULL,
  severity VARCHAR(20) DEFAULT 'medium',
  description TEXT NULL,
  candidate_name VARCHAR(255) NULL,
  room_code VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'open',
  logged_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  KEY idx_sec_logs_inst (institution_id, status, severity)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_readiness (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  readiness_key VARCHAR(80) NOT NULL,
  readiness_label VARCHAR(120) NOT NULL,
  score_pct DECIMAL(5,2) DEFAULT 0,
  weight_pct DECIMAL(5,2) DEFAULT 0,
  source_module VARCHAR(80) NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  computed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_readiness_v2_inst (institution_id, readiness_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_kpi_cache (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  kpi_key VARCHAR(80) NOT NULL,
  kpi_label VARCHAR(120) NOT NULL,
  kpi_value DECIMAL(12,2) DEFAULT 0,
  kpi_delta VARCHAR(40) NULL,
  accent_color VARCHAR(20) NULL,
  target_module VARCHAR(80) NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(40) NULL,
  cached_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_kpi_cache (institution_id, kpi_key, academic_year, term)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_dashboard_widgets (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  widget_key VARCHAR(80) NOT NULL,
  widget_label VARCHAR(120) NOT NULL,
  widget_value VARCHAR(255) NULL,
  widget_type VARCHAR(40) DEFAULT 'metric',
  section_key VARCHAR(60) NULL,
  sort_order INT DEFAULT 0,
  target_module VARCHAR(80) NULL,
  api_path VARCHAR(255) NULL,
  is_active TINYINT(1) DEFAULT 1,
  metadata_json JSON NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_dash_widgets_inst (institution_id, section_key, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_live_monitoring (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  session_name VARCHAR(255) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  room_code VARCHAR(40) NULL,
  candidates_expected INT DEFAULT 0,
  candidates_present INT DEFAULT 0,
  scripts_collected INT DEFAULT 0,
  status VARCHAR(40) DEFAULT 'scheduled',
  started_at DATETIME NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_live_mon_inst (institution_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
