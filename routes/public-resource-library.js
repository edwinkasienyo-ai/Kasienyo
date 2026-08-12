"use strict";

/**
 * Public Resource Library API — browse/download without auth; upload/approve for staff/SSD.
 */
const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const paths = require("../config/paths");
const { query } = require("../src/config/db");
const { auth, optionalAuth } = require("../src/middleware/auth");
const { generateOtpCode, sendTransactionalEmail } = require("../src/services/otpService");
const {
  verifyMpesaReceipt,
  validatePaymentAmount,
  validatePaybillAccount
} = require("../src/services/mpesaDarajaService");
function loadCatalogMatrixModule() {
  try {
    return require("../scripts/data/public-resource-catalog-matrix");
  } catch (err) {
    console.warn("[resource-store] catalog matrix module missing:", err?.message || err);
    return {
      buildCatalogEntries: () => [],
      GRADE_LEARNING_AREAS: {}
    };
  }
}
const catalogMatrix = loadCatalogMatrixModule();
const buildCatalogEntries = catalogMatrix.buildCatalogEntries || (() => []);
const {
  buildProtectedDownloadPdf,
  buildSsdMasterPdf,
  publicPdfPassword
} = require("../src/services/resourcePdfProtectService");
const paymentSvc = require("../src/services/resourceStorePaymentService");
const storeSession = require("../src/services/resourceStoreSessionService");
const { validateUploadedFiles } = require("../src/middleware/validateUploadedFiles");
const { DOCUMENT_MIME } = require("../src/services/uploadValidationService");
const { logResourceLibraryAccess } = require("../src/services/resourceStoreAccessLogService");

const REV = "rev009-paid-only-ssd-gate";
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_PASTE_CHARS = 500000;
const MIN_APPROVED_CATALOG = 200;
/** All public resources require payment — no free downloads. */
const MIN_RESOURCE_PRICE_KES = 100;

function effectiveResourcePrice(row) {
  return Math.max(MIN_RESOURCE_PRICE_KES, Number(row?.price_kes || 0));
}
const confirmRateMap = new Map();

const RESOURCE_TYPES = [
  "scheme_of_work",
  "lesson_plan",
  "lesson_notes",
  "record_of_work",
  "exam_paper",
  "revision_notes",
  "assessment_tool",
  "other"
];

const RESOURCE_TYPE_LABELS = {
  scheme_of_work: "Scheme of Work",
  lesson_plan: "Lesson Plan",
  lesson_notes: "Lesson Notes / Teacher Notes",
  record_of_work: "Record of Work",
  exam_paper: "Exam Paper",
  revision_notes: "Revision Notes",
  assessment_tool: "Assessment Tool",
  other: "Other"
};

/** Grouped categories for public filter dropdown */
const RESOURCE_TYPE_GROUPS = [
  {
    label: "Professional Documents",
    types: ["scheme_of_work", "lesson_plan", "record_of_work", "assessment_tool"]
  },
  {
    label: "Exam Papers",
    types: ["exam_paper"]
  },
  {
    label: "Teacher Notes",
    types: ["lesson_notes", "revision_notes"]
  },
  {
    label: "Other",
    types: ["other"]
  }
];

const SSD_ONLY_ROLE = "SUPER_SYSTEM_DEVELOPER";

function isSuperSystemDeveloper(user) {
  return clean(user?.role).toUpperCase() === SSD_ONLY_ROLE;
}

/** @deprecated use isSuperSystemDeveloper — SSD-only for resource store admin */
function isSsdOrAdmin(user) {
  return isSuperSystemDeveloper(user);
}

function rateLimitConfirm(req, email = "") {
  const key = `${req.ip || "unknown"}:${clean(email).toLowerCase()}`;
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 8;
  let bucket = confirmRateMap.get(key);
  if (!bucket || now - bucket.start > windowMs) {
    bucket = { start: now, count: 0 };
    confirmRateMap.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > maxAttempts) {
    const err = new Error("Too many payment confirmation attempts. Try again in 15 minutes.");
    err.status = 429;
    throw err;
  }
}

paths.ensureEnterpriseLayout();
const uploadDir = path.join(paths.resolveStorageRoot(), "public-resources");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

