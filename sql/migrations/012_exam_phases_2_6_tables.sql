-- IMIS Exam Interior Spec Rev 300 — Phases 2–6 tables

-- Phase 2: Planning + Marking
CREATE TABLE IF NOT EXISTS exam_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_name VARCHAR(120) NOT NULL,
  session_type VARCHAR(40) NULL,
  academic_year VARCHAR(20) NULL,
  term VARCHAR(20) NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  status VARCHAR(40) DEFAULT 'draft',
  policy_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_exam_sess_inst (institution_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_registrations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  admission_number VARCHAR(64) NULL,
  learner_name VARCHAR(255) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'registered',
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_reg_sess (institution_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_rooms (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  room_code VARCHAR(40) NOT NULL,
  room_name VARCHAR(120) NULL,
  capacity INT DEFAULT 0,
  building VARCHAR(80) NULL,
  status VARCHAR(40) DEFAULT 'active',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_rooms_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_seating (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  room_id BIGINT UNSIGNED NOT NULL,
  registration_id BIGINT UNSIGNED NULL,
  seat_number VARCHAR(20) NULL,
  row_label VARCHAR(10) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_seating_sess (institution_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_invigilators (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  room_id BIGINT UNSIGNED NULL,
  staff_id BIGINT UNSIGNED NULL,
  staff_name VARCHAR(255) NULL,
  role VARCHAR(40) DEFAULT 'invigilator',
  duty_date DATE NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_invig_sess (institution_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_incidents (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  registration_id BIGINT UNSIGNED NULL,
  incident_type VARCHAR(60) NOT NULL,
  severity VARCHAR(20) DEFAULT 'medium',
  description TEXT NULL,
  status VARCHAR(40) DEFAULT 'open',
  reported_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_incidents_inst (institution_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_attendance_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  registration_id BIGINT UNSIGNED NULL,
  attendance_status ENUM('present','absent','late','excused') DEFAULT 'present',
  marked_by BIGINT UNSIGNED NULL,
  marked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  notes TEXT NULL,
  KEY idx_exam_att_sess (institution_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assessment_calendar_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  event_title VARCHAR(255) NOT NULL,
  event_type VARCHAR(60) NULL,
  start_at DATETIME NOT NULL,
  end_at DATETIME NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  conflict_flag TINYINT(1) DEFAULT 0,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_assess_cal_inst (institution_id, start_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mark_moderation_log (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NULL,
  step_role ENUM('teacher','hod','deputy','principal') NOT NULL,
  step_order TINYINT NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  action VARCHAR(40) NOT NULL,
  remarks TEXT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_mark_mod_inst (institution_id, batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mark_verification (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NOT NULL,
  verified_by BIGINT UNSIGNED NULL,
  verifier_role VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'pending',
  signed_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_mark_verify_batch (institution_id, batch_id, verifier_role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS data_validation_runs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NULL,
  run_type VARCHAR(60) NOT NULL,
  status VARCHAR(40) DEFAULT 'pending',
  error_count INT DEFAULT 0,
  errors_json JSON NULL,
  run_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_data_val_inst (institution_id, batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Phase 3: Creation + Results
CREATE TABLE IF NOT EXISTS exam_blueprints (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  cognitive_mix_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_blue_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_papers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  blueprint_id BIGINT UNSIGNED NULL,
  serial_number VARCHAR(80) NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  watermark VARCHAR(40) DEFAULT 'DRAFT',
  security_level VARCHAR(40) DEFAULT 'DRAFT',
  current_version INT DEFAULT 1,
  content_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_paper_serial (institution_id, serial_number),
  KEY idx_exam_papers_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_paper_versions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  paper_id BIGINT UNSIGNED NOT NULL,
  version_number INT NOT NULL,
  content_json JSON NULL,
  diff_summary TEXT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_paper_ver (institution_id, paper_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS question_bank_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  question_text TEXT NOT NULL,
  question_type VARCHAR(40) NULL,
  difficulty VARCHAR(20) NULL,
  marks DECIMAL(6,2) DEFAULT 1,
  learning_area VARCHAR(120) NULL,
  strand VARCHAR(120) NULL,
  status VARCHAR(40) DEFAULT 'draft',
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qbank_inst (institution_id, learning_area)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assessment_instruments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  instrument_type VARCHAR(60) NOT NULL,
  title VARCHAR(255) NOT NULL,
  config_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_assess_inst_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS marking_schemes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  paper_id BIGINT UNSIGNED NULL,
  title VARCHAR(255) NOT NULL,
  scheme_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_mark_scheme_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bulk_generation_jobs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  job_type VARCHAR(60) NOT NULL,
  status VARCHAR(40) DEFAULT 'queued',
  progress_pct DECIMAL(5,2) DEFAULT 0,
  config_json JSON NULL,
  result_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bulk_gen_inst (institution_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_marks (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NULL,
  registration_id BIGINT UNSIGNED NULL,
  learner_id BIGINT UNSIGNED NULL,
  subject VARCHAR(120) NULL,
  marks DECIMAL(6,2) NULL,
  grade VARCHAR(10) NULL,
  cbc_band VARCHAR(10) NULL,
  status VARCHAR(40) DEFAULT 'draft',
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_marks_inst (institution_id, batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS results_batches (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_code VARCHAR(64) NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  grade VARCHAR(40) NULL,
  term VARCHAR(20) NULL,
  status VARCHAR(40) DEFAULT 'processing',
  released_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_results_batch (institution_id, batch_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_rankings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  rank_position INT NULL,
  total_marks DECIMAL(8,2) NULL,
  mean_pct DECIMAL(6,2) NULL,
  scope VARCHAR(40) DEFAULT 'class',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_rank_inst (institution_id, batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS report_card_comments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  batch_id VARCHAR(64) NULL,
  learner_id BIGINT UNSIGNED NULL,
  step_role ENUM('teacher','hod','principal') NOT NULL,
  comment_text TEXT NULL,
  status VARCHAR(40) DEFAULT 'pending',
  author_user_id BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_rc_comments_inst (institution_id, batch_id, learner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Phase 4: CBC + Analytics
CREATE TABLE IF NOT EXISTS competency_assessments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  competency_code VARCHAR(80) NULL,
  band VARCHAR(10) NULL,
  term VARCHAR(20) NULL,
  assessed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_comp_assess_inst (institution_id, learner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS competency_evidence (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  competency_code VARCHAR(80) NULL,
  evidence_type ENUM('image','pdf','video','text') DEFAULT 'text',
  file_path VARCHAR(512) NULL,
  description TEXT NULL,
  retain_until DATE NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_comp_evidence_inst (institution_id, learner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS learner_portfolios (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  artifact_title VARCHAR(255) NULL,
  competency_tags JSON NULL,
  file_path VARCHAR(512) NULL,
  term VARCHAR(20) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_portfolio_inst (institution_id, learner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS continuous_assessments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  ca_type VARCHAR(60) NOT NULL,
  weight_pct DECIMAL(5,2) NOT NULL,
  term VARCHAR(20) NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_cont_assess_inst (institution_id, term)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS analytics_snapshots (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  snapshot_key VARCHAR(120) NOT NULL,
  scope VARCHAR(60) NULL,
  payload_json JSON NOT NULL,
  expires_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_analytics_snap (institution_id, snapshot_key),
  KEY idx_analytics_snap_exp (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Phase 5: AI + Communication
CREATE TABLE IF NOT EXISTS ai_suggestions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  module_key VARCHAR(80) NOT NULL,
  input_hash VARCHAR(64) NULL,
  content_json JSON NOT NULL,
  confidence_pct DECIMAL(5,2) DEFAULT 0,
  status ENUM('PENDING','APPROVED','REJECTED','EDITED') DEFAULT 'PENDING',
  approved_by BIGINT UNSIGNED NULL,
  approved_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ai_sugg_inst (institution_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ai_intervention_plans (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NULL,
  suggestion_id BIGINT UNSIGNED NULL,
  plan_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ai_interv_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS comm_messages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  channel ENUM('sms','email','portal') NOT NULL,
  recipient_type VARCHAR(40) NULL,
  recipient_id BIGINT UNSIGNED NULL,
  subject VARCHAR(255) NULL,
  body TEXT NULL,
  delivery_status VARCHAR(40) DEFAULT 'queued',
  delivery_json JSON NULL,
  sent_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_comm_msg_inst (institution_id, channel, delivery_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS digital_scripts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  registration_id BIGINT UNSIGNED NULL,
  paper_id BIGINT UNSIGNED NULL,
  file_path VARCHAR(512) NULL,
  retain_until DATE NULL,
  status VARCHAR(40) DEFAULT 'stored',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_digital_scripts_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Phase 6: Archives
CREATE TABLE IF NOT EXISTS archive_access_log (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  repository_type VARCHAR(60) NOT NULL,
  record_id VARCHAR(64) NULL,
  action ENUM('view','print','download','restore') NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  actor_ip VARCHAR(64) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_archive_log_inst (institution_id, repository_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bulk_operation_log (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  operation_type VARCHAR(60) NOT NULL,
  status VARCHAR(40) DEFAULT 'queued',
  progress_pct DECIMAL(5,2) DEFAULT 0,
  config_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bulk_op_inst (institution_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
