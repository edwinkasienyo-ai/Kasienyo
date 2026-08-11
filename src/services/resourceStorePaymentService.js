"use strict";

const { query } = require("../config/db");
const { sendTransactionalEmail } = require("./otpService");
const { buildResourceStorePaymentEmail } = require("./emailTemplateService");
const { formatEatDisplay } = require("../utils/kenyaTime");

const TEACHER_META_TYPES = new Set([
  "scheme_of_work",
  "lesson_plan",
  "record_of_work"
]);

const TEACHER_META_FIELDS = [
  "teacher_name",
  "institution_name",
  "tsc_number",
  "academic_year",
  "term"
];

function clean(v) {
  return String(v ?? "").trim();
}

function normalizeReceipt(code) {
  return clean(code).toUpperCase().replace(/\s+/g, "");
}

/** Minimal sanity check — final validity is confirmed by Service Providers. */
function isPlausiblePaymentReference(code) {
  const c = normalizeReceipt(code);
  return c.length >= 4 && c.length <= 32 && /^[A-Z0-9]+$/.test(c);
}

function buildPaymentInstructions(cfg = {}) {
  const pochi = clean(cfg.mpesa_phone);
  const paybill = clean(cfg.mpesa_paybill);
  const account = clean(cfg.mpesa_account);
  const till = clean(cfg.mpesa_business_number);
  const bankName = clean(cfg.bank_name);
  const bankAccount = clean(cfg.bank_account);
  const bankBranch = clean(cfg.bank_branch);

  if (pochi) {
    return {
      channel: "pochi",
      primary_label: "M-Pesa / Pochi",
      pochi_phone: pochi,
      paybill: paybill || null,
      paybill_account: account || null,
      till: till || null,
      bank: null,
      show_bank: false
    };
  }
  if (paybill) {
    return {
      channel: "paybill",
      primary_label: "M-Pesa Paybill",
      pochi_phone: null,
      paybill,
      paybill_account: account || "THEIMIS",
      till: till || null,
      bank: null,
      show_bank: false
    };
  }
  if (bankName && bankAccount) {
    return {
      channel: "bank",
      primary_label: "Bank Transfer",
      pochi_phone: null,
      paybill: null,
      paybill_account: null,
      till: null,
      bank: { name: bankName, account: bankAccount, branch: bankBranch || "" },
      show_bank: true
    };
  }
  return {
    channel: "none",
    primary_label: "Payment not configured",
    pochi_phone: null,
    paybill: null,
    paybill_account: null,
    till: null,
    bank: null,
    show_bank: false
  };
}