function clean(v) {
  return String(v ?? "").trim();
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

async function ensurePublicResourceTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS public_resource_library (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      resource_type ENUM(
        'scheme_of_work','lesson_plan','lesson_notes','record_of_work',
        'exam_paper','revision_notes','assessment_tool','other'
      ) NOT NULL DEFAULT 'other',
      document_subtype VARCHAR(64) NULL,
      title VARCHAR(500) NOT NULL,
      description TEXT NULL,
      file_path VARCHAR(1024) NOT NULL,
      file_name VARCHAR(255) NULL,
      mime_type VARCHAR(128) NULL,
      file_size BIGINT UNSIGNED NULL,
      price_kes DECIMAL(10,2) NOT NULL DEFAULT 0,
      grade VARCHAR(64) NULL,
      learning_area VARCHAR(128) NULL,
      term VARCHAR(32) NULL,
      academic_year VARCHAR(32) NULL,
      strand VARCHAR(255) NULL,
      sub_strand VARCHAR(255) NULL,
      pathway VARCHAR(64) NULL,
      section VARCHAR(64) NULL,
      is_approved TINYINT(1) NOT NULL DEFAULT 0,
      approved_by_user_id INT UNSIGNED NULL,
      approved_at DATETIME NULL,
      download_count INT UNSIGNED NOT NULL DEFAULT 0,
      uploaded_by_user_id INT UNSIGNED NULL,
      uploaded_by_institution_id INT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_prl_type (resource_type),
      KEY idx_prl_approved (is_approved),
      KEY idx_prl_grade (grade),
      KEY idx_prl_la (learning_area),
      KEY idx_prl_term (term),
      KEY idx_prl_year (academic_year),
      KEY idx_prl_subtype (document_subtype),
      KEY idx_prl_inst (uploaded_by_institution_id),
      KEY idx_prl_filters (is_approved, resource_type, grade, learning_area, term, academic_year)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  try {
    await query(`ALTER TABLE public_resource_library ADD COLUMN price_kes DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER file_size`);
  } catch (_) {
    /* column exists */
  }
}

async function ensureStoreSchema() {
  await ensurePublicResourceTable();
  await paymentSvc.ensurePaymentRequestTables();
  await query(`
    CREATE TABLE IF NOT EXISTS public_resource_store_config (
      id TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
      mpesa_paybill VARCHAR(32) NULL,
      mpesa_account VARCHAR(64) NULL,
      bank_name VARCHAR(128) NULL,
      bank_account VARCHAR(64) NULL,
      bank_branch VARCHAR(128) NULL,
      support_email VARCHAR(128) NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await query(`
    CREATE TABLE IF NOT EXISTS public_resource_customers (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(255) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(255) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_prc_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await query(`
    CREATE TABLE IF NOT EXISTS public_resource_orders (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      customer_id BIGINT UNSIGNED NOT NULL,
      resource_id BIGINT UNSIGNED NOT NULL,
      amount_kes DECIMAL(10,2) NOT NULL DEFAULT 0,
      status ENUM('pending','paid','failed','cancelled') NOT NULL DEFAULT 'pending',
      payment_method ENUM('mpesa','bank','free') NOT NULL DEFAULT 'mpesa',
      mpesa_receipt VARCHAR(64) NULL,
      bank_reference VARCHAR(64) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      paid_at DATETIME NULL,
      KEY idx_pro_customer (customer_id),
      KEY idx_pro_resource (resource_id),
      KEY idx_pro_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  for (const sql of [
    `ALTER TABLE public_resource_customers ADD COLUMN email_verified TINYINT(1) NOT NULL DEFAULT 0 AFTER full_name`,
    `ALTER TABLE public_resource_customers ADD COLUMN verification_code VARCHAR(16) NULL AFTER email_verified`,
    `ALTER TABLE public_resource_customers ADD COLUMN verification_expires_at DATETIME NULL AFTER verification_code`,
    `ALTER TABLE public_resource_customers ADD COLUMN wallet_balance DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER verification_expires_at`,
    `ALTER TABLE public_resource_customers ADD COLUMN fraud_flag TINYINT(1) NOT NULL DEFAULT 0 AFTER wallet_balance`,
    `ALTER TABLE public_resource_customers ADD COLUMN fraud_attempts INT UNSIGNED NOT NULL DEFAULT 0 AFTER fraud_flag`,
    `ALTER TABLE public_resource_customers ADD COLUMN mobile_number VARCHAR(30) NULL AFTER full_name`
  ]) {
    try { await query(sql); } catch (_) { /* column exists */ }
  }
  await query(`
    CREATE TABLE IF NOT EXISTS public_resource_wallet_transactions (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      customer_id BIGINT UNSIGNED NOT NULL,
      txn_type ENUM('topup','purchase','refund') NOT NULL DEFAULT 'topup',
      amount_kes DECIMAL(12,2) NOT NULL DEFAULT 0,
      balance_after DECIMAL(12,2) NOT NULL DEFAULT 0,
      mpesa_receipt VARCHAR(64) NULL,
      resource_id BIGINT UNSIGNED NULL,
      order_id BIGINT UNSIGNED NULL,
      note VARCHAR(255) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_wallet_customer (customer_id),
      KEY idx_wallet_receipt (mpesa_receipt)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  try {
    await query(`CREATE UNIQUE INDEX uq_wallet_mpesa_receipt ON public_resource_wallet_transactions (mpesa_receipt)`);
  } catch (_) { /* index exists or null duplicates */ }
  try {
    await query(`CREATE UNIQUE INDEX uq_pro_mpesa_receipt ON public_resource_orders (mpesa_receipt)`);
  } catch (_) { /* index exists or null duplicates */ }
  try {
    await query(`CREATE UNIQUE INDEX uq_pro_bank_reference ON public_resource_orders (bank_reference)`);
  } catch (_) { /* index exists */ }
  await query(
    `UPDATE public_resource_library SET price_kes = GREATEST(price_kes, ?) WHERE price_kes < ?`,
    [MIN_RESOURCE_PRICE_KES, MIN_RESOURCE_PRICE_KES]
  ).catch(() => null);
  await query(`
    CREATE TABLE IF NOT EXISTS public_resource_users (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(255) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(255) NULL,
      mobile_number VARCHAR(30) NULL,
      email_verified TINYINT(1) NOT NULL DEFAULT 0,
      wallet_balance DECIMAL(12,2) NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_pru_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await query(`
    CREATE TABLE IF NOT EXISTS resource_purchases (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      resource_id BIGINT UNSIGNED NOT NULL,
      amount_kes DECIMAL(10,2) NOT NULL DEFAULT 0,
      status ENUM('pending','paid','failed','cancelled') NOT NULL DEFAULT 'pending',
      payment_method ENUM('mpesa','bank','wallet','free') NOT NULL DEFAULT 'mpesa',
      mpesa_receipt VARCHAR(64) NULL,
      bank_reference VARCHAR(64) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      paid_at DATETIME NULL,
      KEY idx_rp_user (user_id),
      KEY idx_rp_resource (resource_id),
      KEY idx_rp_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  for (const sql of [
    `ALTER TABLE public_resource_store_config ADD COLUMN mpesa_phone VARCHAR(32) NULL AFTER mpesa_account`,
    `ALTER TABLE public_resource_store_config ADD COLUMN mpesa_business_number VARCHAR(32) NULL AFTER mpesa_phone`,
    `ALTER TABLE public_resource_store_config ADD COLUMN bank_swift VARCHAR(32) NULL AFTER bank_branch`,
    `ALTER TABLE public_resource_store_config ADD COLUMN secondary_support_email VARCHAR(128) NULL AFTER support_email`
  ]) {
    try { await query(sql); } catch (_) { /* column exists */ }
  }
  const cfg = await query(`SELECT id FROM public_resource_store_config WHERE id = 1 LIMIT 1`);
  if (!cfg.length) {
    try {
      await query(
        `INSERT INTO public_resource_store_config (id, mpesa_paybill, mpesa_account, bank_name, bank_account, bank_branch, support_email, secondary_support_email)
         VALUES (1, '522522', 'THEIMIS', 'Equity Bank', '0123456789', 'Nairobi — Kenyatta Avenue', 'support@theimis.com', 'edwinkasienyo@gmail.com')`
      );
    } catch (err) {
      const msg = String(err?.message || "");
      if (!msg.includes("Duplicate") && err?.code !== "ER_DUP_ENTRY") throw err;
    }
  } else {
    await query(
      `UPDATE public_resource_store_config SET
         support_email = COALESCE(NULLIF(TRIM(support_email), ''), 'support@theimis.com'),
         secondary_support_email = COALESCE(NULLIF(TRIM(secondary_support_email), ''), 'edwinkasienyo@gmail.com')
       WHERE id = 1`
    );
  }
}

function storeJwtSecret() {
  const explicit = clean(process.env.JWT_SECRET);
  if (explicit) return explicit;
  if (process.env.NODE_ENV !== "production") return "iims-dev-insecure-secret-change-in-production";
  return "";
}

function signStoreCustomer(customer) {
  return jwt.sign(
    { type: "public_store_customer", id: customer.id, email: customer.email },
    storeJwtSecret(),
    { expiresIn: "30d" }
  );
}

function readStoreCustomer(req) {
  const hdr = clean(req.headers.authorization);
  const token = hdr.startsWith("Bearer ") ? hdr.slice(7) : clean(req.query.access_token);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, storeJwtSecret());
    if (payload?.type !== "public_store_customer") return null;
    return payload;
  } catch (_) {
    return null;
  }
}

function requireActiveStoreCustomer(req, res) {
  const customer = readStoreCustomer(req);
  if (!customer?.id) {
    res.status(401).json({ error: "Login required.", rev: REV });
    return null;
  }
  const sid = storeSession.sessionIdFromCustomer(customer);
  if (storeSession.isSessionExpired(sid)) {
    storeSession.clearSession(sid);
    res.status(401).json({
      error: "Session expired due to inactivity. Please log in again.",
      session_expired: true,
      rev: REV
    });
    return null;
  }
  storeSession.touchSession(sid);
  return customer;
}

async function customerHasPaidAccess(customerId, resourceId) {
  return paymentSvc.customerHasApprovedAccess(customerId, resourceId);
}

async function getCustomerWalletBalance(customerId) {
  const rows = await query(
    `SELECT wallet_balance FROM public_resource_customers WHERE id = ? LIMIT 1`,
    [customerId]
  );
  return Number(rows[0]?.wallet_balance || 0);
}

async function receiptAlreadyUsed(receiptNorm) {
  if (!receiptNorm) return false;
  const orderDup = await query(
    `SELECT id FROM public_resource_orders
     WHERE status = 'paid' AND (UPPER(mpesa_receipt) = ? OR UPPER(bank_reference) = ?) LIMIT 1`,
    [receiptNorm, receiptNorm]
  );
  if (orderDup.length) return true;
  const walletDup = await query(
    `SELECT id FROM public_resource_wallet_transactions
     WHERE UPPER(mpesa_receipt) = ? LIMIT 1`,
    [receiptNorm]
  );
  return walletDup.length > 0;
}

async function creditCustomerWallet(customerId, amountKes, receipt, note = "M-Pesa top-up") {
  const amount = Math.max(0, Number(amountKes || 0));
  if (amount <= 0) throw new Error("Top-up amount must be greater than zero.");
  const receiptNorm = clean(receipt).toUpperCase();
    if (!receiptNorm) throw new Error("M-Pesa receipt code required.");
  if (!paymentSvc.isPlausiblePaymentReference(receiptNorm)) {
      const err = new Error("Enter a valid M-Pesa confirmation code from your SMS.");
      err.code = "INVALID_RECEIPT";
      throw err;
    }
    if (await receiptAlreadyUsed(receiptNorm)) {
    const err = new Error(fraudWarningMessage());
    err.code = "FRAUD_RECEIPT";
    throw err;
  }
  const cfgRows = await query(
    `SELECT mpesa_paybill, mpesa_account, mpesa_phone, mpesa_business_number FROM public_resource_store_config WHERE id = 1 LIMIT 1`
  );
  const cfg = cfgRows[0] || {};
  const verification = await verifyMpesaReceipt({
    receipt: receiptNorm,
    expectedAmount: amount,
    expectedPaybill: cfg.mpesa_paybill,
    expectedAccount: cfg.mpesa_account || cfg.mpesa_phone
  });
  if (!verification.verified) {
    const err = new Error(verification.message || "Invalid M-Pesa code. Check the code and try again.");
    err.code = "INVALID_RECEIPT";
    throw err;
  }
  const amountCheck = validatePaymentAmount(verification.amount ?? amount, amount);
  if (!amountCheck.ok) throw new Error(amountCheck.message);
  const acctCheck = validatePaybillAccount(verification.account, cfg);
  if (!acctCheck.ok) throw new Error(acctCheck.message);

  const balanceBefore = await getCustomerWalletBalance(customerId);
  const balanceAfter = balanceBefore + amount;
  await query(
    `UPDATE public_resource_customers SET wallet_balance = ? WHERE id = ?`,
    [balanceAfter, customerId]
  );
  await query(
    `INSERT INTO public_resource_wallet_transactions
      (customer_id, txn_type, amount_kes, balance_after, mpesa_receipt, note)
     VALUES (?, 'topup', ?, ?, ?, ?)`,
    [customerId, amount, balanceAfter, receiptNorm, note]
  );
  return { balance_before: balanceBefore, balance_after: balanceAfter, amount_kes: amount };
}

async function purchaseResourceWithWallet(customerId, resourceId) {
  const resources = await query(
    `SELECT id, title, price_kes, is_approved FROM public_resource_library WHERE id = ? LIMIT 1`,
    [resourceId]
  );
  const resource = resources[0];
  if (!resource?.is_approved) throw new Error("Resource not found.");
  const price = Math.max(100, Number(resource.price_kes || 0));
  if (price <= 0) {
    throw new Error("All resources require payment. Contact support if you see a free item.");
  }
  if (await customerHasPaidAccess(customerId, resourceId)) {
    return { status: "paid", amount_kes: price, resource, paid_via: "existing" };
  }
  const balance = await getCustomerWalletBalance(customerId);
  if (balance < price) {
    const err = new Error(`Insufficient wallet balance. You have KES ${balance.toFixed(0)} but need KES ${price.toFixed(0)}.`);
    err.code = "INSUFFICIENT_BALANCE";
    err.wallet_balance = balance;
    err.amount_required = price;
    throw err;
  }
  const balanceAfter = balance - price;
  const orderResult = await query(
    `INSERT INTO public_resource_orders (customer_id, resource_id, amount_kes, status, payment_method, paid_at)
     VALUES (?, ?, ?, 'paid', 'mpesa', NOW())`,
    [customerId, resourceId, price]
  );
  await query(`UPDATE public_resource_customers SET wallet_balance = ? WHERE id = ?`, [balanceAfter, customerId]);
  await query(
    `INSERT INTO public_resource_wallet_transactions
      (customer_id, txn_type, amount_kes, balance_after, resource_id, order_id, note)
     VALUES (?, 'purchase', ?, ?, ?, ?, ?)`,
    [customerId, -price, balanceAfter, resourceId, orderResult.insertId, `Purchase: ${resource.title}`]
  );
  return {
    status: "paid",
    order_id: orderResult.insertId,
    amount_kes: price,
    resource,
    paid_via: "wallet",
    wallet_balance: balanceAfter
  };
}

async function ensureTerm3Catalog() {
  await query(
    `UPDATE public_resource_library
     SET term = 'Term 3',
         title = REPLACE(REPLACE(title, 'Term 1', 'Term 3'), 'Term 2', 'Term 3'),
         description = REPLACE(REPLACE(COALESCE(description, ''), 'Term 1', 'Term 3'), 'Term 2', 'Term 3')
     WHERE is_approved = 1
       AND (term IS NULL OR term <> 'Term 3'
            OR title LIKE '%Term 1%' OR title LIKE '%Term 2%'
            OR description LIKE '%Term 1%' OR description LIKE '%Term 2%')`
  );
}

async function flagCustomerFraud(customerId, reason = "Suspected payment fraud") {
  if (!customerId) return;
  await query(
    `UPDATE public_resource_customers SET fraud_attempts = fraud_attempts + 1, fraud_flag = 1 WHERE id = ?`,
    [customerId]
  );
  console.warn(`[resource-store] fraud flag customer ${customerId}: ${reason}`);
}

function fraudWarningMessage() {
  return "This M-Pesa code is invalid or has already been used. Your account may be flagged and suspended due to suspected fraud.";
}

async function seedDefaultResourcesIfEmpty() {
  await ensureTerm3Catalog();
  const countRows = await query(`SELECT COUNT(*) AS c FROM public_resource_library WHERE is_approved = 1`);
  const current = Number(countRows[0]?.c || 0);
  if (current >= MIN_APPROVED_CATALOG) return;

  const samples = buildCatalogEntries("2026");
  for (const sample of samples) {
    if (Number((await query(`SELECT COUNT(*) AS c FROM public_resource_library WHERE is_approved = 1`))[0]?.c || 0) >= MIN_APPROVED_CATALOG) {
      break;
    }
    const exists = await query(`SELECT id FROM public_resource_library WHERE title = ? LIMIT 1`, [sample.title]);
    if (exists.length) continue;

    const absFile = path.join(uploadDir, sample.file_name);
    if (!fs.existsSync(absFile)) {
      const body = `${sample.title}\n\n${sample.description}\n\nTHE-IMIS Public Resource Library.\n`;
      fs.writeFileSync(absFile, body, "utf8");
    }
    const relPath = path.join("public-resources", sample.file_name);
    await query(
      `INSERT INTO public_resource_library
        (resource_type, document_subtype, title, description, file_path, file_name, mime_type, file_size,
         price_kes, grade, learning_area, term, academic_year, is_approved, approved_at, download_count)
       VALUES (?, ?, ?, ?, ?, ?, 'text/plain', ?, ?, ?, ?, ?, ?, 1, NOW(), ?)`,
      [
        sample.resource_type,
        sample.document_subtype || null,
        sample.title,
        sample.description,
        relPath,
        sample.file_name,
        fs.statSync(absFile).size,
        sample.price_kes ?? 0,
        sample.grade,
        sample.learning_area,
        sample.term,
        sample.academic_year,
        Math.floor(Math.random() * 20)
      ]
    );
  }
}

let seedBackgroundPromise = null;

/** Seed catalog in background so browse/filters respond immediately. */
function scheduleSeedIfNeeded() {
  if (seedBackgroundPromise) return seedBackgroundPromise;
  seedBackgroundPromise = seedDefaultResourcesIfEmpty().catch((err) => {
    console.warn("[resource-store] background seed failed:", err?.message || err);
  }).finally(() => {
    seedBackgroundPromise = null;
  });
  return seedBackgroundPromise;
}

async function insertPublishedResource(row, user) {
  const result = await query(
    `INSERT INTO public_resource_library
      (resource_type, document_subtype, title, description, file_path, file_name, mime_type, file_size,
       price_kes, grade, learning_area, term, academic_year, strand, sub_strand, pathway, section,
       uploaded_by_user_id, uploaded_by_institution_id, is_approved, approved_by_user_id, approved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, NOW())`,
    [
      row.resource_type,
      row.document_subtype || null,
      row.title,
      row.description || null,
      row.file_path,
      row.file_name,
      row.mime_type || "text/plain",
      row.file_size || null,
      Math.max(0, Number(row.price_kes || 0)),
      row.grade || null,
      row.learning_area || null,
      row.term || null,
      row.academic_year || null,
      row.strand || null,
      row.sub_strand || null,
      row.pathway || null,
      row.section || null,
      Number(user?.id || 0) || null,
      Number(user?.institution_id || 0) || null,
      Number(user?.id || 0) || null
    ]
  );
  return result.insertId;
}

function buildFilterClause(queryParams) {
  const clauses = ["is_approved = 1"];
  const params = [];
  const filters = [
    ["resource_type", queryParams.resource_type],
    ["grade", queryParams.grade],
    ["learning_area", queryParams.learning_area],
    ["term", queryParams.term],
    ["academic_year", queryParams.academic_year],
    ["document_subtype", queryParams.document_subtype],
    ["strand", queryParams.strand],
    ["sub_strand", queryParams.sub_strand]
  ];
  filters.forEach(([col, val]) => {
    const v = clean(val);
    if (v) {
      clauses.push(`${col} = ?`);
      params.push(v);
    }
  });
  const q = clean(queryParams.q);
  if (q) {
    clauses.push("(title LIKE ? OR description LIKE ?)");
    params.push(`%${q}%`, `%${q}%`);
  }
  return { where: clauses.join(" AND "), params };
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_, __, cb) => cb(null, uploadDir),
    filename: (_, file, cb) => {
      const safe = String(file.originalname || "resource").replace(/[^a-zA-Z0-9._-]/g, "_");
      cb(null, `${Date.now()}-${safe}`);
    }
  }),
  limits: { fileSize: MAX_UPLOAD_BYTES }
});

const router = express.Router();

router.get(
  "/api/public/resource-library/filters",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    scheduleSeedIfNeeded();
    const cols = ["resource_type", "grade", "learning_area", "term", "academic_year", "document_subtype", "strand", "sub_strand"];
    const filters = {};
    const gradeFilter = clean(req.query.grade);
    for (const col of cols) {
      let sql = `SELECT DISTINCT ${col} AS v FROM public_resource_library
         WHERE is_approved = 1 AND ${col} IS NOT NULL AND ${col} <> ''`;
      const params = [];
      if (gradeFilter && col !== "grade") {
        sql += " AND grade = ?";
        params.push(gradeFilter);
      }
      sql += ` ORDER BY ${col}`;
      const rows = await query(sql, params);
      filters[col] = rows.map((r) => r.v).filter(Boolean);
    }
    const gradeLaRows = await query(
      `SELECT grade, learning_area FROM public_resource_library
       WHERE is_approved = 1 AND grade IS NOT NULL AND grade <> ''
         AND learning_area IS NOT NULL AND learning_area <> ''
       GROUP BY grade, learning_area ORDER BY grade, learning_area`
    );
    const gradeLearningAreas = {};
    gradeLaRows.forEach((r) => {
      const g = clean(r.grade);
      const la = clean(r.learning_area);
      if (!g || !la) return;
      if (!gradeLearningAreas[g]) gradeLearningAreas[g] = [];
      if (!gradeLearningAreas[g].includes(la)) gradeLearningAreas[g].push(la);
    });
    const dbTypes = filters.resource_type || [];
    const resourceTypes = [...new Set([...RESOURCE_TYPES, ...dbTypes])];
    res.json({
      filters,
      grade_learning_areas: gradeLearningAreas,
      resource_types: resourceTypes,
      resource_type_labels: RESOURCE_TYPE_LABELS,
      resource_type_groups: RESOURCE_TYPE_GROUPS,
      rev: REV
    });
  })
);

