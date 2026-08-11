"use strict";

const crypto = require("crypto");

const PREFIX = "enc:v1:";
const ALGO = "aes-256-gcm";
const IV_LEN = 12;
const TAG_LEN = 16;

const PII_FIELD_MAP = {
  learner: [
    "email",
    "phone",
    "national_id",
    "parent_email",
    "parent_phone",
    "parent_id_number",
    "parent2_email",
    "parent2_phone_primary",
    "parent2_id_number",
    "biometric_template",
    "biometric_templates"
  ],
  parent: ["email", "phone", "national_id", "parent_email", "parent_phone"],
  staff: ["email", "email_address", "phone", "phone_number", "id_number", "national_id", "next_of_kin_email", "next_of_kin_mobile"],
  user: ["email", "phone", "national_id"]
};

let cachedKey = null;

function deriveKeyFromSecret(secret) {
  return crypto.scryptSync(String(secret || "imis-fallback"), "imis-field-encryption", 32);
}

function resolveEncryptionKey() {
  if (cachedKey) return cachedKey;
  const fromEnv = String(process.env.FIELD_ENCRYPTION_KEY || "").trim();
  if (/^[0-9a-fA-F]{64}$/.test(fromEnv)) {
    cachedKey = Buffer.from(fromEnv, "hex");
    return cachedKey;
  }
  const jwtSecret = String(process.env.JWT_SECRET || "iims-dev-insecure-secret-change-in-production").trim();
  cachedKey = deriveKeyFromSecret(jwtSecret);
  return cachedKey;
}

function isEncryptedValue(value) {
  return typeof value === "string" && value.startsWith(PREFIX);
}

function encryptField(plaintext) {
  if (plaintext == null || plaintext === "") return plaintext;
  const raw = String(plaintext);
  if (isEncryptedValue(raw)) return raw;
  const key = resolveEncryptionKey();
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(raw, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptField(value) {
  if (value == null || value === "") return value;
  const raw = String(value);
  if (!isEncryptedValue(raw)) return raw;
  const parts = raw.slice(PREFIX.length).split(":");
  if (parts.length !== 3) return raw;
  try {
    const [ivHex, tagHex, dataHex] = parts;
    const key = resolveEncryptionKey();
    const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]);
    return decrypted.toString("utf8");
  } catch (_) {
    return "";
  }
}

function encryptObjectFields(obj, entityType = "learner") {
  if (!obj || typeof obj !== "object") return obj;
  const fields = PII_FIELD_MAP[entityType] || [];
  const out = { ...obj };
  fields.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(out, field) && out[field] != null && out[field] !== "") {
      out[field] = encryptField(out[field]);
    }
  });
  return out;
}

function decryptObjectFields(obj, entityType = "learner") {
  if (!obj || typeof obj !== "object") return obj;
  const fields = PII_FIELD_MAP[entityType] || [];
  const out = { ...obj };
  fields.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(out, field) && isEncryptedValue(out[field])) {
      try {
        out[field] = decryptField(out[field]);
      } catch (_) {
        out[field] = "[decryption_failed]";
      }
    }
  });
  return out;
}

function getEncryptionStatus() {
  const fromEnv = String(process.env.FIELD_ENCRYPTION_KEY || "").trim();
  return {
    active: true,
    algorithm: ALGO,
    key_source: /^[0-9a-fA-F]{64}$/.test(fromEnv) ? "FIELD_ENCRYPTION_KEY" : "JWT_SECRET_DERIVED",
    entity_types: Object.keys(PII_FIELD_MAP),
    note: "App-layer AES-256-GCM column encryption. Distinct from MySQL TDE at rest."
  };
}

module.exports = {
  encryptField,
  decryptField,
  encryptObjectFields,
  decryptObjectFields,
  isEncryptedValue,
  PII_FIELD_MAP,
  getEncryptionStatus
};