async function ensurePaymentRequestTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS public_resource_payment_requests (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      customer_id BIGINT UNSIGNED NOT NULL,
      total_amount_kes DECIMAL(10,2) NOT NULL DEFAULT 0,
      status ENUM('pending','approved','rejected','amended') NOT NULL DEFAULT 'pending',
      payment_channel ENUM('pochi','paybill','bank','none') NOT NULL DEFAULT 'pochi',
      mpesa_receipt VARCHAR(64) NULL,
      payer_phone VARCHAR(32) NULL,
      bank_reference VARCHAR(64) NULL,
      ssd_action VARCHAR(32) NULL,
      ssd_note TEXT NULL,
      reviewed_by_user_id INT NULL,
      reviewed_at DATETIME NULL,
      deleted_at DATETIME NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_pr_status (status),
      KEY idx_pr_customer (customer_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await query(`
    CREATE TABLE IF NOT EXISTS public_resource_payment_request_items (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      request_id BIGINT UNSIGNED NOT NULL,
      resource_id BIGINT UNSIGNED NOT NULL,
      resource_type VARCHAR(64) NULL,
      resource_title VARCHAR(512) NULL,
      amount_kes DECIMAL(10,2) NOT NULL DEFAULT 0,
      approved TINYINT(1) NULL DEFAULT NULL,
      downloaded TINYINT(1) NOT NULL DEFAULT 0,
      teacher_metadata JSON NULL,
      KEY idx_pri_request (request_id),
      KEY idx_pri_resource (resource_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  try {
    await query(`ALTER TABLE public_resource_payment_requests ADD COLUMN deleted_at DATETIME NULL AFTER reviewed_at`);
  } catch (_) { /* exists */ }
  try {
    await query(`CREATE UNIQUE INDEX uq_pr_mpesa_receipt ON public_resource_payment_requests (mpesa_receipt)`);
  } catch (_) { /* exists */ }
  try {
    await query(`CREATE UNIQUE INDEX uq_pr_bank_reference ON public_resource_payment_requests (bank_reference)`);
  } catch (_) { /* exists */ }
}

function requiresTeacherMetadata(resourceType) {
  return TEACHER_META_TYPES.has(String(resourceType || "").trim());
}

function validateTeacherMetadata(resourceType, meta = {}) {
  if (!requiresTeacherMetadata(resourceType)) return { ok: true, meta: null };
  const out = {};
  for (const field of TEACHER_META_FIELDS) {
    out[field] = clean(meta[field]) || null;
  }
  const required = ["teacher_name", "institution_name", "tsc_number", "academic_year", "term"];
  const missing = required.filter((f) => !out[f]);
  if (missing.length) {
    return { ok: false, error: `Missing required fields: ${missing.join(", ")}` };
  }
  return { ok: true, meta: out };
}

async function receiptReserved(receiptNorm, bankRef = null) {
  if (receiptNorm) {
    const rows = await query(
      `SELECT id, customer_id, status FROM public_resource_payment_requests
       WHERE mpesa_receipt = ? AND status IN ('pending','approved') AND deleted_at IS NULL LIMIT 1`,
      [receiptNorm]
    );
    if (rows.length) return { used: true, row: rows[0] };
    const orderDup = await query(
      `SELECT id FROM public_resource_orders
       WHERE status = 'paid' AND UPPER(mpesa_receipt) = ? LIMIT 1`,
      [receiptNorm]
    );
    if (orderDup.length) return { used: true };
    const walletDup = await query(
      `SELECT id FROM public_resource_wallet_transactions WHERE UPPER(mpesa_receipt) = ? LIMIT 1`,
      [receiptNorm]
    );
    if (walletDup.length) return { used: true };
  }
  if (bankRef) {
    const rows = await query(
      `SELECT id FROM public_resource_payment_requests
       WHERE bank_reference = ? AND status IN ('pending','approved') LIMIT 1`,
      [bankRef]
    );
    if (rows.length) return { used: true };
  }
  return { used: false };
}

async function customerHasApprovedAccess(customerId, resourceId) {
  const rows = await query(
    `SELECT pri.id FROM public_resource_payment_request_items pri
     INNER JOIN public_resource_payment_requests pr ON pr.id = pri.request_id
     WHERE pr.customer_id = ? AND pri.resource_id = ?
       AND pr.status = 'approved' AND COALESCE(pri.approved, 1) = 1
     LIMIT 1`,
    [customerId, resourceId]
  );
  return rows.length > 0;
}

async function createPaymentRequest(customerId, items = [], paymentChannel = "pochi") {
  if (!items.length) throw new Error("No resources selected.");
  const total = items.reduce((s, i) => s + Number(i.amount_kes || 0), 0);
  const result = await query(
    `INSERT INTO public_resource_payment_requests
      (customer_id, total_amount_kes, status, payment_channel)
     VALUES (?, ?, 'pending', ?)`,
    [customerId, total, paymentChannel]
  );
  const requestId = result.insertId;
  for (const item of items) {
    await query(
      `INSERT INTO public_resource_payment_request_items
        (request_id, resource_id, resource_type, resource_title, amount_kes, teacher_metadata)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        requestId,
        item.resource_id,
        item.resource_type || null,
        item.resource_title || null,
        item.amount_kes,
        item.teacher_metadata ? JSON.stringify(item.teacher_metadata) : null
      ]
    );
  }
  return { requestId, total };
}

function formatDbTimestamp(value) {
  if (value == null || value === "") return "—";
  const eatOpts = {
    timeZone: "Africa/Nairobi",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  };
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toLocaleString("en-KE", eatOpts);
  }
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(raw) && !/[Z+-]\d{2}:?\d{2}$/.test(raw)) {
    const d = new Date(`${raw.replace(" ", "T")}Z`);
    if (!Number.isNaN(d.getTime())) return d.toLocaleString("en-KE", eatOpts);
  }
  return formatEatDisplay(value);
}

