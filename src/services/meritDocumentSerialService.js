"use strict";

const crypto = require("crypto");

const PUBLIC_BASE = String(process.env.IMIS_PUBLIC_BASE_URL || "https://theimis.com").replace(/\/+$/, "");

let _QRCode = null;
function getQRCode() {
  if (_QRCode) return _QRCode;
  try {
    _QRCode = require("qrcode");
  } catch (err) {
    console.warn("[merit_document_serial] qrcode module unavailable:", err.message);
    _QRCode = null;
  }
  return _QRCode;
}

function hashReportData(report) {
  const payload = {
    institution_id: report?.institution_id || report?.institution?.id,
    batch: report?.meta?.batch || report?.exam?.batch,
    school_mean: report?.schoolKpi?.meanScore,
    assessed: report?.schoolKpi?.assessed,
    grade_summary: (report?.gradeSummary || []).map((g) => ({
      grade: g.grade,
      mean: g.mean,
      sat: g.sat,
      registered: g.registeredForExam,
      nominal_roll: g.nominalRoll
    }))
  };
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function parseAcademicYearPair(batchNumber) {
  const batch = String(batchNumber || "");
  const matches = [...batch.matchAll(/(\d{2})-(\d{2})/g)];
  for (const m of matches) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (b === a + 1) return { yy1: m[1], yy2: m[2] };
    if (a >= 24 && b >= 24 && b - a <= 2) return { yy1: m[1], yy2: m[2] };
  }
  const fallback = batch.match(/(\d{2})-(\d{2})/);
  const now = new Date();
  return {
    yy1: fallback ? fallback[1] : String(now.getFullYear()).slice(-2),
    yy2: fallback ? fallback[2] : String(now.getFullYear() + 1).slice(-2)
  };
}

function parseBatchTokens(batchNumber, term, examType) {
  const batch = String(batchNumber || "");
  const termMatch = String(term || batch).match(/term\s*(\d)|t(\d)/i);
  const termCode = termMatch ? `T${termMatch[1] || termMatch[2]}` : "T1";
  let examCode = "MT";
  if (/end\s*term|\bet\b/i.test(String(examType || batch))) examCode = "ET";
  else if (/head\s*start|\bhs\b/i.test(String(examType || batch))) examCode = "HS";
  else if (/mid\s*term|\bmt\b/i.test(String(examType || batch))) examCode = "MT";
  const { yy1, yy2 } = parseAcademicYearPair(batch);
  return { yy1, yy2, termCode, examCode };
}

function buildScopeCode(scope = {}) {
  const level = String(scope.level || "institution").toLowerCase();
  if (level === "learner" && scope.admissionNo) {
    return `LRN-${String(scope.admissionNo).replace(/[^\w-]+/g, "").slice(0, 24)}`;
  }
  const gNum = String(scope.grade || "").match(/(\d+)/)?.[1];
  if (level === "stream" && gNum && scope.stream) {
    const st = String(scope.stream).trim().replace(/\s+/g, "").slice(0, 12).toUpperCase();
    return `G${gNum}-${st}`;
  }
  if (level === "grade" && gNum) return `G${gNum}`;
  return "ALL";
}

function serialPrefix(tokens, scopeCode) {
  const { yy1, yy2, termCode, examCode } = tokens;
  return `IML-${yy1}-${yy2}-${termCode}-${examCode}-${scopeCode}-`;
}

async function nextSerialSequence(query, prefix) {
  const rows = await query(
    `SELECT serial_no FROM merit_document_serials
     WHERE serial_no LIKE ?
     ORDER BY id DESC LIMIT 1`,
    [`${prefix}%`]
  ).catch(() => []);
  if (!rows.length) return 1;
  const tail = String(rows[0].serial_no || "").match(/-(\d{4})$/);
  const n = Number(tail?.[1] || 0);
  return Number.isFinite(n) && n > 0 ? n + 1 : 1;
}

function formatSerialNo(tokens, scopeCode, seq) {
  const { yy1, yy2, termCode, examCode } = tokens;
  return `IML-${yy1}-${yy2}-${termCode}-${examCode}-${scopeCode}-${String(seq).padStart(4, "0")}`;
}

function isDuplicateKeyError(err) {
  const msg = String(err?.message || err || "");
  return err?.code === "ER_DUP_ENTRY" || /duplicate entry/i.test(msg);
}

