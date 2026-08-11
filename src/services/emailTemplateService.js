"use strict";

const OTP_EXPIRY_MINUTES = Math.max(Number(process.env.OTP_EXPIRY_MINUTES || 10), 1);
const LOGIN_URL = String(process.env.FRONTEND_ORIGIN || process.env.IMIS_LOGIN_URL || "https://www.theimis.com")
  .replace(/\/$/, "");

function clean(value) {
  return String(value ?? "").trim();
}

function roleLabel(role) {
  const r = clean(role).replace(/_/g, " ");
  if (!r) return "User";
  return r.replace(/\b\w/g, (c) => c.toUpperCase());
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const {
  formatEatDisplay,
  normalizeEatDatetime
} = require("../utils/kenyaTime");

/** Parse datetime-local, MySQL DATETIME, or ISO strings for display in EAT. */
function formatEntryDateTimeEAT(value) {
  return formatEatDisplay(value);
}

/** Normalize client datetime-local to MySQL DATETIME string (EAT wall clock, no UTC shift). */
function normalizeEntryDatetime(value) {
  return normalizeEatDatetime(value);
}

function imisTagline() {
  return "IMIS – Transforming Learning Institutions Through Digital Innovation";
}

function wrapImisHtmlEmail({ title, bodyHtml, preheader = "" }) {
  const pre = preheader ? `<span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;">${escapeHtml(preheader)}</span>` : "";
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f0f4f8;font-family:Segoe UI,Arial,sans-serif;">
${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f4f8;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(13,94,110,0.12);">
<tr><td style="background:linear-gradient(135deg,#0D5E6E 0%,#0891B2 100%);padding:28px 32px;text-align:center;">
  <div style="font-size:22px;font-weight:700;color:#ffffff;letter-spacing:0.3px;">THE-IMIS</div>
  <div style="font-size:11px;color:#b8e6f0;margin-top:4px;">Integrated Management Information System</div>
</td></tr>
<tr><td style="padding:32px;">
  <h1 style="margin:0 0 20px;font-size:18px;color:#0D5E6E;font-weight:700;">${escapeHtml(title)}</h1>
  ${bodyHtml}
</td></tr>
<tr><td style="background:#f8fafc;padding:20px 32px;border-top:1px solid #e2e8f0;text-align:center;">
  <p style="margin:0;font-size:11px;color:#64748b;line-height:1.6;">${escapeHtml(imisTagline())}</p>
  <p style="margin:8px 0 0;font-size:10px;color:#94a3b8;">This is an automated message from THE-IMIS. Please do not reply directly to this email.</p>
</td></tr>
</table></td></tr></table></body></html>`;
}

function detailRow(label, value) {
  return `<tr><td style="padding:8px 0;font-size:13px;color:#64748b;width:42%;vertical-align:top;">${escapeHtml(label)}</td>
<td style="padding:8px 0;font-size:13px;color:#0f172a;font-weight:600;">${escapeHtml(String(value ?? "—"))}</td></tr>`;
}

function buildImisWelcomeEmail({
  fullName = "User",
  institutionName = "Institution",
  institutionCode = "—",
  username = "—",
  temporaryPassword = "—",
  role = "User",
  mode = "welcome",
  loginUrl = LOGIN_URL
}) {
  const isReset = mode === "password_reset";
  const title = isReset
    ? "Your IMIS Password Has Been Reset"
    : "Congratulations and Welcome to IMIS!";
  const greeting = `Dear ${fullName},`;
  const intro = isReset
    ? "Your account password has been reset by your institution administrator. Use the credentials below to sign in, then change your password immediately."
    : "Your account has been successfully created and activated.";
  const roleLine = `You have been successfully registered as a ${roleLabel(role)} and can now access the system using the credentials provided below.`;

  const text = [
    isReset ? "🎉 IMIS — Password Reset Notice 🎉" : "🎉 Congratulations and Welcome to the IMIS System for Basic Education Learning Institutions (IMIS)! 🎉",
    "",
    greeting,
    "",
    intro,
    "",
    `Institution: ${institutionName}`,
    `Institution Code: ${institutionCode}`,
    `Username: ${username}`,
    isReset ? `New Temporary Password: ${temporaryPassword}` : `Temporary Password: ${temporaryPassword}`,
    `Registered Role: ${roleLabel(role)}`,
    "",
    roleLine,
    "",
    "For your security, please log in and change your temporary password immediately after your first login. Keep your login credentials confidential and do not share them with unauthorized persons.",
    "",
    "By accessing this account, you agree to use the system responsibly and in accordance with institutional policies, data protection requirements, and applicable regulations.",
    "",
    "If you experience any challenges accessing your account, please contact your institution's system administrator. If you have received this message in error or believe the account details do not belong to you, kindly notify the institution immediately and disregard this message.",
    "",
    "Thank you for joining IMIS. We wish you a productive and successful experience on the platform.",
    "",
    `Login: ${loginUrl}`,
    "",
    imisTagline()
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">${escapeHtml(greeting)}</p>
    <p style="margin:0 0 20px;font-size:14px;color:#334155;line-height:1.65;">${escapeHtml(intro)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:4px 16px;margin-bottom:20px;">
      ${detailRow("Institution", institutionName)}
      ${detailRow("Institution Code", institutionCode)}
      ${detailRow("Username", username)}
      ${detailRow(isReset ? "New Temporary Password" : "Temporary Password", temporaryPassword)}
      ${detailRow("Registered Role", roleLabel(role))}
    </table>
    <p style="margin:0 0 12px;font-size:13px;color:#475569;line-height:1.65;">${escapeHtml(roleLine)}</p>
    <p style="margin:0 0 12px;font-size:13px;color:#475569;line-height:1.65;">For your security, please log in and change your temporary password immediately after your first login. Keep your login credentials confidential.</p>
    <p style="margin:0 0 12px;font-size:13px;color:#475569;line-height:1.65;">If you experience any challenges accessing your account, please contact your institution's system administrator.</p>
    <p style="margin:16px 0 0;font-size:13px;color:#0D5E6E;font-weight:600;"><a href="${escapeHtml(loginUrl)}" style="color:#0891B2;">Sign in to IMIS →</a></p>`;

  const html = wrapImisHtmlEmail({
    title,
    bodyHtml,
    preheader: isReset ? "Your IMIS password was reset — sign in with your new temporary password." : `Welcome to IMIS, ${fullName}!`
  });

  return {
    subject: isReset ? "IMIS: Your password has been reset" : "IMIS: Welcome — your account is ready",
    text,
    html,
    preheader: isReset ? "Password reset — sign in with your new temporary password." : `Welcome to IMIS at ${institutionName}.`
  };
}

function buildMarksEntryAuthorizationEmail({
  fullName = "Colleague",
  institutionName = "Institution",
  batchNumber = "—",
  examSession = "Exam",
  learningAreas = [],
  grades = [],
  streams = [],
  entryOpens = "—",
  entryDeadline = "—",
  resend = false
}) {
  const laLabel = Array.isArray(learningAreas) ? learningAreas.join(", ") : String(learningAreas || "—");
  const gradeLabel = Array.isArray(grades) && grades.length ? grades.join(", ") : "All grades";
  const streamLabel = Array.isArray(streams) && streams.length ? streams.join(", ") : "All streams";
  const resendNote = resend ? " (Reminder)" : "";

  const text = [
    `Dear ${fullName},`,
    "",
    `You are authorized to enter examination marks${resendNote} for ${institutionName}.`,
    "",
    `Batch number: ${batchNumber}`,
    `Exam session: ${examSession}`,
    `Learning area(s): ${laLabel}`,
    `Grade(s): ${gradeLabel}`,
    `Stream(s): ${streamLabel}`,
    `Entry opens: ${entryOpens}`,
    `Deadline for uploading marks: ${entryDeadline}`,
    "",
    "Log in to IMIS → Examination & Assessment → Marks Entry to upload marks before the deadline.",
    "",
    imisTagline()
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">Dear ${escapeHtml(fullName)},</p>
    <p style="margin:0 0 20px;font-size:14px;color:#334155;line-height:1.65;">You are authorized to enter examination marks${resendNote} for <strong>${escapeHtml(institutionName)}</strong>.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:4px 16px;margin-bottom:20px;">
      ${detailRow("Batch number", batchNumber)}
      ${detailRow("Exam session", examSession)}
      ${detailRow("Learning area(s)", laLabel)}
      ${detailRow("Grade(s)", gradeLabel)}
      ${detailRow("Stream(s)", streamLabel)}
      ${detailRow("Entry opens", entryOpens)}
      ${detailRow("Deadline for uploading marks", entryDeadline)}
    </table>
    <p style="margin:0;font-size:13px;color:#475569;line-height:1.65;">Log in to IMIS → <strong>Examination &amp; Assessment → Marks Entry</strong> to upload marks before the deadline.</p>`;

  const html = wrapImisHtmlEmail({
    title: `Marks Entry Authorized${resendNote}`,
    bodyHtml,
    preheader: `Marks entry deadline: ${entryDeadline}`
  });

  return {
    subject: `IMIS: Marks entry authorized${resendNote} — ${batchNumber}`,
    text,
    html,
    preheader: `Marks entry deadline: ${entryDeadline}`
  };
}

function buildNewUserRegistrationEmail(opts) {
  return buildImisWelcomeEmail({ ...opts, mode: "welcome" });
}

function buildAccountAmendmentEmail(opts) {
  return buildImisWelcomeEmail({ ...opts, mode: "password_reset", fullName: opts.fullName, temporaryPassword: opts.temporaryPassword || opts.newPassword });
}

function buildOtpRequestEmail({
  fullName = "User",
  otpCode = "000000",
  expiryMinutes = OTP_EXPIRY_MINUTES,
  institutionName = "Institution",
  username = "-"
}) {
  const text = [
    `Dear ${fullName},`,
    "",
    "Your THE-IMIS One-Time Password (OTP) is:",
    "",
    otpCode,
    "",
    `This code expires in ${expiryMinutes} minutes. Do not share it with anyone.`,
    "",
    `Request: ${institutionName} · ${username}`,
    "If you did not request this, ignore this message and contact your administrator.",
    "",
    imisTagline()
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">Dear ${escapeHtml(fullName)},</p>
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">Use this One-Time Password to sign in to THE-IMIS:</p>
    <p style="margin:0 0 20px;font-size:28px;font-weight:800;letter-spacing:0.25em;color:#0D5E6E;text-align:center;">${escapeHtml(otpCode)}</p>
    <p style="margin:0 0 12px;font-size:13px;color:#475569;line-height:1.65;">This code expires in <strong>${expiryMinutes} minutes</strong>. Do not share it with anyone.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:4px 16px;margin-bottom:12px;">
      ${detailRow("Institution", institutionName)}
      ${detailRow("Username", username)}
    </table>
    <p style="margin:0;font-size:13px;color:#475569;line-height:1.65;">If you did not request this OTP, ignore this message and contact your administrator.</p>`;

  const html = wrapImisHtmlEmail({
    title: "Your sign-in verification code",
    bodyHtml,
    preheader: `Your OTP is ${otpCode}. Expires in ${expiryMinutes} minutes.`
  });

  return {
    subject: "THE-IMIS: Your OTP code",
    text,
    html,
    preheader: `Your OTP is ${otpCode}. Expires in ${expiryMinutes} minutes.`
  };
}

function buildOtpSecurityAlertEmail({
  fullName = "User",
  institutionName = "Institution",
  username = "-",
  requestTime = new Date().toLocaleString("en-KE", { timeZone: "Africa/Nairobi", hour12: false }),
  ipAddress = "Unknown",
  deviceName = "Unknown device"
}) {
  const text = [
    `Dear ${fullName},`,
    "",
    "A One-Time Password (OTP) request was generated for your THE-IMIS account.",
    "",
    `Institution: ${institutionName}`,
    `Username: ${username}`,
    `Time: ${requestTime}`,
    `IP Address: ${ipAddress}`,
    `Device: ${deviceName}`,
    "",
    "If you did NOT request this OTP, change your password and notify your administrator immediately.",
    "",
    imisTagline()
  ].join("\n");

  return {
    subject: "THE-IMIS: Security alert — OTP request on your account",
    text,
    preheader: "Security alert: an OTP was requested for your THE-IMIS account."
  };
}

function buildMarksEntrySessionScriptEmail({
  fullName = "Colleague",
  institutionName = "Institution",
  batchNumber = "—",
  examSession = "Exam",
  learningArea = "—",
  grade = "—",
  stream = "All",
  sessionNumber = "—",
  learnerCount = 0,
  rowsHtml = "",
  processedAt = "—"
}) {
  const scopeLabel = stream && stream !== "All" && stream !== "All streams"
    ? `${grade} ${stream} — ${learningArea}`
    : `${grade} — ${learningArea}`;
  const text = [
    `Dear ${fullName},`,
    "",
    `Marks entry session ${sessionNumber} for ${institutionName} has been processed.`,
    "",
    `Batch: ${batchNumber}`,
    `Exam session: ${examSession}`,
    `Scope: ${scopeLabel}`,
    `Learners entered: ${learnerCount}`,
    `Processed at: ${processedAt}`,
    "",
    "This email is the official record of marks entered in this session.",
    "",
    imisTagline()
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">Dear ${escapeHtml(fullName)},</p>
    <p style="margin:0 0 20px;font-size:14px;color:#334155;line-height:1.65;">Marks entry session <strong>${escapeHtml(sessionNumber)}</strong> for <strong>${escapeHtml(institutionName)}</strong> has been processed.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:4px 16px;margin-bottom:20px;">
      ${detailRow("Batch number", batchNumber)}
      ${detailRow("Exam session", examSession)}
      ${detailRow("Scope", scopeLabel)}
      ${detailRow("Session number", sessionNumber)}
      ${detailRow("Learners entered", String(learnerCount))}
      ${detailRow("Processed at", processedAt)}
    </table>
    ${rowsHtml ? `<div style="overflow-x:auto;margin-bottom:16px;">${rowsHtml}</div>` : ""}
    <p style="margin:0;font-size:13px;color:#475569;line-height:1.65;">This email is the official record of marks entered in this session.</p>`;

  const html = wrapImisHtmlEmail({
    title: "Marks Entry Session Script",
    bodyHtml,
    preheader: `Session ${sessionNumber} — ${learningArea}`
  });

  return {
    subject: `IMIS: Marks entry script — ${sessionNumber} (${learningArea})`,
    text,
    html,
    preheader: `Session ${sessionNumber} — ${learningArea}`
  };
}

function buildExamEntryWindowOpenedBroadcastEmail({
  fullName = "Colleague",
  username = "",
  institutionName = "Institution",
  batchNumber = "—",
  examSession = "Examination",
  academicYear = "",
  term = "",
  entryOpens = "—",
  entryDeadline = "—",
  gradeScope = "All grades",
  resend = false
}) {
  const resendNote = resend ? " (Reminder)" : "";
  const greetingName = fullName || username || "Colleague";
  const yearTerm = [academicYear, term].filter(Boolean).join(" · ");

  const text = [
    `Dear ${greetingName},`,
    "",
    `This is to inform you that the marks entry window for ${institutionName} has been opened${resendNote}.`,
    "",
    `Examination session: ${examSession}${yearTerm ? ` (${yearTerm})` : ""}`,
    `Batch number: ${batchNumber}`,
    `Grade scope: ${gradeScope}`,
    `Window opens: ${entryOpens} (East Africa Time)`,
    `Window closes: ${entryDeadline} (East Africa Time)`,
    "",
    "Teachers and staff who are required to enter marks should log in to IMIS and proceed to Examination & Assessment → Marks Entry before the closing time.",
    "",
    "If you need authorization to enter marks, please liaise with:",
    "• The staff member in charge of Entry Authorization",
    "• The Deputy Principal / Head of Institution (HOI)",
    "• The Director of Studies (under the Principal / HOI)",
    "",
    "Only users who have been formally authorized may enter or edit marks once the window is open.",
    "",
    imisTagline()
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">Dear ${escapeHtml(greetingName)},</p>
    <p style="margin:0 0 20px;font-size:14px;color:#334155;line-height:1.65;">This is to inform you that the <strong>marks entry window</strong> for <strong>${escapeHtml(institutionName)}</strong> has been opened${resendNote}.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:4px 16px;margin-bottom:20px;">
      ${detailRow("Examination session", `${examSession}${yearTerm ? ` (${yearTerm})` : ""}`)}
      ${detailRow("Batch number", batchNumber)}
      ${detailRow("Grade scope", gradeScope)}
      ${detailRow("Window opens (EAT)", entryOpens)}
      ${detailRow("Window closes (EAT)", entryDeadline)}
    </table>
    <p style="margin:0 0 12px;font-size:13px;color:#475569;line-height:1.65;">Teachers and staff who are required to enter marks should log in to IMIS and proceed to <strong>Examination &amp; Assessment → Marks Entry</strong> before the closing time.</p>
    <p style="margin:0 0 12px;font-size:13px;color:#475569;line-height:1.65;">If you need authorization to enter marks, please liaise with:</p>
    <ul style="margin:0 0 16px 18px;padding:0;font-size:13px;color:#475569;line-height:1.65;">
      <li>The staff member in charge of <strong>Entry Authorization</strong></li>
      <li>The <strong>Deputy Principal / Head of Institution (HOI)</strong></li>
      <li>The <strong>Director of Studies</strong> (under the Principal / HOI)</li>
    </ul>
    <p style="margin:0;font-size:13px;color:#475569;line-height:1.65;">Only users who have been formally authorized may enter or edit marks once the window is open.</p>`;

  const html = wrapImisHtmlEmail({
    title: `Marks Entry Window Open${resendNote}`,
    bodyHtml,
    preheader: `Marks entry for ${institutionName} — closes ${entryDeadline} EAT`
  });

  return {
    subject: `IMIS: Marks entry window open — ${institutionName}${resendNote}`,
    text,
    html,
    preheader: `Marks entry for ${institutionName} — closes ${entryDeadline} EAT`
  };
}

function buildMarksEntryWindowLeadershipReminderEmail({
  fullName = "Principal",
  title = "Principal / Head of Institution",
  institutionName = "Institution",
  action = "open",
  batchNumber = "—",
  examSession = "Examination",
  academicYear = "",
  term = "",
  entryStart = "—",
  entryEnd = "—",
  customText = "",
  customSubject = ""
}) {
  const greeting = fullName ? `Dear ${fullName},` : "Dear Principal,";
  const yearTerm = [academicYear, term].filter(Boolean).join(" · ");
  const portalUrl = "https://www.theimis.com";
  const pathGuide = "Dashboard → Examination & Assessment → Exam Entry and Result Processing → Marks Entry";
  const isOpen = String(action || "open").toLowerCase() === "open";
  const actionLabel = isOpen ? "open" : "close";
  const actionTitle = isOpen ? "Open Marks Entry Window" : "Close Marks Entry Window";
  const buttonLabel = isOpen ? "Open the exam entry window" : "Close the exam entry window";

  const defaultText = [
    greeting,
    "",
    `Good morning. You are kindly requested to ${actionLabel} the marks entry window at ${institutionName} so that authorized teachers may ${isOpen ? "upload examination marks" : "complete marks entry before the window is closed"}.`,
    "",
    `Examination session: ${examSession}${yearTerm ? ` (${yearTerm})` : ""}`,
    `Batch number: ${batchNumber}`,
    isOpen ? `Suggested window opens: ${entryStart} (East Africa Time)` : "",
    isOpen ? `Suggested window closes: ${entryEnd} (East Africa Time)` : `Current window closes: ${entryEnd} (East Africa Time)`,
    "",
    "To proceed, please sign in to IMIS and follow these steps:",
    `1. Visit ${portalUrl} and log in with your institution credentials.`,
    `2. Open ${pathGuide}.`,
    `3. Select the active examination batch (${batchNumber}).`,
    `4. On the Marks Entry toolbar, set the entry start and end date/time if required.`,
    `5. Click "${buttonLabel}" to ${actionLabel} the window immediately.`,
    "",
    isOpen
      ? "Once opened, all teachers with registered email addresses in the institution user registry will receive an automatic notification that marks entry is open."
      : "Once closed, teachers will no longer be able to enter or amend marks unless the window is reopened by leadership.",
    "",
    "Thank you for your prompt attention to this matter.",
    "",
    imisTagline()
  ].filter(Boolean).join("\n");

  const text = String(customText || "").trim() || defaultText;
  const subject = String(customSubject || "").trim()
    || `IMIS: Kind reminder to ${actionLabel} marks entry — ${institutionName}`;

  const bodyHtml = customText
    ? `<pre style="margin:0;white-space:pre-wrap;font-family:inherit;font-size:14px;color:#334155;line-height:1.65;">${escapeHtml(text)}</pre>`
    : `
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">${escapeHtml(greeting)}</p>
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">Good morning. You are kindly requested to <strong>${escapeHtml(actionLabel)}</strong> the marks entry window at <strong>${escapeHtml(institutionName)}</strong> so that authorized teachers may ${isOpen ? "upload examination marks" : "complete marks entry before the window is closed"}.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:4px 16px;margin-bottom:20px;">
      ${detailRow("Examination session", `${examSession}${yearTerm ? ` (${yearTerm})` : ""}`)}
      ${detailRow("Batch number", batchNumber)}
      ${isOpen ? detailRow("Suggested opens (EAT)", entryStart) : ""}
      ${detailRow(isOpen ? "Suggested closes (EAT)" : "Current closes (EAT)", entryEnd)}
    </table>
    <p style="margin:0 0 10px;font-size:13px;color:#475569;line-height:1.65;"><strong>Steps in IMIS</strong></p>
    <ol style="margin:0 0 16px 18px;padding:0;font-size:13px;color:#475569;line-height:1.65;">
      <li>Visit <a href="${escapeHtml(portalUrl)}" style="color:#0d5e6e;">${escapeHtml(portalUrl)}</a> and sign in.</li>
      <li>Open <strong>${escapeHtml(pathGuide)}</strong>.</li>
      <li>Select batch <strong>${escapeHtml(batchNumber)}</strong>.</li>
      <li>Set the entry start and end date/time on the Marks Entry toolbar if required.</li>
      <li>Click <strong>${escapeHtml(buttonLabel)}</strong>.</li>
    </ol>
    <p style="margin:0;font-size:13px;color:#475569;line-height:1.65;">${isOpen
      ? "Teachers with registered emails will be notified automatically once the window is opened."
      : "Teachers will not be able to enter marks after the window is closed unless it is reopened."}</p>`;

  const html = wrapImisHtmlEmail({
    title: actionTitle,
    bodyHtml,
    preheader: `${actionTitle} — ${institutionName}`
  });

  return {
    subject,
    text,
    html,
    preheader: `${actionTitle} — ${institutionName}`
  };
}

function buildExamEntryWindowClosedBroadcastEmail({
  fullName = "Colleague",
  username = "",
  institutionName = "Institution",
  batchNumber = "—",
  examSession = "Examination",
  academicYear = "",
  term = "",
  entryClosedAt = "—",
  entryDeadline = "—",
  gradeScope = "All grades"
}) {
  const greetingName = fullName || username || "Colleague";
  const yearTerm = [academicYear, term].filter(Boolean).join(" · ");

  const text = [
    `Dear ${greetingName},`,
    "",
    `This is to inform you that the marks entry window for ${institutionName} has been closed.`,
    "",
    `Examination session: ${examSession}${yearTerm ? ` (${yearTerm})` : ""}`,
    `Batch number: ${batchNumber}`,
    `Grade scope: ${gradeScope}`,
    `Window closed: ${entryClosedAt} (East Africa Time)`,
    `Original deadline: ${entryDeadline} (East Africa Time)`,
    "",
    "Teachers and staff can no longer enter or amend marks for this examination batch unless leadership reopens the window from Examination & Assessment → Marks Entry.",
    "",
    imisTagline()
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">Dear ${escapeHtml(greetingName)},</p>
    <p style="margin:0 0 20px;font-size:14px;color:#334155;line-height:1.65;">This is to inform you that the <strong>marks entry window</strong> for <strong>${escapeHtml(institutionName)}</strong> has been <strong>closed</strong>.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:4px 16px;margin-bottom:20px;">
      ${detailRow("Examination session", `${examSession}${yearTerm ? ` (${yearTerm})` : ""}`)}
      ${detailRow("Batch number", batchNumber)}
      ${detailRow("Grade scope", gradeScope)}
      ${detailRow("Window closed (EAT)", entryClosedAt)}
      ${detailRow("Original deadline (EAT)", entryDeadline)}
    </table>
    <p style="margin:0;font-size:13px;color:#475569;line-height:1.65;">Teachers and staff can no longer enter or amend marks unless leadership reopens the window from <strong>Examination &amp; Assessment → Marks Entry</strong>.</p>`;

  const html = wrapImisHtmlEmail({
    title: "Marks Entry Window Closed",
    bodyHtml,
    preheader: `Marks entry closed — ${institutionName}`
  });

  return {
    subject: `IMIS: Marks entry window closed — ${institutionName}`,
    text,
    html,
    preheader: `Marks entry closed — ${institutionName}`
  };
}

function buildExamEntryWindowDeadlineReminderEmail({
  fullName = "Colleague",
  institutionName = "Institution",
  batchNumber = "—",
  examSession = "Examination",
  academicYear = "",
  term = "",
  entryDeadline = "—",
  learningAreas = [],
  grades = [],
  streams = []
}) {
  const greetingName = fullName || "Colleague";
  const yearTerm = [academicYear, term].filter(Boolean).join(" · ");
  const scopeParts = [];
  if (grades.length) scopeParts.push(`Grades: ${grades.join(", ")}`);
  if (streams.length) scopeParts.push(`Streams: ${streams.join(", ")}`);
  if (learningAreas.length) scopeParts.push(`Learning areas: ${learningAreas.join(", ")}`);
  const scopeLine = scopeParts.length ? scopeParts.join(" · ") : "Your authorized scope";

  const text = [
    `Dear ${greetingName},`,
    "",
    `This is a reminder that the marks entry deadline for ${institutionName} is tomorrow (the second day from today).`,
    "",
    `Examination session: ${examSession}${yearTerm ? ` (${yearTerm})` : ""}`,
    `Batch number: ${batchNumber}`,
    scopeLine,
    `Deadline: ${entryDeadline} (East Africa Time)`,
    "",
    "Please complete all pending marks entry before the window closes. After the deadline, you will not be able to enter or amend marks unless leadership reopens the window.",
    "",
    "Log in to IMIS → Examination & Assessment → Marks Entry to complete your entries.",
    "",
    imisTagline()
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">Dear ${escapeHtml(greetingName)},</p>
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">This is a reminder that the <strong>marks entry deadline</strong> for <strong>${escapeHtml(institutionName)}</strong> is <strong>tomorrow</strong> (the second day from today).</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:4px 16px;margin-bottom:20px;">
      ${detailRow("Examination session", `${examSession}${yearTerm ? ` (${yearTerm})` : ""}`)}
      ${detailRow("Batch number", batchNumber)}
      ${detailRow("Your scope", scopeLine)}
      ${detailRow("Deadline (EAT)", entryDeadline)}
    </table>
    <p style="margin:0 0 12px;font-size:13px;color:#475569;line-height:1.65;">Please complete all pending marks entry before the window closes. After the deadline, you will not be able to enter or amend marks unless leadership reopens the window.</p>
    <p style="margin:0;font-size:13px;color:#475569;line-height:1.65;">Log in to IMIS → <strong>Examination &amp; Assessment → Marks Entry</strong> to complete your entries.</p>`;

  const html = wrapImisHtmlEmail({
    title: "Marks Entry Deadline Tomorrow",
    bodyHtml,
    preheader: `Deadline tomorrow — ${entryDeadline} EAT`
  });

  return {
    subject: `IMIS: Marks entry deadline tomorrow — ${institutionName}`,
    text,
    html,
    preheader: `Deadline tomorrow — ${entryDeadline} EAT`
  };
}

function buildEnterpriseCommunicationEmail({
  title = "Institution Message",
  messageBody = "",
  senderName = "THE-IMIS",
  recipientName = ""
}) {
  const greeting = recipientName ? `Dear ${recipientName},` : "Dear Colleague,";
  const plainBody = String(messageBody || "").trim();
  const text = [
    greeting,
    "",
    plainBody,
    "",
    "—",
    `Sent via THE-IMIS Communication Centre by ${senderName}`,
    "",
    "This is a system-generated email. Please do not reply directly to this message.",
    "For assistance, contact your institution ICT Manager or THE-IMIS support."
  ].join("\n");

  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.65;">${escapeHtml(greeting)}</p>
    <div style="background:#f8fafc;border-left:4px solid #0D5E6E;border-radius:0 8px 8px 0;padding:16px 20px;margin:0 0 20px;">
      <p style="margin:0;font-size:14px;color:#0f172a;line-height:1.7;white-space:pre-wrap;">${escapeHtml(plainBody)}</p>
    </div>
    <p style="margin:0 0 8px;font-size:12px;color:#64748b;">Sent via <strong style="color:#0D5E6E;">THE-IMIS Communication Centre</strong>${senderName ? ` · ${escapeHtml(senderName)}` : ""}</p>
    <p style="margin:0;font-size:11px;color:#94a3b8;font-style:italic;">This is a system-generated email. Please do not reply directly to this message.</p>`;

  const html = wrapImisHtmlEmail({
    title,
    bodyHtml,
    preheader: plainBody.slice(0, 120)
  });

  return {
    subject: `THE-IMIS: ${title}`,
    text,
    html,
    preheader: plainBody.slice(0, 120)
  };
}

module.exports = {
  buildNewUserRegistrationEmail,
  buildAccountAmendmentEmail,
  buildImisWelcomeEmail,
  buildMarksEntryAuthorizationEmail,
  buildExamEntryWindowOpenedBroadcastEmail,
  buildExamEntryWindowClosedBroadcastEmail,
  buildExamEntryWindowDeadlineReminderEmail,
  buildMarksEntryWindowLeadershipReminderEmail,
  buildMarksEntrySessionScriptEmail,
  buildOtpRequestEmail,
  buildOtpSecurityAlertEmail,
  buildEnterpriseCommunicationEmail,
  formatEntryDateTimeEAT,
  normalizeEntryDatetime,
  LOGIN_URL,
  OTP_EXPIRY_MINUTES
};
