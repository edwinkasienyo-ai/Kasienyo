"use strict";

const crypto = require("crypto");

const ALGO = "aes-256-gcm";

function resolveKey() {
  const raw = String(process.env.BIOMETRIC_ENCRYPTION_KEY || process.env.JWT_SECRET || "imis-biometric-dev-key-change-me").trim();
  return crypto.createHash("sha256").update(raw).digest();
}

function encryptVector(vector = []) {
  const key = resolveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const plain = Buffer.from(JSON.stringify(vector));
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    encrypted_vector: encrypted,
    iv: iv.toString("hex"),
    auth_tag: authTag.toString("hex"),
    vector_dim: Array.isArray(vector) ? vector.length : 0
  };
}

function decryptVector(encryptedBuffer, ivHex, authTagHex) {
  const key = resolveKey();
  const iv = Buffer.from(String(ivHex || ""), "hex");
  const authTag = Buffer.from(String(authTagHex || ""), "hex");
  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8"));
}

function cosineSimilarity(a = [], b = []) {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function matchScoreToConfidence(similarity) {
  const s = Number(similarity || 0);
  if (s >= 0.75) return Math.min(99, Math.round(s * 100));
  if (s >= 0.6) return Math.round(55 + (s - 0.6) * 100);
  return Math.max(0, Math.round(s * 80));
}

module.exports = {
  encryptVector,
  decryptVector,
  cosineSimilarity,
  matchScoreToConfidence
};
