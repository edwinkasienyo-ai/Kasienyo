"use strict";

const fs = require("fs");
const path = require("path");
const { query } = require("../config/db");
const { ROLES } = require("../config/constants");
const { hashPassword } = require("../utils/password");

function generateStrongPassword(length = 12) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

const JOEL_OMINO_INSTITUTION_CODE = "042/CS/001";
const DATA_PATH = path.join(__dirname, "../../scripts/data/joel-omino-staff.json");

const TITLE_PREFIX_RE = /^(MR\.?|MRS\.?|MS\.?|MD\.?|MISS\.?|TR\.?|DR\.?|PROF\.?|MRR\.?)\s+/i;

function stripHonorifics(name = "") {
  let cleaned = String(name || "").trim();
  while (TITLE_PREFIX_RE.test(cleaned)) {
    cleaned = cleaned.replace(TITLE_PREFIX_RE, "").trim();
  }
  return cleaned.replace(/\s+/g, " ").toUpperCase();
}

function normalizePortalRole(raw = "") {
  const token = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ")
    .replace(/\//g, "/");
  const map = {
    "PRINCIPAL/HOI": ROLES.HEAD_OF_INSTITUTION,
    "PRINCIPAL / HOI": ROLES.HEAD_OF_INSTITUTION,
    "HOI": ROLES.HEAD_OF_INSTITUTION,
    "PRINCIPAL": ROLES.HEAD_OF_INSTITUTION,
    "D/PRINCIPAL/HOI": ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    "D / PRINCIPAL / HOI": ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    "D/PRINCIPAL": ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    "DEPUTY PRINCIPAL": ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    "S/TEACHER": ROLES.SENIOR_TEACHER,
    "S / TEACHER": ROLES.SENIOR_TEACHER,
    "SENIOR TEACHER": ROLES.SENIOR_TEACHER,
    TEACHER: ROLES.TEACHER
  };
  return map[token] || ROLES.TEACHER;
}

function deriveUsername(fullName, index, institutionId) {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const base = parts.length >= 2 ? `${parts[0].slice(0, 1)}${parts[parts.length - 1]}` : parts[0] || `STAFF${index}`;
  return `${base}${institutionId}`.replace(/[^a-zA-Z0-9]/g, "").slice(0, 24).toLowerCase() || `staff${index}`;
}

async function resolveInstitutionId(institutionCode = JOEL_OMINO_INSTITUTION_CODE) {
  const rows = await query(`SELECT id FROM institutions WHERE institution_code = ? LIMIT 1`, [institutionCode]);
  return Number(rows[0]?.id || 0) || null;
}

async function upsertTeacherProfile(institutionId, fullName, createdBy = null) {
  const existing = await query(
    `SELECT id FROM teacher_profiles WHERE institution_id = ? AND UPPER(full_name) = ? LIMIT 1`,
    [institutionId, fullName]
  );
  if (existing.length) return { id: existing[0].id, created: false };
  const result = await query(
    `INSERT INTO teacher_profiles
      (institution_id, full_name, tsc_number, id_number, employment_status, created_by_user_id)
     VALUES (?, ?, '', '', 'Active', ?)`,
    [institutionId, fullName, createdBy ? String(createdBy) : null]
  );
  return { id: result.insertId, created: true };
}

async function upsertPortalUser(institutionId, fullName, role, usernameHint, hoiUsername = "") {
  if (role === ROLES.HEAD_OF_INSTITUTION && hoiUsername) {
    const hoiRows = await query(
      `SELECT id, username FROM users
       WHERE institution_id = ? AND LOWER(username) = LOWER(?)
       LIMIT 1`,
      [institutionId, String(hoiUsername).trim()]
    );
    if (hoiRows.length) {
      await query(`UPDATE users SET full_name = ?, role = ? WHERE id = ?`, [fullName, role, hoiRows[0].id]);
      return { id: hoiRows[0].id, username: hoiRows[0].username, created: false, updated: true };
    }
  }

  const username = String(usernameHint || deriveUsername(fullName, Date.now(), institutionId)).trim().toUpperCase();
  const existing = await query(
    `SELECT id, username, role, full_name FROM users
     WHERE institution_id = ? AND (UPPER(username) = ? OR UPPER(full_name) = ?)
     LIMIT 1`,
    [institutionId, username, fullName]
  );
  if (existing.length) {
    await query(`UPDATE users SET full_name = ?, role = ? WHERE id = ?`, [fullName, role, existing[0].id]);
    return { id: existing[0].id, username: existing[0].username, created: false, updated: true };
  }
  const password = generateStrongPassword(12);
  const passwordHash = await hashPassword(password);
  const result = await query(
    `INSERT INTO users
      (institution_id, full_name, username, password_hash, password_last_changed_at, must_change_password, role, is_active, created_by)
     VALUES (?, ?, ?, ?, NOW(), 1, ?, 1, NULL)`,
    [institutionId, fullName, username, passwordHash, role]
  );
  return { id: result.insertId, username, created: true, password };
}

async function seedJoelOminoStaff(spec = {}, options = {}) {
  const institutionCode = spec.institution_code || JOEL_OMINO_INSTITUTION_CODE;
  const institutionId = await resolveInstitutionId(institutionCode);
  if (!institutionId) throw new Error(`Institution not found: ${institutionCode}`);

  const staffRows = Array.isArray(spec.staff) ? spec.staff : [];
  if (!staffRows.length) {
    return {
      institution_id: institutionId,
      institution_code: institutionCode,
      message: "No staff rows in data file. Add staff[] entries to scripts/data/joel-omino-staff.json.",
      teachers_created: 0,
      users_created: 0
    };
  }

  let teachersCreated = 0;
  let teachersUpdated = 0;
  let usersCreated = 0;
  let usersUpdated = 0;
  const credentials = [];

  for (let i = 0; i < staffRows.length; i += 1) {
    const row = staffRows[i] || {};
    const fullName = stripHonorifics(row.full_name || row.name || "");
    const role = normalizePortalRole(row.portal_role || row.role || "TEACHER");
    if (!fullName) continue;

    const teacher = await upsertTeacherProfile(institutionId, fullName);
    if (teacher.created) teachersCreated += 1;
    else teachersUpdated += 1;

    const usernameHint =
      role === ROLES.HEAD_OF_INSTITUTION && spec.hoi_username
        ? String(spec.hoi_username).trim()
        : deriveUsername(fullName, i + 1, institutionId);

    const user = await upsertPortalUser(institutionId, fullName, role, usernameHint, spec.hoi_username);
    if (user.created) {
      usersCreated += 1;
      credentials.push({ full_name: fullName, username: user.username, role, password: user.password });
    } else if (user.updated) {
      usersUpdated += 1;
    }
  }

  return {
    institution_id: institutionId,
    institution_code: institutionCode,
    teachers_created: teachersCreated,
    teachers_updated: teachersUpdated,
    users_created: usersCreated,
    users_updated: usersUpdated,
    total_staff: staffRows.length,
    credentials
  };
}

function loadStaffSpecFromFile(filePath = DATA_PATH) {
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

module.exports = {
  JOEL_OMINO_INSTITUTION_CODE,
  stripHonorifics,
  normalizePortalRole,
  seedJoelOminoStaff,
  loadStaffSpecFromFile
};
