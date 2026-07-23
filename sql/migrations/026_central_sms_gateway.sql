-- THE-IMIS Central SMS Gateway (CSG) — Phase A–D foundation
-- Prefix: csg_ — does not alter comms_* tables

CREATE TABLE IF NOT EXISTS csg_providers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider_key VARCHAR(64) NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  provider_type ENUM('android_gateway','api_gateway') NOT NULL DEFAULT 'android_gateway',
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  priority INT NOT NULL DEFAULT 100,
  daily_limit INT UNSIGNED NOT NULL DEFAULT 0,
  institution_scope JSON NULL COMMENT 'null = platform-wide; else array of institution ids',
  config_json MEDIUMTEXT NULL,
  capabilities_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_csg_provider_key (provider_key),
  KEY idx_csg_providers_enabled (enabled, priority)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS csg_gateway_devices (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  device_key VARCHAR(128) NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  phone_number VARCHAR(32) NULL,
  provider_id BIGINT UNSIGNED NULL,
  institution_scope JSON NULL,
  sim_slot INT NULL DEFAULT 0,
  daily_limit INT UNSIGNED NOT NULL DEFAULT 500,
  priority INT NOT NULL DEFAULT 100,
  status ENUM('online','offline','unknown','disabled') NOT NULL DEFAULT 'unknown',
  battery_pct TINYINT UNSIGNED NULL,
  signal_strength TINYINT UNSIGNED NULL,
  android_version VARCHAR(32) NULL,
  app_version VARCHAR(32) NULL,
  model VARCHAR(128) NULL,
  last_heartbeat_at DATETIME NULL,
  registered_at DATETIME NULL,
  config_json MEDIUMTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_csg_device_key (device_key),
  KEY idx_csg_devices_status (status, priority),
  CONSTRAINT fk_csg_device_provider FOREIGN KEY (provider_id) REFERENCES csg_providers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS csg_gateway_capacity (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  device_id BIGINT UNSIGNED NOT NULL,
  capacity_date DATE NOT NULL,
  sent_count INT UNSIGNED NOT NULL DEFAULT 0,
  failed_count INT UNSIGNED NOT NULL DEFAULT 0,
  daily_limit INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_csg_capacity_device_date (device_id, capacity_date),
  CONSTRAINT fk_csg_capacity_device FOREIGN KEY (device_id) REFERENCES csg_gateway_devices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS csg_institution_quota (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  daily_sms_limit INT UNSIGNED NOT NULL DEFAULT 200,
  monthly_sms_limit INT UNSIGNED NOT NULL DEFAULT 5000,
  sent_today INT UNSIGNED NOT NULL DEFAULT 0,
  sent_month INT UNSIGNED NOT NULL DEFAULT 0,
  quota_date DATE NULL,
  quota_month CHAR(7) NULL,
  provider_override_key VARCHAR(64) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_csg_quota_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS csg_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  provider_key VARCHAR(64) NULL,
  device_id BIGINT UNSIGNED NULL,
  message_type ENUM('otp','transactional','bulk','scheduled','broadcast','template','manual','welcome') NOT NULL DEFAULT 'manual',
  priority ENUM('critical','high','normal','low') NOT NULL DEFAULT 'normal',
  recipient_phone VARCHAR(32) NOT NULL,
  rendered_body TEXT NOT NULL,
  idempotency_key VARCHAR(128) NULL,
  status ENUM('pending','queued','processing','sending','delivered','failed','retrying','cancelled','expired') NOT NULL DEFAULT 'pending',
  attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
  max_attempts INT UNSIGNED NOT NULL DEFAULT 3,
  last_error TEXT NULL,
  provider_response_raw MEDIUMTEXT NULL,
  comms_message_id BIGINT UNSIGNED NULL,
  sent_at DATETIME NULL,
  delivered_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_csg_msg_inst_status (institution_id, status, priority, created_at),
  KEY idx_csg_msg_idempotency (idempotency_key),
  KEY idx_csg_msg_type (message_type, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS csg_templates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  template_key VARCHAR(64) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT 'general',
  name VARCHAR(255) NOT NULL,
  body_template TEXT NOT NULL,
  variables_json JSON NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_csg_template_inst_key (institution_id, template_key, version),
  KEY idx_csg_templates_active (institution_id, is_active, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS csg_automation_rules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NOT NULL,
  rule_key VARCHAR(64) NOT NULL,
  event_name VARCHAR(128) NOT NULL,
  template_id BIGINT UNSIGNED NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  config_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_csg_rule_inst_key (institution_id, rule_key),
  KEY idx_csg_rules_event (institution_id, event_name, enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS csg_audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NULL,
  action VARCHAR(64) NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  entity_type VARCHAR(64) NULL,
  entity_id BIGINT UNSIGNED NULL,
  ip_address VARCHAR(64) NULL,
  detail_json JSON NULL,
  occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_csg_audit_inst (institution_id, occurred_at),
  KEY idx_csg_audit_action (action, occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS csg_otp_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institution_id BIGINT UNSIGNED NULL,
  phone_masked VARCHAR(32) NULL,
  event ENUM('generated','sent','verified','failed','expired','rate_limited') NOT NULL,
  provider_key VARCHAR(64) NULL,
  detail_json JSON NULL,
  occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_csg_otp_inst (institution_id, occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