async function findActiveMeritSerial(query, institutionId, batchId, scope = {}) {
  if (!institutionId || !batchId) return null;
  const rows = await query(
    `SELECT serial_no, data_hash FROM merit_document_serials
     WHERE institution_id=? AND batch_id=? AND status='ACTIVE'
       AND scope_level=? AND scope_grade <=> ? AND scope_stream <=> ?
     ORDER BY generated_at DESC LIMIT 1`,
    [
      institutionId,
      batchId,
      String(scope.level || "institution").toLowerCase(),
      scope.grade || null,
      scope.stream || null
    ]
  ).catch(() => []);
  return rows[0] || null;
}

function verifyUrlForSerial(serialNo) {
  return `${PUBLIC_BASE}/verify/${encodeURIComponent(serialNo)}`;
}

async function buildQrPngBufferForVerifyUrl(verifyUrl) {
  const url = String(verifyUrl || "").trim();
  if (!url) return null;
  const QRCode = getQRCode();
  if (!QRCode) return null;
  try {
    return await QRCode.toBuffer(url, { margin: 1, width: 260, errorCorrectionLevel: "M", type: "png" });
  } catch (_) {
    return null;
  }
}

async function buildQrDataUrlForVerifyUrl(verifyUrl) {
  const url = String(verifyUrl || "").trim();
  if (!url) return null;
  const QRCode = getQRCode();
  if (!QRCode) return null;
  try {
    return await QRCode.toDataURL(url, { margin: 1, width: 120, errorCorrectionLevel: "M" });
  } catch (_) {
    return null;
  }
}

async function buildQrDataUrlForSerial(serialNo) {
  return buildQrDataUrlForVerifyUrl(verifyUrlForSerial(serialNo));
}

async function ensureMeritSerialTable(query) {
  await query(
    `CREATE TABLE IF NOT EXISTS merit_document_serials (
      id bigint unsigned NOT NULL AUTO_INCREMENT,
      institution_id bigint unsigned NOT NULL,
      serial_no varchar(120) NOT NULL,
      scope_level varchar(32) NOT NULL DEFAULT 'institution',
      scope_grade varchar(40) DEFAULT NULL,
      scope_stream varchar(64) DEFAULT NULL,
      scope_learner_id bigint unsigned DEFAULT NULL,
      scope_admission varchar(64) DEFAULT NULL,
      batch_id bigint unsigned DEFAULT NULL,
      batch_number varchar(64) DEFAULT NULL,
      academic_year varchar(20) DEFAULT NULL,
      term varchar(40) DEFAULT NULL,
      exam_type varchar(80) DEFAULT NULL,
      data_hash char(64) NOT NULL,
      payload_json json DEFAULT NULL,
      generated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
      generated_by bigint unsigned DEFAULT NULL,
      generated_by_name varchar(255) DEFAULT NULL,
      generated_by_role varchar(80) DEFAULT NULL,
      print_ip varchar(64) DEFAULT NULL,
      system_status varchar(40) DEFAULT 'Active',
      status enum('ACTIVE','SUPERSEDED','REVOKED') NOT NULL DEFAULT 'ACTIVE',
      superseded_by_serial varchar(120) DEFAULT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uq_merit_doc_serial (serial_no),
      KEY idx_merit_doc_inst_batch (institution_id, batch_id),
      KEY idx_merit_doc_status (status, generated_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`
  ).catch(() => null);
}

