-- Entry authorization records (separate from marking authorization)
CREATE TABLE IF NOT EXISTS exam_entry_authorizations (
  id bigint unsigned NOT NULL AUTO_INCREMENT,
  institution_id bigint unsigned NOT NULL,
  batch_id bigint unsigned DEFAULT NULL,
  user_id bigint unsigned DEFAULT NULL,
  staff_name varchar(255) DEFAULT NULL,
  role_type varchar(60) NOT NULL DEFAULT 'teacher',
  grades_json json DEFAULT NULL,
  streams_json json DEFAULT NULL,
  learning_areas_json json DEFAULT NULL,
  entry_start datetime DEFAULT NULL,
  entry_end datetime DEFAULT NULL,
  created_by bigint unsigned DEFAULT NULL,
  created_at datetime DEFAULT CURRENT_TIMESTAMP,
  updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_exam_entry_auth (institution_id, batch_id, staff_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