const SERVICE_PROVIDER_EMAILS = [
  "support@theimis.com",
  "edwinkasienyo@gmail.com"
];

async function resolveServiceProviderEmails() {
  const cfgRows = await query(
    `SELECT support_email, secondary_support_email FROM public_resource_store_config WHERE id = 1 LIMIT 1`
  );
  const cfg = cfgRows[0] || {};
  const emails = new Set(
    [
      ...SERVICE_PROVIDER_EMAILS,
      clean(cfg.support_email),
      clean(cfg.secondary_support_email),
      clean(process.env.SUPPORT_EMAIL),
      clean(process.env.SUPPORT_EMAIL_SECONDARY)
    ]
      .filter(Boolean)
      .map((e) => e.toLowerCase())
  );
  return [...emails];
}

async function notifySsdPaymentRequest(requestId) {
  const rows = await query(
    `SELECT pr.*, c.email AS customer_email, c.full_name AS customer_name
     FROM public_resource_payment_requests pr
     INNER JOIN public_resource_customers c ON c.id = pr.customer_id
     WHERE pr.id = ? LIMIT 1`,
    [requestId]
  );
  const req = rows[0];
  if (!req) return;
  const itemRows = await query(
    `SELECT resource_title, amount_kes FROM public_resource_payment_request_items WHERE request_id = ?`,
    [requestId]
  );
  const mailDocs = itemRows.map((r) => ({ title: r.resource_title, amount_kes: r.amount_kes }));
  const adminMail = buildResourceStorePaymentEmail({
    type: "admin_notify",
    requestId,
    customerName: req.customer_name || req.customer_email,
    customerEmail: req.customer_email,
    amountKes: req.total_amount_kes,
    mpesaCode: req.mpesa_receipt || req.bank_reference || "—",
    payerPhone: req.payer_phone,
    channel: req.payment_channel,
    documents: mailDocs
  });
  const providerEmails = await resolveServiceProviderEmails();
  for (const to of providerEmails) {
    try {
      await sendTransactionalEmail({
        to,
        subject: adminMail.subject,
        text: adminMail.text,
        html: adminMail.html,
        preheader: adminMail.preheader
      });
      console.info(`[resource-store] Service Provider notify sent → ${to}`);
    } catch (err) {
      console.warn(`[resource-store] Service Provider notify failed (${to}):`, err.message);
    }
  }
  try {
    const custMail = buildResourceStorePaymentEmail({
      type: "submitted",
      requestId,
      customerName: req.customer_name || req.customer_email,
      amountKes: req.total_amount_kes
    });
    await sendTransactionalEmail({
      to: req.customer_email,
      subject: custMail.subject,
      text: custMail.text,
      html: custMail.html,
      preheader: custMail.preheader
    });
  } catch (_) { /* ignore */ }
}

async function submitPaymentForVerification(requestId, customerId, { mpesaReceipt, payerPhone, bankReference, paymentChannel }) {
  const rows = await query(
    `SELECT id, status, total_amount_kes FROM public_resource_payment_requests
     WHERE id = ? AND customer_id = ? LIMIT 1`,
    [requestId, customerId]
  );
  const req = rows[0];
  if (!req) throw new Error("Payment request not found.");
  if (req.status !== "pending" && req.status !== "amended") {
    throw new Error("This request was already processed.");
  }

  const receiptNorm = mpesaReceipt ? normalizeReceipt(mpesaReceipt) : null;
  const bankRef = bankReference ? clean(bankReference).toUpperCase() : null;

  if (paymentChannel === "bank" || bankRef) {
    if (!bankRef) throw new Error("Bank reference required.");
    const dup = await receiptReserved(null, bankRef);
    if (dup.used) {
      const err = new Error("This bank reference is already linked to another account or request.");
      err.code = "DUPLICATE_RECEIPT";
      throw err;
    }
    await query(
      `UPDATE public_resource_payment_requests
       SET bank_reference = ?, payer_phone = ?, payment_channel = 'bank', mpesa_receipt = NULL, status = 'pending'
       WHERE id = ?`,
      [bankRef, clean(payerPhone) || null, requestId]
    );
    await notifySsdPaymentRequest(requestId);
    return { status: "pending", message: "Submitted successfully for verification. Wait up to 5 minutes. Confirm your email — download unlocks after Service Provider approval." };
  }

  if (!receiptNorm) throw new Error("M-Pesa confirmation code required.");
  if (!isPlausiblePaymentReference(receiptNorm)) {
    throw new Error("Enter the M-Pesa confirmation code from your SMS (at least 4 characters).");
  }
  const dup = await receiptReserved(receiptNorm);
  if (dup.used) {
    if (dup.row && Number(dup.row.customer_id) !== Number(customerId)) {
      const err = new Error("This M-Pesa code is already linked to another email account.");
      err.code = "DUPLICATE_RECEIPT";
      throw err;
    }
    throw new Error("This M-Pesa code was already submitted or used.");
  }

  await query(
    `UPDATE public_resource_payment_requests
     SET mpesa_receipt = ?, payer_phone = ?, payment_channel = ?, bank_reference = NULL, status = 'pending'
     WHERE id = ?`,
    [receiptNorm, clean(payerPhone) || null, paymentChannel || "pochi", requestId]
  );
  await notifySsdPaymentRequest(requestId);
  return {
    status: "pending",
    message: "Submitted successfully for verification. Wait up to 5 minutes before download. Confirm your email — Service Providers will approve valid payments."
  };
}

