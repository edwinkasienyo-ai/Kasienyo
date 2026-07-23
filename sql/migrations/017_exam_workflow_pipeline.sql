-- IMIS Examination & Assessment workflow pipeline (Rev 323/324)
-- Assessment mapping → batch numbers → timetabling → registration → marks → results

CREATE TABLE IF NOT EXISTS exam_assessment_mappings (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  academic_year varchar(20) NOT NULL,
  term varchar(40) NOT NULL,
  exam_session varchar(80) NOT NULL,
  grade varchar(40) NOT NULL,
  institution_level varchar(40) DEFAULT NULL,
  status enum('draft','verified','confirmed','archived') DEFAULT 'draft',
  mapping_json json NOT NULL,
  exam_code_prefix varchar(80) DEFAULT NULL,
  created_by bigint unsigned DEFAULT NULL,
  updated_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_map_inst (institution_id, grade, status),
  KEY idx_exam_map_year (institution_id, academic_year, term)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS exam_batch_numbers (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  mapping_id bigint unsigned DEFAULT NULL,
  batch_number varchar(64) NOT NULL,
  grade varchar(40) NOT NULL,
  academic_year varchar(20) DEFAULT NULL,
  term varchar(40) DEFAULT NULL,
  exam_session varchar(80) DEFAULT NULL,
  batch_json json NOT NULL,
  status enum('active','archived') DEFAULT 'active',
  created_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exam_batch_num (institution_id, batch_number),
  KEY idx_exam_batch_grade (institution_id, grade, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS exam_timetable_schedules (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  schedule_json json NOT NULL,
  status enum('draft','published','archived') DEFAULT 'draft',
  created_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_tt_batch (institution_id, batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS exam_room_seating_plans (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  timetable_id bigint unsigned DEFAULT NULL,
  plan_json json NOT NULL,
  status enum('draft','confirmed','archived') DEFAULT 'draft',
  created_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_room_batch (institution_id, batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS exam_marking_authorizations (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned DEFAULT NULL,
  user_id bigint unsigned DEFAULT NULL,
  staff_name varchar(255) DEFAULT NULL,
  role_type varchar(60) NOT NULL DEFAULT 'teacher',
  grades_json json DEFAULT NULL,
  streams_json json DEFAULT NULL,
  learning_areas_json json DEFAULT NULL,
  can_enter_marks tinyint(1) DEFAULT 0,
  can_mark_papers tinyint(1) DEFAULT 0,
  papers_json json DEFAULT NULL,
  created_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_mark_auth (institution_id, batch_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS exam_registration_windows (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  academic_year varchar(20) DEFAULT NULL,
  grade varchar(40) DEFAULT NULL,
  window_status enum('Closed','Open','Published') DEFAULT 'Closed',
  window_start datetime DEFAULT NULL,
  window_end datetime DEFAULT NULL,
  opened_by bigint unsigned DEFAULT NULL,
  closed_by bigint unsigned DEFAULT NULL,
  metadata_json json DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exam_reg_window (institution_id, batch_id),
  KEY idx_exam_reg_window_status (institution_id, window_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS exam_marks_records (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  learner_id bigint unsigned NOT NULL,
  candidate_registration_id bigint unsigned DEFAULT NULL,
  learning_area varchar(120) NOT NULL,
  marks decimal(8,2) DEFAULT NULL,
  special_code varchar(8) DEFAULT NULL,
  entered_by bigint unsigned DEFAULT NULL,
  status enum('entered','moderated','verified') DEFAULT 'entered',
  metadata_json json DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exam_marks (institution_id, batch_id, learner_id, learning_area),
  KEY idx_exam_marks_batch (institution_id, batch_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS exam_moderation_batches (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  grade varchar(40) DEFAULT NULL,
  marks_json json NOT NULL,
  total_marks decimal(10,2) DEFAULT NULL,
  position_rank int DEFAULT NULL,
  status enum('pending','processed','verified') DEFAULT 'pending',
  processed_by bigint unsigned DEFAULT NULL,
  processed_at datetime DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_exam_mod_batch (institution_id, batch_id, grade),
  KEY idx_exam_mod_status (institution_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS exam_verification_records (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  grade varchar(40) DEFAULT NULL,
  verified_by bigint unsigned DEFAULT NULL,
  verified_at datetime DEFAULT NULL,
  status enum('pending','verified') DEFAULT 'pending',
  metadata_json json DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_verify (institution_id, batch_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS exam_merit_lists (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned NOT NULL,
  grade varchar(40) DEFAULT NULL,
  list_json json NOT NULL,
  generated_by bigint unsigned DEFAULT NULL,
  generated_at datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_merit (institution_id, batch_id, grade)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS exam_malpractice_records (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned DEFAULT NULL,
  learner_id bigint unsigned DEFAULT NULL,
  learner_name varchar(255) DEFAULT NULL,
  grade varchar(40) DEFAULT NULL,
  learning_area varchar(120) DEFAULT NULL,
  incident_type varchar(80) DEFAULT NULL,
  description text,
  outcome varchar(120) DEFAULT NULL,
  status varchar(40) DEFAULT 'open',
  reported_by bigint unsigned DEFAULT NULL,
  metadata_json json DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_malpractice (institution_id, batch_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE exam_candidate_registrations ADD COLUMN batch_id bigint unsigned DEFAULT NULL AFTER session_id;
