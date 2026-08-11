"use strict";

const express = require("express");
const { auth } = require("../src/middleware/auth");
const { query } = require("../src/config/db");
const { ensureAccessLogTable } = require("../src/services/resourceStoreAccessLogService");

const router = express.Router();

function clean(v) {
  return String(v ?? "").trim();
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function isSuperSystemDeveloper(user) {
  return clean(user?.role).toUpperCase() === "SUPER_SYSTEM_DEVELOPER";
}

router.get(
  "/api/resource-library/access-log",
  auth,
  asyncHandler(async (req, res) => {
    await ensureAccessLogTable();
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }
    const limit = Math.min(500, Math.max(1, Number(req.query.limit || 100)));
    const email = clean(req.query.email).toLowerCase();
    let sql = `SELECT id, user_full_name, email, mobile_number, registered_at, login_at, document_requested, resource_id
               FROM resource_library_access_log WHERE 1=1`;
    const params = [];
    if (email) {
      sql += ` AND email LIKE ?`;
      params.push(`%${email}%`);
    }
    sql += ` ORDER BY login_at DESC LIMIT ${limit}`;
    const rows = await query(sql, params);
    res.json({ rows });
  })
);

router.delete(
  "/api/resource-library/access-log/:id",
  auth,
  asyncHandler(async (req, res) => {
    await ensureAccessLogTable();
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }
    const id = Number(req.params.id || 0);
    if (!id) return res.status(400).json({ error: "Log id required." });
    await query(`DELETE FROM resource_library_access_log WHERE id = ?`, [id]);
    res.json({ id, message: "Access log entry deleted." });
  })
);

router.post(
  "/api/resource-library/access-log/bulk-delete",
  auth,
  asyncHandler(async (req, res) => {
    await ensureAccessLogTable();
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : [])
      .map((v) => Number(v))
      .filter((v) => v > 0);
    if (!ids.length) return res.status(400).json({ error: "ids[] required." });
    await query(`DELETE FROM resource_library_access_log WHERE id IN (${ids.map(() => "?").join(",")})`, ids);
    res.json({ deleted: ids.length });
  })
);

module.exports = router;