async function listPaymentRequests(status = "all") {
  const where = ["pr.deleted_at IS NULL"];
  const params = [];
  if (status && status !== "all") {
    where.push("pr.status = ?");
    params.push(status);
  }
  const rows = await query(
    `SELECT pr.*, c.email AS customer_email, c.full_name AS customer_name
     FROM public_resource_payment_requests pr
     INNER JOIN public_resource_customers c ON c.id = pr.customer_id
     WHERE ${where.join(" AND ")}
     ORDER BY pr.created_at DESC
     LIMIT 500`,
    params
  );
  for (const row of rows) {
    row.created_at_eat = formatDbTimestamp(row.created_at);
    row.reviewed_at_eat = formatDbTimestamp(row.reviewed_at);
    row.items = await query(
      `SELECT id, resource_id, resource_type, resource_title, amount_kes, approved, downloaded, teacher_metadata
       FROM public_resource_payment_request_items WHERE request_id = ?`,
      [row.id]
    );
    row.items.forEach((it) => {
      try {
        it.teacher_metadata = it.teacher_metadata ? JSON.parse(it.teacher_metadata) : null;
      } catch (_) {
        it.teacher_metadata = null;
      }
    });
  }
  return rows;
}

async function reviewPaymentRequest(requestId, action, { note, approvedItemIds, reviewerUserId }) {
  const rows = await query(
    `SELECT pr.*, c.email AS customer_email, c.full_name AS customer_name
     FROM public_resource_payment_requests pr
     INNER JOIN public_resource_customers c ON c.id = pr.customer_id
     WHERE pr.id = ? AND pr.deleted_at IS NULL LIMIT 1`,
    [requestId]
  );
  const req = rows[0];
  if (!req) {
    const err = new Error("Request not found.");
    err.statusCode = 404;
    throw err;
  }

  const act = String(action || "").toLowerCase();
  if (!["approve", "reject", "amend"].includes(act)) {
    const err = new Error("Invalid action.");
    err.statusCode = 400;
    throw err;
  }

  const status = String(req.status || "").toLowerCase();
  if (status === "approved" && act === "approve") {
    return { status: "approved", message: "Already approved — customer was notified." };
  }
  if (status === "rejected" && act === "reject") {
    return { status: "rejected", message: "Already rejected — customer was notified." };
  }
  if (status === "amended" && act === "amend") {
    return { status: "amended", message: "Already marked for amendment — customer was notified." };
  }
  if (status !== "pending" && status !== "amended") {
    const err = new Error("This request was already reviewed.");
    err.statusCode = 409;
    throw err;
  }

  if (act === "reject") {
    await query(
      `UPDATE public_resource_payment_requests
       SET status = 'rejected', ssd_action = 'reject', ssd_note = ?, reviewed_by_user_id = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [clean(note) || "Payment not received or invalid M-Pesa code.", reviewerUserId || null, requestId]
    );
    await query(`UPDATE public_resource_payment_request_items SET approved = 0 WHERE request_id = ?`, [requestId]);
    try {
      const mail = buildResourceStorePaymentEmail({
        type: "rejected",
        requestId,
        customerName: req.customer_name || req.customer_email,
        note: clean(note) || "No payment received or incorrect M-Pesa reference code."
      });
      await sendTransactionalEmail({
        to: req.customer_email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        preheader: mail.preheader
      });
    } catch (_) { /* ignore */ }
    return { status: "rejected", message: "Rejected successfully — customer notified by email." };
  }

  if (act === "amend") {
    await query(
      `UPDATE public_resource_payment_requests
       SET status = 'amended', ssd_action = 'amend', ssd_note = ?, reviewed_by_user_id = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [clean(note) || "Please amend your submission.", reviewerUserId || null, requestId]
    );
    try {
      const mail = buildResourceStorePaymentEmail({
        type: "amended",
        requestId,
        customerName: req.customer_name || req.customer_email,
        note: clean(note) || "Please review and resubmit your payment details."
      });
      await sendTransactionalEmail({
        to: req.customer_email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        preheader: mail.preheader
      });
    } catch (_) { /* ignore */ }
    return { status: "amended", message: "Amendment sent successfully — customer notified by email." };
  }

  const approvedSet = new Set((approvedItemIds || []).map(Number).filter(Boolean));
  const items = await query(`SELECT id FROM public_resource_payment_request_items WHERE request_id = ?`, [requestId]);
  for (const it of items) {
    const ok = approvedSet.size ? approvedSet.has(Number(it.id)) : true;
    await query(`UPDATE public_resource_payment_request_items SET approved = ? WHERE id = ?`, [ok ? 1 : 0, it.id]);
  }
  await query(
    `UPDATE public_resource_payment_requests
     SET status = 'approved', ssd_action = 'approve', ssd_note = ?, reviewed_by_user_id = ?, reviewed_at = NOW()
     WHERE id = ?`,
    [clean(note) || "Payment verified.", reviewerUserId || null, requestId]
  );
  try {
    const itemRows = await query(
      `SELECT resource_title, amount_kes FROM public_resource_payment_request_items
       WHERE request_id = ? AND COALESCE(approved, 1) = 1`,
      [requestId]
    );
    const mail = buildResourceStorePaymentEmail({
      type: "approved",
      requestId,
      customerName: req.customer_name || req.customer_email,
      note: clean(note) || "",
      documents: itemRows.map((r) => ({ title: r.resource_title, amount_kes: r.amount_kes }))
    });
    await sendTransactionalEmail({
      to: req.customer_email,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      preheader: mail.preheader
    });
    } catch (_) { /* ignore */ }
  return { status: "approved", message: "Approved successfully — download unlocked for customer." };
}

