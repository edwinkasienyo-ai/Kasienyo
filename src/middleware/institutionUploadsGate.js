"use strict";

const path = require("path");
const fs = require("fs");
const jwt = require("jsonwebtoken");
const { query } = require("../config/db");
const { ROLES } = require("../config/constants");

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

async function fileOwnedByInstitution(relPath, institutionId) {
  const rel = relPath.startsWith("/uploads/") ? relPath : `/uploads/${relPath.replace(/^\/+/, "")}`;
  const fileName = path.basename(relPath);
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
  if (tplRows.length) return true;

  const admRows = await query(
    `SELECT id FROM admission_documents
     WHERE institution_id = ? AND (stored_path = ? OR stored_path LIKE ?)
     LIMIT 1`,
    [institutionId, rel, like]
  ).catch(() => []);
  return admRows.length > 0;
}

async function lookupUploadReview(storedPath) {
  const rows = await query(
    `SELECT review_status, institution_id, uploaded_by_user_id, uploaded_by_ip
     FROM uploads
     WHERE stored_path = ?
     ORDER BY id DESC
     LIMIT 1`,
    [storedPath]
  ).catch(() => []);
  if (rows.length) return rows[0];

  const docRows = await query(
    `SELECT review_status, institution_id, uploaded_by_user_id, uploaded_by_ip
     FROM admission_documents
     WHERE stored_path = ?
     ORDER BY id DESC
     LIMIT 1`,
    [storedPath]
  ).catch(() => []);
  return docRows[0] || null;
}

function isInstitutionAdminRole(role = "") {
  const normalized = String(role || "").toUpperCase();
  return [
    ROLES.ADMIN,
    ROLES.HEAD_OF_INSTITUTION,
    ROLES.HEAD_OF_INSTITUTION_2,
    ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    ROLES.SYSTEM_ADMINISTRATOR
  ].includes(normalized);
}

function isSystemDeveloperRole(role = "") {
  const normalized = String(role || "").toUpperCase();
  return normalized === ROLES.SUPER_SYSTEM_DEVELOPER || normalized === ROLES.SYSTEM_DEVELOPER;
}

async function canAccessPendingUpload(user, reviewRow, clientIp) {
  if (!reviewRow || reviewRow.review_status !== "pending") return true;
  if (isSystemDeveloperRole(user?.role)) return true;
  if (
    user?.institution_id &&
    Number(user.institution_id) === Number(reviewRow.institution_id) &&
    isInstitutionAdminRole(user.role)
  ) {
    return true;
  }
  if (reviewRow.uploaded_by_user_id && user?.id && Number(user.id) === Number(reviewRow.uploaded_by_user_id)) {
    return true;
  }
  const ip = String(clientIp || "").trim();
  if (ip && reviewRow.uploaded_by_ip && ip === reviewRow.uploaded_by_ip) {
    return true;
  }
  return false;
}

function getClientIp(req) {
  return String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "")
    .split(",")[0]
    .trim();
}

function institutionUploadsGate(req, res, next) {
  const relPath = decodeURIComponent(String(req.path || "").replace(/^\/+/, ""));
  if (!relPath || relPath.includes("..")) {
    return res.status(400).json({ error: "Invalid upload path." });
  }

  const fileName = path.basename(relPath);
  if (isPublicUpload(fileName)) return next();

  const storedPath = `/uploads/${relPath.replace(/^\/+/, "")}`;
  const clientIp = getClientIp(req);
  const user = decodeAuthUser(req);

  lookupUploadReview(storedPath)
    .then(async (reviewRow) => {
      if (reviewRow?.review_status === "removed" || reviewRow?.review_status === "flagged") {
        return res.status(403).json({ error: "Upload is not available." });
      }

      const uploaderIpAllowed =
        reviewRow?.review_status === "pending" &&
        clientIp &&
        reviewRow.uploaded_by_ip &&
        clientIp === reviewRow.uploaded_by_ip;

      if (!user?.institution_id) {
        if (uploaderIpAllowed) {
          const full = path.join(req.uploadsRoot || path.join(process.cwd(), "uploads"), relPath);
          if (!fs.existsSync(full)) return res.status(404).json({ error: "File not found." });
          return next();
        }
        return res.status(401).json({ error: "Authentication required for institution uploads." });
      }

      const devRoles = new Set(["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "SYSTEM_ADMINISTRATOR"]);
      if (devRoles.has(String(user.role || "").toUpperCase())) {
        return next();
      }

      const owned = await fileOwnedByInstitution(relPath, user.institution_id);
      if (!owned && !(reviewRow && Number(reviewRow.institution_id) === Number(user.institution_id))) {
        return res.status(403).json({ error: "Upload not in your institution scope." });
      }

      const allowed = uploaderIpAllowed || (await canAccessPendingUpload(user, reviewRow, clientIp));
      if (!allowed) {
        return res.status(403).json({ error: "Upload pending review — not available yet." });
      }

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