router.get(
  "/api/public/resource-library",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    scheduleSeedIfNeeded();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const offset = (page - 1) * limit;
    const { where, params } = buildFilterClause(req.query);
    const sortKey = String(req.query.sort || "recent").toLowerCase();
    const orderSql = sortKey === "downloads"
      ? "ORDER BY download_count DESC, created_at DESC"
      : "ORDER BY created_at DESC";

    const countRows = await query(
      `SELECT COUNT(*) AS total FROM public_resource_library WHERE ${where}`,
      params
    );
    const total = Number(countRows[0]?.total || 0);

    const rows = await query(
      `SELECT id, resource_type, document_subtype, title, description, grade, learning_area,
              term, academic_year, strand, sub_strand, pathway, section, file_name, mime_type,
              file_size, price_kes, download_count, created_at
       FROM public_resource_library
       WHERE ${where}
       ${orderSql}
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    res.json({
      rows,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
      rev: REV
    });
  })
);

router.get(
  "/api/public/resource-library/:id/download",
  optionalAuth,
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const id = Number(req.params.id || 0);
    if (!id) return res.status(400).json({ error: "Resource id required." });

    const rows = await query(
      `SELECT id, title, file_path, file_name, mime_type, is_approved, price_kes
       FROM public_resource_library WHERE id = ? LIMIT 1`,
      [id]
    );
    const row = rows[0];
    if (!row || !row.is_approved) {
      return res.status(404).json({ error: "Resource not found or not approved." });
    }

    const ssdBypass = isSsdOrAdmin(req.user);
    const price = effectiveResourcePrice(row);
    const customer = readStoreCustomer(req);
    if (!ssdBypass) {
      if (!customer?.id) {
        return res.status(402).json({
          error: "Create an account, pay, and wait for Service Provider verification before downloading.",
          price_kes: price,
          rev: REV
        });
      }
      const sid = storeSession.sessionIdFromCustomer(customer);
      if (storeSession.isSessionExpired(sid)) {
        storeSession.clearSession(sid);
        return res.status(401).json({
          error: "Session expired due to inactivity. Please log in again.",
          session_expired: true,
          rev: REV
        });
      }
      storeSession.touchSession(sid);
      const paid = await customerHasPaidAccess(customer.id, id);
      if (!paid) {
        return res.status(402).json({
          error: "Payment not yet approved. Wait for Service Provider (SSD) verification email.",
          price_kes: price,
          rev: REV
        });
      }
    }

    const absPath = path.isAbsolute(row.file_path)
      ? row.file_path
      : path.join(paths.resolveStorageRoot(), row.file_path.replace(/^storage[\\/]/, ""));

    if (!fs.existsSync(absPath)) {
      return res.status(404).json({ error: "File not found on server." });
    }

    await query(`UPDATE public_resource_library SET download_count = download_count + 1 WHERE id = ?`, [id]);
    if (customer?.id) {
      await paymentSvc.markResourceDownloaded(customer.id, id);
      await logResourceLibraryAccess({
        customerPayload: customer,
        documentTitle: row.title,
        resourceId: id
      }).catch(() => null);
    }

    const baseName = (clean(row.title) || clean(row.file_name) || "resource")
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .slice(0, 80);
    const pdfName = `${baseName}.pdf`;

    if (ssdBypass) {
      const masterBuf = await buildSsdMasterPdf(absPath, row);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${pdfName.replace(/"/g, "")}"`);
      return res.send(masterBuf);
    }

    const protectedBuf = await buildProtectedDownloadPdf(absPath, row);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${pdfName.replace(/"/g, "")}"`);
    res.setHeader("X-IMIS-PDF-Read-Only", "1");
    res.setHeader("X-IMIS-PDF-Notice", "Unauthorized conversion, editing, extraction, or AI repurposing is prohibited.");
    return res.send(protectedBuf);
  })
);

router.post(
  "/api/resource-library/upload",
  auth,
  upload.single("file"),
  validateUploadedFiles({ allowedMime: DOCUMENT_MIME, maxBytes: MAX_UPLOAD_BYTES }),
  asyncHandler(async (req, res) => {
    await ensurePublicResourceTable();
    if (!req.file) return res.status(400).json({ error: "File is required." });

    const resourceType = clean(req.body.resource_type || "other");
    if (!RESOURCE_TYPES.includes(resourceType)) {
      return res.status(400).json({ error: "Invalid resource_type." });
    }

    const title = clean(req.body.title) || clean(req.file.originalname) || "Untitled";
    const relPath = path.join("public-resources", req.file.filename);

    const result = await query(
      `INSERT INTO public_resource_library
        (resource_type, document_subtype, title, description, file_path, file_name, mime_type, file_size,
         grade, learning_area, term, academic_year, strand, sub_strand, pathway, section,
         uploaded_by_user_id, uploaded_by_institution_id, is_approved)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        resourceType,
        clean(req.body.document_subtype) || null,
        title,
        clean(req.body.description) || null,
        relPath,
        clean(req.file.originalname) || req.file.filename,
        req.file.mimetype || null,
        Number(req.file.size || 0) || null,
        clean(req.body.grade) || null,
        clean(req.body.learning_area) || null,
        clean(req.body.term) || null,
        clean(req.body.academic_year) || null,
        clean(req.body.strand) || null,
        clean(req.body.sub_strand) || null,
        clean(req.body.pathway) || null,
        clean(req.body.section) || null,
        Number(req.user?.id || 0) || null,
        Number(req.user?.institution_id || 0) || null
      ]
    );

    res.status(201).json({ id: result.insertId, message: "Upload submitted for approval.", rev: REV });
  })
);

