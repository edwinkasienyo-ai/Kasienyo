-- IMIS Communication Center — Phase 1 (staff SMS via android-sms-gateway relay)
-- Prefix: comms_

CREATE TABLE IF NOT EXISTS comms_providers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  channel ENUM('sms','whatsapp','email','push') NOT NULL DEFAULT 'sms',
  provider_type VARCHAR(64) NOT NULL DEFAULT 'android_sms_gateway_relay',
  name VARCHAR(255) NOT NULL,
  config_json MEDIUMTEXT NULL,
  status ENUM('online','offline','unknown') NOT NULL DEFAULT 'unknown',
  last_seen_at DATETIME NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 1,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_comms_providers_inst (institution_id, channel, is_enabled),
  KEY idx_comms_providers_default (institution_id, is_default, channel)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS comms_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  channel ENUM('sms','whatsapp','email','push') NOT NULL DEFAULT 'sms',
  provider_id BIGINT UNSIGNED NULL,
  recipient_type ENUM('staff','parent','teacher','principal','bom','tsc','student') NOT NULL DEFAULT 'staff',
  recipient_id BIGINT UNSIGNED NULL,
  recipient_phone VARCHAR(32) NULL,
  recipient_email VARCHAR(255) NULL,
  template_id BIGINT UNSIGNED NULL,
  rendered_body TEXT NOT NULL,
  media_url VARCHAR(500) NULL,
  status ENUM('pending','queued','processing','sent','delivered','failed','retry','expired','cancelled') NOT NULL DEFAULT 'pending',
  priority ENUM('low','medium','high','emergency') NOT NULL DEFAULT 'medium',
  attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
  max_attempts INT UNSIGNED NOT NULL DEFAULT 3,
  last_error TEXT NULL,
  scheduled_for DATETIME NULL,
  sent_at DATETIME NULL,
  delivered_at DATETIME NULL,
  created_by_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_comms_msg_inst_status (institution_id, status, priority, created_at),
  KEY idx_comms_msg_phone_dup (institution_id, recipient_phone, created_at),
  KEY idx_comms_msg_provider (provider_id, status),
  CONSTRAINT fk_comms_msg_provider FOREIGN KEY (provider_id) REFERENCES comms_providers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS comms_delivery_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  message_id BIGINT UNSIGNED NOT NULL,
  event ENUM('submitted','accepted','sent','delivered','read','failed','rejected','retrying') NOT NULL,
  provider_response_raw MEDIUMTEXT NULL,
  occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_comms_delivery_msg (message_id, occurred_at),
  CONSTRAINT fk_comms_delivery_msg FOREIGN KEY (message_id) REFERENCES comms_messages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS comms_audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  action VARCHAR(64) NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  device_info VARCHAR(255) NULL,
  ip_address VARCHAR(64) NULL,
  channel VARCHAR(32) NULL,
  template_id BIGINT UNSIGNED NULL,
  recipient_id BIGINT UNSIGNED NULL,
  message_id BIGINT UNSIGNED NULL,
  status VARCHAR(64) NULL,
  detail_json JSON NULL,
  occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_comms_audit_inst (institution_id, occurred_at),
  KEY idx_comms_audit_action (action, occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
