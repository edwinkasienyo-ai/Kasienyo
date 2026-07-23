-- IMIS Enterprise Face Biometric Identity & Attendance Platform (rev355)
-- Encrypted templates at rest; institution-scoped multi-tenant.

CREATE TABLE IF NOT EXISTS biometric_profiles (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  person_type VARCHAR(40) NOT NULL COMMENT 'teacher,support,bom,pa,sponsor,service_provider,admin,learner',
  person_id VARCHAR(64) NOT NULL,
  person_ref VARCHAR(64) NULL,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(128) NULL,
  department VARCHAR(128) NULL,
  staff_number VARCHAR(64) NULL,
  tsc_number VARCHAR(64) NULL,
  national_id VARCHAR(64) NULL,
  enrollment_status ENUM('none','pending','partial','enrolled','suspended','revoked') DEFAULT 'none',
  enrollment_date DATETIME NULL,
  quality_score DECIMAL(5,2) DEFAULT 0,
  confidence_score DECIMAL(5,2) DEFAULT 0,
  consent_given TINYINT(1) DEFAULT 0,
  consent_at DATETIME NULL,
  retention_policy VARCHAR(64) DEFAULT 'standard_7y',
  last_verification_at DATETIME NULL,
  last_attendance_verification_at DATETIME NULL,
  twin_risk_flag TINYINT(1) DEFAULT 0,
  twin_risk_notes TEXT NULL,
  device_trust_json JSON NULL,
  metadata_json JSON NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bio_profile_person (institution_id, person_type, person_id),
  KEY idx_bio_profile_inst (institution_id),
  KEY idx_bio_profile_status (institution_id, enrollment_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS biometric_templates (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  profile_id BIGINT UNSIGNED NOT NULL,
  institution_id BIGINT UNSIGNED NOT NULL,
  template_type VARCHAR(40) NOT NULL COMMENT 'face_frontal,face_left,face_right,face_smile,face_neutral,face_blink,face_liveness,composite',
  step_key VARCHAR(32) NULL,
  encrypted_vector MEDIUMBLOB NOT NULL,
  vector_dim INT DEFAULT 128,
  iv VARCHAR(32) NOT NULL,
  auth_tag VARCHAR(32) NOT NULL,
  landmarks_json JSON NULL,
  quality_score DECIMAL(5,2) DEFAULT 0,
  liveness_score DECIMAL(5,2) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bio_tpl_profile (profile_id),
  KEY idx_bio_tpl_inst (institution_id),
  CONSTRAINT fk_bio_tpl_profile FOREIGN KEY (profile_id) REFERENCES biometric_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS biometric_verifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  profile_id BIGINT UNSIGNED NULL,
  verification_type VARCHAR(40) NOT NULL COMMENT 'enrollment,attendance,exam_invigilator,exam_examiner,profile,re_enroll',
  verification_method VARCHAR(40) DEFAULT 'face',
  match_score DECIMAL(6,4) DEFAULT 0,
  confidence_score DECIMAL(5,2) DEFAULT 0,
  liveness_score DECIMAL(5,2) DEFAULT 0,
  quality_score DECIMAL(5,2) DEFAULT 0,
  mfa_required TINYINT(1) DEFAULT 0,
  mfa_method VARCHAR(40) NULL,
  mfa_passed TINYINT(1) DEFAULT 0,
  device_id VARCHAR(128) NULL,
  browser_fingerprint VARCHAR(255) NULL,
  ip_address VARCHAR(64) NULL,
  geofence_valid TINYINT(1) DEFAULT 1,
  location_json JSON NULL,
  risk_score DECIMAL(5,2) DEFAULT 0,
  fraud_flags_json JSON NULL,
  status VARCHAR(32) DEFAULT 'pending',
  verified_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bio_verif_inst (institution_id, created_at),
  KEY idx_bio_verif_profile (profile_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS biometric_verification_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  verification_id BIGINT UNSIGNED NOT NULL,
  institution_id BIGINT UNSIGNED NOT NULL,
  log_level VARCHAR(16) DEFAULT 'info',
  event_code VARCHAR(64) NOT NULL,
  message VARCHAR(512) NULL,
  payload_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bio_vlog_verif (verification_id),
  KEY idx_bio_vlog_inst (institution_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS biometric_attendance (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  staff_id VARCHAR(64) NULL,
  staff_number VARCHAR(64) NULL,
  tsc_number VARCHAR(64) NULL,
  national_id VARCHAR(64) NULL,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(128) NULL,
  department VARCHAR(128) NULL,
  verification_method VARCHAR(40) DEFAULT 'face',
  verification_score DECIMAL(6,4) DEFAULT 0,
  clock_in_time DATETIME NULL,
  clock_out_time DATETIME NULL,
  hours_worked DECIMAL(6,2) DEFAULT 0,
  attendance_status VARCHAR(32) DEFAULT 'Present',
  device_name VARCHAR(128) NULL,
  browser VARCHAR(255) NULL,
  ip_address VARCHAR(64) NULL,
  location VARCHAR(255) NULL,
  photo_snapshot VARCHAR(512) NULL,
  profile_id BIGINT UNSIGNED NULL,
  verification_id BIGINT UNSIGNED NULL,
  session_id BIGINT UNSIGNED NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_bio_att_inst_date (institution_id, clock_in_time),
  KEY idx_bio_att_staff (institution_id, staff_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attendance_records (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  profile_id BIGINT UNSIGNED NULL,
  person_type VARCHAR(40) NULL,
  person_id VARCHAR(64) NULL,
  attendance_date DATE NOT NULL,
  clock_in_time DATETIME NULL,
  clock_out_time DATETIME NULL,
  hours_worked DECIMAL(6,2) DEFAULT 0,
  status VARCHAR(32) DEFAULT 'Absent',
  verification_method VARCHAR(40) NULL,
  source VARCHAR(40) DEFAULT 'biometric',
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_att_rec_inst_date (institution_id, attendance_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attendance_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  session_date DATE NOT NULL,
  shift_code VARCHAR(32) NULL,
  opened_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME NULL,
  status VARCHAR(32) DEFAULT 'open',
  metadata_json JSON NULL,
  KEY idx_att_sess_inst (institution_id, session_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS biometric_audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  action_code VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NULL,
  entity_id BIGINT UNSIGNED NULL,
  profile_id BIGINT UNSIGNED NULL,
  actor_user_id VARCHAR(100) NULL,
  actor_name VARCHAR(255) NULL,
  summary VARCHAR(512) NULL,
  payload_json JSON NULL,
  ip_address VARCHAR(64) NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bio_audit_inst (institution_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attendance_exceptions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  attendance_record_id BIGINT UNSIGNED NULL,
  exception_type VARCHAR(64) NOT NULL,
  reason TEXT NULL,
  override_by VARCHAR(255) NULL,
  override_at DATETIME NULL,
  status VARCHAR(32) DEFAULT 'Pending',
  audit_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_att_exc_inst (institution_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attendance_devices (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  device_id VARCHAR(128) NOT NULL,
  device_name VARCHAR(255) NULL,
  browser VARCHAR(255) NULL,
  os_info VARCHAR(128) NULL,
  trusted TINYINT(1) DEFAULT 0,
  last_seen_at DATETIME NULL,
  fingerprint_hash VARCHAR(128) NULL,
  metadata_json JSON NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_att_dev (institution_id, device_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attendance_geofences (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  geofence_name VARCHAR(128) NOT NULL,
  center_lat DECIMAL(10,7) NOT NULL,
  center_lng DECIMAL(10,7) NOT NULL,
  radius_m INT DEFAULT 500,
  active TINYINT(1) DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_att_geo_inst (institution_id, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