router.post(
  "/api/resource-library/ssd-publish",
  auth,
  upload.single("file"),
  validateUploadedFiles({ allowedMime: DOCUMENT_MIME, maxBytes: MAX_UPLOAD_BYTES }),
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }

    const resourceType = clean(req.body.resource_type || "other");
    if (!RESOURCE_TYPES.includes(resourceType)) {
      return res.status(400).json({ error: "Invalid resource_type." });
    }

    const pasteContent = clean(req.body.paste_content);
    const title = clean(req.body.title) || "Untitled Resource";
    let relPath;
    let fileName;
    let mimeType = "text/plain";
    let fileSize = 0;

    if (req.file) {
      relPath = path.join("public-resources", req.file.filename);
      fileName = clean(req.file.originalname) || req.file.filename;
      mimeType = req.file.mimetype || "application/octet-stream";
      fileSize = Number(req.file.size || 0);
    } else if (pasteContent) {
      if (pasteContent.length > MAX_PASTE_CHARS) {
        return res.status(400).json({ error: `Paste content exceeds ${MAX_PASTE_CHARS} characters.` });
      }
      const safeName = `${Date.now()}-${String(title).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 60)}.txt`;
      const absFile = path.join(uploadDir, safeName);
      fs.writeFileSync(absFile, pasteContent, "utf8");
      relPath = path.join("public-resources", safeName);
      fileName = safeName;
      fileSize = Buffer.byteLength(pasteContent, "utf8");
    } else {
      return res.status(400).json({ error: "Upload a file (PDF, Word, Excel) or paste document content." });
    }

    const id = await insertPublishedResource(
      {
        resource_type: resourceType,
        document_subtype: clean(req.body.document_subtype) || null,
        title,
        description: clean(req.body.description) || null,
        file_path: relPath,
        file_name: fileName,
        mime_type: mimeType,
        file_size: fileSize,
        price_kes: Math.max(0, Number(req.body.price_kes || 0)),
        grade: clean(req.body.grade) || null,
        learning_area: clean(req.body.learning_area) || null,
        term: clean(req.body.term) || null,
        academic_year: clean(req.body.academic_year) || "2026",
        strand: clean(req.body.strand) || null,
        sub_strand: clean(req.body.sub_strand) || null
      },
      req.user
    );

    res.status(201).json({ id, message: "Resource published to public library.", rev: REV });
  })
);