async function createMeritDocumentSerial(query, report, options = {}) {
  await ensureMeritSerialTable(query);
  const institutionId = Number(report?.institution_id || options.institution_id || 0);
  const batchId = Number(options.batch_id || report?.batch_id || 0);
  const scope = options.scope || {
    level: report?._filteredStream ? "stream" : (report?._filteredGrade ? "grade" : "institution"),
    grade: report?._filteredGrade || options.grade || null,
    stream: report?._filteredStream || options.stream || null,
    learnerName: options.learnerName || null,
    admissionNo: options.admissionNo || null
  };
  const tokens = parseBatchTokens(
    report?.meta?.batch || report?.exam?.batch,
    report?.exam?.term,
    report?.exam?.examType
  );
  const scopeCode = buildScopeCode(scope);
  const prefix = serialPrefix(tokens, scopeCode);
  const dataHash = hashReportData(report);
  const user = options.user || {};
  const systemStatus = options.system_status || "Active";
  const printIp = options.ip || report?.meta?.ip || null;

  if (options.reuse_existing !== false && batchId) {
    const existing = await findActiveMeritSerial(query, institutionId, batchId, scope);
    if (existing?.serial_no) {
      const qrDataUrl = await buildQrDataUrlForSerial(existing.serial_no);
      return {
        serialNo: existing.serial_no,
        verifyUrl: verifyUrlForSerial(existing.serial_no),
        dataHash: existing.data_hash || dataHash,
        qrDataUrl,
        systemStatus,
        reused: true
      };
    }
  }

  let seq = await nextSerialSequence(query, prefix);
  const payload = {
    institution: report?.institution?.name,
    imis_code: report?.institution?.imis,
    batch: report?.meta?.batch,
    academic_year: report?.exam?.academicYear || null,
    term: report?.exam?.term || null,
    exam_type: report?.exam?.examType || null,
    exam_session: report?.exam?.examType || null,
    report_title: report?.reportTitle || report?.meta?.reportTitle || null,
    scope: scopeCode,
    school_mean: report?.schoolKpi?.meanScore,
    learners_assessed: report?.schoolKpi?.assessed,
    verify_url: null
  };

  let serialNo = null;
  const maxAttempts = 24;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    serialNo = formatSerialNo(tokens, scopeCode, seq);
    payload.verify_url = verifyUrlForSerial(serialNo);
    try {
      await query(
        `INSERT INTO merit_document_serials
         (institution_id, serial_no, scope_level, scope_grade, scope_stream, scope_learner_id, scope_admission,
          batch_id, batch_number, academic_year, term, exam_type, data_hash, payload_json,
          generated_by, generated_by_name, generated_by_role, print_ip, system_status, status)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'ACTIVE')`,
        [
          institutionId,
          serialNo,
          scope.level || "institution",
          scope.grade || null,
          scope.stream || null,
          options.learner_id || scope.learnerId || null,
          scope.admissionNo || null,
          batchId || null,
          report?.meta?.batch || null,
          report?.exam?.academicYear || null,
          report?.exam?.term || null,
          report?.exam?.examType || null,
          dataHash,
          JSON.stringify(payload),
          user.id || null,
          user.full_name || user.username || null,
          user.role || null,
          printIp,
          systemStatus
        ]
      );
      break;
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        console.warn(`[merit_document_serial] duplicate ${serialNo}, trying next sequence`);
        seq += 1;
        serialNo = null;
        continue;
      }
      console.error("[merit_document_serial]", err?.message || err);
      return null;
    }
  }

  if (!serialNo) {
    console.error("[merit_document_serial] could not allocate unique serial after retries");
    return null;
  }

  const qrDataUrl = await buildQrDataUrlForSerial(serialNo);
  return {
    serialNo,
    verifyUrl: verifyUrlForSerial(serialNo),
    dataHash,
    qrDataUrl,
    systemStatus
  };
}

async function supersedeBatchSerials(query, institutionId, batchId, newSerial) {
  if (!institutionId || !batchId) return;
  await ensureMeritSerialTable(query);
  await query(
    `UPDATE merit_document_serials
     SET status='SUPERSEDED', superseded_by_serial=?
     WHERE institution_id=? AND batch_id=? AND status='ACTIVE' AND serial_no<>?`,
    [newSerial || null, institutionId, batchId, newSerial || ""]
  ).catch(() => null);
}

async function getMeritDocumentVerification(query, serialNo) {
  await ensureMeritSerialTable(query);
  const rows = await query(
    `SELECT m.*, i.institution_name, i.institution_code, i.physical_address, i.email, i.phone
     FROM merit_document_serials m
     LEFT JOIN institutions i ON i.id = m.institution_id
     WHERE m.serial_no=? LIMIT 1`,
    [serialNo]
  ).catch(() => []);
  if (!rows.length) return null;
  const row = rows[0];
  let payload = row.payload_json;
  if (typeof payload === "string") {
    try { payload = JSON.parse(payload); } catch { payload = {}; }
  }
  return {
    serial_no: row.serial_no,
    institution_id: row.institution_id,
    status: row.status,
    superseded_by_serial: row.superseded_by_serial,
    institution: {
      name: row.institution_name,
      imis_code: row.institution_code,
      address: row.physical_address,
      email: row.email,
      phone: row.phone
    },
    batch_number: row.batch_number,
    academic_year: row.academic_year,
    term: row.term,
    exam_type: row.exam_type,
    scope_level: row.scope_level,
    scope_grade: row.scope_grade,
    scope_stream: row.scope_stream,
    scope_learner_id: row.scope_learner_id,
    generated_at: row.generated_at,
    generated_by_name: row.generated_by_name,
    generated_by_role: row.generated_by_role,
    print_ip: row.print_ip,
    system_status: row.system_status,
    data_hash: row.data_hash,
    payload
  };
}

module.exports = {
  hashReportData,
  verifyUrlForSerial,
  buildQrDataUrlForSerial,
  buildQrDataUrlForVerifyUrl,
  buildQrPngBufferForVerifyUrl,
  createMeritDocumentSerial,
  findActiveMeritSerial,
  supersedeBatchSerials,
  getMeritDocumentVerification,
  ensureMeritSerialTable
};
