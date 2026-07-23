-- Lesson Reminder submodule: institution settings and dispatch logs
CREATE TABLE IF NOT EXISTS institution_lesson_reminder_settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  institution_id BIGINT UNSIGNED NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  send_time TIME NOT NULL DEFAULT '17:00:00',
  channels_json JSON NOT NULL,
  last_run_date DATE DEFAULT NULL,
  updated_by BIGINT UNSIGNED DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_lesson_reminder_institution (institution_id),
  KEY idx_lesson_reminder_enabled (enabled, send_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS institution_lesson_reminder_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  institution_id BIGINT UNSIGNED NOT NULL,
  lesson_date DATE NOT NULL,
  teacher_profile_id BIGINT UNSIGNED DEFAULT NULL,
  teacher_user_id BIGINT UNSIGNED DEFAULT NULL,
  teacher_name VARCHAR(255) NOT NULL,
  teacher_role VARCHAR(120) DEFAULT NULL,
  channels_json JSON DEFAULT NULL,
  message_body MEDIUMTEXT NOT NULL,
  sms_preview VARCHAR(500) DEFAULT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'Queued',
  error_message TEXT DEFAULT NULL,
  triggered_by VARCHAR(40) NOT NULL DEFAULT 'scheduler',
  sent_at DATETIME DEFAULT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_lesson_reminder_logs_inst (institution_id, lesson_date),
  KEY idx_lesson_reminder_logs_teacher (institution_id, teacher_name(80), lesson_date),
  KEY idx_lesson_reminder_logs_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