router.get(
  "/api/resource-library/catalog-matrix",
  auth,
  asyncHandler(async (req, res) => {
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }
    res.json({
      grades: Object.keys(catalogMatrix.GRADE_LEARNING_AREAS || {}),
      grade_learning_areas: catalogMatrix.GRADE_LEARNING_AREAS || {},
      resource_types: RESOURCE_TYPES,
      resource_type_labels: RESOURCE_TYPE_LABELS,
      rev: REV
    });
  })
);

router.get(
  "/api/resource-library/pending",
  auth,
  asyncHandler(async (req, res) => {
    await ensurePublicResourceTable();
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }

    const rows = await query(
      `SELECT id, resource_type, document_subtype, title, description, grade, learning_area,
              term, academic_year, strand, sub_strand, file_name, uploaded_by_user_id,
              uploaded_by_institution_id, created_at
       FROM public_resource_library
       WHERE is_approved = 0
       ORDER BY created_at ASC`
    );
    res.json({ rows, rev: REV });
  })
);

router.post(
  "/api/resource-library/:id/approve",
  auth,
  asyncHandler(async (req, res) => {
    await ensurePublicResourceTable();
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }

    const id = Number(req.params.id || 0);
    if (!id) return res.status(400).json({ error: "Resource id required." });

    const result = await query(
      `UPDATE public_resource_library
       SET is_approved = 1, approved_by_user_id = ?, approved_at = NOW()
       WHERE id = ? AND is_approved = 0`,
      [Number(req.user?.id || 0) || null, id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ error: "Pending resource not found." });
    }

    res.json({ id, message: "Resource approved and published.", rev: REV });
  })
);

router.get(
  "/api/public/resource-store/config",
  asyncHandler(async (_req, res) => {
    await ensureStoreSchema();
    const rows = await query(
      `SELECT mpesa_paybill, mpesa_account, mpesa_phone, mpesa_business_number,
              bank_name, bank_account, bank_branch, bank_swift, support_email
       FROM public_resource_store_config WHERE id = 1 LIMIT 1`
    );
    const cfg = rows[0] || {};
    res.json({
      config: cfg,
      payment: paymentSvc.buildPaymentInstructions(cfg),
      rev: REV
    });
  })
);

router.get(
  "/api/public/resource-store/session",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const customer = readStoreCustomer(req);
    if (!customer?.id) return res.status(401).json({ error: "Not signed in.", rev: REV });
    const rows = await query(
      `SELECT id, email, full_name, email_verified FROM public_resource_customers WHERE id = ? LIMIT 1`,
      [customer.id]
    );
    const row = rows[0];
    if (!row?.email_verified) {
      return res.status(403).json({ error: "Email not verified.", needs_verification: true, email: row?.email, rev: REV });
    }
    const balance = await getCustomerWalletBalance(customer.id);
    res.json({
      customer: { id: row.id, email: row.email, full_name: row.full_name },
      wallet_balance: balance,
      rev: REV
    });
  })
);

router.get(
  "/api/resource-library/store-config",
  auth,
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    if (!isSuperSystemDeveloper(req.user)) return res.status(403).json({ error: "Super System Developer access required." });
    const rows = await query(
      `SELECT mpesa_paybill, mpesa_account, mpesa_phone, mpesa_business_number,
              bank_name, bank_account, bank_branch, bank_swift, support_email
       FROM public_resource_store_config WHERE id = 1 LIMIT 1`
    );
    res.json({ config: rows[0] || {}, rev: REV });
  })
);

router.get(
  "/api/resource-library/approved",
  auth,
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    await ensureTerm3Catalog();
    if (!isSuperSystemDeveloper(req.user)) return res.status(403).json({ error: "Super System Developer access required." });
    const rows = await query(
      `SELECT id, resource_type, document_subtype, title, grade, learning_area, term, academic_year,
              price_kes, download_count, created_at
       FROM public_resource_library
       WHERE is_approved = 1
       ORDER BY created_at DESC
       LIMIT 500`
    );
    res.json({ rows, rev: REV });
  })
);