async function deletePaymentRequest(requestId) {
  const rows = await query(
    `SELECT id FROM public_resource_payment_requests WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
    [requestId]
  );
  if (!rows.length) {
    const err = new Error("Request not found.");
    err.statusCode = 404;
    throw err;
  }
  await query(`UPDATE public_resource_payment_requests SET deleted_at = NOW() WHERE id = ?`, [requestId]);
  return { id: requestId, message: "Payment request removed from list." };
}

async function markResourceDownloaded(customerId, resourceId) {
  await query(
    `UPDATE public_resource_payment_request_items pri
     INNER JOIN public_resource_payment_requests pr ON pr.id = pri.request_id
     SET pri.downloaded = 1
     WHERE pr.customer_id = ? AND pri.resource_id = ? AND pr.status = 'approved' AND COALESCE(pri.approved, 1) = 1`,
    [customerId, resourceId]
  );
}

module.exports = {
  TEACHER_META_TYPES,
  TEACHER_META_FIELDS,
  ensurePaymentRequestTables,
  buildPaymentInstructions,
  requiresTeacherMetadata,
  validateTeacherMetadata,
  isPlausiblePaymentReference,
  normalizeReceipt,
  customerHasApprovedAccess,
  createPaymentRequest,
  submitPaymentForVerification,
  listPaymentRequests,
  reviewPaymentRequest,
  deletePaymentRequest,
  markResourceDownloaded,
  receiptReserved
};
