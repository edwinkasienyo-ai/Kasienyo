"use strict";

const path = require("path");
const fs = require("fs");
const jwt = require("jsonwebtoken");
const { query } = require("../config/db");

const PUBLIC_PREFIXES = [
  "index-hero-default",
  "public-",
  "catalog-",
  "demo-"
];

function resolveJwtSecret() {
  const explicit = String(process.env.JWT_SECRET || "").trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV !== "production") return "iims-dev-insecure-secret-change-in-production";
  return "";
}

function extractAuthToken(req) {
  const authHeader = String(req.headers.authorization || "");
  if (authHeader.startsWith("Bearer ")) return authHeader.slice(7).trim();
  const cookie = String(req.headers.cookie || "");
  const match = cookie.split("; ").find((c) => c.startsWith("imis_token=") || c.startsWith("token="));
  if (!match) return "";
  return decodeURIComponent(match.split("=").slice(1).join("=") || "").trim();
}

function decodeAuthUser(req) {
  const token = extractAuthToken(req);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, resolveJwtSecret());
    return {
      id: Number(payload.id || payload.user_id || payload.sub || 0) || null,
      institution_id: Number(payload.institution_id || 0) || null,
      role: String(payload.role || "").trim()
    };
  } catch (_) {
    return null;
  }
}

function isPublicUpload(fileName) {
  const base = path.basename(fileName).toLowerCase();
  return PUBLIC_PREFIXES.some((prefix) => base.startsWith(prefix));
}

async function fileOwnedByInstitution(fileName, institutionId) {
  const rel = `/uploads/${fileName}`;
  const like = `%${fileName}%`;
  const instRows = await query(
    `SELECT id FROM institutions
     WHERE id = ?
       AND (
         letterhead_file_path = ? OR watermark_file_path = ?
         OR letterhead_file_path LIKE ? OR watermark_file_path LIKE ?
       )
     LIMIT 1`,
    [institutionId, rel, rel, like, like]
  ).catch(() => []);
  if (instRows.length) return true;

  const docRows = await query(
    `SELECT id FROM institution_documents
     WHERE institution_id = ? AND (file_path = ? OR file_path LIKE ?)
     LIMIT 1`,
    [institutionId, rel, like]
  ).catch(() => []);
  if (docRows.length) return true;

  const tplRows = await query(
    `SELECT id FROM institution_templates
     WHERE institution_id = ? AND (storage_path = ? OR storage_path LIKE ?)
     LIMIT 1`,
    [institutionId, rel, like]
  ).catch(() => []);
  return tplRows.length > 0;
}

function institutionUploadsGate(req, res, next) {
  const relPath = decodeURIComponent(String(req.path || "").replace(/^\/+/, ""));
  if (!relPath || relPath.includes("..")) {
    return res.status(400).json({ error: "Invalid upload path." });
  }

  const fileName = path.basename(relPath);
  if (isPublicUpload(fileName)) return next();

  const user = decodeAuthUser(req);
  if (!user?.institution_id) {
    return res.status(401).json({ error: "Authentication required for institution uploads." });
  }

  const devRoles = new Set(["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "SYSTEM_ADMINISTRATOR"]);
  if (devRoles.has(String(user.role || "").toUpperCase())) {
    return next();
  }

  fileOwnedByInstitution(fileName, user.institution_id)
    .then((ok) => {
      if (!ok) return res.status(403).json({ error: "Upload not in your institution scope." });
      const full = path.join(req.uploadsRoot || path.join(process.cwd(), "uploads"), relPath);
      if (!fs.existsSync(full)) return res.status(404).json({ error: "File not found." });
      return next();
    })
    .catch(() => res.status(500).json({ error: "Could not verify upload access." }));
}

module.exports = {
  institutionUploadsGate,
  decodeAuthUser,
  isPublicUpload
};