router.put(
  "/api/resource-library/store-config",
  auth,
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    if (!isSuperSystemDeveloper(req.user)) return res.status(403).json({ error: "Super System Developer access required." });
    const b = req.body || {};
    await query(
      `UPDATE public_resource_store_config SET
        mpesa_paybill = ?, mpesa_account = ?, mpesa_phone = ?, mpesa_business_number = ?,
        bank_name = ?, bank_account = ?, bank_branch = ?, bank_swift = ?, support_email = ?, secondary_support_email = ?
       WHERE id = 1`,
      [
        clean(b.mpesa_paybill) || null,
        clean(b.mpesa_account) || null,
        clean(b.mpesa_phone) || null,
        clean(b.mpesa_business_number) || null,
        clean(b.bank_name) || null,
        clean(b.bank_account) || null,
        clean(b.bank_branch) || null,
        clean(b.bank_swift) || null,
        clean(b.support_email) || "support@theimis.com",
        clean(b.secondary_support_email) || "edwinkasienyo@gmail.com"
      ]
    );
    res.json({ message: "Store payment settings updated.", rev: REV });
  })
);

router.patch(
  "/api/resource-library/:id/pricing",
  auth,
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    if (!isSuperSystemDeveloper(req.user)) return res.status(403).json({ error: "Super System Developer access required." });
    const id = Number(req.params.id || 0);
    const price = Math.max(0, Number(req.body?.price_kes || 0));
    const result = await query(`UPDATE public_resource_library SET price_kes = ? WHERE id = ?`, [price, id]);
    if (!result.affectedRows) return res.status(404).json({ error: "Resource not found." });
    res.json({ id, price_kes: price, message: "Price updated.", rev: REV });
  })
);

router.post(
  "/api/public/resource-store/register",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const email = clean(req.body?.email).toLowerCase();
    const password = clean(req.body?.password);
    const fullName = clean(req.body?.full_name);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "A valid email address is required." });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }
    const hash = await bcrypt.hash(password, 10);
    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const existingRows = await query(
      `SELECT id, email, email_verified FROM public_resource_customers WHERE email = ? LIMIT 1`,
      [email]
    );
    const existing = existingRows[0];
    if (existing?.email_verified) {
      return res.status(409).json({ error: "An account with this email already exists. Please log in." });
    }

    let customerId;
    if (existing && !existing.email_verified) {
      await query(
        `UPDATE public_resource_customers
         SET password_hash = ?, full_name = ?, verification_code = ?, verification_expires_at = ?
         WHERE id = ?`,
        [hash, fullName || null, code, expiresAt, existing.id]
      );
      customerId = existing.id;
    } else {
      try {
        const result = await query(
          `INSERT INTO public_resource_customers
            (email, password_hash, full_name, email_verified, verification_code, verification_expires_at)
           VALUES (?, ?, ?, 0, ?, ?)`,
          [email, hash, fullName || null, code, expiresAt]
        );
        customerId = result.insertId;
      } catch (err) {
        const msg = String(err?.message || "");
        if (msg.includes("uq_prc_email") || (msg.includes("Duplicate") && msg.toLowerCase().includes("email"))) {
          return res.status(409).json({ error: "An account with this email already exists. Please log in." });
        }
        throw err;
      }
    }

    try {
      await sendTransactionalEmail({
        to: email,
        subject: "THE-IMIS — verify your email",
        text: `Your verification code is ${code}. It expires in 15 minutes.`,
        html: `<p>Your verification code is <strong>${code}</strong>.</p><p>It expires in 15 minutes.</p>`
      });
    } catch (mailErr) {
      if (process.env.NODE_ENV !== "production") {
        console.info(`[resource-store] verification code for ${email}: ${code} (email dispatch failed: ${mailErr?.message || mailErr})`);
      }
    }
    res.status(201).json({
      needs_verification: true,
      customer_id: customerId,
      email,
      message: "Verification code sent to your email. Enter it to activate your account.",
      rev: REV
    });
  })
);

router.post(
  "/api/public/resource-store/verify-email",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const email = clean(req.body?.email).toLowerCase();
    const code = clean(req.body?.code);
    if (!email || !code) {
      return res.status(400).json({ error: "Email and verification code required." });
    }
    const rows = await query(
      `SELECT id, email, full_name, email_verified, verification_code, verification_expires_at
       FROM public_resource_customers WHERE email = ? LIMIT 1`,
      [email]
    );
    const row = rows[0];
    if (!row) return res.status(404).json({ error: "Account not found." });
    if (row.email_verified) {
      return res.json({
        token: signStoreCustomer(row),
        customer: { id: row.id, email: row.email, full_name: row.full_name },
        message: "Email already verified.",
        rev: REV
      });
    }
    if (clean(row.verification_code) !== code) {
      return res.status(400).json({ error: "Invalid verification code." });
    }
    if (row.verification_expires_at && new Date(row.verification_expires_at) < new Date()) {
      return res.status(400).json({ error: "Verification code expired. Register again to receive a new code." });
    }
    await query(
      `UPDATE public_resource_customers
       SET email_verified = 1, verification_code = NULL, verification_expires_at = NULL
       WHERE id = ?`,
      [row.id]
    );
    const customer = { id: row.id, email: row.email };
    res.json({
      token: signStoreCustomer(customer),
      customer: { id: row.id, email: row.email, full_name: row.full_name },
      wallet_balance: await getCustomerWalletBalance(row.id),
      message: "Email verified. You can now continue.",
      rev: REV
    });
  })
);

router.post(
  "/api/public/resource-store/resend-verification",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const email = clean(req.body?.email).toLowerCase();
    if (!email) return res.status(400).json({ error: "Email required." });
    const rows = await query(
      `SELECT id, email, email_verified FROM public_resource_customers WHERE email = ? LIMIT 1`,
      [email]
    );
    const row = rows[0];
    if (!row) return res.status(404).json({ error: "Account not found." });
    if (row.email_verified) {
      return res.json({ message: "Email already verified.", rev: REV });
    }
    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await query(
      `UPDATE public_resource_customers SET verification_code = ?, verification_expires_at = ? WHERE id = ?`,
      [code, expiresAt, row.id]
    );
    try {
      await sendTransactionalEmail({
        to: email,
        subject: "THE-IMIS — your new verification code",
        text: `Your verification code is ${code}. It expires in 15 minutes.`,
        html: `<p>Your verification code is <strong>${code}</strong>.</p><p>It expires in 15 minutes.</p>`
      });
    } catch (mailErr) {
      if (process.env.NODE_ENV !== "production") {
        console.info(`[resource-store] resent verification for ${email}: ${code}`);
      }
    }
    res.json({ message: "Verification code sent.", rev: REV });
  })
);

router.post(
  "/api/public/resource-store/login",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const email = clean(req.body?.email).toLowerCase();
    const password = clean(req.body?.password);
    const rows = await query(`SELECT id, email, password_hash, full_name, email_verified FROM public_resource_customers WHERE email = ? LIMIT 1`, [email]);
    const row = rows[0];
    if (!row) return res.status(401).json({ error: "Invalid email or password." });
    const ok = await bcrypt.compare(password, row.password_hash);
    if (!ok) return res.status(401).json({ error: "Invalid email or password." });
    if (!row.email_verified) {
      return res.status(403).json({
        error: "Email not verified. Check your inbox for the verification code.",
        needs_verification: true,
        email: row.email,
        rev: REV
      });
    }
    storeSession.registerStoreLogin(storeSession.sessionIdFromCustomer(row));
    await logResourceLibraryAccess({ customerRow: row, documentTitle: "(login)" }).catch(() => null);
    res.json({
      token: signStoreCustomer(row),
      customer: { id: row.id, email: row.email, full_name: row.full_name },
      wallet_balance: await getCustomerWalletBalance(row.id),
      rev: REV
    });
  })
);

