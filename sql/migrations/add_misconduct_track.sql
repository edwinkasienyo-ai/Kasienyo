-- Misconduct & Indiscipline Track — rev136
-- Idempotent migration for live VPS upgrades.

CREATE TABLE IF NOT EXISTS misconduct_offences (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NULL,
  offence_code VARCHAR(80) NOT NULL,
  offence_name VARCHAR(255) NOT NULL,
  severity VARCHAR(40) NOT NULL DEFAULT 'moderate',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_misconduct_offence_inst (institution_id, is_active),
  UNIQUE KEY uq_misconduct_offence_code (institution_id, offence_code)
);

CREATE TABLE IF NOT EXISTS misconduct_incidents (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  learner_id BIGINT NULL,
  learner_name VARCHAR(255) NULL,
  grade VARCHAR(60) NULL,
  stream VARCHAR(60) NULL,
  offence_id BIGINT NULL,
  offence_name VARCHAR(255) NOT NULL,
  incident_date DATE NOT NULL,
  incident_time TIME NULL,
  location VARCHAR(255) NULL,
  report_method VARCHAR(160) NULL,
  reported_to VARCHAR(255) NULL,
  investigated TINYINT(1) NOT NULL DEFAULT 0,
  investigation_outcome TEXT NULL,
  action_taken TEXT NULL,
  action_taken_by VARCHAR(255) NULL,
  severity VARCHAR(40) NOT NULL DEFAULT 'moderate',
  status VARCHAR(40) NOT NULL DEFAULT 'open',
  recorded_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_misconduct_incident_inst_grade (institution_id, grade, stream),
  INDEX idx_misconduct_incident_learner (institution_id, learner_id),
  INDEX idx_misconduct_incident_date (institution_id, incident_date),
  CONSTRAINT fk_misconduct_incident_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
);
