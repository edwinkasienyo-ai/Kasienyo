-- IMIS Exam Registration + Creation enterprise tables (Rev 306)

ALTER TABLE exam_sessions
  ADD COLUMN session_code VARCHAR(40) NULL AFTER session_name,
  ADD COLUMN examination_name VARCHAR(255) NULL AFTER session_code,
  ADD COLUMN examination_type VARCHAR(60) NULL AFTER examination_name,
  ADD COLUMN grades_json JSON NULL AFTER term,
  ADD COLUMN streams_json JSON NULL AFTER grades_json,
  ADD COLUMN learning_areas_json JSON NULL AFTER streams_json,
  ADD COLUMN window_start DATETIME NULL AFTER end_date,
  ADD COLUMN window_end DATETIME NULL AFTER window_start,
  ADD COLUMN total_marks DECIMAL(8,2) NULL AFTER window_end,
  ADD COLUMN examination_weight DECIMAL(5,2) NULL AFTER total_marks,
  ADD COLUMN cbc_flag TINYINT(1) DEFAULT 0 AFTER examination_weight,
  ADD COLUMN registration_status VARCHAR(40) DEFAULT 'Closed' AFTER status;

CREATE TABLE IF NOT EXISTS exam_session_grades (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  grade VARCHAR(40) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_sess_grade (institution_id, session_id, grade),
  KEY idx_exam_sess_grades (institution_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_session_streams (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  stream VARCHAR(40) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_sess_stream (institution_id, session_id, stream),
  KEY idx_exam_sess_streams (institution_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_session_learning_areas (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  learning_area VARCHAR(120) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_sess_la (institution_id, session_id, learning_area),
  KEY idx_exam_sess_las (institution_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_registration_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  registration_status ENUM('Closed','Open','Published') DEFAULT 'Closed',
  window_start DATETIME NULL,
  window_end DATETIME NULL,
  opened_by BIGINT UNSIGNED NULL,
  closed_by BIGINT UNSIGNED NULL,
  published_at DATETIME NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_reg_sess (institution_id, session_id),
  KEY idx_exam_reg_sess_status (institution_id, registration_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_candidate_registrations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  admission_number VARCHAR(64) NULL,
  learner_name VARCHAR(255) NULL,
  grade VARCHAR(40) NULL,
  stream VARCHAR(40) NULL,
  registration_mode VARCHAR(40) DEFAULT 'single',
  status VARCHAR(40) DEFAULT 'registered',
  registered_by BIGINT UNSIGNED NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_cand_reg (institution_id, session_id, learner_id),
  KEY idx_exam_cand_reg_sess (institution_id, session_id, grade, stream)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_candidate_subjects (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  candidate_registration_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  learning_area VARCHAR(120) NOT NULL,
  subject_code VARCHAR(40) NULL,
  status VARCHAR(40) DEFAULT 'assigned',
  validation_message TEXT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_cand_subj (institution_id, session_id, learner_id, learning_area),
  KEY idx_exam_cand_subj_reg (institution_id, candidate_registration_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_candidate_eligibility (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  candidate_registration_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  eligibility_status ENUM('Eligible','Provisionally Eligible','Not Eligible') DEFAULT 'Provisionally Eligible',
  reasons_json JSON NULL,
  verified_by BIGINT UNSIGNED NULL,
  verified_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_cand_elig (institution_id, session_id, learner_id),
  KEY idx_exam_cand_elig_status (institution_id, session_id, eligibility_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_candidate_numbers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  candidate_registration_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  candidate_number VARCHAR(64) NOT NULL,
  generated_by BIGINT UNSIGNED NULL,
  generated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_cand_num (institution_id, session_id, candidate_number),
  UNIQUE KEY uq_exam_cand_num_learner (institution_id, session_id, learner_id),
  KEY idx_exam_cand_nums (institution_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_candidate_qrcodes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  candidate_registration_id BIGINT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  candidate_number VARCHAR(64) NULL,
  qr_payload TEXT NOT NULL,
  card_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_cand_qr (institution_id, session_id, learner_id),
  KEY idx_exam_cand_qr_sess (institution_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assessment_factory (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  factory_code VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  artifact_count INT DEFAULT 0,
  status VARCHAR(40) DEFAULT 'draft',
  config_json JSON NULL,
  kpi_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_assess_factory (institution_id, factory_code),
  KEY idx_assess_factory_sess (institution_id, session_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assessment_blueprints (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  blueprint_id BIGINT UNSIGNED NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  cognitive_mix_json JSON NULL,
  validation_status VARCHAR(40) DEFAULT 'pending',
  validation_errors_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_assess_bp_sess (institution_id, session_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE question_bank_items
  ADD COLUMN session_id BIGINT UNSIGNED NULL AFTER institution_id,
  ADD COLUMN grade VARCHAR(40) NULL AFTER learning_area,
  ADD COLUMN cognitive_level VARCHAR(40) NULL AFTER difficulty,
  ADD COLUMN approval_status VARCHAR(40) DEFAULT 'draft' AFTER status;

CREATE TABLE IF NOT EXISTS assessment_bank (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  instrument_type VARCHAR(60) NOT NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  config_json JSON NULL,
  status VARCHAR(40) DEFAULT 'draft',
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_assess_bank_sess (institution_id, session_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS generated_examinations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NOT NULL,
  blueprint_id BIGINT UNSIGNED NULL,
  marking_scheme_id BIGINT UNSIGNED NULL,
  paper_id BIGINT UNSIGNED NULL,
  serial_number VARCHAR(80) NULL,
  title VARCHAR(255) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  generation_status VARCHAR(40) DEFAULT 'draft',
  approval_chain_json JSON NULL,
  content_json JSON NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_gen_exam_sess (institution_id, session_id, generation_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE marking_schemes
  ADD COLUMN session_id BIGINT UNSIGNED NULL AFTER institution_id,
  ADD COLUMN blueprint_id BIGINT UNSIGNED NULL AFTER session_id,
  ADD COLUMN approval_status VARCHAR(40) DEFAULT 'draft' AFTER status;

CREATE TABLE IF NOT EXISTS exam_serial_numbers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  generated_examination_id BIGINT UNSIGNED NULL,
  paper_id BIGINT UNSIGNED NULL,
  serial_number VARCHAR(80) NOT NULL,
  grade VARCHAR(40) NULL,
  learning_area VARCHAR(120) NULL,
  issued_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_serial (institution_id, serial_number),
  KEY idx_exam_serial_sess (institution_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_qr_codes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_id BIGINT UNSIGNED NULL,
  generated_examination_id BIGINT UNSIGNED NULL,
  paper_id BIGINT UNSIGNED NULL,
  serial_number VARCHAR(80) NULL,
  qr_payload TEXT NOT NULL,
  watermark VARCHAR(40) DEFAULT 'DRAFT',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_exam_qr_sess (institution_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