router.get(
  "/api/public/resource-store/wallet",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const customer = requireActiveStoreCustomer(req, res);
    if (!customer) return;
    const balance = await getCustomerWalletBalance(customer.id);
    const txRows = await query(
      `SELECT id, txn_type, amount_kes, balance_after, mpesa_receipt, resource_id, order_id, note, created_at
       FROM public_resource_wallet_transactions
       WHERE customer_id = ?
       ORDER BY created_at DESC
       LIMIT 20`,
      [customer.id]
    );
    res.json({ wallet_balance: balance, transactions: txRows, rev: REV });
  })
);

router.post(
  "/api/public/resource-store/wallet/topup",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const customer = requireActiveStoreCustomer(req, res);
    if (!customer) return;
    const amount = Math.max(0, Number(req.body?.amount_kes || 0));
    const receipt = clean(req.body?.mpesa_receipt);
    if (!amount || amount < 10) {
      return res.status(400).json({ error: "Minimum top-up is KES 10." });
    }
    try {
      const result = await creditCustomerWallet(customer.id, amount, receipt);
      const cfgRows = await query(
        `SELECT mpesa_paybill, mpesa_account, bank_name, bank_account, bank_branch FROM public_resource_store_config WHERE id = 1 LIMIT 1`
      );
      res.json({
        message: "Wallet credited successfully.",
        wallet_balance: result.balance_after,
        amount_kes: result.amount_kes,
        payment: cfgRows[0] || {},
        rev: REV
      });
    } catch (err) {
      if (err.code === "FRAUD_RECEIPT" || err.code === "INVALID_RECEIPT") {
        await flagCustomerFraud(customer.id, err.message);
      }
      return res.status(409).json({
        error: err.message || "Top-up failed.",
        fraud_warning: err.code === "FRAUD_RECEIPT",
        rev: REV
      });
    }
  })
);

router.get(
  "/api/public/resource-store/me/orders",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const customer = requireActiveStoreCustomer(req, res);
    if (!customer) return;
    const rows = await query(
      `SELECT o.id, o.resource_id, o.amount_kes, o.status, o.payment_method, o.paid_at, r.title
       FROM public_resource_orders o
       JOIN public_resource_library r ON r.id = o.resource_id
       WHERE o.customer_id = ?
       ORDER BY o.created_at DESC`,
      [customer.id]
    );
    res.json({ rows, rev: REV });
  })
);

router.post(
  "/api/public/resource-store/orders",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const customer = readStoreCustomer(req);
    if (!customer?.id) return res.status(401).json({ error: "Create an account or log in first." });
    const resourceId = Number(req.body?.resource_id || 0);
    const paymentMethod = clean(req.body?.payment_method || "mpesa").toLowerCase();
    if (!resourceId) return res.status(400).json({ error: "resource_id required." });
    const resources = await query(`SELECT id, title, price_kes, is_approved FROM public_resource_library WHERE id = ? LIMIT 1`, [resourceId]);
    const resource = resources[0];
    if (!resource?.is_approved) return res.status(404).json({ error: "Resource not found." });
    const amount = effectiveResourcePrice(resource);
    if (await customerHasPaidAccess(customer.id, resourceId)) {
      return res.json({ status: "paid", message: "Already purchased.", rev: REV });
    }
    if (paymentMethod === "wallet") {
      return res.status(400).json({
        error: "Wallet instant pay is disabled. Pay via M-Pesa and wait for SSD verification.",
        rev: REV
      });
    }
    const result = await query(
      `INSERT INTO public_resource_orders (customer_id, resource_id, amount_kes, status, payment_method)
       VALUES (?, ?, ?, 'pending', ?)`,
      [customer.id, resourceId, amount, paymentMethod === "bank" ? "bank" : "mpesa"]
    );
    const cfgRows = await query(`SELECT mpesa_paybill, mpesa_account, mpesa_phone, mpesa_business_number, bank_name, bank_account, bank_branch FROM public_resource_store_config WHERE id = 1 LIMIT 1`);
    const walletBalance = await getCustomerWalletBalance(customer.id);
    const payment = paymentSvc.buildPaymentInstructions(cfgRows[0] || {});
    res.status(201).json({
      order_id: result.insertId,
      status: "pending",
      amount_kes: amount,
      wallet_balance: walletBalance,
      resource: { id: resource.id, title: resource.title },
      payment,
      rev: REV
    });
  })
);

/** Payment initiation placeholder — creates pending order + M-Pesa/bank instructions (full STK push later). */
router.post(
  "/api/public/resource-store/payments/initiate",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const customer = readStoreCustomer(req);
    if (!customer?.id) return res.status(401).json({ error: "Create an account or log in first." });
    const resourceId = Number(req.body?.resource_id || 0);
    const paymentMethod = clean(req.body?.payment_method || "mpesa").toLowerCase();
    if (!resourceId) return res.status(400).json({ error: "resource_id required." });
    const resources = await query(
      `SELECT id, title, price_kes, is_approved FROM public_resource_library WHERE id = ? LIMIT 1`,
      [resourceId]
    );
    const resource = resources[0];
    if (!resource?.is_approved) return res.status(404).json({ error: "Resource not found." });
    const amount = effectiveResourcePrice(resource);
    if (await customerHasPaidAccess(customer.id, resourceId)) {
      return res.json({ status: "paid", message: "Already purchased.", rev: REV });
    }
    const result = await query(
      `INSERT INTO public_resource_orders (customer_id, resource_id, amount_kes, status, payment_method)
       VALUES (?, ?, ?, 'pending', ?)`,
      [customer.id, resourceId, amount, paymentMethod === "bank" ? "bank" : "mpesa"]
    );
    await query(
      `INSERT INTO resource_purchases (user_id, resource_id, amount_kes, status, payment_method)
       VALUES (?, ?, ?, 'pending', ?)`,
      [customer.id, resourceId, amount, paymentMethod === "bank" ? "bank" : "mpesa"]
    ).catch(() => null);
    const cfgRows = await query(
      `SELECT mpesa_paybill, mpesa_account, mpesa_phone, mpesa_business_number, bank_name, bank_account, bank_branch
       FROM public_resource_store_config WHERE id = 1 LIMIT 1`
    );
    const payment = paymentSvc.buildPaymentInstructions(cfgRows[0] || {});
    res.status(201).json({
      order_id: result.insertId,
      status: "pending_payment",
      amount_kes: amount,
      resource: { id: resource.id, title: resource.title },
      payment,
      message: "Pay via M-Pesa or bank, then submit your receipt for verification.",
      rev: REV
    });
  })
);

router.post(
  "/api/public/resource-store/checkout",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const customer = readStoreCustomer(req);
    if (!customer?.id) return res.status(401).json({ error: "Create an account or log in first." });
    const ids = Array.isArray(req.body?.resource_ids) ? req.body.resource_ids.map(Number).filter(Boolean) : [];
    if (!ids.length) return res.status(400).json({ error: "Select at least one resource." });
    const metaByResource = req.body?.teacher_metadata || {};
    const resources = await query(
      `SELECT id, title, price_kes, resource_type, is_approved FROM public_resource_library WHERE id IN (${ids.map(() => "?").join(",")})`,
      ids
    );
    if (!resources.length) return res.status(404).json({ error: "Resources not found." });
    const items = [];
    let total = 0;
    for (const r of resources) {
      if (!r.is_approved) continue;
      const price = effectiveResourcePrice(r);
      const metaCheck = paymentSvc.validateTeacherMetadata(r.resource_type, metaByResource[r.id] || metaByResource[String(r.id)] || {});
      if (!metaCheck.ok) return res.status(400).json({ error: metaCheck.error, resource_id: r.id });
      if (await customerHasPaidAccess(customer.id, r.id)) continue;
      items.push({
        resource_id: r.id,
        resource_type: r.resource_type,
        resource_title: r.title,
        amount_kes: price,
        teacher_metadata: metaCheck.meta
      });
      total += price;
    }
    if (!items.length) {
      return res.json({ message: "All selected resources are already unlocked.", total: 0, rev: REV });
    }
    const cfgRows = await query(`SELECT mpesa_paybill, mpesa_account, mpesa_phone, mpesa_business_number, bank_name, bank_account, bank_branch FROM public_resource_store_config WHERE id = 1 LIMIT 1`);
    const payment = paymentSvc.buildPaymentInstructions(cfgRows[0] || {});
    const { requestId, total: reqTotal } = await paymentSvc.createPaymentRequest(customer.id, items, payment.channel);
    res.status(201).json({
      request_id: requestId,
      total_amount_kes: reqTotal,
      item_count: items.length,
      payment,
      wallet_balance: await getCustomerWalletBalance(customer.id),
      rev: REV
    });
  })
);

