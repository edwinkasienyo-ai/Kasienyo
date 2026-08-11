-- Phase 1: Assessment Intelligence Centre — formative per-learner records (additive)
CREATE TABLE IF NOT EXISTS formative_assessments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id INT UNSIGNED NOT NULL,
  learner_id BIGINT UNSIGNED NOT NULL,
  learning_area_id INT UNSIGNED NOT NULL DEFAULT 0,
  learning_area VARCHAR(120) NULL,
  assessment_type ENUM(
    'daily','baseline','headstart','class_exercise','assignment',
    'homework','project','practical','oral','observation',
    'portfolio','performance_task','cat','weekly'
  ) NOT NULL,
  term VARCHAR(20) NOT NULL,
  academic_year VARCHAR(20) NOT NULL,
  score DECIMAL(5,2) NULL,
  max_score DECIMAL(5,2) NOT NULL DEFAULT 100,
  competency_level ENUM('BE','AE','ME','EE') NULL,
  teacher_remark TEXT NULL,
  recorded_by BIGINT UNSIGNED NOT NULL DEFAULT 0,
  recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_fa_learner_term (institution_id, learner_id, term, academic_year),
  KEY idx_fa_learning_area (institution_id, learning_area_id, term),
  KEY idx_fa_inst_type (institution_id, assessment_type, term)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
