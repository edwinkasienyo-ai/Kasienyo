"use strict";

const { encryptField, decryptField } = require("../columnEncryptionService");

const SECRET_KEYS = new Set([
  "api_password",
  "api_password_encrypted",
  "access_token",
  "webhook_secret"
]);

function encryptConfigSecrets(config = {}) {
  if (!config || typeof config !== "object") return {};
  const out = { ...config };
  for (const key of Object.keys(out)) {
    if (!SECRET_KEYS.has(key)) continue;
    const val = out[key];
    if (val == null || val === "") continue;
    out[key === "api_password" ? "api_password_encrypted" : key] = encryptField(String(val));
    if (key === "api_password") delete out.api_password;
  }
  return out;
}

function decryptConfigSecrets(config = {}) {
  if (!config || typeof config !== "object") return {};
  const out = { ...config };
  if (out.api_password_encrypted) {
    const decrypted = decryptField(out.api_password_encrypted);
    if (decrypted) out.api_password = decrypted;
    delete out.api_password_encrypted;
  }
  for (const key of SECRET_KEYS) {
    if (key === "api_password" || key === "api_password_encrypted") continue;
    if (out[key]) {
      const decrypted = decryptField(out[key]);
      if (decrypted) out[key] = decrypted;
    }
  }
  return out;
}

function redactConfigForApi(config = {}) {
  const out = { ...config };
  for (const key of SECRET_KEYS) {
    if (out[key]) out[key] = "••••••••";
    if (out.api_password_encrypted) out.api_password_encrypted = "••••••••";
  }
  if (out.api_password) out.api_password = "••••••••";
  return out;
}

module.exports = {
  encryptConfigSecrets,
  decryptConfigSecrets,
  redactConfigForApi
};
