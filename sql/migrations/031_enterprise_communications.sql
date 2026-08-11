-- Enterprise Communication (SSD → institutions)
CREATE TABLE IF NOT EXISTS enterprise_communications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sender_user_id INT UNSIGNED NOT NULL,
  sender_name VARCHAR(255) NULL,
  title VARCHAR(500) NOT NULL,
  message_body MEDIUMTEXT NOT NULL,
  institution_ids JSON NOT NULL,
  recipient_user_ids JSON NOT NULL,
  channels JSON NOT NULL,
  scheduled_delivery_at DATETIME NULL,
  sent_at DATETIME NULL,
  status ENUM('draft','scheduled','waiting','delivered','partial','failed') NOT NULL DEFAULT 'waiting',
  delivery_log JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ec_status (status),
  KEY idx_ec_scheduled (scheduled_delivery_at),
  KEY idx_ec_sent (sent_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS enterprise_communication_inbox (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  communication_id BIGINT UNSIGNED NOT NULL,
  institution_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  title VARCHAR(500) NOT NULL,
  message_body MEDIUMTEXT NOT NULL,
  channel VARCHAR(32) NOT NULL DEFAULT 'dashboard',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  delivered_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_eci_user (user_id, is_read),
  KEY idx_eci_inst (institution_id),
  KEY idx_eci_comm (communication_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