router.post(
  "/api/public/resource-store/checkout/:id/submit",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const customer = requireActiveStoreCustomer(req, res);
    if (!customer) return;
    try {
      rateLimitConfirm(req, customer.email);
    } catch (err) {
      return res.status(err.status || 429).json({ error: err.message, rev: REV });
    }
    const requestId = Number(req.params.id || 0);
    const cfgRows = await query(`SELECT mpesa_paybill, mpesa_account, mpesa_phone, mpesa_business_number, bank_name, bank_account, bank_branch FROM public_resource_store_config WHERE id = 1 LIMIT 1`);
    const payment = paymentSvc.buildPaymentInstructions(cfgRows[0] || {});
    try {
      const result = await paymentSvc.submitPaymentForVerification(requestId, customer.id, {
        mpesaReceipt: req.body?.mpesa_receipt,
        payerPhone: req.body?.payer_phone,
        bankReference: req.body?.bank_reference,
        paymentChannel: payment.channel
      });
      return res.json({ ...result, request_id: requestId, rev: REV });
    } catch (err) {
      if (err.code === "DUPLICATE_RECEIPT") {
        await flagCustomerFraud(customer.id, err.message);
        return res.status(409).json({ error: err.message, fraud_warning: true, rev: REV });
      }
      return res.status(400).json({ error: err.message || "Submission failed.", rev: REV });
    }
  })
);

router.get(
  "/api/public/resource-store/checkout/:id/status",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const customer = requireActiveStoreCustomer(req, res);
    if (!customer) return;
    const requestId = Number(req.params.id || 0);
    const rows = await query(
      `SELECT id, status, total_amount_kes, ssd_note, reviewed_at FROM public_resource_payment_requests
       WHERE id = ? AND customer_id = ? LIMIT 1`,
      [requestId, customer.id]
    );
    const reqRow = rows[0];
    if (!reqRow) return res.status(404).json({ error: "Request not found." });
    const items = await query(
      `SELECT id, resource_id, resource_title, amount_kes, approved, downloaded
       FROM public_resource_payment_request_items WHERE request_id = ?`,
      [requestId]
    );
    res.json({ ...reqRow, items, rev: REV });
  })
);

router.post(
  "/api/public/resource-store/orders/:id/confirm",
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    const customer = requireActiveStoreCustomer(req, res);
    if (!customer) return;
    try {
      rateLimitConfirm(req, customer.email);
    } catch (err) {
      return res.status(err.status || 429).json({ error: err.message, rev: REV });
    }
    const orderId = Number(req.params.id || 0);
    const receipt = clean(req.body?.mpesa_receipt || req.body?.bank_reference);
    if (!orderId || !receipt) return res.status(400).json({ error: "Order id and payment reference required." });

    const rows = await query(
      `SELECT id, resource_id, amount_kes, status, payment_method FROM public_resource_orders WHERE id = ? AND customer_id = ? LIMIT 1`,
      [orderId, customer.id]
    );
    const order = rows[0];
    if (!order) return res.status(404).json({ error: "Order not found." });
    if (order.status === "paid") return res.json({ status: "paid", message: "Already confirmed.", rev: REV });

    const resourceRows = await query(
      `SELECT id, title, price_kes, resource_type FROM public_resource_library WHERE id = ? LIMIT 1`,
      [order.resource_id]
    );
    const resource = resourceRows[0];
    const cfgRows = await query(`SELECT mpesa_paybill, mpesa_account, mpesa_phone, mpesa_business_number, bank_name, bank_account, bank_branch FROM public_resource_store_config WHERE id = 1 LIMIT 1`);
    const payment = paymentSvc.buildPaymentInstructions(cfgRows[0] || {});

    const { requestId } = await paymentSvc.createPaymentRequest(customer.id, [{
      resource_id: order.resource_id,
      resource_type: resource?.resource_type,
      resource_title: resource?.title,
      amount_kes: order.amount_kes,
      teacher_metadata: req.body?.teacher_metadata || null
    }], payment.channel);

    try {
      const result = await paymentSvc.submitPaymentForVerification(requestId, customer.id, {
        mpesaReceipt: req.body?.mpesa_receipt,
        payerPhone: req.body?.payer_phone,
        bankReference: req.body?.bank_reference,
        paymentChannel: payment.channel
      });
      await query(`UPDATE public_resource_orders SET status = 'pending' WHERE id = ?`, [orderId]);
      return res.json({
        status: "pending_verification",
        request_id: requestId,
        order_id: orderId,
        message: result.message,
        rev: REV
      });
    } catch (err) {
      if (err.code === "DUPLICATE_RECEIPT") {
        await flagCustomerFraud(customer.id, err.message);
        return res.status(409).json({ error: err.message, fraud_warning: true, rev: REV });
      }
      return res.status(400).json({ error: err.message || "Submission failed.", rev: REV });
    }
  })
);

router.get(
  "/api/resource-library/payment-requests",
  auth,
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }
    const status = clean(req.query.status) || "all";
    const rows = await paymentSvc.listPaymentRequests(status);
    res.json({ rows, rev: REV });
  })
);

router.delete(
  "/api/resource-library/payment-requests/:id",
  auth,
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }
    const id = Number(req.params.id || 0);
    try {
      const result = await paymentSvc.deletePaymentRequest(id);
      res.json({ ...result, rev: REV });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message || "Delete failed.", rev: REV });
    }
  })
);

router.post(
  "/api/resource-library/payment-requests/:id/review",
  auth,
  asyncHandler(async (req, res) => {
    await ensureStoreSchema();
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }
    const id = Number(req.params.id || 0);
    const action = clean(req.body?.action);
    try {
      const result = await paymentSvc.reviewPaymentRequest(id, action, {
        note: req.body?.note,
        approvedItemIds: req.body?.approved_item_ids,
        reviewerUserId: req.user?.id
      });
      res.json({ ...result, id, message: result.message || "Action completed successfully.", rev: REV });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message || "Review failed.", rev: REV });
    }
  })
);

router.get(
  "/api/resource-library/pdf-edit-password",
  auth,
  asyncHandler(async (req, res) => {
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }
    res.json({
      password: publicPdfPassword(),
      note: "Users need this password to edit downloaded PDFs. Only visible to SSD.",
      rev: REV
    });
  })
);

router.delete(
  "/api/resource-library/:id",
  auth,
  asyncHandler(async (req, res) => {
    await ensurePublicResourceTable();
    if (!isSuperSystemDeveloper(req.user)) {
      return res.status(403).json({ error: "Super System Developer access required." });
    }
    const id = Number(req.params.id || 0);
    const rows = await query(`SELECT file_path FROM public_resource_library WHERE id = ? LIMIT 1`, [id]);
    const row = rows[0];
    if (!row) return res.status(404).json({ error: "Resource not found." });
    await query(`DELETE FROM public_resource_library WHERE id = ?`, [id]);
    res.json({ id, message: "Resource deleted.", rev: REV });
  })
);

module.exports = router;
