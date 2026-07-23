"use strict";

function truthyEnv(value, fallback = false) {
  if (value == null || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).trim().toLowerCase());
}

/** Normalize AT_SENDER_ID / SMS_DEFAULT_SENDER / legacy AT_FROM aliases. */
function applySmsEnvNormalization() {
  if (!String(process.env.AT_API_KEY || "").trim() && String(process.env.AFRICASTALKING_API_KEY || "").trim()) {
    process.env.AT_API_KEY = String(process.env.AFRICASTALKING_API_KEY).trim();
  }
  if (!String(process.env.AT_USERNAME || "").trim() && String(process.env.AFRICASTALKING_USERNAME || "").trim()) {
    process.env.AT_USERNAME = String(process.env.AFRICASTALKING_USERNAME).trim();
  }
  const sender =
    String(process.env.AT_SENDER_ID || "").trim() ||
    String(process.env.SMS_DEFAULT_SENDER || "").trim() ||
    String(process.env.AT_FROM || "").trim() ||
    String(process.env.AFRICASTALKING_FROM || "").trim();
  if (sender) {
    if (!String(process.env.AT_SENDER_ID || "").trim()) process.env.AT_SENDER_ID = sender;
    if (!String(process.env.SMS_DEFAULT_SENDER || "").trim()) process.env.SMS_DEFAULT_SENDER = sender;
    if (!String(process.env.AT_FROM || "").trim()) process.env.AT_FROM = sender;
  }
  if (truthyEnv(process.env.AFRICASTALKING_SANDBOX, false)) {
    process.env.AT_USERNAME = "sandbox";
  }
}

function getSmsEnvConfig() {
  applySmsEnvNormalization();
  const provider = String(process.env.SMS_PROVIDER || "africastalking").trim().toLowerCase();
  const username = String(process.env.AT_USERNAME || process.env.AFRICASTALKING_USERNAME || "").trim();
  const apiKey = String(process.env.AT_API_KEY || process.env.AFRICASTALKING_API_KEY || "").trim();
  const senderId = String(
    process.env.AT_SENDER_ID ||
      process.env.SMS_DEFAULT_SENDER ||
      process.env.AT_FROM ||
      process.env.AFRICASTALKING_FROM ||
      ""
  ).trim();
  const sandbox = truthyEnv(process.env.AFRICASTALKING_SANDBOX, false) || username.toLowerCase() === "sandbox";
  return {
    provider,
    enabled: truthyEnv(process.env.SMS_ENABLED, true),
    username,
    apiKey,
    senderId,
    defaultSender: String(process.env.SMS_DEFAULT_SENDER || senderId || "THEIMIS").trim(),
    fallbackSender: String(process.env.SMS_FALLBACK_SENDER || "").trim(),
    sandbox,
    retryAttempts: Math.max(1, Number(process.env.SMS_RETRY_ATTEMPTS || process.env.SMS_MAX_RETRIES || 3)),
    retryDelayMs: Math.max(1000, Number(process.env.SMS_RETRY_DELAY_SECONDS || 10) * 1000),
    rateLimitPerMinute: Math.max(1, Number(process.env.SMS_RATE_LIMIT_PER_MINUTE || 100)),
    rateLimitPerHour: Math.max(1, Number(process.env.SMS_RATE_LIMIT_PER_HOUR || 5000)),
    loggingEnabled: truthyEnv(process.env.SMS_LOGGING_ENABLED, true),
    deliveryTracking: truthyEnv(process.env.SMS_DELIVERY_TRACKING, true),
    auditEnabled: truthyEnv(process.env.SMS_AUDIT_ENABLED, true),
    maskOtpInLogs: truthyEnv(process.env.SMS_MASK_OTP_IN_LOGS, true),
    encryptNotificationData: truthyEnv(process.env.SMS_ENCRYPT_NOTIFICATION_DATA, true)
  };
}

function validateSmsStartupConfig() {
  applySmsEnvNormalization();
  const cfg = getSmsEnvConfig();
  const errors = [];

  if (cfg.provider !== "africastalking") {
    errors.push(`SMS_PROVIDER must be "africastalking" (current: "${cfg.provider || "empty"}").`);
  }
  if (!cfg.username) {
    errors.push("AT_USERNAME is missing.");
  }
  if (!cfg.apiKey) {
    errors.push("AT_API_KEY is missing — paste your Africa's Talking API key in .env after deployment.");
  }
  if (!cfg.senderId) {
    errors.push("AT_SENDER_ID is missing (use THEIMIS once approved).");
  }
  if (!cfg.enabled) {
    errors.push("SMS_ENABLED is false — SMS service will not dispatch messages.");
  }

  return {
    valid: errors.length === 0,
    initialized: errors.length === 0,
    errors,
    config: cfg
  };
}

function getSmsConfigForApi() {
  const cfg = getSmsEnvConfig();
  const validation = validateSmsStartupConfig();
  return {
    provider: cfg.provider,
    enabled: cfg.enabled,
    username: cfg.username || null,
    sender_id: cfg.senderId || cfg.defaultSender || null,
    default_sender: cfg.defaultSender || null,
    sandbox: cfg.sandbox,
    api_key_configured: Boolean(cfg.apiKey),
    retry_attempts: cfg.retryAttempts,
    retry_delay_seconds: Math.round(cfg.retryDelayMs / 1000),
    rate_limit_per_minute: cfg.rateLimitPerMinute,
    rate_limit_per_hour: cfg.rateLimitPerHour,
    logging_enabled: cfg.loggingEnabled,
    delivery_tracking: cfg.deliveryTracking,
    audit_enabled: cfg.auditEnabled,
    mask_otp_in_logs: cfg.maskOtpInLogs,
    startup_valid: validation.valid,
    startup_errors: validation.errors
  };
}

module.exports = {
  truthyEnv,
  applySmsEnvNormalization,
  getSmsEnvConfig,
  validateSmsStartupConfig,
  getSmsConfigForApi
};
