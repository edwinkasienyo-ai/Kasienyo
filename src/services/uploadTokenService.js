"use strict";

const crypto = require("crypto");
const { query } = require("../config/db");

const TOKEN_TTL_MS = Number(process.env.UPLOAD_TOKEN_TTL_MS || 30 * 60 * 1000);

async function issueUploadToken(admissionRequestId, institutionId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
  await query(
    `INSERT INTO upload_tokens (token, admission_request_id, institution_id, expires_at, used)
     VALUES (?, ?, ?, ?, 0)`,
    [token, Number(admissionRequestId), Number(institutionId), expiresAt]
  );
  return { token, expires_at: expiresAt.toISOString() };
}

async function requireUploadToken(req, res, next) {
  try {
    const token = String(req.headers["x-upload-token"] || req.body?.upload_token || "").trim();
    if (!token) {
      return res.status(401).json({ error: "Upload token required" });
    }
    const rows = await query(
      `SELECT id, token, admission_request_id, institution_id, expires_at, used
       FROM upload_tokens
       WHERE token = ? AND used = 0 AND expires_at > NOW()
       LIMIT 1`,
      [token]
    );
    if (!rows.length) {
      return res.status(401).json({ error: "Invalid or expired upload token" });
    }
    const ctx = rows[0];
    const bodyRequestId = Number(req.body?.request_id || 0);
    if (bodyRequestId && bodyRequestId !== Number(ctx.admission_request_id)) {
      return res.status(403).json({ error: "Upload token does not match admission request." });
    }
    req.uploadContext = ctx;
    if (!req.body?.request_id) {
      req.body = req.body || {};
      req.body.request_id = ctx.admission_request_id;
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

async function markUploadTokenUsed(tokenId) {
  if (!tokenId) return;
  await query(
    `UPDATE upload_tokens SET used = 1, used_at = NOW() WHERE id = ? AND used = 0`,
    [Number(tokenId)]
  );
}

module.exports = {
  issueUploadToken,
  requireUploadToken,
  markUploadTokenUsed,
  TOKEN_TTL_MS
};
