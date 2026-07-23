"use strict";

const fs = require("fs");
const path = require("path");
const mammoth = require("mammoth");
const pdfParse = require("pdf-parse");
const ExcelJS = require("exceljs");

function clean(value) {
  return String(value ?? "").trim();
}

function parseJson(value, fallback = null) {
  if (value == null || value === "") return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch (_) {
    return fallback;
  }
}

function defaultProfile() {
  return {
    motto: "",
    phones: [],
    emails: [],
    logo_file_path: ""
  };
}

function normalizeList(values = []) {
  const seen = new Set();
  return (Array.isArray(values) ? values : [values])
    .map((v) => clean(v))
    .filter(Boolean)
    .filter((v) => {
      const key = v.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function extractTownFromPostalAddress(postalAddress = "") {
  const addr = clean(postalAddress);
  if (!addr) return "";
  const semiParts = addr.split(";").map((part) => clean(part)).filter(Boolean);
  if (semiParts.length > 1) {
    const last = semiParts[semiParts.length - 1];
    if (last && !/^P\.?\s*O\.?\s*BOX/i.test(last)) return last.toUpperCase();
  }
  const commaParts = addr.split(",").map((part) => clean(part)).filter(Boolean);
  if (commaParts.length > 1) {
    const last = commaParts[commaParts.length - 1];
    if (last && !/^\d/.test(last) && !/^P\.?\s*O/i.test(last)) return last.toUpperCase();
  }
  return "";
}

function formatPoBoxFromAddress(postalAddress = "") {
  const addr = clean(postalAddress);
  if (!addr) return "";
  const poMatch = addr.match(/P\.?\s*O\.?\s*BOX\s*#?\s*(\d+(?:-\d+)?)/i);
  if (poMatch) return `PO BOX ${poMatch[1].toUpperCase()}`;
  if (/^P\.?\s*O\.?\s*BOX/i.test(addr)) {
    return addr.replace(/\./g, "").replace(/\s+/g, " ").toUpperCase().split(";")[0].trim();
  }
  return "";
}

function buildLetterheadBootstrapMeta(profileRow = {}) {
  const profile = profileRow.profile || defaultProfile();
  const postalAddress = clean(profileRow.postal_address || profile.postal_address || "");
  const phones = normalizeList(profile.phones || []);
  const emails = normalizeList(profile.emails || []);
  const motto = clean(profile.motto || "");
  const town = extractTownFromPostalAddress(postalAddress) || clean(profileRow.town || "").toUpperCase();
  const poBox = formatPoBoxFromAddress(postalAddress);
  const letterheadPath = clean(profile.logo_file_path || profileRow.letterhead_file_path || "");
  return {
    institution_name: clean(profileRow.institution_name || ""),
    institution_code: clean(profileRow.institution_code || ""),
    institution_motto: motto,
    institution_phones: phones,
    institution_emails: emails,
    postal_address: postalAddress,
    po_box: poBox,
    town,
    phone: phones[0] || clean(profileRow.phone || ""),
    email: emails[0] || clean(profileRow.email || ""),
    letterhead_file_path: letterheadPath
  };
}

async function ensureInstitutionProfileColumn(query) {
  const rows = await query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'institutions' AND COLUMN_NAME = 'institution_profile_json'`
  ).catch(() => []);
  if (rows.length) return;
  await query(
    `ALTER TABLE institutions ADD COLUMN institution_profile_json LONGTEXT NULL AFTER letterhead_file_path`
  ).catch(() => null);
}

async function getInstitutionProfile(query, institutionId) {
  await ensureInstitutionProfileColumn(query);
  const rows = await query(
    `SELECT id, institution_name, institution_code, email, phone, postal_address,
            letterhead_file_path, watermark_file_path, institution_profile_json
     FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const row = rows[0];
  if (!row) return null;
  const profile = { ...defaultProfile(), ...parseJson(row.institution_profile_json, {}) };
  if (!profile.logo_file_path && row.letterhead_file_path) {
    profile.logo_file_path = row.letterhead_file_path;
  }
  const phones = normalizeList([...(profile.phones || []), row.phone].filter(Boolean));
  const emails = normalizeList([...(profile.emails || []), row.email].filter(Boolean));
  return {
    ...row,
    profile: {
      ...profile,
      phones,
      emails,
      postal_address: clean(row.postal_address) || clean(profile.postal_address) || ""
    }
  };
}

async function saveInstitutionProfile(query, institutionId, payload = {}) {
  await ensureInstitutionProfileColumn(query);
  const current = await getInstitutionProfile(query, institutionId);
  if (!current) return { error: "Institution not found.", status: 404 };
  const prev = current.profile || defaultProfile();
  const nextProfile = {
    ...prev,
    motto: Object.prototype.hasOwnProperty.call(payload, "motto") ? clean(payload.motto) : prev.motto,
    phones: Object.prototype.hasOwnProperty.call(payload, "phones")
      ? normalizeList(payload.phones)
      : normalizeList(prev.phones),
    emails: Object.prototype.hasOwnProperty.call(payload, "emails")
      ? normalizeList(payload.emails)
      : normalizeList(prev.emails),
    logo_file_path: Object.prototype.hasOwnProperty.call(payload, "logo_file_path")
      ? clean(payload.logo_file_path) || prev.logo_file_path
      : prev.logo_file_path
  };
  const postalAddress = Object.prototype.hasOwnProperty.call(payload, "postal_address")
    ? clean(payload.postal_address)
    : clean(current.postal_address) || clean(prev.postal_address);
  if (postalAddress) nextProfile.postal_address = postalAddress;
  const primaryPhone = nextProfile.phones[0] || null;
  const primaryEmail = nextProfile.emails[0] || null;
  const letterheadPath = nextProfile.logo_file_path || current.letterhead_file_path || null;
  await query(
    `UPDATE institutions
     SET postal_address = ?, phone = ?, email = ?, letterhead_file_path = ?, institution_profile_json = ?, updated_at = NOW()
     WHERE id = ?`,
    [
      postalAddress || null,
      primaryPhone,
      primaryEmail,
      letterheadPath,
      JSON.stringify(nextProfile),
      institutionId
    ]
  );
  return getInstitutionProfile(query, institutionId);
}

function splitLearnerName(raw) {
  let name = clean(raw).replace(/\s+/g, " ").replace(/[.]+\s*$/g, "").trim();
  if (!name || /^names?$/i.test(name)) return null;
  const parts = name.split(" ").filter(Boolean);
  if (!parts.length) return null;
  if (parts.length === 1) {
    return { full_name: name, first_name: name, last_name: name };
  }
  const last_name = parts[parts.length - 1];
  const first_name = parts.slice(0, -1).join(" ");
  return { full_name: name, first_name, last_name };
}

function linesFromPlainText(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => clean(line))
    .filter(Boolean);
}

async function parseLearnerDocument(filePath, originalName = "", options = {}) {
  const ext = path.extname(originalName || filePath).toLowerCase();
  const defaultGrade = clean(options.default_grade || options.defaultGrade || "");
  let lines = [];

  if ([".docx", ".doc"].includes(ext)) {
    const result = await mammoth.extractRawText({ path: filePath }).catch(() => ({ value: "" }));
    lines = linesFromPlainText(result.value || "");
  } else if (ext === ".pdf") {
    const buffer = fs.readFileSync(filePath);
    const parsed = await pdfParse(buffer).catch(() => ({ text: "" }));
    lines = linesFromPlainText(parsed.text || "");
  } else if ([".xlsx", ".xls", ".csv"].includes(ext)) {
    const workbook = new ExcelJS.Workbook();
    if (ext === ".csv") {
      await workbook.csv.readFile(filePath);
    } else {
      await workbook.xlsx.readFile(filePath);
    }
    const sheet = workbook.worksheets[0];
    if (sheet) {
      sheet.eachRow((row) => {
        const cells = row.values.slice(1).map((v) => clean(v)).filter(Boolean);
        if (!cells.length) return;
        if (cells.length === 1) lines.push(cells[0]);
        else {
          const nameCell = cells.find((c) => /[a-z]/i.test(c)) || cells[0];
          lines.push(nameCell);
        }
      });
    }
  } else if ([".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"].includes(ext)) {
    return {
      rows: [],
      message: "Photo uploaded. OCR name extraction is not enabled on this server — please upload Excel, Word, or PDF for automatic name extraction, or use CSV."
    };
  } else {
    return { rows: [], message: "Unsupported file type. Use Excel, Word, PDF, or CSV." };
  }

  const rows = [];
  lines.forEach((line, index) => {
    const parsed = splitLearnerName(line);
    if (!parsed) return;
    rows.push({
      index,
      full_name: parsed.full_name,
      first_name: parsed.first_name,
      last_name: parsed.last_name,
      grade: defaultGrade || "",
      stream: "All",
      status: "Active"
    });
  });
  return { rows, message: rows.length ? `Parsed ${rows.length} learner name(s).` : "No learner names found in the document." };
}

async function importLearnerRows(query, institutionId, rows = [], createdByUserId = null) {
  let created = 0;
  let skipped = 0;
  const errors = [];
  const gradeCounters = {};

  for (let i = 0; i < rows.length; i += 1) {
    const raw = rows[i] || {};
    const parsed = splitLearnerName(raw.full_name || [raw.first_name, raw.middle_name, raw.last_name].filter(Boolean).join(" "));
    if (!parsed) {
      skipped += 1;
      continue;
    }
    const grade = clean(raw.grade || raw.form_name || "");
    if (!grade) {
      errors.push({ index: i, error: "grade is required." });
      skipped += 1;
      continue;
    }
    const gradeKey = grade.replace(/\s+/g, "").toUpperCase();
    gradeCounters[gradeKey] = (gradeCounters[gradeKey] || 0) + 1;
    const admission_number = clean(raw.admission_number)
      || `IMP-${gradeKey}-${String(gradeCounters[gradeKey]).padStart(3, "0")}`;
    const exists = await query(
      `SELECT id FROM learners WHERE institution_id = ? AND admission_number = ? LIMIT 1`,
      [institutionId, admission_number]
    ).catch(() => []);
    if (exists.length) {
      skipped += 1;
      continue;
    }
    const insert = {
      institution_id: institutionId,
      full_name: parsed.full_name,
      first_name: parsed.first_name,
      last_name: parsed.last_name,
      admission_number,
      grade,
      stream: clean(raw.stream || "All") || "All",
      status: clean(raw.status || "Active") || "Active",
      created_by_user_id: createdByUserId || null
    };
    const columns = Object.keys(insert);
    const placeholders = columns.map(() => "?").join(", ");
    try {
      await query(
        `INSERT INTO learners (${columns.join(", ")}) VALUES (${placeholders})`,
        Object.values(insert)
      );
      created += 1;
    } catch (err) {
      errors.push({ index: i, error: err?.message || String(err) });
      skipped += 1;
    }
  }
  return { created, skipped, errors: errors.slice(0, 20), total: rows.length };
}

module.exports = {
  ensureInstitutionProfileColumn,
  getInstitutionProfile,
  saveInstitutionProfile,
  parseLearnerDocument,
  importLearnerRows,
  splitLearnerName,
  normalizeList,
  extractTownFromPostalAddress,
  formatPoBoxFromAddress,
  buildLetterheadBootstrapMeta
};
