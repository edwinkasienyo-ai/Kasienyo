"use strict";

const {
  ADMISSION_STATUS,
  AGREEMENT_COMPANY,
  CBC_LEVELS,
  COUNTIES,
  DEFAULT_MODULE_ACCESS_BY_ROLE,
  DISABILITY_TYPE_OPTIONS,
  DOCUMENT_CATEGORIES,
  EXAM_TYPES,
  EXPORT_FORMATS,
  FORMS,
  GENDER_OPTIONS,
  GRADES,
  HERO_IMAGE_MAX_BYTES,
  IIMS_BUILD_STAMP,
  INSTITUTION_CATEGORIES,
  JWT_SECRET,
  KENYA_POSTAL_CODES,
  LEAVE_TYPES,
  MODULE_KEYS,
  ORPHAN_STATUS,
  OTP_MAX_VERIFY_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  PASSWORD_MIN_LENGTH,
  PASSWORD_ROTATION_DAYS,
  PASSWORD_ROTATION_EXEMPT_ROLES,
  PERMISSIONS,
  PUBLIC_DASHBOARD_FINGERPRINT,
  PUBLIC_INDEX_FINGERPRINT,
  PUBLIC_ROLE_OPTIONS,
  RELATIONSHIP_OPTIONS,
  RELIGION_OPTIONS,
  ROLES,
  ROLE_PERMISSIONS,
  SESSION_MAX_HOURS,
  STAFF_CATEGORY,
  SUBJECTS,
  TERMS,
  TERMS_OF_SERVICE,
  WORLD_COUNTRY_OPTIONS,
  YEAR_JOINED_OPTIONS,
  YEAR_JOINED_WIDE_OPTIONS,
  accountMutationCooldown,
  accountMutationRateLimit,
  archiveRecycleBinItem,
  assertInstitutionScopeAccess,
  asyncHandler,
  auditLog,
  augmentAuthAuditDetailsWithInstitution,
  auth,
  authLoginRateLimit,
  loginIpLimiter,
  buildAuthAuditDetails,
  buildAuthTokenPayload,
  buildInstitutionDashboardExtras,
  buildInstitutionLetterheadBootstrap,
  buildInstitutionSummaryStats,
  buildInstitutionUsernameConflictError,
  buildOtpDeliveryUnavailableMessage,
  buildOtpExpiry,
  buildRecycleContextFromRequest,
  buildSearchWhere,
  canActorDeleteAnyRecords,
  canActorDeletePeopleRecords,
  canManageAcrossInstitutions,
  canPurgeRecycleItem,
  canRegisterInstitution,
  canRegisterInstitutionUsers,
  canRegisterPrivilegedUsers,
  checkHeadOfInstitutionInstitutionCapacity,
  checkOtpRequestCooldown,
  checkSystemDeveloperAccountCapacity,
  cleanOptionalValue,
  cleanValue,
  cleanupOldInstitutionHeroImage,
  clientLoginOtpPayload,
  configuredJwtSecret,
  dayjs,
  delayWithRandomJitter,
  deleteUserDependentRows,
  describeLoginFailureDetail,
  determineRecycleVisibilityScope,
  dispatchCredentialNotice,
  dispatchImisWelcomeNotice,
  emailChannelReady,
  enforceAccessControlActors,
  enforceAnyModuleAccess,
  enforceModuleAccess,
  enforcePermission,
  enforcePublicSecurity,
  enforceRole,
  evaluatePasswordRotation,
  evaluatePasswordStrength,
  fetchActivityLogsByIds,
  fetchRecentActivityLogIds,
  findInstitutionUsernameOwner,
  generateOtpCode,
  generateStrongPassword,
  getActiveUserSecurityState,
  getAssignableRolesForActor,
  getCacheStats,
  getClientIp,
  getClientPolicySnapshot,
  getFormsForInstitutionLevelCode,
  getGradesForInstitutionLevelCode,
  getHoiAdminSlotStatus,
  getInstitutionAdminAssignableRolesForActor,
  getInstitutionUserRegistrationRoleOptions,
  getInstitutionUserRegistrationRoleValues,
  getLearningAreasForInstitutionLevelCode,
  getPortalRoleLabelsMap,
  getTableColumns,
  getUnlimitedListMax,
  hasInstitutionScopeAccess,
  hasModuleAccess,
  hashPassword,
  heroImageUploadMiddleware,
  interpretOtpSendResults,
  isAccountLocked,
  isAnySystemDeveloperRole,
  isInstitutionForbiddenRightsKey,
  isInstitutionLeadershipRole,
  isInstitutionScopedActor,
  isLoginOtpRequired,
  isOtpExemptRole,
  isPeopleRegistryTable,
  isPortalIdentifierLoginRole,
  isProductionOtpEnv,
  isProtectedInstitutionLeaderRole,
  isSafeTableIdentifier,
  isSuperSystemDeveloperRole,
  isSuperSystemDeveloperUsername,
  issueToken,
  loadInstitutionScopeOptions,
  logOtpToDevConsole,
  loginRequiresInstitutionCode,
  newUserMustChangePassword,
  nextInstitutionUserSerial,
  nodemailer,
  normalizeDateTime,
  normalizeInstitutionLevelCode,
  normalizeLegacyRecycleBinVisibility,
  normalizeRole,
  os,
  otpAuthService,
  otpDeliveryConfigured,
  otpVerifyRateLimit,
  parseArchivedRecycleMeta,
  parseBoundedInt,
  parseHiddenRoles,
  parseStoredJson,
  parseTruthy,
  path,
  pickFields,
  portalRoleMatchesLoginSelection,
  prepareRecycleInsertPayload,
  publicAdmissionLookupRateLimit,
  publicReadRateLimit,
  publicWriteRateLimit,
  purgeExpiredRecycleBinItems,
  query,
  recordFailedLoginAttempt,
  recordOtpFailure,
  recordOtpSuccess,
  requireStrongPassword,
  resetLoginFailureState,
  resolveHeroImageAsset,
  resolveInstitutionByCode,
  resolveNationalOversightInstitutionId,
  resolveOrCreateInstitutionByCode,
  resolveSystemDeveloperPlatformInstitutionId,
  resolveRecycleRestoreTable,
  resolveSessionStartedAt,
  roleHiddenFromItem,
  saveBulkModuleAccessOverrides,
  sendOtp,
  sendSimplePdf,
  sendTransactionalEmail,
  sendTransactionalSms,
  syncAllProfilesFromUserRegistry,
  syncFromUserRegistry,
  shouldAssignInstitutionUserSerial,
  shouldRecycleBinEntryExposeDeleterViewer,
  smsChannelReady,
  toPortal,
  twilio,
  upload,
  userExistsWithUsername,
  uuidv4,
  validatePortalLoginIdentity,
  normalizeUsername,
  validateUsername,
  verifyPassword,
  verifyThreeStepDeleteConfirm
} = require("../shared");
const {
  logLoginAttemptFromReq,
  mapAuditReasonToFailureReason
} = require("../../services/loginAttemptLogger");
const { validateUploadedFiles } = require("../../middleware/validateUploadedFiles");
const { DOCUMENT_MIME, IMAGE_MIME } = require("../../services/uploadValidationService");
const { registerUploadRecord } = require("../../services/uploadRegistryService");

function registerMiscLegacyRoutes(app) {
  const { answerDashboardQuestion } = require("../../services/dashboardAssistantService");
  app.get("/api/public/registration/meta", (_, res) => {
    return res.status(403).json({
      error:
        "Registration metadata is not available on the public login page. Sign in and open Register (Institution/User) in the dashboard."
    });
  });

  app.get("/api/public/auth-config", (_, res) => {
    const emailReady = emailChannelReady();
    const smsReady = smsChannelReady();
    const otpRequired = isLoginOtpRequired();
    res.json({
      login_otp_required: otpRequired,
      otp_default_channel: "email",
      otp_email_enabled: true,
      otp_sms_enabled: smsReady,
      otp_channels: ["email", ...(smsReady ? ["sms", "sms_email"] : [])],
      otp_email_provider_ready: emailReady,
      otp_sms_provider_ready: smsReady
    });
  });

  app.post("/api/otp/send", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    const body = req.body || {};
    const result = await otpAuthService.sendOtpVerification({
      phone: body.phone,
      purpose: body.purpose || "reset",
      channel: body.channel || body.otp_channel || "sms",
      context: { email: body.email || null },
      req
    });
    res.json(result);
  }));

  app.post("/api/otp/verify", otpVerifyRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    const body = req.body || {};
    const result = await otpAuthService.verifyOtpVerification({
      phone: body.phone,
      otp: body.otp || body.code,
      purpose: body.purpose || "reset"
    });
    res.json(result);
  }));

  app.post("/api/otp/resend", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    const body = req.body || {};
    const result = await otpAuthService.resendOtpVerification({
      phone: body.phone,
      purpose: body.purpose || "reset",
      channel: body.channel || body.otp_channel || "sms",
      context: { email: body.email || null },
      req
    });
    res.json(result);
  }));

  app.post("/api/otp/invalidate", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    const body = req.body || {};
    const result = await otpAuthService.invalidateOtpVerification({
      phone: body.phone,
      purpose: body.purpose || "reset"
    });
    res.json(result);
  }));

  app.get("/api/otp/audit", asyncHandler(async (req, res) => {
    if (!isAnySystemDeveloperRole(normalizeRole(req.user?.role))) {
      return res.status(403).json({ error: "Forbidden." });
    }
    const stats = await otpAuthService.getOtpAuditStats();
    res.json(stats);
  }));

  function isEmailContact(value) {
    const contact = cleanValue(value);
    return contact.includes("@");
  }

  async function sendCommunicationPayload({ messageType, destination, messageBody }) {
    const normalizedType = cleanValue(messageType).toUpperCase() || "SMS";
    const contact = cleanValue(destination);
    const body = cleanValue(messageBody);
    if (!contact) {
      throw new Error("Recipient contact is required for dispatch.");
    }
    if (!body) {
      throw new Error("Message body is required for dispatch.");
    }

    if (normalizedType === "PUSH") {
      // eslint-disable-next-line no-console
      console.log(`[IIMS PUSH] ${contact}: ${body}`);
      return;
    }

    const preferEmail =
      normalizedType === "EMAIL" || (normalizedType !== "SMS" && isEmailContact(contact));
    if (preferEmail) {
      if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
        throw new Error("SMTP is not configured.");
      }
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: String(process.env.SMTP_SECURE || "false") === "true",
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });
      await transporter.sendMail({
        from: process.env.SMTP_USER,
        to: contact,
        subject: `IIMS ${normalizedType || "Notification"}`,
        text: body
      });
      return;
    }

    if (
      !process.env.TWILIO_ACCOUNT_SID ||
      !process.env.TWILIO_AUTH_TOKEN ||
      !process.env.TWILIO_FROM
    ) {
      throw new Error("Twilio is not configured.");
    }
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    await client.messages.create({
      from: process.env.TWILIO_FROM,
      to: contact,
      body
    });
  }

  async function resolveCommunicationRecipients({ institutionId, recipientRole, recipientContact }) {
    const contacts = new Set();
    const normalizedRole = normalizeRole(recipientRole);
    const directContact = cleanValue(recipientContact);
    if (directContact) {
      contacts.add(directContact);
    }

    if (normalizedRole) {
      if (normalizedRole === ROLES.PARENT) {
        const learnerRows = await query(
          `SELECT parent_phone, parent_email
           FROM learners
           WHERE institution_id = ?`,
          [institutionId]
        );
        learnerRows.forEach((row) => {
          if (cleanValue(row.parent_phone)) contacts.add(cleanValue(row.parent_phone));
          if (cleanValue(row.parent_email)) contacts.add(cleanValue(row.parent_email));
        });
      } else {
        const userRows = await query(
          `SELECT phone, email
           FROM users
           WHERE institution_id = ? AND UPPER(REPLACE(role, ' ', '_')) = ?`,
          [institutionId, normalizedRole]
        );
        userRows.forEach((row) => {
          if (cleanValue(row.phone)) contacts.add(cleanValue(row.phone));
          if (cleanValue(row.email)) contacts.add(cleanValue(row.email));
        });
      }
    }

    return [...contacts].filter(Boolean);
  }

  async function dispatchCommunicationMessage({
    institutionId,
    messageType,
    recipientRole,
    recipientContact,
    messageBody,
    createdByUserId
  }) {
    const normalizedType = cleanValue(messageType) || "SMS";
    const normalizedRole = normalizeRole(recipientRole);
    const normalizedBody = cleanValue(messageBody);
    if (!normalizedBody) {
      throw new Error("message_body is required.");
    }
    if (!normalizedRole && !cleanValue(recipientContact)) {
      throw new Error("recipient_role or recipient_contact is required.");
    }

    const recipients = await resolveCommunicationRecipients({
      institutionId,
      recipientRole: normalizedRole,
      recipientContact
    });
    if (!recipients.length) {
      throw new Error("No recipient contacts matched the supplied role/contact.");
    }

    const dispatchResults = [];
    for (const destination of recipients) {
      let status = "Sent";
      let errorMessage = null;
      try {
        // eslint-disable-next-line no-await-in-loop
        await sendCommunicationPayload({
          messageType: normalizedType,
          destination,
          messageBody: normalizedBody
        });
      } catch (error) {
        status = "Failed";
        errorMessage = error.message;
      }
      // eslint-disable-next-line no-await-in-loop
      const insert = await query(
        `INSERT INTO communication_messages
          (institution_id, message_type, recipient_role, recipient_contact, message_body, status, sent_at, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          normalizedType,
          normalizedRole || null,
          destination,
          normalizedBody,
          status,
          status === "Sent" ? dayjs().format("YYYY-MM-DD HH:mm:ss") : null,
          createdByUserId
        ]
      );
      dispatchResults.push({
        id: insert.insertId,
        recipient_contact: destination,
        status,
        error: errorMessage
      });
    }

    return dispatchResults;
  }

  async function dispatchQueuedMessageRecord({ institutionId, recordId, actorUserId }) {
    const rows = await query(
      `SELECT id, message_type, recipient_role, recipient_contact, message_body, status
       FROM communication_messages
       WHERE institution_id = ? AND id = ?
       LIMIT 1`,
      [institutionId, recordId]
    );
    if (!rows.length) {
      throw new Error("Message record not found.");
    }
    const record = rows[0];
    let status = "Sent";
    let errorMessage = null;
    try {
      await sendCommunicationPayload({
        messageType: record.message_type,
        destination: record.recipient_contact,
        messageBody: record.message_body
      });
    } catch (error) {
      status = "Failed";
      errorMessage = error.message;
    }
    await query(
      `UPDATE communication_messages
       SET status = ?, sent_at = ?, created_by_user_id = COALESCE(created_by_user_id, ?), updated_at = NOW()
       WHERE id = ? AND institution_id = ?`,
      [
        status,
        status === "Sent" ? dayjs().format("YYYY-MM-DD HH:mm:ss") : null,
        actorUserId,
        record.id,
        institutionId
      ]
    );
    return {
      id: record.id,
      recipient_contact: record.recipient_contact,
      status,
      error: errorMessage
    };
  }

  async function dispatchStoredCommunicationRow(row = {}) {
    const id = Number(row.id);
    const messageType = cleanValue(row.message_type) || "SMS";
    const destination = cleanValue(row.recipient_contact);
    const messageBody = cleanValue(row.message_body);
    if (!id) {
      return { id: null, status: "Failed", error: "Invalid message record id." };
    }
    if (!destination || !messageBody) {
      await query(
        `UPDATE communication_messages
         SET status = 'Failed', sent_at = NULL, updated_at = NOW()
         WHERE id = ?`,
        [id]
      );
      return {
        id,
        status: "Failed",
        error: "Recipient contact or message body is missing."
      };
    }

    let status = "Sent";
    let errorMessage = null;
    try {
      await sendCommunicationPayload({ messageType, destination, messageBody });
    } catch (error) {
      status = "Failed";
      errorMessage = error.message;
    }
    await query(
      `UPDATE communication_messages
       SET status = ?, sent_at = ?, updated_at = NOW()
       WHERE id = ?`,
      [status, status === "Sent" ? dayjs().format("YYYY-MM-DD HH:mm:ss") : null, id]
    );
    return { id, status, error: errorMessage };
  }

  async function ensureChatRoom({
    institutionId,
    roomKey,
    participantRoles = [],
    createdByUserId = null
  }) {
    const normalizedRoomKey = cleanValue(roomKey);
    if (!normalizedRoomKey) {
      throw new Error("room_key is required.");
    }
    const normalizedRoles = [...new Set((participantRoles || [])
      .map((role) => normalizeRole(role))
      .filter(Boolean))];
    await query(
      `INSERT INTO communication_chat_rooms
        (institution_id, room_key, participant_roles_json, created_by_user_id, is_active)
       VALUES (?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         participant_roles_json = VALUES(participant_roles_json),
         is_active = 1,
         updated_at = NOW()`,
      [
        institutionId,
        normalizedRoomKey,
        JSON.stringify(normalizedRoles),
        createdByUserId ? String(createdByUserId) : null
      ]
    );
    const rooms = await query(
      `SELECT id, room_key, participant_roles_json, created_by_user_id, created_at, updated_at, is_active
       FROM communication_chat_rooms
       WHERE institution_id = ? AND room_key = ?
       LIMIT 1`,
      [institutionId, normalizedRoomKey]
    );
    const room = rooms[0] || null;
    return {
      room: room
        ? {
          ...room,
          participant_roles: parseStoredJson(room.participant_roles_json) || []
        }
        : null
    };
  }

  async function saveChatMessage({
    institutionId,
    threadKey,
    senderUserId,
    senderRole,
    senderName,
    audienceRole,
    messageBody
  }) {
    const cleanedThreadKey = cleanValue(threadKey);
    const cleanedMessageBody = cleanValue(messageBody);
    if (!cleanedThreadKey) {
      throw new Error("thread/room key is required.");
    }
    if (!cleanedMessageBody) {
      throw new Error("message_body is required.");
    }
    const insert = await query(
      `INSERT INTO communication_chat_messages
        (institution_id, thread_key, sender_user_id, sender_role, sender_name, audience_role, message_body)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        institutionId,
        cleanedThreadKey,
        senderUserId ? String(senderUserId) : null,
        normalizeRole(senderRole),
        cleanValue(senderName) || null,
        normalizeRole(audienceRole) || null,
        cleanedMessageBody
      ]
    );
    return insert.insertId;
  }

  function buildParallelOtpDeliveries(requestedChannel, account) {
    const emailAddr = cleanValue(account?.otp_email || "");
    const phoneAddr = cleanValue(account?.otp_phone || "");
    const normalized = cleanValue(requestedChannel).toLowerCase();
    const emailReady = Boolean(emailChannelReady());
    const smsReady = Boolean(smsChannelReady());
    const isProd = isProductionOtpEnv();
    const channels = [];
    if (normalized === "sms_email") {
      if (emailReady && emailAddr) channels.push({ channel: "email", destination: emailAddr });
      if (smsReady && phoneAddr) channels.push({ channel: "sms", destination: phoneAddr });
      if (!channels.length) return null;
      return { parallel: true, channels, primaryChannel: "sms_email", primaryDestination: `${emailAddr}|${phoneAddr}` };
    }
    if (normalized === "email") {
      if (emailReady && emailAddr) channels.push({ channel: "email", destination: emailAddr });
      else if (!emailReady && phoneAddr && smsReady) channels.push({ channel: "sms", destination: phoneAddr });
      else if (!emailReady && emailAddr && !isProd) channels.push({ channel: "console", destination: emailAddr });
      else return null;
    } else if (normalized === "sms") {
      if (smsReady && phoneAddr) channels.push({ channel: "sms", destination: phoneAddr });
      else if (!smsReady && emailAddr && emailReady) channels.push({ channel: "email", destination: emailAddr });
      else if (!smsReady && phoneAddr && !isProd) channels.push({ channel: "console", destination: phoneAddr });
      else return null;
    } else if (normalized === "console") {
      if (isProd) return null;
      channels.push({ channel: "console", destination: cleanValue(account?.destination || account?.identity || "console") });
    } else {
      return null;
    }
    if (!channels.length) return null;
    const primary = channels[0];
    return {
      parallel: normalized === "sms_email",
      channels,
      primaryChannel: primary.channel,
      primaryDestination: primary.destination
    };
  }

  function buildForgotPasswordOtpDeliveryPlan(requestedChannel, contactDestination) {
    const dest = cleanValue(contactDestination);
    if (!dest) return null;
    const normalized = cleanValue(requestedChannel).toLowerCase();
    const emailReady = Boolean(emailChannelReady());
    const smsReady = Boolean(smsChannelReady());
    const isProd = isProductionOtpEnv();
    if (normalized === "email") {
      if (emailReady) {
        return { parallel: false, channels: [{ channel: "email", destination: dest }], primaryChannel: "email", primaryDestination: dest };
      }
      if (isProd) return null;
      return { parallel: false, channels: [{ channel: "console", destination: dest }], primaryChannel: "console", primaryDestination: dest };
    }
    if (normalized === "sms") {
      if (smsReady) {
        return { parallel: false, channels: [{ channel: "sms", destination: dest }], primaryChannel: "sms", primaryDestination: dest };
      }
      if (isProd) return null;
      return { parallel: false, channels: [{ channel: "console", destination: dest }], primaryChannel: "console", primaryDestination: dest };
    }
    if (normalized === "sms_email") {
      const parts = dest.split("|");
      const emailDest = cleanValue(parts[0]);
      const phoneDest = cleanValue(parts[1] || parts[0]);
      const channels = [];
      if (emailReady && emailDest) channels.push({ channel: "email", destination: emailDest });
      if (smsReady && phoneDest) channels.push({ channel: "sms", destination: phoneDest });
      if (!channels.length) {
        if (isProd) return null;
        return {
          parallel: false,
          channels: [{ channel: "console", destination: dest }],
          primaryChannel: "console",
          primaryDestination: dest
        };
      }
      return {
        parallel: channels.length > 1,
        channels,
        primaryChannel: "sms_email",
        primaryDestination: dest
      };
    }
    return null;
  }

  async function createOtpSession({
    identity,
    role,
    institutionId,
    payload,
    destination,
    channel,
    deliveryPlan = null,
    otpContext = {}
  }) {
    const code = generateOtpCode();
    const expiresAt = buildOtpExpiry();
    const isDevOtp = String(process.env.NODE_ENV || "").toLowerCase() !== "production";
    await query(
      `INSERT INTO otp_sessions
        (session_id, identity_value, role_name, institution_id, payload_json, otp_code, expires_at, otp_channel, destination, verify_attempts, max_attempts, last_attempt_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL)`,
      [
        uuidv4(),
        normalizeUsername(identity),
        role,
        institutionId,
        JSON.stringify(payload),
        code,
        expiresAt,
        channel,
        destination,
        OTP_MAX_VERIFY_ATTEMPTS
      ]
    );
    const OTP_DISPATCH_TIMEOUT_MS = isDevOtp
      ? Number(process.env.OTP_DISPATCH_TIMEOUT_MS || 500)
      : Number(process.env.OTP_DISPATCH_TIMEOUT_MS || 32000);
    const dispatchWithTimeout = async (entry) => {
      if (isDevOtp && entry.channel === "console") {
        try {
          await sendOtp({ channel: entry.channel, destination: entry.destination, code, context: otpContext });
          return `${entry.channel}:ok`;
        } catch (err) {
          return `${entry.channel}:fail:${err?.message || "error"}`;
        }
      }
      if (isDevOtp && entry.channel !== "console") {
        void sendOtp({ channel: entry.channel, destination: entry.destination, code, context: otpContext }).catch((err) => {
          // eslint-disable-next-line no-console
          console.warn(`[otp][dev background] ${entry.channel} failed: ${err?.message || "error"}`);
        });
        return `${entry.channel}:pending`;
      }
      return Promise.race([
        sendOtp({
          channel: entry.channel,
          destination: entry.destination,
          code,
          context: otpContext
        }).then(() => `${entry.channel}:ok`).catch((err) => `${entry.channel}:fail:${err?.message || "error"}`),
        new Promise((resolve) =>
          setTimeout(() => resolve(`${entry.channel}:timeout`), OTP_DISPATCH_TIMEOUT_MS)
        )
      ]);
    };

    const runDispatch = async () => {
      const sendResults = [];
      if (deliveryPlan && Array.isArray(deliveryPlan.channels) && deliveryPlan.channels.length) {
        const settled = await Promise.allSettled(
          deliveryPlan.channels.map((entry) => dispatchWithTimeout(entry))
        );
        settled.forEach((r) => {
          if (r.status === "fulfilled") sendResults.push(r.value);
          else sendResults.push(`channel:fail:${r.reason?.message || "rejected"}`);
        });
      }
      if (!sendResults.length) {
        const single = await dispatchWithTimeout({ channel, destination });
        sendResults.push(single);
        if (single.endsWith(":timeout")) {
          // eslint-disable-next-line no-console
          console.warn("[otp] dispatch timeout; delivery may still arrive — check provider logs.");
        }
      }
      return sendResults;
    };

    if (!isDevOtp) {
      void runDispatch().catch((err) => {
        // eslint-disable-next-line no-console
        console.warn(`[otp] background dispatch failed: ${err?.message || "error"}`);
      });
      return { code, expiresAt, sendResults: ["dispatch:queued"], dev_otp: undefined };
    }

    const sendResults = await runDispatch();
    return { code, expiresAt, sendResults, dev_otp: code };
  }

  async function authenticateByUserTable(username, password, institutionCode = "") {
    const normalizedUsername = cleanValue(username);
    const normalizedCode = cleanValue(institutionCode).toUpperCase();
    const users = normalizedCode
      ? await query(
          `SELECT u.*
           FROM users u
           INNER JOIN institutions i ON i.id = u.institution_id
           WHERE LOWER(u.username) = LOWER(?)
             AND UPPER(i.institution_code) = ?
           LIMIT 1`,
          [normalizedUsername, normalizedCode]
        )
      : await query(
          `SELECT * FROM users
           WHERE LOWER(username) = LOWER(?)
           ORDER BY CASE
             WHEN UPPER(TRIM(role)) = 'SUPER_SYSTEM_DEVELOPER' THEN 0
             WHEN UPPER(TRIM(role)) = 'SYSTEM_DEVELOPER' THEN 1
             ELSE 2
           END, id ASC
           LIMIT 1`,
          [normalizedUsername]
        );
    if (!users.length) {
      return null;
    }
    const user = users[0];
    if (Number(user.is_active) !== 1) {
      return {
        blocked: true,
        role: normalizeRole(user.role),
        error: "This username is deactivated. Contact the System Developer."
      };
    }
    if (Number(user.is_suspended) === 1) {
      return {
        blocked: true,
        role: normalizeRole(user.role),
        error: `This account is suspended. Contact the System Developer at ${AGREEMENT_COMPANY.email} or ${AGREEMENT_COMPANY.phone}.`
      };
    }
    const normalizedRole = normalizeRole(user.role);
    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      return null;
    }
    if (
      !PASSWORD_ROTATION_EXEMPT_ROLES.has(normalizedRole) &&
      user.password_expires_at &&
      dayjs(user.password_expires_at).isValid() &&
      dayjs(user.password_expires_at).isBefore(dayjs())
    ) {
      return {
        blocked: true,
        role: normalizedRole,
        error:
          "Password expired. Use Forgot Password or contact your administrator/System Developer for reset."
      };
    }

    return {
      identity: normalizeUsername(user.username),
      role: normalizedRole,
      institution_id: user.institution_id,
      otp_email: cleanValue(user.email) || null,
      otp_phone: cleanValue(user.phone) || null,
      destination: user.email || user.phone || user.username,
      payload: {
        id: user.id,
        role: normalizedRole,
        institution_id: user.institution_id,
        full_name: user.full_name,
        username: user.username,
        assigned_grade: cleanOptionalValue(user.assigned_grade) || null,
        assigned_stream: cleanOptionalValue(user.assigned_stream) || null,
        password_last_changed_at: user.password_last_changed_at || null,
        password_expires_at: user.password_expires_at || null,
        must_change_password: Number(user.must_change_password || 0) === 1
      }
    };
  }

  async function authenticateParentByLearner(username, password) {
    const userKey = cleanValue(username);
    const passKey = cleanValue(password);
    if (!userKey || !passKey) return null;

    const learners = await query(
      `SELECT id, institution_id, full_name, parent_full_name, parent_phone, parent_email, parent_id_number,
              upi_number, assessment_number, birth_certificate_number
       FROM learners
       WHERE parent_id_number IS NOT NULL AND TRIM(parent_id_number) != ''
         AND parent_id_number IN (?, ?)
         AND (
           upi_number IN (?, ?)
           OR assessment_number IN (?, ?)
           OR birth_certificate_number IN (?, ?)
         )
       LIMIT 1`,
      [userKey, passKey, userKey, passKey, userKey, passKey, userKey, passKey]
    );

    if (!learners.length) {
      return null;
    }

    const learner = learners[0];
    const parentId = cleanValue(learner.parent_id_number) || userKey;
    const learnerLabel = cleanValue(learner.full_name) || `Learner #${learner.id}`;
    return {
      identity: userKey,
      role: ROLES.PARENT,
      institution_id: learner.institution_id,
      otp_email: cleanValue(learner.parent_email) || null,
      otp_phone: cleanValue(learner.parent_phone) || null,
      destination: learner.parent_email || learner.parent_phone || userKey,
      payload: {
        id: `PARENT-${learner.id}`,
        role: ROLES.PARENT,
        institution_id: learner.institution_id,
        learner_id: learner.id,
        learner_name: learnerLabel,
        parent_id_number: parentId,
        full_name: cleanValue(learner.parent_full_name) || `Parent of ${learnerLabel}`,
        username: userKey
      }
    };
  }

  function learnerIdentifierMatches(value, learner = {}) {
    const key = cleanValue(value);
    if (!key) return false;
    return [learner.upi_number, learner.assessment_number, learner.birth_certificate_number]
      .map((item) => cleanValue(item))
      .filter(Boolean)
      .includes(key);
  }

  async function authenticateLearner(username, password) {
    const identity = cleanValue(username);
    const passKey = cleanValue(password);
    if (!identity) return null;

    const learners = await query(
      `SELECT id, institution_id, full_name, upi_number, assessment_number, birth_certificate_number,
              learner_password_hash, parent_phone, parent_email
       FROM learners
       WHERE upi_number = ? OR assessment_number = ? OR birth_certificate_number = ?
       LIMIT 1`,
      [identity, identity, identity]
    );

    if (!learners.length) {
      return null;
    }

    const learner = learners[0];
    const valid = learner.learner_password_hash
      ? await verifyPassword(passKey, learner.learner_password_hash)
      : passKey === identity || passKey === "1234" || learnerIdentifierMatches(passKey, learner);
    if (!valid) {
      return null;
    }

    return {
      identity,
      role: ROLES.LEARNER,
      institution_id: learner.institution_id,
      otp_email: cleanValue(learner.parent_email) || null,
      otp_phone: cleanValue(learner.parent_phone) || null,
      destination: learner.parent_email || learner.parent_phone || identity,
      payload: {
        id: `LEARNER-${learner.id}`,
        role: ROLES.LEARNER,
        institution_id: learner.institution_id,
        learner_id: learner.id,
        full_name: cleanValue(learner.full_name) || `Learner #${learner.id}`,
        username: identity
      }
    };
  }

  async function completeDirectPortalLogin(req, res, account, username) {
    const securitySessionService = require("../../services/securitySessionService");
    const payload = buildAuthTokenPayload({
      ...account.payload,
      role: normalizeRole(account.role),
      username: cleanValue(account.payload?.username || account.identity || username),
      login_session_started_at: dayjs().format("YYYY-MM-DD HH:mm:ss")
    });
    const sessionRec = await securitySessionService.createLoginSession(payload.id, req, { mfaVerified: true }).catch(() => null);
    if (sessionRec?.session_id) payload.login_session_id = sessionRec.session_id;
    const token = issueToken(payload);
    if (sessionRec?.session_id) {
      await securitySessionService.attachSessionToken(sessionRec.session_id, token).catch(() => {});
    }
    const loginAuditDetails = await augmentAuthAuditDetailsWithInstitution(
      buildAuthAuditDetails(req, payload.username || username, {
        password_correct: true,
        otp_correct: true,
        otp_bypassed: true,
        login_time: payload.login_session_started_at,
        activity_done: "LOGIN_SUCCESS",
        role: payload.role
      }),
      payload.institution_id
    );
    await auditLog(payload, "LOGIN_SUCCESS", "auth", payload.id, loginAuditDetails);
    await logLoginAttemptFromReq(req, {
      username: payload.username || username,
      institution_id: payload.institution_id,
      institution_code: loginAuditDetails.institution_code || null,
      attempted_role: payload.role,
      success: true,
      failure_reason: "success",
      otp_method: loginAuditDetails.otp_channel_used || loginAuditDetails.otp_channel || null
    });
    const requiresPasswordChange = Boolean(payload.must_change_password);
    return res.json({
      token,
      role: payload.role,
      portal: toPortal(payload.role),
      requires_password_change: requiresPasswordChange,
      user: {
        ...payload,
        must_change_password: requiresPasswordChange
      }
    });
  }

  async function buildInstitutionScopedPortalMeta(institutionId = 0) {
    const scopedId = parseBoundedInt(institutionId, { fallback: 0, min: 0, max: 999999999 });
    if (!scopedId) return {};
    const rows = await query(
      `SELECT institution_level, category, institution_name, institution_code
       FROM institutions
       WHERE id = ?
       LIMIT 1`,
      [scopedId]
    );
    if (!rows.length) return {};
    const inst = rows[0];
    let levelCode = normalizeInstitutionLevelCode(inst.institution_level, inst.category);
    if (!levelCode && inst.institution_code) {
      const codeParts = String(inst.institution_code || "").split("/");
      if (codeParts[1]) {
        levelCode = normalizeInstitutionLevelCode(codeParts[1], inst.category);
      }
    }
    const gradeOptions = getGradesForInstitutionLevelCode(levelCode) || [];
    const formOptions = getFormsForInstitutionLevelCode(levelCode) || [];
    return {
      institution_level: levelCode || inst.institution_level || "",
      institution_category: inst.category || "",
      scoped_grade_options: gradeOptions.length ? gradeOptions : null,
      scoped_form_options: formOptions.length ? formOptions : null,
      scoped_learning_area_options: getLearningAreasForInstitutionLevelCode(levelCode) || []
    };
  }

  async function buildNationalDashboardExtras() {
    const [learnerRow] = await query(
      `SELECT COUNT(*) c
       FROM learners l
       INNER JOIN institutions i ON i.id = l.institution_id
       WHERE i.is_active = 1`
    ).catch(() => [[{ c: 0 }]]);
    const [activeRow] = await query(
      `SELECT COUNT(*) c
       FROM learners l
       INNER JOIN institutions i ON i.id = l.institution_id
       WHERE i.is_active = 1
         AND (
           l.status IS NULL
           OR TRIM(l.status) = ''
           OR LOWER(l.status) IN ('active', 'in session', 'continuing')
         )`
    ).catch(() => [[{ c: 0 }]]);
    const [instRow] = await query(
      "SELECT COUNT(*) c FROM institutions WHERE is_active = 1"
    ).catch(() => [[{ c: 0 }]]);
    const [userRow] = await query(
      "SELECT COUNT(*) c FROM users WHERE is_active = 1"
    ).catch(() => [[{ c: 0 }]]);
    const institutionRows = await query(
      `SELECT i.id AS institution_id,
              i.institution_name,
              i.institution_code,
              i.county,
              i.institution_level,
              i.category,
              COUNT(l.id) AS learner_count
       FROM institutions i
       LEFT JOIN learners l ON l.institution_id = i.id
       WHERE i.is_active = 1
       GROUP BY i.id, i.institution_name, i.institution_code, i.county, i.institution_level, i.category
       ORDER BY learner_count DESC, i.institution_name ASC
       LIMIT 500`
    ).catch(() => []);
    const pickerOptions = (Array.isArray(institutionRows) ? institutionRows : []).map((row) => ({
      institution_id: Number(row.institution_id || 0),
      id: Number(row.institution_id || 0),
      institution_name: row.institution_name,
      institution_code: row.institution_code,
      county: row.county,
      institution_level: row.institution_level,
      category: row.category,
      learner_count: Number(row.learner_count || 0)
    }));
    return {
      nationalLearners: Number(learnerRow?.c || 0),
      nationalActiveLearners: Number(activeRow?.c || 0),
      institutionPickerOptions: pickerOptions,
      institutionUsageTop: pickerOptions.slice(0, 20).map((row) => ({
        ...row,
        activity_score: row.learner_count
      })),
      enterpriseOverview: {
        totalInstitutions: Number(instRow?.c || 0),
        totalUsers: Number(userRow?.c || 0)
      }
    };
  }

  async function getPaginatedRows({
    table,
    institutionId,
    scopeAllInstitutions = false,
    searchFields,
    q,
    extraWhere = "",
    extraParams = [],
    gradeFilter = "",
    streamFilter = "",
    limit = 50,
    offset = 0
  }) {
    const normalizePaginationValue = (value, { fallback, min = 0, max = 5000, unlimited = false }) => {
      const parsed = Number.parseInt(String(value ?? ""), 10);
      const cap = unlimited ? getUnlimitedListMax() : max;
      if (!Number.isFinite(parsed)) return fallback;
      if (parsed < min) return min;
      if (parsed > cap) return cap;
      return parsed;
    };
    const unlimitedPeople = isPeopleRegistryTable(table);
    const scopedInstitutionId = parseBoundedInt(institutionId, { fallback: 0, min: 0, max: 999999999 });
    if (!scopeAllInstitutions && !scopedInstitutionId) return [];
    const safeLimit = normalizePaginationValue(limit, {
      fallback: unlimitedPeople ? getUnlimitedListMax() : 50,
      min: 1,
      max: unlimitedPeople ? getUnlimitedListMax() : 5000,
      unlimited: unlimitedPeople
    });
    const safeOffset = normalizePaginationValue(offset, { fallback: 0, min: 0, max: 1000000 });
    const usableFields = Array.isArray(searchFields)
      ? await getExistingColumns(table, searchFields)
      : [];
    const search = buildSearchWhere({
      fields: usableFields,
      queryValue: q,
      params: [
        ...(scopeAllInstitutions ? [] : [scopedInstitutionId]),
        ...(Array.isArray(extraParams) ? extraParams : [])
      ]
    });
    let gradeStreamWhere = "";
    const gradeStreamParams = [];
    if (table === "learners") {
      const { buildGradeColumnWhere, buildStreamColumnWhere } = require("../../utils/gradeLabels");
      const gradeQ = cleanValue(gradeFilter);
      const streamQ = cleanValue(streamFilter);
      if (gradeQ && !/^all$/i.test(gradeQ)) {
        const gradeWhere = buildGradeColumnWhere("", gradeQ);
        gradeStreamWhere += gradeWhere.sql;
        gradeStreamParams.push(...gradeWhere.params);
      }
      if (streamQ && !/^all$/i.test(streamQ)) {
        const streamWhere = buildStreamColumnWhere("", streamQ);
        gradeStreamWhere += streamWhere.sql;
        gradeStreamParams.push(...streamWhere.params);
      }
    }
    const institutionWhere = scopeAllInstitutions ? "1=1" : "institution_id = ?";
    const orderBy = table === "learners" ? "grade, stream, full_name" : "id DESC";
    const sql = `SELECT * FROM ${table}
                 WHERE ${institutionWhere} ${extraWhere}${gradeStreamWhere}${search.where}
                 ORDER BY ${orderBy}
                 LIMIT ${safeLimit} OFFSET ${safeOffset}`;
    return query(sql, [...search.params, ...gradeStreamParams]);
  }

  async function getExistingColumns(tableName, candidateColumns = []) {
    const tableColumns = await getTableColumns(tableName);
    const available = new Set(tableColumns);
    return candidateColumns.filter((column) => available.has(column));
  }

  function hideServerBuildIdentifiersFromPublicEndpoints() {
    return ["1", "true", "yes", "on"].includes(
      String(process.env.IMIS_HIDE_BUILD_STAMP_FROM_CLIENTS || "").trim().toLowerCase()
    );
  }

  function sendBuildInfoJson(req, res) {
    void req;
    res.set("Cache-Control", "no-store");
    const payload = {
      build_stamp: IIMS_BUILD_STAMP,
      public_index: PUBLIC_INDEX_FINGERPRINT,
      public_dashboard: PUBLIC_DASHBOARD_FINGERPRINT,
      server_time: new Date().toISOString(),
      password_policy: {
        min_length: PASSWORD_MIN_LENGTH,
        requires_uppercase: true,
        requires_lowercase: true,
        requires_number: true,
        requires_special: true
      },
      endpoints: ["/api/build-info", "/api/building-info"],
      security_posture: {
        csrf_enabled: String(process.env.IIMS_CSRF_ENABLED || "false").toLowerCase() === "true",
        backup_encryption: String(process.env.BACKUP_ENCRYPTION_ENABLED || "false").toLowerCase() === "true",
        lockdown_gate: Boolean(app.get("securityStateGateActive")),
        build: "v156-comprehensive"
      },
      tip:
        "Use ONLY the URL:port printed in this server banner. Stop all stray Node.exe (different port = old bundle). Reload dashboard with Ctrl+F5 / Ctrl+Shift+R. With DevTools open (F12), Network tab â†’ Enable 'Disable cache' while verifying UI.",
      shortcuts: {
        hard_reload_windows_linux: ["Ctrl+F5", "Ctrl+Shift+R"],
        devtools_disable_cache:
          "F12 â†’ Network â†’ check 'Disable cache' (applies while DevTools stays open)."
      }
    };
    if (hideServerBuildIdentifiersFromPublicEndpoints()) {
      delete payload.build_stamp;
      delete payload.public_index;
      delete payload.public_dashboard;
      payload.build_identifiers_hidden = true;
      payload.tip =
        "Detailed server fingerprints are hidden because IMIS_HIDE_BUILD_STAMP_FROM_CLIENTS is enabled. Use the dashboard footer bundle tag after login.";
    }
    res.json(payload);
  }

  app.get("/api/build-info", (req, res) => sendBuildInfoJson(req, res));
  // Common typo when testing in the browser
  app.get("/api/building-info", (req, res) => sendBuildInfoJson(req, res));
  app.get("/api/lan-access", (req, res) => {
    res.json({ ok: true, lan: true, host: req.hostname || "localhost" });
  });

  app.get("/api/meta", (_, res) => {
    const cbcLearningAreas = Array.from(
      new Set(
        CBC_LEVELS.flatMap((level) => [
          ...(Array.isArray(level.learningAreas) ? level.learningAreas : []),
          ...Object.values(level.pathways || {}).flatMap((areas) => (Array.isArray(areas) ? areas : []))
        ])
      )
    );
    res.json({
      roles: ROLES,
      permissions: PERMISSIONS,
      rolePermissions: ROLE_PERMISSIONS,
      gradeOptions: GRADES,
      cbcLevels: CBC_LEVELS,
      cbcLearningAreas,
      yearJoinedOptions: YEAR_JOINED_OPTIONS,
      yearJoinedWideOptions: YEAR_JOINED_WIDE_OPTIONS,
      formOptions: FORMS,
      termOptions: TERMS,
      genderOptions: GENDER_OPTIONS,
      nationalityOptions: WORLD_COUNTRY_OPTIONS,
      religionOptions: RELIGION_OPTIONS,
      disabilityTypes: DISABILITY_TYPE_OPTIONS,
      kenyaCountyOptions: COUNTIES.map((c) => `${c.name} (${c.code})`).concat(["Others"]),
      postalCodeTownOptions: Array.from(
        new Set(
          (Array.isArray(KENYA_POSTAL_CODES) ? KENYA_POSTAL_CODES : []).map((row) => {
            const code = cleanValue(row?.postal_code || "");
            const town = cleanValue(row?.town || row?.area || "");
            return `${code} - ${town || "Town"}`;
          })
        )
      ),
      kenyaPostalCodeSelectOptions: (Array.isArray(KENYA_POSTAL_CODES) ? KENYA_POSTAL_CODES : []).map((row) => {
        const code = cleanValue(row?.postal_code || "");
        const town = cleanValue(row?.town || row?.area || "");
        return {
          value: code,
          label: `${code} - ${town || "Town"}`,
          town: town || ""
        };
      }),
      admissionStatus: ADMISSION_STATUS,
      orphanStatus: ORPHAN_STATUS,
      relationshipOptions: RELATIONSHIP_OPTIONS,
      staffCategories: STAFF_CATEGORY,
      subjectOptions: SUBJECTS,
      examTypes: EXAM_TYPES,
      leaveTypes: LEAVE_TYPES,
      termsOfService: TERMS_OF_SERVICE,
      teacherResourceTypes: DOCUMENT_CATEGORIES.TEACHER_RESOURCE,
      legalDocumentCategories: DOCUMENT_CATEGORIES.LAW_POLICY,
      procurementDocumentTypes: DOCUMENT_CATEGORIES.PROCUREMENT,
      exportFormats: EXPORT_FORMATS,
      moduleKeys: MODULE_KEYS,
      defaultModuleAccessByRole: DEFAULT_MODULE_ACCESS_BY_ROLE,
      otpChannels: ["console", "email", "sms", "sms_email"],
      institutionModulePolicy: getClientPolicySnapshot(),
      unlimitedPeopleListMax: getUnlimitedListMax()
    });
  });

  function friendlyModuleLabel(moduleKey = "") {
    return String(moduleKey || "")
      .replaceAll("-", " ")
      .replaceAll("_", " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  app.post(
    "/api/dashboard/assistant",
    auth,
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const prompt = cleanValue(req.body?.prompt || "");
      const allModuleKeys = Array.from(new Set(Object.values(MODULE_KEYS)));
      const allowedModules = [];
      const lockedModules = [];
      for (const moduleKey of allModuleKeys) {
        // eslint-disable-next-line no-await-in-loop
        const allowed = await hasModuleAccess(req.user, moduleKey);
        if (allowed) {
          allowedModules.push(moduleKey);
        } else {
          lockedModules.push(moduleKey);
        }
      }
      const result = await answerDashboardQuestion({
        prompt,
        user: req.user,
        allowedModules,
        lockedModules
      });
      res.json(result);
    })
  );

  app.get("/api/health/live", (_, res) => {
    res.json({ status: "ok", service: "IIMS API", live: true });
  });

  app.get("/api/health", asyncHandler(async (_, res) => {
    const timeoutMs = Number(process.env.HEALTH_DB_TIMEOUT_MS || 5000);
    try {
      await Promise.race([
        query("SELECT 1"),
        new Promise((_, reject) => {
          setTimeout(() => reject(new Error("health_db_timeout")), timeoutMs);
        })
      ]);
      res.json({ status: "ok", service: "IIMS API", db: "ok" });
    } catch (err) {
      res.status(503).json({
        status: "degraded",
        service: "IIMS API",
        db: "timeout",
        error: err.message || "Database health check failed."
      });
    }
  }));

  function collectLanIpv4Candidates() {
    const nets = os.networkInterfaces();
    const candidates = [];
    for (const [ifaceName, entries] of Object.entries(nets)) {
      for (const entry of entries || []) {
        if (!entry || entry.family !== "IPv4" || entry.internal) continue;
        const address = String(entry.address || "").trim();
        if (!address || address.startsWith("127.")) continue;
        candidates.push({
          interface: ifaceName,
          address,
          isVirtual: /^(172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(address)
        });
      }
    }
    return candidates;
  }

  function pickPreferredLanAddress(candidates = []) {
    const physical = candidates.filter((row) => !row.isVirtual);
    const pool = physical.length ? physical : candidates;
    const wifiFirst =
      pool.find((row) => /wi-?fi|wlan|wireless/i.test(row.interface)) ||
      pool.find((row) => row.address.startsWith("192.168.")) ||
      pool.find((row) => row.address.startsWith("10.")) ||
      pool[0];
    return wifiFirst?.address || "";
  }

  app.get("/api/system/host-lan-url", (req, res) => {
    const port = Number(process.env.PORT || 5080);
    const candidates = collectLanIpv4Candidates();
    const host = pickPreferredLanAddress(candidates);
    const baseUrl = host ? `http://${host}:${port}` : "";
    res.json({
      port,
      host,
      login_url: baseUrl ? `${baseUrl}/` : "",
      mobile_connect_url: baseUrl ? `${baseUrl}/mobile-connect.html` : "",
      candidates: candidates.map((row) => ({
        interface: row.interface,
        address: row.address,
        url: `http://${row.address}:${port}/`,
        virtual: row.isVirtual
      })),
      hint: host
        ? "Use this URL on phones or other laptops on the same Wi-Fi. Do not use localhost on mobile."
        : "No LAN IPv4 detected. Connect Wi-Fi and ensure HOST=0.0.0.0 in .env."
    });
  });

  app.get("/api/health/messaging", (_, res) => {
    const payload = {
      smtp_configured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
      twilio_sms_configured: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM),
      twilio_verify_configured: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_VERIFY_SERVICE_SID),
      otp_channels_supported: ["console", "email", "sms", "sms_email"]
    };
    if (hideServerBuildIdentifiersFromPublicEndpoints()) {
      payload.build_identifiers_hidden = true;
    } else {
      payload.build_stamp = IIMS_BUILD_STAMP;
    }
    res.json(payload);
  });

  async function findScopedUserRow(username, institutionCode) {
    const normalizedUsername = cleanValue(username);
    const normalizedCode = cleanValue(institutionCode).toUpperCase();
    if (!normalizedUsername || !normalizedCode) return null;
    const rows = await query(
      `SELECT u.*
       FROM users u
       INNER JOIN institutions i ON i.id = u.institution_id
       WHERE LOWER(u.username) = LOWER(?)
         AND UPPER(i.institution_code) = ?
       LIMIT 1`,
      [normalizedUsername, normalizedCode]
    );
    return rows[0] || null;
  }

  async function accountMatchesInstitutionCode(account, institutionRow) {
    if (!account || !institutionRow?.id) return false;
    const accountInstitutionId = Number(account.institution_id || account.payload?.institution_id || 0);
    return accountInstitutionId === Number(institutionRow.id);
  }

  async function authenticateLoginCredentials(req, res, options = {}) {
    const genericError = options.genericError !== false;
    const username = cleanValue(req.body?.username).toUpperCase();
    const password = cleanValue(req.body?.password);
    const institutionCode = cleanOptionalValue(req.body?.institution_code);
    const normalizedInstitutionCode = institutionCode ? cleanValue(institutionCode).toUpperCase() : "";
    const auditBase = buildAuthAuditDetails(req, username, {
      password_correct: false,
      otp_correct: false,
      institution_code: normalizedInstitutionCode || null
    });
    if (!normalizedInstitutionCode || !username || !password) {
      await logLoginAttemptFromReq(req, {
        username: username || null,
        institution_code: normalizedInstitutionCode || null,
        success: false,
        failure_reason: !normalizedInstitutionCode ? "wrong_institution_code" : "unknown_username"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return {
        ok: false,
        status: 400,
        body: {
          error: "Institution code, username, and password are required.",
          credentials_verified: false
        }
      };
    }
    const usernameValidationError = validateUsername(username, "username");
    if (usernameValidationError) {
      await logLoginAttemptFromReq(req, {
        username,
        institution_code: normalizedInstitutionCode,
        success: false,
        failure_reason: "unknown_username"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return {
        ok: false,
        status: 400,
        body: { error: usernameValidationError, field: "username", credentials_verified: false }
      };
    }

    const institutionRow = await resolveInstitutionByCode(normalizedInstitutionCode);
    if (!institutionRow) {
      await auditLog(
        { institution_id: null, id: null, role: "PUBLIC" },
        "LOGIN_FAILED",
        "auth",
        null,
        { ...auditBase, reason: "INVALID_INSTITUTION_CODE", institution_code: normalizedInstitutionCode }
      );
      await logLoginAttemptFromReq(req, {
        username,
        institution_code: normalizedInstitutionCode,
        success: false,
        failure_reason: "wrong_institution_code"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return {
        ok: false,
        status: 401,
        body: {
          error: genericError ? "Incorrect credentials." : "Wrong institution code.",
          field: genericError ? undefined : "institution_code",
          credentials_verified: false,
          otp_sent: false,
          error_code: genericError ? "INCORRECT_CREDENTIALS" : "WRONG_INSTITUTION_CODE"
        }
      };
    }
    if (Number(institutionRow.is_active || 0) !== 1) {
      await logLoginAttemptFromReq(req, {
        username,
        institution_id: institutionRow.id,
        institution_code: normalizedInstitutionCode,
        success: false,
        failure_reason: "account_inactive"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return {
        ok: false,
        status: 403,
        body: {
          error: "Institution is deactivated. Contact the System Developer.",
          field: "institution_code",
          credentials_verified: false
        }
      };
    }

    const securityUser = await getActiveUserSecurityState(username, normalizedInstitutionCode);
    if (isAccountLocked(securityUser)) {
      await logLoginAttemptFromReq(req, {
        username,
        institution_id: securityUser?.institution_id || institutionRow?.id || null,
        institution_code: normalizedInstitutionCode,
        attempted_role: securityUser?.role || null,
        success: false,
        failure_reason: "account_locked"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return {
        ok: false,
        status: 423,
        body: {
          error: "Account temporarily locked due to repeated failed login attempts.",
          locked_until: normalizeDateTime(securityUser?.locked_until),
          credentials_verified: false,
          error_code: "ACCOUNT_LOCKED"
        }
      };
    }

    const userAccount = await authenticateByUserTable(username, password, normalizedInstitutionCode);
    if (userAccount?.blocked) {
      await logLoginAttemptFromReq(req, {
        username,
        institution_id: userAccount?.institution_id || securityUser?.institution_id || institutionRow?.id || null,
        institution_code: normalizedInstitutionCode,
        attempted_role: userAccount?.role || securityUser?.role || null,
        success: false,
        failure_reason: "account_inactive"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return {
        ok: false,
        status: 403,
        body: {
          error: userAccount.error,
          role: userAccount.role,
          action_required: "PASSWORD_RESET_REQUIRED",
          credentials_verified: false
        }
      };
    }
    let account =
      userAccount ||
      (await authenticateParentByLearner(username, password)) ||
      (await authenticateLearner(username, password));

    if (account && !(await accountMatchesInstitutionCode(account, institutionRow))) {
      account = null;
    }

    if (!account) {
      const failureState = await recordFailedLoginAttempt(securityUser || {});
      let field = "password";
      const scopedUser = await findScopedUserRow(username, normalizedInstitutionCode);
      if (!scopedUser) {
        field = "username";
      } else {
        const passwordOk = await verifyPassword(password, scopedUser.password_hash);
        if (!passwordOk) field = "password";
      }
      await auditLog(
        {
          institution_id: securityUser?.institution_id || institutionRow?.id || null,
          id: securityUser?.id || null,
          role: securityUser?.role || "PUBLIC"
        },
        "LOGIN_FAILED",
        "auth",
        securityUser?.id || null,
        {
          ...auditBase,
          remaining_attempts: failureState?.remainingAttempts ?? null,
          locked_until: failureState?.lockedUntil || null,
          reason: "INVALID_CREDENTIALS",
          field,
          institution_code: normalizedInstitutionCode || auditBase.institution_code || null
        }
      );
      await logLoginAttemptFromReq(req, {
        username,
        institution_id: securityUser?.institution_id || institutionRow?.id || null,
        institution_code: normalizedInstitutionCode,
        attempted_role: securityUser?.role || scopedUser?.role || null,
        success: false,
        failure_reason: mapAuditReasonToFailureReason("INVALID_CREDENTIALS", field)
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return {
        ok: false,
        status: failureState?.lockedUntil ? 423 : 401,
        body: {
          error: failureState?.lockedUntil
            ? "Account temporarily locked due to repeated failed login attempts."
            : genericError
              ? "Incorrect credentials."
              : "Wrong password.",
          credentials_verified: false,
          otp_sent: false,
          remaining_attempts: failureState?.remainingAttempts,
          locked_until: failureState?.lockedUntil,
          error_code: failureState?.lockedUntil ? "ACCOUNT_LOCKED" : "INCORRECT_CREDENTIALS"
        }
      };
    }

    if (securityUser?.id) {
      await resetLoginFailureState(securityUser.id, securityUser.institution_id);
    }

    return {
      ok: true,
      username,
      password,
      account,
      institutionRow,
      securityUser
    };
  }

  async function deliverLoginOtp(req, res, authResult) {
    const { username, account } = authResult;
    const otpChannel = req.body?.otpChannel;

    if (isOtpExemptRole(account.role)) {
      return completeDirectPortalLogin(req, res, account, username);
    }
    if (!isLoginOtpRequired()) {
      return completeDirectPortalLogin(req, res, account, username);
    }

    const otpCooldown = checkOtpRequestCooldown(account.identity);
    if (!otpCooldown.allowed) {
      return res.status(429).json({
        error: "OTP already requested recently. Please wait before requesting another code.",
        otp_resend_available_after_seconds: otpCooldown.remainingSeconds,
        credentials_verified: true
      });
    }

    const requestedChannel =
      cleanValue(
        otpChannel || process.env.IMIS_LOGIN_OTP_DEFAULT_CHANNEL || process.env.OTP_CHANNEL || "email"
      ).toLowerCase() || "email";
    const nodeEnvLower = String(process.env.NODE_ENV || "").toLowerCase();
    let deliveryPlan =
      buildParallelOtpDeliveries(requestedChannel, account) ||
      buildParallelOtpDeliveries("sms_email", account);
    if (nodeEnvLower !== "production") {
      const envChannel = cleanValue(process.env.OTP_CHANNEL || "console").toLowerCase();
      const providersReady = emailChannelReady() || smsChannelReady();
      if (!deliveryPlan && (envChannel === "console" || !providersReady || !otpDeliveryConfigured())) {
        deliveryPlan = buildParallelOtpDeliveries("console", account) || deliveryPlan;
      }
    }
    if (!deliveryPlan) {
      return res.status(503).json({
        error: buildOtpDeliveryUnavailableMessage(),
        field: "otp_channel",
        otp_sent: false,
        credentials_verified: true,
        otp_channel_requested: requestedChannel
      });
    }
    const effectiveChannel = deliveryPlan?.primaryChannel || "console";
    const effectiveDestination =
      deliveryPlan?.primaryDestination || cleanValue(account.destination) || cleanValue(account.identity) || "console";
    const otpSession = await createOtpSession({
      identity: account.identity,
      role: account.role,
      institutionId: account.institution_id,
      payload: account.payload,
      destination: effectiveDestination,
      channel: effectiveChannel,
      deliveryPlan,
      otpContext: {
        fullName: account.payload?.full_name || account.full_name || username,
        institutionName: account.institution_name || "Institution",
        username: account.payload?.username || username,
        ipAddress: buildAuthAuditDetails(req, username).ip_address || "Unknown",
        deviceName: String(req.headers["user-agent"] || "Unknown device").slice(0, 120)
      }
    });
    const sendLog = otpSession.sendResults || [];
    const nodeEnvLower2 = String(process.env.NODE_ENV || "").toLowerCase();
    const deliveryInterpretation = interpretOtpSendResults(sendLog);
    if (nodeEnvLower2 === "production" && !deliveryInterpretation.anyRealDelivery) {
      return res.status(503).json({
        error:
          "OTP could not be sent to your email or phone. Confirm your account contact details or try SMS if email fails.",
        otp_sent: false,
        credentials_verified: true,
        otp_channel_requested: requestedChannel,
        otp_channel_used: effectiveChannel,
        otp_delivery_log: sendLog
      });
    }

    const otpExpirySeconds = Math.max(Number(process.env.OTP_EXPIRY_MINUTES || 10), 1) * 60;
    return res.json({
      message: "OTP sent. Check SMS and Email for your code.",
      role: account.role,
      portal: toPortal(account.role),
      credentials_verified: true,
      otp_sent: true,
      otp_channel: effectiveChannel,
      otp_channel_requested: requestedChannel,
      otp_channel_used: effectiveChannel,
      otp_delivery_log: otpSession.sendResults || [],
      otp_resend_available_after_seconds: OTP_RESEND_COOLDOWN_SECONDS,
      otp_expires_in_seconds: otpExpirySeconds,
      ...clientLoginOtpPayload(otpSession, { nodeEnv: nodeEnvLower2 })
    });
  }

  app.post("/api/auth/verify-credentials", authLoginRateLimit, asyncHandler(async (req, res) => {
    const authResult = await authenticateLoginCredentials(req, res, { genericError: true });
    if (!authResult.ok) {
      return res.status(authResult.status).json(authResult.body);
    }
    const { username, account } = authResult;
    if (isOtpExemptRole(account.role) || !isLoginOtpRequired()) {
      return completeDirectPortalLogin(req, res, account, username);
    }
    return res.json({
      message: "Correct login credentials.",
      credentials_verified: true,
      otp_required: true,
      role: account.role,
      portal: toPortal(account.role),
      otp_sent: false
    });
  }));

  app.post("/api/auth/request-login-otp", authLoginRateLimit, asyncHandler(async (req, res) => {
    const authResult = await authenticateLoginCredentials(req, res, { genericError: true });
    if (!authResult.ok) {
      return res.status(authResult.status).json(authResult.body);
    }
    return deliverLoginOtp(req, res, authResult);
  }));

  app.post("/api/auth/login", loginIpLimiter, authLoginRateLimit, asyncHandler(async (req, res) => {
    if (parseTruthy(req.body?.credentials_only)) {
      const authResult = await authenticateLoginCredentials(req, res, { genericError: true });
      if (!authResult.ok) {
        return res.status(authResult.status).json(authResult.body);
      }
      const { username: verifiedUsername, account } = authResult;
      if (isOtpExemptRole(account.role) || !isLoginOtpRequired()) {
        return completeDirectPortalLogin(req, res, account, verifiedUsername);
      }
      return res.json({
        message: "Correct login credentials.",
        credentials_verified: true,
        otp_required: true,
        role: account.role,
        portal: toPortal(account.role),
        otp_sent: false
      });
    }
    if (parseTruthy(req.body?.request_otp_only)) {
      const authResult = await authenticateLoginCredentials(req, res, { genericError: true });
      if (!authResult.ok) {
        return res.status(authResult.status).json(authResult.body);
      }
      return deliverLoginOtp(req, res, authResult);
    }

    const username = cleanValue(req.body?.username).toUpperCase();
    const password = cleanValue(req.body?.password);
    const otpChannel = req.body?.otpChannel;
    const institutionCode = cleanOptionalValue(req.body?.institution_code);
    const normalizedInstitutionCode = institutionCode ? cleanValue(institutionCode).toUpperCase() : "";
    const auditBase = buildAuthAuditDetails(req, username, {
      password_correct: false,
      otp_correct: false,
      institution_code: normalizedInstitutionCode || null
    });
    if (!normalizedInstitutionCode || !username || !password) {
      await auditLog(
        { institution_id: null, id: null, role: "PUBLIC" },
        "LOGIN_FAILED",
        "auth",
        null,
        { ...auditBase, reason: "MISSING_CREDENTIALS" }
      );
      await logLoginAttemptFromReq(req, {
        username: username || null,
        institution_code: normalizedInstitutionCode || null,
        success: false,
        failure_reason: !normalizedInstitutionCode ? "wrong_institution_code" : "unknown_username"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return res.status(400).json({
        error: "Institution code, username, and password are required.",
        credentials_verified: false
      });
    }
    const usernameValidationError = validateUsername(username, "username");
    if (usernameValidationError) {
      await logLoginAttemptFromReq(req, {
        username,
        institution_code: normalizedInstitutionCode,
        success: false,
        failure_reason: "unknown_username"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return res.status(400).json({ error: usernameValidationError, field: "username" });
    }

    const institutionRow = await resolveInstitutionByCode(normalizedInstitutionCode);
    if (!institutionRow) {
      await auditLog(
        { institution_id: null, id: null, role: "PUBLIC" },
        "LOGIN_FAILED",
        "auth",
        null,
        { ...auditBase, reason: "INVALID_INSTITUTION_CODE", institution_code: normalizedInstitutionCode }
      );
      await logLoginAttemptFromReq(req, {
        username,
        institution_code: normalizedInstitutionCode,
        success: false,
        failure_reason: "wrong_institution_code"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return res.status(401).json({
        error: "Wrong institution code.",
        field: "institution_code",
        credentials_verified: false,
        otp_sent: false,
        error_code: "WRONG_INSTITUTION_CODE"
      });
    }
    if (Number(institutionRow.is_active || 0) !== 1) {
      await logLoginAttemptFromReq(req, {
        username,
        institution_id: institutionRow.id,
        institution_code: normalizedInstitutionCode,
        success: false,
        failure_reason: "account_inactive"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return res.status(403).json({
        error: "Institution is deactivated. Contact the System Developer.",
        field: "institution_code",
        credentials_verified: false
      });
    }

    const securityUser = await getActiveUserSecurityState(username, normalizedInstitutionCode);
    if (isAccountLocked(securityUser)) {
      await auditLog(
        {
          institution_id: securityUser?.institution_id || null,
          id: securityUser?.id || null,
          role: securityUser?.role || "PUBLIC"
        },
        "ACCOUNT_LOCKED",
        "auth",
        securityUser?.id || null,
        {
          ...auditBase,
          reason: "ACCOUNT_TEMPORARILY_LOCKED",
          locked_until: normalizeDateTime(securityUser?.locked_until)
        }
      );
      await logLoginAttemptFromReq(req, {
        username,
        institution_id: securityUser?.institution_id || institutionRow?.id || null,
        institution_code: normalizedInstitutionCode,
        attempted_role: securityUser?.role || null,
        success: false,
        failure_reason: "account_locked"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return res.status(423).json({
        error: "Account temporarily locked due to repeated failed login attempts.",
        locked_until: normalizeDateTime(securityUser?.locked_until)
      });
    }

    const userAccount = await authenticateByUserTable(username, password, normalizedInstitutionCode);
    if (userAccount?.blocked) {
      await auditLog(
        {
          institution_id: userAccount?.institution_id || securityUser?.institution_id || null,
          id: userAccount?.payload?.id || securityUser?.id || null,
          role: userAccount?.role || securityUser?.role || "PUBLIC"
        },
        "LOGIN_FAILED",
        "auth",
        userAccount?.payload?.id || securityUser?.id || null,
        {
          ...auditBase,
          password_correct: true,
          reason: "PASSWORD_EXPIRED"
        }
      );
      await logLoginAttemptFromReq(req, {
        username,
        institution_id: userAccount?.institution_id || securityUser?.institution_id || institutionRow?.id || null,
        institution_code: normalizedInstitutionCode,
        attempted_role: userAccount?.role || securityUser?.role || null,
        success: false,
        failure_reason: "account_inactive"
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return res.status(403).json({
        error: userAccount.error,
        role: userAccount.role,
        action_required: "PASSWORD_RESET_REQUIRED"
      });
    }
    let account =
      userAccount ||
      (await authenticateParentByLearner(username, password)) ||
      (await authenticateLearner(username, password));

    if (account && !(await accountMatchesInstitutionCode(account, institutionRow))) {
      account = null;
    }

    if (!account) {
      const failureState = await recordFailedLoginAttempt(securityUser || {});
      let field = "password";
      let message = "Wrong password.";
      const scopedUser = await findScopedUserRow(username, normalizedInstitutionCode);
      if (!scopedUser) {
        field = "username";
        message = "Wrong username.";
      } else {
        const passwordOk = await verifyPassword(password, scopedUser.password_hash);
        if (!passwordOk) {
          field = "password";
          message = "Wrong password.";
        }
      }
      await auditLog(
        {
          institution_id: securityUser?.institution_id || institutionRow?.id || null,
          id: securityUser?.id || null,
          role: securityUser?.role || "PUBLIC"
        },
        "LOGIN_FAILED",
        "auth",
        securityUser?.id || null,
        {
          ...auditBase,
          remaining_attempts: failureState?.remainingAttempts ?? null,
          locked_until: failureState?.lockedUntil || null,
          reason: "INVALID_CREDENTIALS",
          field,
          failure_detail: describeLoginFailureDetail("INVALID_CREDENTIALS", field),
          institution_code: normalizedInstitutionCode || auditBase.institution_code || null
        }
      );
      await logLoginAttemptFromReq(req, {
        username,
        institution_id: securityUser?.institution_id || institutionRow?.id || null,
        institution_code: normalizedInstitutionCode,
        attempted_role: securityUser?.role || null,
        success: false,
        failure_reason: mapAuditReasonToFailureReason("INVALID_CREDENTIALS", field)
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      const errorCode =
        field === "institution_code"
          ? "WRONG_INSTITUTION_CODE"
          : field === "username"
            ? "WRONG_USERNAME"
            : "WRONG_PASSWORD";
      return res.status(failureState?.lockedUntil ? 423 : 401).json({
        error: failureState?.lockedUntil
          ? "Account temporarily locked due to repeated failed login attempts."
          : message,
        field,
        otp_sent: false,
        credentials_verified: false,
        remaining_attempts: failureState?.remainingAttempts,
        locked_until: failureState?.lockedUntil,
        error_code: failureState?.lockedUntil ? "ACCOUNT_LOCKED" : errorCode
      });
    }
    if (securityUser?.id) {
      await resetLoginFailureState(securityUser.id, securityUser.institution_id);
    }

    if (isOtpExemptRole(account.role)) {
      return completeDirectPortalLogin(req, res, account, username);
    }

    if (!isLoginOtpRequired()) {
      return completeDirectPortalLogin(req, res, account, username);
    }

    const otpCooldown = checkOtpRequestCooldown(account.identity);
    if (!otpCooldown.allowed) {
      await auditLog(
        {
          institution_id: account?.institution_id || securityUser?.institution_id || null,
          id: account?.payload?.id || securityUser?.id || null,
          role: account?.role || securityUser?.role || "PUBLIC"
        },
        "OTP_RESEND_BLOCKED",
        "otp_sessions",
        null,
        {
          ...buildAuthAuditDetails(req, username, {
            password_correct: true,
            otp_correct: false,
            otp_resend_available_after_seconds: otpCooldown.remainingSeconds
          })
        }
      );
      return res.status(429).json({
        error: "OTP already requested recently. Please wait before requesting another code.",
        otp_resend_available_after_seconds: otpCooldown.remainingSeconds
      });
    }

    const requestedChannel =
      cleanValue(
        otpChannel || process.env.IMIS_LOGIN_OTP_DEFAULT_CHANNEL || process.env.OTP_CHANNEL || "email"
      ).toLowerCase() || "email";
    const nodeEnvLower = String(process.env.NODE_ENV || "").toLowerCase();
    let deliveryPlan =
      buildParallelOtpDeliveries(requestedChannel, account) ||
      buildParallelOtpDeliveries("sms_email", account);
    if (nodeEnvLower !== "production") {
      const envChannel = cleanValue(process.env.OTP_CHANNEL || "console").toLowerCase();
      const providersReady = emailChannelReady() || smsChannelReady();
      if (!deliveryPlan && (envChannel === "console" || !providersReady || !otpDeliveryConfigured())) {
        deliveryPlan = buildParallelOtpDeliveries("console", account) || deliveryPlan;
      }
    }
    if (!deliveryPlan) {
      await auditLog(
        {
          institution_id: account?.institution_id || null,
          id: account?.payload?.id || null,
          role: account?.role || "PUBLIC"
        },
        "OTP_DELIVERY_UNAVAILABLE",
        "otp_sessions",
        null,
        buildAuthAuditDetails(req, username, { password_correct: true, otp_channel_requested: requestedChannel })
      );
      return res.status(503).json({
        error: buildOtpDeliveryUnavailableMessage(),
        field: "otp_channel",
        otp_sent: false,
        credentials_verified: true,
        otp_channel_requested: requestedChannel
      });
    }
    const effectiveChannel = deliveryPlan?.primaryChannel || "console";
    const effectiveDestination =
      deliveryPlan?.primaryDestination || cleanValue(account.destination) || cleanValue(account.identity) || "console";
    const otpSession = await createOtpSession({
      identity: account.identity,
      role: account.role,
      institutionId: account.institution_id,
      payload: account.payload,
      destination: effectiveDestination,
      channel: effectiveChannel,
      deliveryPlan,
      otpContext: {
        fullName: account.payload?.full_name || account.full_name || username,
        institutionName: account.institution_name || "Institution",
        username: account.payload?.username || username,
        ipAddress: buildAuthAuditDetails(req, username).ip_address || "Unknown",
        deviceName: String(req.headers["user-agent"] || "Unknown device").slice(0, 120)
      }
    });
    const sendLog = otpSession.sendResults || [];
    const otpDispatchOk = (line) =>
      typeof line === "string" && (line.endsWith(":ok") || (nodeEnvLower !== "production" && line.endsWith(":pending")));
    const okSteps = sendLog.filter(otpDispatchOk);
    const hardFailures = sendLog.filter(
      (line) => typeof line === "string" && !otpDispatchOk(line)
    );
    const allDeliveriesFailed = sendLog.length > 0 && okSteps.length === 0;
    const consoleOtpOnFailure =
      nodeEnvLower !== "production" &&
      parseTruthy(process.env.IMIS_CONSOLE_OTP_ON_DISPATCH_FAILURE || process.env.IMIS_CONSOLE_OTP_ON_FAILURE);
    if (consoleOtpOnFailure && allDeliveriesFailed) {
      // eslint-disable-next-line no-console
      console.warn(
        `[OTP][dev] Dispatch failed for ${cleanValue(username)} — check SMTP/SMS config. Channels: ${hardFailures.join(", ") || "none"}`
      );
    } else if (nodeEnvLower !== "production" && okSteps.some((line) => line.endsWith(":pending"))) {
      logOtpToDevConsole({
        identity: username,
        destination: account.destination || username,
        reason: "queued for delivery — check inbox"
      });
    }
    const loggedOtpDetails = await augmentAuthAuditDetailsWithInstitution(
      buildAuthAuditDetails(req, username, {
        password_correct: true,
        otp_correct: false,
        otp_channel_requested: requestedChannel,
        otp_channel_used: effectiveChannel,
        otp_channels_delivered: otpSession.sendResults || [],
        otp_expires_at: otpSession.expiresAt
      }),
      account.institution_id
    );
    await auditLog(
      {
        institution_id: account?.institution_id || null,
        id: account?.payload?.id || null,
        role: account?.role || "PUBLIC"
      },
      "OTP_REQUESTED",
      "otp_sessions",
      null,
      loggedOtpDetails
    );

    const deliveryInterpretation = interpretOtpSendResults(sendLog);
    if (nodeEnvLower === "production" && !deliveryInterpretation.anyRealDelivery) {
      await auditLog(
        {
          institution_id: account?.institution_id || null,
          id: account?.payload?.id || null,
          role: account?.role || "PUBLIC"
        },
        "OTP_DELIVERY_FAILED",
        "otp_sessions",
        null,
        {
          ...loggedOtpDetails,
          otp_delivery_failures: deliveryInterpretation.failures
        }
      );
      return res.status(503).json({
        error:
          "OTP could not be sent to your email or phone. Confirm your account contact details or try SMS if email fails. Contact your ICT Manager if this continues.",
        otp_sent: false,
        credentials_verified: true,
        otp_channel_requested: requestedChannel,
        otp_channel_used: effectiveChannel,
        otp_delivery_log: sendLog
      });
    }

    const usedFallbackFromLogin = requestedChannel !== effectiveChannel && effectiveChannel === "console";
    const smsEmailPartial =
      requestedChannel === "sms_email" &&
      okSteps.length > 0 &&
      deliveryPlan?.channels?.length &&
      okSteps.length < deliveryPlan.channels.length;

    let messageBody = "OTP sent. Check SMS and Email for your code.";
    if (effectiveChannel === "console" || (sendLog.length && !okSteps.length)) {
      messageBody =
        "OTP could not be delivered through SMS or Email. Enter the code shown below or configure SendGrid/SMTP and Africa's Talking.";
    } else if (smsEmailPartial) {
      messageBody =
        `OTP reached ${okSteps.length} channel(s); another destination failed â€” see otp_delivery_log in the developer tools network response.`;
    } else if (usedFallbackFromLogin) {
      messageBody =
        `Login requested ${requestedChannel}; delivery fell back because a provider is missing â€” verify SMTP/SMS credentials and profile contacts.`;
    }

    const otpExpirySeconds = Math.max(Number(process.env.OTP_EXPIRY_MINUTES || 10), 1) * 60;

    return res.json({
      message: messageBody,
      role: account.role,
      portal: toPortal(account.role),
      credentials_verified: true,
      otp_sent: true,
      otp_channel: effectiveChannel,
      otp_channel_requested: requestedChannel,
      otp_channel_used: effectiveChannel,
      otp_delivery_log: otpSession.sendResults || [],
      otp_resend_available_after_seconds: OTP_RESEND_COOLDOWN_SECONDS,
      otp_expires_in_seconds: otpExpirySeconds,
      ...clientLoginOtpPayload(otpSession, { nodeEnv: nodeEnvLower })
    });
  }));

  app.post("/api/auth/verify-otp", otpVerifyRateLimit, asyncHandler(async (req, res) => {
    const username = normalizeUsername(req.body?.username || "");
    const otp = cleanValue(req.body?.otp);
    const otpAuditBase = buildAuthAuditDetails(req, username, {
      password_correct: true,
      otp_correct: false
    });
    if (!username || !otp) {
      return res.status(400).json({ error: "Username and OTP are required." });
    }

    const sessions = await query(
      `SELECT * FROM otp_sessions
       WHERE UPPER(identity_value) = ? AND otp_code = ? AND is_used = 0 AND expires_at > NOW()
       ORDER BY id DESC
       LIMIT 20`,
      [username, otp]
    );

    if (!sessions.length) {
      const failure = await recordOtpFailure(username);
      await auditLog(
        { institution_id: null, id: null, role: "PUBLIC" },
        "OTP_VERIFY_FAILED",
        "otp_sessions",
        null,
        {
          ...otpAuditBase,
          remaining_attempts: failure?.remainingAttempts ?? null
        }
      );
      await logLoginAttemptFromReq(req, {
        username,
        success: false,
        failure_reason: "wrong_otp",
        otp_method: cleanValue(req.body?.otp_channel || req.body?.otpChannel || "email")
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return res.status(401).json({
        error: "Invalid or expired OTP.",
        remaining_attempts: failure?.remainingAttempts ?? null
      });
    }

    let payload = null;
    let session = null;
    for (const candidate of sessions) {
      try {
        const parsed = parseStoredJson(candidate.payload_json);
        if (parsed && typeof parsed === "object") {
          session = candidate;
          payload = parsed;
          break;
        }
        // Invalidate empty or non-object payloads to keep OTP store healthy.
        // eslint-disable-next-line no-await-in-loop
        await query("UPDATE otp_sessions SET is_used = 1 WHERE id = ?", [candidate.id]);
      } catch (error) {
        // Invalidate malformed payload rows so future verifications skip them.
        // eslint-disable-next-line no-await-in-loop
        await query("UPDATE otp_sessions SET is_used = 1 WHERE id = ?", [candidate.id]);
      }
    }
    if (!session || !payload) {
      const failure = await recordOtpFailure(username);
      await auditLog(
        { institution_id: null, id: null, role: "PUBLIC" },
        "OTP_VERIFY_FAILED",
        "otp_sessions",
        null,
        {
          ...otpAuditBase,
          reason: "MALFORMED_OR_INVALID_STORED_SESSION",
          remaining_attempts: failure?.remainingAttempts ?? null
        }
      );
      await logLoginAttemptFromReq(req, {
        username,
        success: false,
        failure_reason: "otp_expired",
        otp_method: cleanValue(req.body?.otp_channel || req.body?.otpChannel || "email")
      }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error("[login-attempts] record failed:", err.message);
      });
      return res.status(401).json({
        error: "Invalid or expired OTP. Please request a fresh OTP and try again.",
        remaining_attempts: failure?.remainingAttempts ?? null
      });
    }
    await query("UPDATE otp_sessions SET is_used = 1 WHERE id = ?", [session.id]);
    await recordOtpSuccess(session.id);
    payload.role = normalizeRole(payload.role);
    payload.login_session_started_at = dayjs().format("YYYY-MM-DD HH:mm:ss");
    const effectivePayload = buildAuthTokenPayload(payload);
    const securitySessionService = require("../../services/securitySessionService");
    const sessionRec = await securitySessionService.createLoginSession(effectivePayload.id, req, { mfaVerified: true }).catch(() => null);
    if (sessionRec?.session_id) effectivePayload.login_session_id = sessionRec.session_id;
    const token = issueToken(effectivePayload);
    if (sessionRec?.session_id) {
      await securitySessionService.attachSessionToken(sessionRec.session_id, token).catch(() => {});
    }
    const loginAuditDetails = await augmentAuthAuditDetailsWithInstitution(
      buildAuthAuditDetails(req, effectivePayload.username || username, {
        password_correct: true,
        otp_correct: true,
        login_time: effectivePayload.login_session_started_at,
        activity_done: "LOGIN_SUCCESS",
        role: effectivePayload.role
      }),
      effectivePayload.institution_id
    );
    await auditLog(effectivePayload, "LOGIN_SUCCESS", "auth", effectivePayload.id, loginAuditDetails);
    await logLoginAttemptFromReq(req, {
      username: effectivePayload.username || username,
      institution_id: effectivePayload.institution_id,
      institution_code: loginAuditDetails.institution_code || null,
      attempted_role: effectivePayload.role,
      success: true,
      failure_reason: "success",
      otp_method: cleanValue(session?.channel || req.body?.otp_channel || req.body?.otpChannel || "email")
    }).catch((err) => {
      // eslint-disable-next-line no-console
      console.error("[login-attempts] record failed:", err.message);
    });

    res.json({
      token,
      role: effectivePayload.role,
      portal: toPortal(effectivePayload.role),
      requires_password_change: Boolean(effectivePayload.must_change_password),
      user: {
        ...effectivePayload,
        must_change_password: Boolean(effectivePayload.must_change_password)
      }
    });
  }));

  app.get("/api/auth/me", auth, asyncHandler(async (req, res) => {
    const sessionStartedAt = resolveSessionStartedAt(req.user || {});
    const sessionExpiresAt = sessionStartedAt
      ? sessionStartedAt.add(SESSION_MAX_HOURS, "hour").format("YYYY-MM-DD HH:mm:ss")
      : null;
    if (!req.user?.id || String(req.user.id).startsWith("PARENT-") || String(req.user.id).startsWith("LEARNER-")) {
      return res.json({
        id: req.user?.id || null,
        role: req.user?.role || null,
        institution_id: req.user?.institution_id || null,
        full_name: req.user?.full_name || null,
        username: req.user?.username || null,
        password_last_changed_at: null,
        password_expires_at: null,
        must_change_password: false,
        password_days_remaining: null,
        session_started_at: sessionStartedAt ? sessionStartedAt.format("YYYY-MM-DD HH:mm:ss") : null,
        session_expires_at: sessionExpiresAt,
        session_max_hours: SESSION_MAX_HOURS
      });
    }

    const rows = await query(
      `SELECT u.id, u.role, u.institution_id, u.full_name, u.username, u.email, u.phone,
              u.assigned_grade, u.assigned_stream,
              u.password_last_changed_at, u.password_expires_at, u.must_change_password,
              u.is_active, u.is_suspended, u.status_reason, u.suspended_reason,
              COALESCE(u.marks_entry_suspended, 0) AS marks_entry_suspended,
              i.institution_name, i.institution_code, i.letterhead_file_path, i.watermark_file_path,
              i.postal_address, i.postal_code, i.town, i.county, i.institution_level, i.category
       FROM users u
       INNER JOIN institutions i ON i.id = u.institution_id
       WHERE u.id = ? AND u.institution_id = ?
       LIMIT 1`,
      [req.user.id, req.user.institution_id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: "User account not found." });
    }
    const user = rows[0];
    if (Number(user.is_active) !== 1) {
      return res.status(403).json({ error: "Your username is deactivated. Contact the System Developer." });
    }
    if (Number(user.is_suspended) === 1) {
      return res.status(403).json({
        error:
          `You are suspended kindly contact the system developer (${AGREEMENT_COMPANY.email} / ${AGREEMENT_COMPANY.phone}).`,
        suspended: true,
        contact: {
          email: AGREEMENT_COMPANY.email,
          phone: AGREEMENT_COMPANY.phone
        }
      });
    }
    const passwordPolicy = evaluatePasswordRotation(user);
    const levelCode = normalizeInstitutionLevelCode(user.institution_level, user.category);
    let tscNumber = null;
    let teacherProfileId = null;
    if (normalizeRole(user.role) === ROLES.TEACHER) {
      const { lookupTeacherProfile } = require("../../utils/teacherProfileLookup");
      const tpRow = await lookupTeacherProfile(query, {
        institutionId: user.institution_id,
        userId: user.id,
        fullName: user.full_name,
        email: user.email,
        username: user.username
      });
      if (tpRow) {
        teacherProfileId = tpRow.id;
        tscNumber = cleanValue(tpRow.tsc_number) || null;
      }
    }
    const letterheadMeta = user.institution_id
      ? await buildInstitutionLetterheadBootstrap(user.institution_id)
      : {};
    res.json({
      ...user,
      ...letterheadMeta,
      tsc_number: tscNumber,
      teacher_profile_id: teacherProfileId,
      institution_level: levelCode || user.institution_level || "",
      scoped_grade_options: getGradesForInstitutionLevelCode(levelCode) || [],
      scoped_form_options: getFormsForInstitutionLevelCode(levelCode) || [],
      scoped_learning_area_options: getLearningAreasForInstitutionLevelCode(levelCode) || [],
      must_change_password: Number(user.must_change_password || 0) === 1,
      requires_password_change: Number(user.must_change_password || 0) === 1,
      password_days_remaining: passwordPolicy.remainingDays,
      session_started_at: sessionStartedAt ? sessionStartedAt.format("YYYY-MM-DD HH:mm:ss") : null,
      session_expires_at: sessionExpiresAt,
      session_max_hours: SESSION_MAX_HOURS
    });
  }));

  app.post(
    "/api/auth/change-required-password",
    auth,
    accountMutationRateLimit,
    asyncHandler(async (req, res) => {
      const currentPassword = cleanValue(req.body?.current_password);
      const newPassword = cleanValue(req.body?.new_password);
      const confirmPassword = cleanValue(req.body?.confirm_password || req.body?.confirm_new_password);
      if (!currentPassword || !newPassword || !confirmPassword) {
        return res.status(400).json({
          error: "Current password, new password, and confirmation are required."
        });
      }
      if (newPassword !== confirmPassword) {
        return res.status(400).json({ error: "New password and confirmation do not match." });
      }
      const weakPasswordError = requireStrongPassword(newPassword, "New password");
      if (weakPasswordError) {
        return res.status(400).json({
          error: weakPasswordError,
          password_requirements: evaluatePasswordStrength(newPassword)
        });
      }
      const users = await query(
        `SELECT id, institution_id, username, password_hash, role, full_name, must_change_password, is_active
         FROM users
         WHERE id = ? AND institution_id = ?
         LIMIT 1`,
        [req.user.id, req.user.institution_id]
      );
      if (!users.length) {
        return res.status(404).json({ error: "User account not found." });
      }
      const user = users[0];
      if (Number(user.is_active || 0) !== 1) {
        return res.status(403).json({ error: "Account is not active." });
      }
      const validCurrent = await verifyPassword(currentPassword, user.password_hash);
      if (!validCurrent) {
        return res.status(401).json({ error: "Current password is incorrect." });
      }
      const normalizedRole = normalizeRole(user.role);
      const isRotationExempt = PASSWORD_ROTATION_EXEMPT_ROLES.has(normalizedRole);
      const passwordHash = await hashPassword(newPassword);
      await query(
        `UPDATE users
         SET password_hash = ?,
             password_last_changed_at = NOW(),
             password_expires_at = ?,
             must_change_password = 0,
             failed_login_attempts = 0,
             locked_until = NULL,
             last_failed_login_at = NULL
         WHERE id = ? AND institution_id = ?`,
        [
          passwordHash,
          isRotationExempt ? null : dayjs().add(PASSWORD_ROTATION_DAYS, "day").format("YYYY-MM-DD HH:mm:ss"),
          user.id,
          user.institution_id
        ]
      );
      const refreshedPayload = {
        id: user.id,
        role: normalizedRole,
        institution_id: user.institution_id,
        full_name: user.full_name,
        username: user.username,
        must_change_password: false
      };
      const token = issueToken({
        ...refreshedPayload,
        login_session_started_at: dayjs().format("YYYY-MM-DD HH:mm:ss")
      });
      await auditLog(refreshedPayload, "REQUIRED_PASSWORD_CHANGED", "auth", user.id, {
        username: user.username
      });
      res.json({
        message: "Password updated successfully. You can now use IMIS.",
        token,
        requires_password_change: false,
        must_change_password: false
      });
    })
  );

  async function revokeAuthTokenOnLogout(req) {
    const token = String(req.authToken || "").trim();
    if (!token) return;
    const tokenBlacklistService = require("../../services/tokenBlacklistService");
    const ttlSeconds = Math.max(3600, SESSION_MAX_HOURS * 3600);
    await tokenBlacklistService.blacklistToken(token, ttlSeconds).catch(() => {});
  }

  app.post("/api/auth/logout", auth, asyncHandler(async (req, res) => {
    await revokeAuthTokenOnLogout(req);
    const logoutDetails = await augmentAuthAuditDetailsWithInstitution(
      buildAuthAuditDetails(req, req.user?.username, {
        password_correct: true,
        otp_correct: true,
        login_time: req.user?.login_session_started_at || null,
        logout_time: dayjs().format("YYYY-MM-DD HH:mm:ss"),
        activity_done: "LOGOUT",
        logging_status: "SUCCESSFUL"
      }),
      req.user?.institution_id
    );
    await auditLog(req.user, "LOGOUT", "auth", req.user?.id || null, logoutDetails);
    res.json({ message: "Logged out successfully." });
  }));

  app.post("/api/auth/rotate-token", auth, asyncHandler(async (req, res) => {
    const securitySessionService = require("../../services/securitySessionService");
    let sessionId = Number(req.user?.login_session_id || 0);
    try {
      if (sessionId) {
        const active = await securitySessionService.isSessionActive(sessionId);
        if (!active && req.user?.id) {
          const created = await securitySessionService.createLoginSession(req.user.id, req);
          sessionId = Number(created?.session_id || 0);
        }
      } else if (req.user?.id) {
        const created = await securitySessionService.createLoginSession(req.user.id, req);
        sessionId = Number(created?.session_id || 0);
      }
      if (sessionId) {
        await securitySessionService.touchSession(sessionId).catch(() => {});
      }
    } catch (sessionErr) {
      console.warn("[rotate-token] session persistence skipped:", sessionErr?.message || sessionErr);
      sessionId = 0;
    }
    const sessionStartedAt = dayjs().format("YYYY-MM-DD HH:mm:ss");
    const payload = buildAuthTokenPayload({
      id: req.user.id,
      username: cleanValue(req.user?.username),
      role: req.user.role,
      institution_id: req.user.institution_id,
      login_session_started_at: sessionStartedAt,
      ...(sessionId ? { login_session_id: sessionId } : {})
    });
    let token;
    try {
      token = issueToken(payload);
    } catch (tokenErr) {
      console.error("[rotate-token] token issue failed:", tokenErr?.message || tokenErr);
      return res.status(500).json({
        error: "Could not extend your session. Please sign in again.",
        session_extend_failed: true
      });
    }
    if (sessionId) {
      await securitySessionService.attachSessionToken(sessionId, token).catch(() => {});
    }
    res.json({
      token,
      session_started_at: sessionStartedAt,
      session_expires_at: dayjs(sessionStartedAt).add(SESSION_MAX_HOURS, "hour").format("YYYY-MM-DD HH:mm:ss"),
      session_max_hours: SESSION_MAX_HOURS
    });
  }));

  app.patch("/api/users/:id/force-reset-password", auth, accountMutationRateLimit, accountMutationCooldown, enforceRole([ROLES.SYSTEM_DEVELOPER]), asyncHandler(async (req, res) => {
    const userId = Number(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: "Valid user id is required." });
    }
    const users = await query(
      `SELECT u.id, u.full_name, u.username, u.email, u.phone, u.institution_id, i.institution_code
       FROM users u
       LEFT JOIN institutions i ON i.id = u.institution_id
       WHERE u.id = ?
       LIMIT 1`,
      [userId]
    );
    if (!users.length) {
      return res.status(404).json({ error: "User account not found." });
    }

    const generatedPassword = generateStrongPassword(12);
    const passwordHash = await hashPassword(generatedPassword);
    await query(
      `UPDATE users
       SET password_hash = ?,
           password_last_changed_at = NOW(),
           password_expires_at = DATE_ADD(NOW(), INTERVAL 30 DAY),
           must_change_password = 1,
           failed_login_attempts = 0,
           locked_until = NULL,
           last_failed_login_at = NULL
       WHERE id = ? AND institution_id = ?`,
      [passwordHash, userId, users[0].institution_id]
    );

    const user = users[0];
    const instRows = await query(
      `SELECT institution_name, institution_code FROM institutions WHERE id = ? LIMIT 1`,
      [user.institution_id]
    ).catch(() => []);
    const credentialDispatch = await dispatchImisWelcomeNotice({
      email: user.email,
      phone: user.phone,
      fullName: user.full_name,
      institutionName: instRows[0]?.institution_name || "Institution",
      institutionCode: user.institution_code || instRows[0]?.institution_code || "—",
      username: user.username,
      temporaryPassword: generatedPassword,
      role: user.role || "User",
      mode: "password_reset"
    });

    await auditLog(req.user, "SYSTEM_DEVELOPER_FORCE_RESET_PASSWORD", "users", userId, {
      username: user.username,
      credential_dispatch: credentialDispatch
    });

    res.json({
      message: "Password reset and credential dispatch completed.",
      username: user.username,
      generated_password: generatedPassword,
      credential_dispatch: credentialDispatch
    });
  }));

  app.patch("/api/system-developer/credentials", auth, accountMutationRateLimit, accountMutationCooldown, enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]), asyncHandler(async (req, res) => {
    const currentUsername = cleanValue(req.body?.current_username) || cleanValue(req.user.username);
    const newUsername = normalizeUsername(req.body?.new_username || "");
    const newPasswordRaw = cleanOptionalValue(req.body?.new_password);
    const autoGeneratePassword = parseTruthy(req.body?.auto_generate_password);
    const newPassword = autoGeneratePassword ? generateStrongPassword(14) : newPasswordRaw;

    if (!currentUsername) {
      return res.status(400).json({ error: "current_username is required." });
    }
    if (!newUsername && !newPassword) {
      return res.status(400).json({
        error: "Provide new_username or new_password (or set auto_generate_password=true)."
      });
    }
    if (newUsername) {
      const usernameValidationError = validateUsername(newUsername, "new_username");
      if (usernameValidationError) {
        return res.status(400).json({ error: usernameValidationError });
      }
    }
    if (newPassword) {
      const weakPasswordError = requireStrongPassword(newPassword, "new_password");
      if (weakPasswordError) {
        return res.status(400).json({ error: weakPasswordError });
      }
    }

    const users = await query(
      `SELECT id, username
       FROM users
       WHERE UPPER(username) = ?
         AND role IN (?, ?)
       ORDER BY id ASC
       LIMIT 1`,
      [normalizeUsername(currentUsername), ROLES.SYSTEM_DEVELOPER, ROLES.SUPER_SYSTEM_DEVELOPER]
    );
    if (!users.length) {
      return res.status(404).json({ error: "System Developer account not found." });
    }
    const targetUser = users[0];

    if (newUsername && newUsername !== targetUser.username) {
      const existing = await query(
        "SELECT id FROM users WHERE UPPER(username) = ? LIMIT 1",
        [newUsername]
      );
      if (existing.length) {
        return res.status(409).json({ error: "new_username is already in use." });
      }
    }

    const updates = [];
    const params = [];
    if (newUsername) {
      updates.push("username = ?");
      params.push(newUsername);
    }
    if (newPassword) {
      updates.push("password_hash = ?");
      params.push(await hashPassword(newPassword));
      updates.push("password_last_changed_at = NOW()");
      updates.push("password_expires_at = NULL");
      updates.push("must_change_password = 0");
      updates.push("failed_login_attempts = 0");
      updates.push("locked_until = NULL");
      updates.push("last_failed_login_at = NULL");
    }
    await query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, [...params, targetUser.id]);
    await auditLog(req.user, "SYSTEM_DEVELOPER_UPDATE_CREDENTIALS", "users", targetUser.id, {
      previous_username: targetUser.username,
      new_username: newUsername || targetUser.username,
      password_rotated: Boolean(newPassword),
      auto_generated_password: autoGeneratePassword
    });
    res.json({
      message: "System Developer credentials updated successfully.",
      username: newUsername || targetUser.username,
      generated_password: autoGeneratePassword ? newPassword : null
    });
  }));

  let institutionsSummaryCache = { at: 0, payload: null };
  const INSTITUTIONS_SUMMARY_CACHE_MS = Math.max(15000, Number(process.env.INSTITUTIONS_SUMMARY_CACHE_MS || 60000));

  app.get(
    "/api/public/online-admission/institutions-summary",
    publicReadRateLimit,
    asyncHandler(async (_, res) => {
      const now = Date.now();
      if (institutionsSummaryCache.payload && now - institutionsSummaryCache.at < INSTITUTIONS_SUMMARY_CACHE_MS) {
        return res.json(institutionsSummaryCache.payload);
      }
      const rows = await query(
        `SELECT id, institution_name, institution_code
         FROM institutions
         WHERE is_active = 1 AND (is_suspended = 0 OR is_suspended IS NULL)
         ORDER BY institution_name ASC
         LIMIT 500`
      );
      const payload = {
        institutions: rows.map((row) => ({
          id: row.id,
          institution_name: cleanValue(row.institution_name || ""),
          institution_code: cleanValue(row.institution_code || "").toUpperCase()
        }))
      };
      institutionsSummaryCache = { at: now, payload };
      res.json(payload);
    })
  );

  function parseOnlineAdmissionPayloadLearningAreas(payloadJson) {
    let payload = payloadJson;
    if (payload === null || payload === undefined) {
      return [];
    }
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload);
      } catch (_) {
        return [];
      }
    }
    if (!payload || typeof payload !== "object") {
      return [];
    }
    const raw = payload.learning_areas ?? payload.learningAreas ?? [];
    return Array.isArray(raw)
      ? raw.map((item) => cleanValue(String(item))).filter(Boolean).slice(0, 36)
      : [];
  }

  function summarizeOnlineAdmissionLearningAreas(payloadJson) {
    return parseOnlineAdmissionPayloadLearningAreas(payloadJson).slice(0, 16).join(", ");
  }

  app.post(
    "/api/public/online-admission-requests",
    publicWriteRateLimit,
    enforcePublicSecurity,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.body?.institution_id || 0);
      const learnerName = cleanValue(req.body?.learner_full_name || req.body?.learner_name);
      const learnerType = cleanValue(req.body?.learner_type || "NEW").toUpperCase();
      const gradeOrForm = cleanOptionalValue(req.body?.grade_or_form || req.body?.grade);
      const stream = cleanOptionalValue(req.body?.stream);
      const applicantEmail = cleanOptionalValue(req.body?.applicant_email);
      const applicantPhone = cleanOptionalValue(req.body?.applicant_mobile || req.body?.applicant_phone);
      const extras =
        req.body?.payload_json && typeof req.body.payload_json === "object"
          ? req.body.payload_json
          : req.body?.details && typeof req.body.details === "object"
            ? req.body.details
            : {};

      if (Array.isArray(req.body?.learning_areas) && req.body.learning_areas.length) {
        extras.learning_areas = req.body.learning_areas
          .map((item) => cleanValue(item || ""))
          .filter(Boolean)
          .slice(0, 36);
      }

      if (!institutionId) {
        return res.status(400).json({ error: "institution_id is required." });
      }
      if (!learnerName) {
        return res.status(400).json({ error: "learner_full_name is required." });
      }
      const consentGiven =
        req.body?.guardian_consent_given === true ||
        extras?.guardian_consent_given === true ||
        String(extras?.guardian_consent_given || "").toLowerCase() === "true";
      if (!consentGiven) {
        return res.status(400).json({ error: "Parent/guardian consent is required before submitting." });
      }
      extras.guardian_consent_given = true;
      extras.guardian_consent_date = extras.guardian_consent_date || new Date().toISOString();
      extras.guardian_consent_method = extras.guardian_consent_method || "online_admission_portal";

      const { checkText } = require("../../services/contentModerationService");
      const commentText = cleanValue(req.body?.comment || extras?.comment || extras?.remarks || "");
      if (commentText) {
        const mod = checkText(commentText);
        if (mod.flagged) {
          await query(
            `INSERT INTO content_reports (reported_file_path, reason, details, status, institution_id, source)
             VALUES (?, 'other', ?, 'open', ?, 'auto_filter')`,
            [
              `admission_comment:pending:${institutionId}`,
              `Auto-flagged text: ${mod.original.slice(0, 200)}`,
              institutionId
            ]
          ).catch(() => {});
        }
      }

      const instRows = await query(
        `SELECT id, institution_name, institution_code, is_active, is_suspended
         FROM institutions
         WHERE id = ?
         LIMIT 1`,
        [institutionId]
      );
      if (!instRows.length) {
        return res.status(404).json({ error: "Selected institution could not be found." });
      }
      const institution = instRows[0];
      if (Number(institution.is_active || 0) !== 1 || Number(institution.is_suspended || 0) === 1) {
        return res.status(409).json({ error: "This institution is not accepting online admission requests." });
      }

      const normalizedType =
        learnerType === "TRANSFER" || learnerType === "TRANSFERRED" ? "TRANSFER" : learnerType === "NEW" ? "NEW" : "NEW";

      const result = await query(
        `INSERT INTO online_admission_requests
          (institution_id, applicant_email, applicant_phone, learner_name, learner_type, grade_or_form, stream, payload_json, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
        [
          institutionId,
          applicantEmail || null,
          applicantPhone || null,
          learnerName,
          normalizedType,
          gradeOrForm || null,
          stream || null,
          JSON.stringify(extras || {})
        ]
      );
      await auditLog(
        { institution_id: institutionId, id: null, role: "PUBLIC_APPLICANT" },
        "ONLINE_ADMISSION_REQUEST_SUBMIT",
        "online_admission_requests",
        result.insertId,
        { learner_name: learnerName }
      );

      const notifyRecipients = async () => {
        const stakeholderRows = await query(
          `SELECT email, phone
           FROM users
           WHERE institution_id = ?
             AND is_active = 1
             AND role IN (?, ?, ?)
             AND (email IS NOT NULL OR phone IS NOT NULL)`,
          [institutionId, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.SYSTEM_ADMINISTRATOR]
        );
        const devRows = await query(
          `SELECT email, phone
           FROM users
           WHERE role IN (?, ?)
             AND is_active = 1
             AND email IS NOT NULL`,
          [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]
        );
        const reference = `#${result.insertId}`;
        const institutionLabel = cleanValue(institution.institution_name || "");
        const emailSubject = `IMIS admission request (${institutionLabel})`;
        const emailBodyLines = [
          `A learner admission request (${reference}) was submitted for ${institutionLabel}.`,
          `Learner: ${learnerName}`,
          `Parent/Applicant Email: ${applicantEmail || "n/a"}`,
          `Grade/Form: ${gradeOrForm || "n/a"} | Stream: ${stream || "n/a"}`,
          `Learning areas: ${
            Array.isArray(extras?.learning_areas) && extras.learning_areas.length
              ? extras.learning_areas.join("; ")
              : "n/a"
          }`,
          "Open Admission â†’ Admission Processing Hub to review.",
          "",
          "(Automated admission notification â€” do not reply.)"
        ];
        const emailBodyText = emailBodyLines.join("\n");
        const smsTemplate = `${reference}: ${learnerName} admission for ${institutionLabel}.`;

        await Promise.all(
          [...stakeholderRows, ...devRows].flatMap((row) => {
            const jobs = [];
            if (cleanValue(row.email) && emailChannelReady()) {
              jobs.push(sendTransactionalEmail({ to: cleanValue(row.email), subject: emailSubject, text: emailBodyText }));
            }
            if (cleanValue(row.phone) && smsChannelReady()) {
              jobs.push(sendTransactionalSms({ to: cleanValue(row.phone), text: smsTemplate }));
            }
            return jobs.map((promise) =>
              promise.catch((err) => {
                // eslint-disable-next-line no-console
                console.warn("[online-admission] notify failure:", err?.message || err);
              })
            );
          })
        );
        if (applicantEmail && emailChannelReady()) {
          const trackerBase =
            cleanOptionalValue(process.env.ADMISSION_PUBLIC_BASE_URL || "").replace(/\/$/, "") || "";
          const trackerUrlLine = trackerBase ? [`Or open directly: ${trackerBase}/admission-portal.html`] : [];
          await sendTransactionalEmail({
            to: applicantEmail,
            subject: "IMIS â€” Admission Request Received",
            text: [
              "REQUEST RECEIVED:",
              institutionLabel,
              learnerName ? `Learner: ${learnerName}` : "",
              `Learning areas noted: ${
                Array.isArray(extras?.learning_areas) && extras.learning_areas.length
                  ? extras.learning_areas.join("; ")
                  : "n/a"
              }`,
              "Please wait for the institution to respond.",
              `Reference ID: ${result.insertId}`,
              "",
              "Track status: open Admission Portal (/admission-portal.html) â†’ Track application â†’ enter Reference ID and this exact email.",
              ...trackerUrlLine,
              "",
              "(Do not reply unless your deployment configures inbound mail.)"
            ].join("\n")
          }).catch(() => {});
        }
        if (applicantPhone && smsChannelReady()) {
          await sendTransactionalSms({
            to: applicantPhone,
            text: `IMIS admissions: Ref ${result.insertId} for ${learnerName} at ${institutionLabel}. Track on admission portal with ID + email.`
          }).catch(() => {});
        }
      };

      setImmediate(() => {
        notifyRecipients().catch((err) => {
          // eslint-disable-next-line no-console
          console.warn("[online-admission] stakeholder notify cascade failed:", err?.message || err);
        });
      });

      const { issueUploadToken } = require("../../services/uploadTokenService");
      const uploadToken = await issueUploadToken(result.insertId, institutionId);

      res.json({
        message: "REQUEST SENT SUCCESSFULLY. PLEASE WAIT FOR INSTITUTION RESPONSE.",
        request_id: result.insertId,
        upload_token: uploadToken.token,
        upload_token_expires_at: uploadToken.expires_at
      });
    })
  );

  app.post(
    "/api/public/online-admission/lookup-status",
    publicAdmissionLookupRateLimit,
    enforcePublicSecurity,
    asyncHandler(async (req, res) => {
      const requestId = Number(req.body?.request_id || req.body?.id || 0);
      const applicantEmail = cleanOptionalValue(req.body?.applicant_email || req.body?.email);
      if (!requestId) {
        return res.status(400).json({ error: "request_id is required." });
      }
      if (!applicantEmail) {
        return res.status(400).json({ error: "applicant_email is required." });
      }
      const emailKey = applicantEmail.trim().toLowerCase();
      const rows = await query(
        `SELECT r.id,
                r.institution_id,
                r.learner_name,
                r.learner_type,
                r.grade_or_form,
                r.stream,
                r.status,
                r.applicant_email,
                r.applicant_phone,
                r.payload_json,
                r.created_at,
                r.updated_at,
                r.reviewed_at,
                r.review_comment,
                i.institution_name
         FROM online_admission_requests r
         INNER JOIN institutions i ON i.id = r.institution_id
         WHERE r.id = ?
         LIMIT 1`,
        [requestId]
      );
      const ambiguousResponse = async () => {
        await delayWithRandomJitter();
        return res.status(404).json({ error: "No matching admission request was found." });
      };
      if (!rows.length) {
        return ambiguousResponse();
      }
      const record = rows[0];
      const storedEmail = String(record.applicant_email || "").trim().toLowerCase();
      if (!storedEmail || storedEmail !== emailKey) {
        return ambiguousResponse();
      }
      const truncateComment = (value) => {
        const cleaned = cleanOptionalValue(value || "");
        if (!cleaned) return "";
        return cleaned.slice(0, 4000);
      };
      const learningAreas = parseOnlineAdmissionPayloadLearningAreas(record.payload_json);
      res.json({
        request_id: record.id,
        institution_name: cleanValue(record.institution_name || ""),
        learner_name: cleanValue(record.learner_name || ""),
        learner_type: cleanValue(record.learner_type || ""),
        grade_or_form: cleanOptionalValue(record.grade_or_form),
        stream: cleanOptionalValue(record.stream),
        status: cleanValue(record.status || ""),
        applicant_email: storedEmail,
        learning_areas: learningAreas,
        learning_areas_summary: summarizeOnlineAdmissionLearningAreas(record.payload_json),
        submitted_at: record.created_at ? dayjs(record.created_at).format("YYYY-MM-DD HH:mm:ss") : null,
        last_updated_at: record.updated_at ? dayjs(record.updated_at).format("YYYY-MM-DD HH:mm:ss") : null,
        institution_response_at: record.reviewed_at ? dayjs(record.reviewed_at).format("YYYY-MM-DD HH:mm:ss") : null,
        institution_comment: truncateComment(record.review_comment)
      });
    })
  );

  app.post("/api/public/forgot-username", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    return res.status(200).json({
      message:
        "For username recovery, contact your institution administrator or the system developer."
    });
  }));

  app.post("/api/public/forgot-password", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    const phoneDigitsMatch = (stored = "", provided = "") => {
      const a = String(stored || "").replace(/\D/g, "");
      const b = String(provided || "").replace(/\D/g, "");
      if (!a || !b) return false;
      const tailA = a.length >= 9 ? a.slice(-9) : a;
      const tailB = b.length >= 9 ? b.slice(-9) : b;
      return tailA === tailB;
    };
    const emailMatch = (stored = "", provided = "") =>
      cleanValue(stored).toLowerCase() === cleanValue(provided).toLowerCase();

    const institutionCode = cleanOptionalValue(req.body?.institution_code);
    const username = normalizeUsername(req.body?.username || "");
    const email = cleanOptionalValue(req.body?.email);
    const phone = cleanOptionalValue(req.body?.phone);
    const contactMethod = cleanOptionalValue(req.body?.contact_method);
    const requestedOtpChannel = cleanOptionalValue(req.body?.otp_channel);
    const otp = cleanOptionalValue(req.body?.otp);
    const newPassword = cleanOptionalValue(req.body?.new_password);
    const mode = otp && newPassword ? "verify" : "request";
    const effectiveOtpChannel = requestedOtpChannel || (mode === "request" ? "email" : null);
    let resolvedContactMethod = contactMethod;
    let resolvedOtpChannel = effectiveOtpChannel;

    if (!institutionCode) {
      return res.status(400).json({ error: "Institution code is required.", field: "institution_code" });
    }
    if (!username) {
      return res.status(400).json({ error: "Username is required.", field: "username" });
    }

    const institutionRows = await query(
      `SELECT id FROM institutions WHERE UPPER(institution_code) = ? LIMIT 1`,
      [String(institutionCode).trim().toUpperCase()]
    );
    if (!institutionRows.length) {
      return res.status(404).json({ error: "Wrong institution code. Check the code and try again.", field: "institution_code" });
    }

    if (mode === "request") {
      if (!email) {
        return res.status(400).json({ error: "Registered email is required.", field: "email" });
      }
      if (!phone) {
        return res.status(400).json({ error: "Registered mobile number is required.", field: "phone" });
      }
      if (!resolvedOtpChannel || !["sms", "email", "sms_email"].includes(resolvedOtpChannel)) {
        return res.status(400).json({ error: "otp_channel must be 'sms', 'email', or 'sms_email'.", field: "otp_channel" });
      }
      resolvedContactMethod = resolvedOtpChannel === "sms" ? "phone" : "email";
    } else if (!resolvedContactMethod || !["email", "phone"].includes(resolvedContactMethod)) {
      return res.status(400).json({ error: "contact_method must be either 'email' or 'phone'.", field: "contact_method" });
    } else if (resolvedContactMethod === "email" && !email) {
      return res.status(400).json({ error: "Email is required when contact method is email.", field: "email" });
    } else if (resolvedContactMethod === "phone" && !phone) {
      return res.status(400).json({ error: "Mobile number is required when contact method is phone.", field: "phone" });
    }
    if (mode === "verify") {
      const weakNewPasswordError = requireStrongPassword(newPassword, "new_password");
      if (weakNewPasswordError) {
        return res.status(400).json({ error: weakNewPasswordError, field: "new_password" });
      }
    }

    const rows = await query(
      `SELECT u.id, u.email, u.phone, i.id AS institution_id
       FROM users u
       INNER JOIN institutions i ON i.id = u.institution_id
       WHERE UPPER(u.username) = ?
         AND UPPER(i.institution_code) = ?
       LIMIT 1`,
      [username, String(institutionCode).trim().toUpperCase()]
    );
    if (!rows.length) {
      return res.status(404).json({
        error: "Wrong username for this institution. Check institution code and username.",
        field: "username"
      });
    }

    const user = rows[0];

    if (mode === "request") {
      if (!cleanValue(user.email)) {
        return res.status(400).json({
          error: "No registered email on file for this account. Contact your ICT Manager.",
          field: "email"
        });
      }
      if (!cleanValue(user.phone)) {
        return res.status(400).json({
          error: "No registered mobile number on file for this account. Contact your ICT Manager.",
          field: "phone"
        });
      }
      if (!emailMatch(user.email, email)) {
        return res.status(401).json({
          error: "Wrong registered email address. It does not match our records.",
          field: "email"
        });
      }
      if (!phoneDigitsMatch(user.phone, phone)) {
        return res.status(401).json({
          error: "Wrong registered mobile number. It does not match our records.",
          field: "phone"
        });
      }
    } else if (resolvedOtpChannel === "sms_email") {
      if (!emailMatch(user.email, email) || !phoneDigitsMatch(user.phone, phone)) {
        return res.status(401).json({ error: "Email and phone do not match our records.", field: "email" });
      }
    } else if (resolvedContactMethod === "email" && cleanValue(user.email) && !emailMatch(user.email, email)) {
      return res.status(401).json({ error: "Wrong registered email address.", field: "email" });
    } else if (resolvedContactMethod === "phone" && cleanValue(user.phone) && !phoneDigitsMatch(user.phone, phone)) {
      return res.status(401).json({ error: "Wrong registered mobile number.", field: "phone" });
    } else if (resolvedContactMethod === "email" && !cleanValue(user.email) && !cleanValue(email)) {
      return res.status(400).json({ error: "No email on file for this account. Contact your ICT Manager or use SMS if your mobile is registered.", field: "email" });
    } else if (resolvedContactMethod === "phone" && !cleanValue(user.phone) && !cleanValue(phone)) {
      return res.status(400).json({ error: "No mobile number on file for this account. Contact your ICT Manager.", field: "phone" });
    }

    const deliveryEmail = cleanValue(user.email) || cleanValue(email);
    const deliveryPhone = cleanValue(user.phone) || cleanValue(phone);

    if (mode === "request") {
      const identity = `pwdreset:${username.toLowerCase()}`;
      const otpCooldown = checkOtpRequestCooldown(identity);
      if (!otpCooldown.allowed) {
        return res.status(429).json({
          error: "OTP already requested recently. Please wait before requesting another code.",
          otp_resend_available_after_seconds: otpCooldown.remainingSeconds
        });
      }

      const contactDestination =
        resolvedOtpChannel === "sms_email"
          ? `${deliveryEmail}|${deliveryPhone}`
          : resolvedContactMethod === "phone"
            ? deliveryPhone
            : deliveryEmail;
      const channel = resolvedOtpChannel;
      if (!contactDestination) {
        return res.status(400).json({ error: "Selected contact destination is missing." });
      }
      if (channel === "sms" && resolvedContactMethod !== "phone") {
        return res.status(400).json({ error: "SMS delivery requires mobile number contact method." });
      }
      if (channel === "email" && resolvedContactMethod !== "email") {
        return res.status(400).json({ error: "Email delivery requires email contact method." });
      }
      const payload = {
        username,
        institution_id: user.institution_id,
        recovery_type: "PASSWORD_RESET",
        email: deliveryEmail || null,
        phone: deliveryPhone || null,
        contact_method: resolvedContactMethod,
        otp_channel: channel
      };
      const recoveryDeliveryPlan = buildForgotPasswordOtpDeliveryPlan(channel, contactDestination);
      const effectiveRecoveryChannel = recoveryDeliveryPlan?.primaryChannel || channel;
      const otpSession = await createOtpSession({
        identity,
        role: "PUBLIC_PASSWORD_RESET",
        institutionId: user.institution_id,
        payload,
        destination: recoveryDeliveryPlan?.primaryDestination || contactDestination,
        channel: effectiveRecoveryChannel,
        deliveryPlan: recoveryDeliveryPlan
      });
      await auditLog(
        { institution_id: user.institution_id || null, id: user.id || null, role: "PUBLIC" },
        "PUBLIC_PASSWORD_RESET_OTP_REQUESTED",
        "otp_sessions",
        null,
        { username, otp_channel: channel, otp_expires_at: otpSession.expiresAt }
      );
      return res.json({
        message: "OTP successfully generated.",
        otp_generated: true,
        otp_channel_used: channel,
        otp_delivery_log: otpSession.sendResults || [],
        otp_resend_available_after_seconds: OTP_RESEND_COOLDOWN_SECONDS
      });
    }

    const sessions = await query(
      `SELECT * FROM otp_sessions
       WHERE identity_value = ?
         AND role_name = 'PUBLIC_PASSWORD_RESET'
         AND otp_code = ?
         AND is_used = 0
         AND expires_at > NOW()
       ORDER BY id DESC
       LIMIT 1`,
      [`pwdreset:${username.toLowerCase()}`, otp]
    );
    if (!sessions.length) {
      return res.status(401).json({ error: "Invalid or expired OTP." });
    }
    await query("UPDATE otp_sessions SET is_used = 1 WHERE id = ?", [sessions[0].id]);

    const passwordHash = await hashPassword(newPassword);
    if (deliveryEmail && !cleanValue(user.email)) {
      await query("UPDATE users SET email = ? WHERE id = ?", [deliveryEmail, user.id]);
      user.email = deliveryEmail;
    }
    if (deliveryPhone && !cleanValue(user.phone)) {
      await query("UPDATE users SET phone = ? WHERE id = ?", [deliveryPhone, user.id]);
      user.phone = deliveryPhone;
    }
    await query(
      `UPDATE users
       SET password_hash = ?,
           password_last_changed_at = NOW(),
           password_expires_at = DATE_ADD(NOW(), INTERVAL ? DAY),
           must_change_password = 0,
           failed_login_attempts = 0,
           locked_until = NULL,
           last_failed_login_at = NULL
       WHERE id = ?`,
      [passwordHash, PASSWORD_ROTATION_DAYS, user.id]
    );
    const credentialDispatch = await dispatchCredentialNotice({
      email: user.email,
      phone: user.phone,
      subject: "IMIS Password Reset Confirmation",
      message: [
        "Your IMIS password has been reset.",
        `Username: ${username}`,
        "Please log in and change your password immediately."
      ].join("\n")
    });
    await auditLog(
      { institution_id: user.institution_id || null, id: null, role: "PUBLIC" },
      "PUBLIC_PASSWORD_RESET",
      "users",
      user.id,
      { username, credential_dispatch: credentialDispatch }
    );
    res.json({
      message: "Password reset successful. You can now log in.",
      credential_dispatch: credentialDispatch
    });
  }));

  app.post(
    "/api/auth/logout",
    auth,
    asyncHandler(async (req, res) => {
      await revokeAuthTokenOnLogout(req);
      await auditLog(req.user, "LOGOUT", "auth", req.user?.id || null, {
        ...buildAuthAuditDetails(req, req.user?.username, {
          password_correct: true,
          otp_correct: true,
          login_time: req.user?.login_session_started_at || null,
          logout_time: dayjs().format("YYYY-MM-DD HH:mm:ss")
        })
      });
      res.json({ message: "Logged out successfully." });
    })
  );

  app.post("/api/public/recovery/username", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    const institution_code = cleanValue(req.body?.institution_code).toUpperCase();
    const email = cleanOptionalValue(req.body?.email);
    const phone = cleanOptionalValue(req.body?.phone);

    if (!institution_code || (!email && !phone)) {
      return res.status(400).json({ error: "institution_code plus email or phone is required." });
    }

    const institutions = await query("SELECT id FROM institutions WHERE institution_code = ? LIMIT 1", [institution_code]);
    if (!institutions.length) {
      return res.status(404).json({ error: "Institution code was not found." });
    }

    let rows = [];
    if (email) {
      rows = await query(
        `SELECT username FROM users
         WHERE institution_id = ? AND email = ?
         ORDER BY id DESC LIMIT 1`,
        [institutions[0].id, email]
      );
    } else {
      rows = await query(
        `SELECT username FROM users
         WHERE institution_id = ? AND phone = ?
         ORDER BY id DESC LIMIT 1`,
        [institutions[0].id, phone]
      );
    }

    if (!rows.length) {
      return res.status(404).json({ error: "No user matched the supplied recovery details." });
    }

    return res.json({
      message: "Username recovered successfully.",
      username: rows[0].username
    });
  }));

  app.post("/api/public/recovery/password", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    const institution_code = cleanValue(req.body?.institution_code).toUpperCase();
    const username = normalizeUsername(req.body?.username || "");
    const email = cleanOptionalValue(req.body?.email);
    const phone = cleanOptionalValue(req.body?.phone);
    const new_password = cleanValue(req.body?.new_password);
    const weakNewPasswordError = requireStrongPassword(new_password, "new_password");
    if (weakNewPasswordError) {
      return res.status(400).json({ error: weakNewPasswordError });
    }

    if (!institution_code || !username || !new_password || (!email && !phone)) {
      return res.status(400).json({
        error: "institution_code, username, new_password and email or phone are required."
      });
    }

    const institutions = await query("SELECT id FROM institutions WHERE institution_code = ? LIMIT 1", [institution_code]);
    if (!institutions.length) {
      return res.status(404).json({ error: "Institution code was not found." });
    }
    const institutionId = institutions[0].id;

    const users = await query(
      `SELECT u.id, u.email, u.phone, u.full_name, u.role, i.institution_name, i.institution_code
       FROM users u
       LEFT JOIN institutions i ON i.id = u.institution_id
       WHERE u.institution_id = ? AND UPPER(u.username) = ? LIMIT 1`,
      [institutionId, username]
    );
    if (!users.length) {
      return res.status(404).json({ error: "User account not found." });
    }

    const account = users[0];
    const emailMatches = email && account.email && account.email.toLowerCase() === email.toLowerCase();
    const phoneMatches = phone && account.phone && account.phone === phone;
    if (!emailMatches && !phoneMatches) {
      return res.status(401).json({ error: "Recovery details do not match account records." });
    }

    const passwordHash = await hashPassword(new_password);
    await query(
      `UPDATE users
       SET password_hash = ?,
           password_last_changed_at = NOW(),
           password_expires_at = DATE_ADD(NOW(), INTERVAL ? DAY),
           must_change_password = 1,
           failed_login_attempts = 0,
           locked_until = NULL,
           last_failed_login_at = NULL
       WHERE id = ? AND institution_id = ?`,
      [passwordHash, PASSWORD_ROTATION_DAYS, account.id, institutionId]
    );
    const credentialDispatch = await dispatchImisWelcomeNotice({
      email: account.email,
      phone: account.phone,
      fullName: account.full_name,
      institutionName: account.institution_name || "Institution",
      institutionCode: account.institution_code || "—",
      username,
      temporaryPassword: new_password,
      role: account.role || "User",
      mode: "password_reset"
    });
    await auditLog(
      { institution_id: institutionId, id: null, role: "PUBLIC" },
      "RECOVER_PASSWORD_LEGACY",
      "users",
      account.id,
      { username, credential_dispatch: credentialDispatch }
    );

    return res.json({
      message: "Password reset completed successfully.",
      credential_dispatch: credentialDispatch
    });
  }));

  app.get(
    "/api/system-developer/assigned-institutions",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const institutions = await loadInstitutionScopeOptions(req.user);
      res.json({ institutions });
    })
  );

  app.get(
    "/api/system-developer/institution-assignments",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const developerUserId = Number(req.query?.developer_user_id || 0) || null;
      const rows = await query(
        `SELECT a.id, a.developer_user_id, a.institution_id, a.is_active, a.created_at,
                d.username AS developer_username, d.full_name AS developer_name,
                i.institution_name, i.institution_code
         FROM system_developer_institution_assignments a
         INNER JOIN users d ON d.id = a.developer_user_id
         INNER JOIN institutions i ON i.id = a.institution_id
         WHERE (? IS NULL OR a.developer_user_id = ?)
         ORDER BY a.id DESC`,
        [developerUserId, developerUserId]
      );
      res.json({ assignments: rows });
    })
  );

  app.post(
    "/api/system-developer/institution-assignments",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const developerUserId = Number(req.body?.developer_user_id || 0);
      const institutionId = Number(req.body?.institution_id || 0);
      const isActive = Number(parseTruthy(req.body?.is_active ?? true));
      if (!developerUserId || !institutionId) {
        return res.status(400).json({ error: "developer_user_id and institution_id are required." });
      }
      const developerRows = await query(
        `SELECT id, role
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [developerUserId]
      );
      if (!developerRows.length) {
        return res.status(404).json({ error: "Developer account not found." });
      }
      const developerRole = normalizeRole(developerRows[0].role);
      if (developerRole !== ROLES.SYSTEM_DEVELOPER) {
        return res.status(400).json({ error: "Assignments can only be made to System Developer accounts." });
      }
      const institutionRows = await query(
        "SELECT id FROM institutions WHERE id = ? LIMIT 1",
        [institutionId]
      );
      if (!institutionRows.length) {
        return res.status(404).json({ error: "Institution not found." });
      }
      const existing = await query(
        `SELECT id
         FROM system_developer_institution_assignments
         WHERE developer_user_id = ? AND institution_id = ?
         LIMIT 1`,
        [developerUserId, institutionId]
      );
      if (existing.length) {
        await query(
          `UPDATE system_developer_institution_assignments
           SET is_active = ?,
               updated_at = NOW()
           WHERE id = ?`,
          [isActive, existing[0].id]
        );
        return res.json({ message: "Assignment updated.", id: existing[0].id });
      }
      const result = await query(
        `INSERT INTO system_developer_institution_assignments
          (developer_user_id, institution_id, is_active, created_by_user_id)
         VALUES (?, ?, ?, ?)`,
        [developerUserId, institutionId, isActive, Number(req.user.id || 0) || null]
      );
      await auditLog(req.user, "ASSIGN_SYSTEM_DEVELOPER_INSTITUTION", "system_developer_institution_assignments", result.insertId, {
        developer_user_id: developerUserId,
        institution_id: institutionId,
        is_active: isActive
      });
      res.status(201).json({ message: "Assignment created.", id: result.insertId });
    })
  );

  app.delete(
    "/api/system-developer/institution-assignments/:id",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const assignmentId = Number(req.params.id || 0);
      if (!assignmentId) return res.status(400).json({ error: "Valid assignment id is required." });
      const result = await query(
        `DELETE FROM system_developer_institution_assignments
         WHERE id = ?`,
        [assignmentId]
      );
      if (!result.affectedRows) {
        return res.status(404).json({ error: "Assignment not found." });
      }
      await auditLog(req.user, "DELETE_SYSTEM_DEVELOPER_INSTITUTION_ASSIGNMENT", "system_developer_institution_assignments", assignmentId, {});
      res.json({ message: "Assignment removed." });
    })
  );

  app.get(
    "/api/users/registrar-options",
    auth,
    enforceModuleAccess(MODULE_KEYS.REGISTRATION),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.SYSTEM_ADMINISTRATOR, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const canSeeAllInstitutions = canManageAcrossInstitutions(req.user);
      const requestedInstitutionId = Number(req.query?.institution_id || 0) || null;
      const scopeInstitutions = await loadInstitutionScopeOptions(req.user);
      const institutionScopeId = requestedInstitutionId || Number(req.user.institution_id || 0) || Number(scopeInstitutions[0]?.id || 0) || null;
      const scopedInstitutionIds = scopeInstitutions
        .map((item) => Number(item.id || 0))
        .filter((id) => id > 0)
        .filter((id) => !requestedInstitutionId || id === requestedInstitutionId);
      const institutionDetailColumns = await getExistingColumns("institutions", [
        "institution_name",
        "institution_code",
        "email",
        "phone",
        "county",
        "category",
        "sub_county",
        "location",
        "postal_address",
        "postal_code",
        "town",
        "institution_type",
        "institution_level",
        "created_at"
      ]);
      const institutions = scopedInstitutionIds.length
        ? await query(
          `SELECT id, ${institutionDetailColumns.join(", ")}
           FROM institutions
           WHERE id IN (${scopedInstitutionIds.map(() => "?").join(", ")})
           ORDER BY institution_name ASC`,
          scopedInstitutionIds
        )
        : [];
      const registrationMeta = canRegisterInstitution(req.user)
        ? {
            counties: COUNTIES,
            categories: INSTITUTION_CATEGORIES,
            postalCodes: KENYA_POSTAL_CODES
          }
        : null;
      const institutionMeta = institutionScopeId
        ? await buildInstitutionScopedPortalMeta(institutionScopeId)
        : {};
      res.json({
        requester_role: normalizeRole(req.user.role),
        can_manage_all_institutions: canSeeAllInstitutions,
        institution_scope_id: institutionScopeId,
        can_view_registry_institutions: canSeeAllInstitutions || normalizeRole(req.user.role) === ROLES.SYSTEM_DEVELOPER,
        assignable_roles: getAssignableRolesForActor(req.user),
        institution_user_registration_roles: getInstitutionUserRegistrationRoleValues(),
        institution_user_registration_role_options: getInstitutionUserRegistrationRoleOptions(),
        institution_admin_registration_roles: getInstitutionAdminAssignableRolesForActor(req.user),
        hoi_admin_slot_status: institutionScopeId ? await getHoiAdminSlotStatus(institutionScopeId) : null,
        portal_role_labels: getPortalRoleLabelsMap(),
        can_register_institution: canRegisterInstitution(req.user),
        can_register_users: canRegisterInstitutionUsers(req.user),
        can_register_privileged_users: canRegisterPrivilegedUsers(req.user),
        registration_meta: registrationMeta,
        institutions,
        ...institutionMeta
      });
    })
  );

  app.post(
    "/api/uploads",
    auth,
    enforcePermission(PERMISSIONS.CREATE),
    upload.single("file"),
    validateUploadedFiles({
      allowedMime: DOCUMENT_MIME,
      undetectedMime: "text/plain",
      maxBytes: Number(process.env.GENERAL_UPLOAD_MAX_BYTES || 10 * 1024 * 1024)
    }),
    asyncHandler(async (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: "File upload failed." });
      }
      const storedPath = `/uploads/${req.file.filename}`;
      await registerUploadRecord({
        storedPath,
        institutionId: Number(req.user?.institution_id || 0) || null,
        uploadedByUserId: Number(req.user?.id || 0) || null,
        uploadedByIp: getClientIp(req),
        mimeType: req.file.mimetype,
        originalFilename: req.file.originalname,
        sizeBytes: req.file.size,
        sourceTable: "general_upload"
      });
      await auditLog(req.user, "UPLOAD_FILE", "upload", null, { file: req.file.filename });
      res.json({
        fileName: req.file.filename,
        filePath: storedPath,
        mimeType: req.file.mimetype
      });
    })
  );

  app.get(
    "/api/public/branding/hero-image",
    asyncHandler(async (req, res) => {
      res.set("Cache-Control", "no-store");
      const institutionIdFromQuery = Number(req.query?.institution_id || 0) || null;
      let institutionId = institutionIdFromQuery;
      if (!institutionId && cleanValue(req.query?.institution_code)) {
        const institutionRows = await query(
          `SELECT id
           FROM institutions
           WHERE institution_code = ?
           LIMIT 1`,
          [cleanValue(req.query?.institution_code).toUpperCase()]
        );
        institutionId = Number(institutionRows[0]?.id || 0) || null;
      }
      const heroImage = await resolveHeroImageAsset({ institutionId });
      res.json(heroImage);
    })
  );

  app.get(
    "/api/public/profile/by-username",
    publicWriteRateLimit,
    enforcePublicSecurity,
    asyncHandler(async (req, res) => {
      const username = normalizeUsername(req.query?.username || "");
      if (!username) {
        return res.status(400).json({ error: "username query parameter is required." });
      }
      const rows = await query(
        `SELECT u.id, u.username, i.id AS institution_id, i.institution_code
         FROM users u
         INNER JOIN institutions i ON i.id = u.institution_id
         WHERE UPPER(u.username) = ?
         LIMIT 1`,
        [username]
      );
      if (!rows.length) {
        return res.status(404).json({ error: "User account not found." });
      }
      res.json({
        username: rows[0].username,
        institution_id: rows[0].institution_id,
        institution_code: rows[0].institution_code
      });
    })
  );

  app.post(
    "/api/system/branding/hero-image",
    auth,
    enforceModuleAccess(MODULE_KEYS.DASHBOARD),
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    enforcePermission(PERMISSIONS.UPDATE),
    heroImageUploadMiddleware,
    validateUploadedFiles({ allowedMime: IMAGE_MIME, maxBytes: HERO_IMAGE_MAX_BYTES }),
    asyncHandler(async (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: "Hero image file is required." });
      }
      const institutionId = Number(req.user?.institution_id || 0);
      if (!institutionId) {
        return res.status(400).json({ error: "Institution scope is required for hero image upload." });
      }
      const pathMod = require("path");
      const imgSvc = require("../../services/imageProcessingService");
      const { uploadsPath } = require("../shared");
      let uploadPath;
      const sourcePath = pathMod.join(uploadsPath, req.file.filename);
      const baseName = pathMod.basename(req.file.filename, pathMod.extname(req.file.filename));
      if (imgSvc.isProcessableImage(req.file.mimetype, req.file.originalname)) {
        const variants = await imgSvc.processUploadedImage(sourcePath, uploadsPath, baseName);
        uploadPath = `/uploads/${pathMod.basename(variants.medium)}`;
      } else {
        uploadPath = `/uploads/${req.file.filename}`;
      }
      await cleanupOldInstitutionHeroImage({ institutionId, currentUploadPath: uploadPath });
      await query(
        `UPDATE institutions
         SET login_hero_image_path = ?
         WHERE id = ?`,
        [uploadPath, institutionId]
      );
      const heroImage = await resolveHeroImageAsset({ institutionId });
      await auditLog(req.user, "UPLOAD_LOGIN_HERO_IMAGE", "branding", null, {
        institution_id: institutionId,
        file_name: req.file.filename,
        hero_image_path: heroImage.hero_image_path
      });
      return res.json({
        message: "Login hero image updated successfully.",
        ...heroImage
      });
    })
  );

  app.get(
    "/api/dashboard/summary",
    auth,
    enforceModuleAccess(MODULE_KEYS.DASHBOARD),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const summaryScope = String(req.query.scope || "institution").toLowerCase();
      const institutionOverride = parseBoundedInt(req.query.institution_id, { fallback: 0, min: 0, max: 999999999 });
      const nationalScopes = new Set(["enterprise", "moe", "tsc"]);
      const isNationalAggregate = nationalScopes.has(summaryScope) && institutionOverride <= 0;
      let institutionId = institutionOverride > 0 ? institutionOverride : Number(req.user.institution_id || 0);
      if (!institutionId && !isNationalAggregate) {
        institutionId = Number(req.user.institution_id || 0);
      }
      const toNumber = (value) => Number(value || 0);
      const toMoney = (value) => Number(toNumber(value).toFixed(2));

      const [population] = isNationalAggregate
        ? await query(
            `SELECT COUNT(*) totalLearners
             FROM learners l
             INNER JOIN institutions i ON i.id = l.institution_id
             WHERE i.is_active = 1`
          ).catch(() => [[{ totalLearners: 0 }]])
        : await query(
            "SELECT COUNT(*) totalLearners FROM learners WHERE institution_id = ?",
            [institutionId]
          );
      const [activeLearners] = isNationalAggregate
        ? await query(
            `SELECT COUNT(*) totalActiveLearners
             FROM learners l
             INNER JOIN institutions i ON i.id = l.institution_id
             WHERE i.is_active = 1
               AND (
                 l.status IS NULL
                 OR TRIM(l.status) = ''
                 OR LOWER(l.status) IN ('active', 'in session', 'continuing')
               )`
          ).catch(() => [[{ totalActiveLearners: 0 }]])
        : await query(
            `SELECT COUNT(*) totalActiveLearners
             FROM learners
             WHERE institution_id = ?
               AND (
                 status IS NULL
                 OR TRIM(status) = ''
                 OR LOWER(status) IN ('active', 'in session', 'continuing')
               )`,
            [institutionId]
          );
      const [present] = await query(
        `SELECT COUNT(*) totalPresent
         FROM attendance_records
         WHERE institution_id = ? AND attendance_type = 'Learner' AND status = 'Present'
         AND DATE(attendance_date) = CURDATE()`,
        [institutionId]
      );
      const [absent] = await query(
        `SELECT COUNT(*) totalAbsent
         FROM attendance_records
         WHERE institution_id = ? AND attendance_type = 'Learner' AND status = 'Absent'
         AND DATE(attendance_date) = CURDATE()`,
        [institutionId]
      );
      const [boys] = await query(
        "SELECT COUNT(*) totalBoys FROM learners WHERE institution_id = ? AND gender = 'Male'",
        [institutionId]
      );
      const [girls] = await query(
        "SELECT COUNT(*) totalGirls FROM learners WHERE institution_id = ? AND gender = 'Female'",
        [institutionId]
      );
      const [late] = await query(
        `SELECT COUNT(*) totalLate
         FROM attendance_records
         WHERE institution_id = ? AND status = 'Late' AND DATE(attendance_date) = CURDATE()`,
        [institutionId]
      );
      const [suspension] = await query(
        "SELECT COUNT(*) totalSuspended FROM learners WHERE institution_id = ? AND conduct_status = 'Suspended'",
        [institutionId]
      );
      const [expelled] = await query(
        "SELECT COUNT(*) totalExpelled FROM learners WHERE institution_id = ? AND conduct_status = 'Expelled'",
        [institutionId]
      );
      const [dropOutLearners] = await query(
        `SELECT COUNT(*) totalDropOut
         FROM learners
         WHERE institution_id = ?
           AND (
             LOWER(COALESCE(status, '')) LIKE '%drop%'
             OR LOWER(COALESCE(conduct_status, '')) LIKE '%drop%'
             OR LOWER(COALESCE(reason_for_leaving, '')) LIKE '%drop%'
           )`,
        [institutionId]
      );
      const [completedLearners] = await query(
        `SELECT COUNT(*) totalCompletion
         FROM learners
         WHERE institution_id = ?
           AND (
             LOWER(COALESCE(status, '')) LIKE '%complet%'
             OR LOWER(COALESCE(conduct_status, '')) LIKE '%complet%'
             OR LOWER(COALESCE(reason_for_leaving, '')) LIKE '%complet%'
           )`,
        [institutionId]
      );
      const [learnersTransferred] = await query(
        `SELECT COUNT(*) totalTransferred
         FROM learners
         WHERE institution_id = ?
           AND (
             conduct_status = 'Transferred'
             OR LOWER(COALESCE(conduct_status, '')) LIKE '%transfer%'
           )`,
        [institutionId]
      );
      const [feesToday] = await query(
        `SELECT COALESCE(SUM(amount_paid), 0) totalFees, COUNT(*) totalPayments
         FROM finance_fee_payments
         WHERE institution_id = ? AND DATE(payment_date) = CURDATE()`,
        [institutionId]
      );
      const [teachersTotal] = await query(
        "SELECT COUNT(*) totalTeachers FROM teacher_profiles WHERE institution_id = ?",
        [institutionId]
      );
      const [supportStaffTotal] = await query(
        "SELECT COUNT(*) totalSupportStaff FROM non_teaching_staff_profiles WHERE institution_id = ?",
        [institutionId]
      ).catch(() => [[{ totalSupportStaff: 0 }]]);
      const [teachersPresent] = await query(
        `SELECT COUNT(*) totalTeachersPresent
         FROM attendance_records
         WHERE institution_id = ?
           AND attendance_type = 'Teacher'
           AND status = 'Present'
           AND DATE(attendance_date) = CURDATE()`,
        [institutionId]
      );
      const [teachersOfficialLeave] = await query(
        `SELECT COUNT(*) totalTeachersOfficialLeave
         FROM teacher_profiles
         WHERE institution_id = ?
           AND LOWER(COALESCE(leave_status, '')) LIKE '%official leave%'`,
        [institutionId]
      );
      const [teachersAbsentWithApology] = await query(
        `SELECT COUNT(*) totalTeachersAbsentWithApology
         FROM teacher_profiles
         WHERE institution_id = ?
           AND LOWER(COALESCE(accountability_status, '')) LIKE '%absent with apology%'`,
        [institutionId]
      );
      const [teachersAbsentWithoutApology] = await query(
        `SELECT COUNT(*) totalTeachersAbsentWithoutApology
         FROM teacher_profiles
         WHERE institution_id = ?
           AND LOWER(COALESCE(accountability_status, '')) LIKE '%absent without apology%'`,
        [institutionId]
      );
      const [teachersDeserter] = await query(
        `SELECT COUNT(*) totalTeachersDeserter
         FROM teacher_profiles
         WHERE institution_id = ?
           AND LOWER(COALESCE(employment_status, '')) LIKE '%deserter%'`,
        [institutionId]
      );
      const [teachersSuspended] = await query(
        `SELECT COUNT(*) totalTeachersSuspended
         FROM teacher_profiles
         WHERE institution_id = ?
           AND LOWER(COALESCE(employment_status, '')) LIKE '%suspend%'`,
        [institutionId]
      );
      const [teachersInterdicted] = await query(
        `SELECT COUNT(*) totalTeachersInterdicted
         FROM teacher_profiles
         WHERE institution_id = ?
           AND LOWER(COALESCE(employment_status, '')) LIKE '%interdict%'`,
        [institutionId]
      );
      const [teachersTransferred] = await query(
        `SELECT COUNT(*) totalTeachersTransferred
         FROM teacher_profiles
         WHERE institution_id = ?
           AND LOWER(COALESCE(employment_status, '')) LIKE '%transfer%'`,
        [institutionId]
      );
      const [teachersRetired] = await query(
        `SELECT COUNT(*) totalTeachersRetired
         FROM teacher_profiles
         WHERE institution_id = ?
           AND LOWER(COALESCE(employment_status, '')) LIKE '%retire%'`,
        [institutionId]
      );
      const [feesMonth] = await query(
        `SELECT COALESCE(SUM(amount_paid), 0) totalFees, COUNT(*) totalPayments
         FROM finance_fee_payments
         WHERE institution_id = ?
           AND YEAR(payment_date) = YEAR(CURDATE())
           AND MONTH(payment_date) = MONTH(CURDATE())`,
        [institutionId]
      );
      const [feesYear] = await query(
        `SELECT COALESCE(SUM(amount_paid), 0) totalFees
         FROM finance_fee_payments
         WHERE institution_id = ? AND YEAR(payment_date) = YEAR(CURDATE())`,
        [institutionId]
      );
      const [feeStructureYear] = await query(
        `SELECT COALESCE(SUM(amount_required), 0) totalRequired
         FROM finance_fee_structures
         WHERE institution_id = ? AND year = YEAR(CURDATE())`,
        [institutionId]
      );

      const attendanceBreakdown = await query(
        `SELECT attendance_type, status, COUNT(*) total
         FROM attendance_records
         WHERE institution_id = ? AND DATE(attendance_date) = CURDATE()
         GROUP BY attendance_type, status
         ORDER BY attendance_type, status`,
        [institutionId]
      );
      const dailyAttendanceList = await query(
        `SELECT id, attendance_type, person_id, person_name, grade, stream,
                DATE_FORMAT(attendance_date, '%Y-%m-%d %H:%i:%s') attendance_date,
                DATE_FORMAT(time_in, '%Y-%m-%d %H:%i:%s') time_in,
                DATE_FORMAT(time_out, '%Y-%m-%d %H:%i:%s') time_out,
                status, reason
         FROM attendance_records
         WHERE institution_id = ? AND DATE(attendance_date) = CURDATE()
         ORDER BY attendance_type ASC, person_name ASC, attendance_date DESC
         LIMIT 300`,
        [institutionId]
      );

      const performanceByClass = await query(
        `SELECT grade, stream,
                COUNT(*) totalEntries,
                COUNT(DISTINCT learner_id) totalLearners,
                ROUND(AVG(marks), 2) meanScore,
                ROUND(MIN(marks), 2) lowestScore,
                ROUND(MAX(marks), 2) highestScore
         FROM academic_marks
         WHERE institution_id = ? AND (year = YEAR(CURDATE()) OR year IS NULL)
         GROUP BY grade, stream
         ORDER BY grade, stream`,
        [institutionId]
      );

      const announcements = await query(
        `SELECT id, title, message, audience, start_date, end_date, created_at
         FROM communication_announcements
         WHERE institution_id = ?
           AND (start_date IS NULL OR start_date <= CURDATE())
           AND (end_date IS NULL OR end_date >= CURDATE())
         ORDER BY created_at DESC
         LIMIT 10`,
        [institutionId]
      );
      const recentFeePayments = await query(
        `SELECT id, learner_id, learner_name, admission_number, grade, stream, amount_paid,
                payment_method, receipt_number, balance_after_payment,
                DATE_FORMAT(payment_date, '%Y-%m-%d %H:%i:%s') payment_date
         FROM finance_fee_payments
         WHERE institution_id = ?
         ORDER BY payment_date DESC, id DESC
         LIMIT 10`,
        [institutionId]
      );
      const outstandingBalances = await query(
        `SELECT latest.learner_id, latest.learner_name, latest.admission_number, latest.grade, latest.stream,
                latest.balance_after_payment AS balance
         FROM finance_fee_payments latest
         INNER JOIN (
           SELECT learner_id, MAX(id) latest_id
           FROM finance_fee_payments
           WHERE institution_id = ?
           GROUP BY learner_id
         ) grouped ON grouped.latest_id = latest.id
         WHERE latest.balance_after_payment IS NOT NULL
           AND latest.balance_after_payment > 0
         ORDER BY latest.balance_after_payment DESC, latest.learner_name ASC
         LIMIT 20`,
        [institutionId]
      );
      const outstandingBalanceTotal = outstandingBalances.reduce(
        (sum, row) => sum + toNumber(row.balance),
        0
      );

      const [financeSessionRows] = await query(
        `SELECT academic_year_label, term_name, capitation_received, fee_paid, grant_other,
                COALESCE(available_balance, (capitation_received + fee_paid + grant_other - liabilities)) AS available_balance,
                outstanding_balance, liabilities
         FROM finance_session_sync
         WHERE institution_id = ?
         ORDER BY id DESC
         LIMIT 1`,
        [institutionId]
      );
      const alerts = [];
      if (toNumber(absent.totalAbsent) > 0) {
        alerts.push({
          severity: "warning",
          title: "Learner Absenteeism",
          message: `${toNumber(absent.totalAbsent)} learner(s) are marked absent today.`
        });
      }
      if (toNumber(late.totalLate) > 0) {
        alerts.push({
          severity: "info",
          title: "Late Arrivals",
          message: `${toNumber(late.totalLate)} attendance record(s) are marked late today.`
        });
      }
      if (toNumber(suspension.totalSuspended) > 0 || toNumber(expelled.totalExpelled) > 0) {
        alerts.push({
          severity: "error",
          title: "Conduct Status Watch",
          message: `${toNumber(suspension.totalSuspended)} suspended and ${toNumber(expelled.totalExpelled)} expelled learner(s) recorded.`
        });
      }
      if (outstandingBalanceTotal > 0) {
        alerts.push({
          severity: "warning",
          title: "Outstanding Fee Balances",
          message: `KES ${toMoney(outstandingBalanceTotal).toLocaleString()} remains outstanding across latest learner balances.`
        });
      }
      if (!announcements.length) {
        alerts.push({
          severity: "info",
          title: "No Active Announcements",
          message: "There are no active announcements scheduled for today."
        });
      }
      const privilegedAdmissionBlinkRoles = new Set([
        ROLES.ADMIN,
        ROLES.HEAD_OF_INSTITUTION,
        ROLES.SYSTEM_ADMINISTRATOR,
        ROLES.SYSTEM_DEVELOPER,
        ROLES.SUPER_SYSTEM_DEVELOPER
      ]);
      let pendingOnlineAdmissionCount = 0;
      try {
        const normalizedDashboardRole = normalizeRole(req.user.role);
        if (privilegedAdmissionBlinkRoles.has(normalizedDashboardRole)) {
          let counterRows = [];
          if (isAnySystemDeveloperRole(normalizedDashboardRole)) {
            counterRows = await query(
              `SELECT COUNT(*) pending_count FROM online_admission_requests WHERE status = 'PENDING'`
            );
          } else {
            counterRows = await query(
              `SELECT COUNT(*) pending_count
               FROM online_admission_requests
               WHERE institution_id = ? AND status = 'PENDING'`,
              [institutionId]
            );
          }
          pendingOnlineAdmissionCount = toNumber(counterRows[0]?.pending_count);
        }
      } catch {
        pendingOnlineAdmissionCount = 0;
      }
      if (
        privilegedAdmissionBlinkRoles.has(normalizeRole(req.user.role)) &&
        pendingOnlineAdmissionCount > 0
      ) {
        alerts.unshift({
          severity: "admission-blink",
          title: "Online admission submissions pending",
          message: `${pendingOnlineAdmissionCount} admission request(s) require review.`,
          blink: true
        });
      }
      if (!alerts.length) {
        alerts.push({
          severity: "success",
          title: "All Indicators Normal",
          message: "No dashboard alerts have been triggered for today."
        });
      }
      const feeCollectionSummary = {
        todayTotal: toMoney(feesToday.totalFees),
        todayPaymentsCount: toNumber(feesToday.totalPayments),
        monthTotal: toMoney(feesMonth.totalFees),
        monthPaymentsCount: toNumber(feesMonth.totalPayments),
        yearTotal: toMoney(feesYear.totalFees),
        yearExpected: toMoney(feeStructureYear.totalRequired),
        yearVariance: toMoney(toNumber(feesYear.totalFees) - toNumber(feeStructureYear.totalRequired)),
        outstandingBalanceTotal: toMoney(outstandingBalanceTotal),
        learnersWithOutstandingBalance: outstandingBalances.length,
        recentPayments: recentFeePayments,
        outstandingBalances
      };

      const financeSession = financeSessionRows || null;
      const nationalExtras = nationalScopes.has(summaryScope) ? await buildNationalDashboardExtras() : null;
      const institutionMeta = institutionId > 0 ? await buildInstitutionScopedPortalMeta(institutionId) : {};
      const dashGradeFilter = cleanValue(req.query.grade || "");
      const dashStreamFilter = cleanValue(req.query.stream || "");
      const dashTermFilter = cleanValue(req.query.term_name || req.query.term || "");
      const dashAcademicYear = cleanValue(req.query.academic_year || "");
      const dashExamType = cleanValue(req.query.exam_type || "");
      const dashMatrixDate = cleanValue(req.query.matrix_date || "");
      const dashHeatmapPeriod = cleanValue(req.query.heatmap_period || "week");
      const dashHeatmapAnchor = cleanValue(req.query.heatmap_anchor || "");
      const dashboardExtras =
        institutionId > 0 && !isNationalAggregate
          ? await buildInstitutionDashboardExtras(query, institutionId, {
              grade: dashGradeFilter,
              stream: dashStreamFilter,
              term: dashTermFilter,
              academic_year: dashAcademicYear,
              exam_type: dashExamType,
              matrix_date: dashMatrixDate,
              heatmap_period: dashHeatmapPeriod,
              heatmap_anchor: dashHeatmapAnchor
            })
          : {
              learnersByGrade: [],
              gradePopulationSummary: { grades: [] },
              performanceTrendByTerm: [],
              institutionStreams: []
            };
      const extraStats =
        institutionId > 0 && !isNationalAggregate
          ? await buildInstitutionSummaryStats(query, institutionId)
          : {};
      const budgetTotal =
        toNumber(financeSession?.capitation_received) +
        toNumber(financeSession?.fee_paid) +
        toNumber(financeSession?.grant_other);
      const budgetUtilPct = budgetTotal > 0
        ? Math.round((toNumber(financeSession?.liabilities) / budgetTotal) * 100)
        : 0;
      res.json({
        generated_at: dayjs().format("YYYY-MM-DD HH:mm:ss"),
        scope: summaryScope,
        scopedInstitutionId: institutionOverride > 0 ? institutionOverride : (isNationalAggregate ? 0 : institutionId),
        institutionLevel: institutionMeta.institution_level || "",
        ...(nationalExtras || {}),
        stats: {
          totalLearners: toNumber(population.totalLearners),
          totalActiveLearners: toNumber(activeLearners.totalActiveLearners),
          totalPresent: toNumber(present.totalPresent),
          totalAbsent: toNumber(absent.totalAbsent),
          totalBoys: toNumber(boys.totalBoys),
          totalGirls: toNumber(girls.totalGirls),
          totalLate: toNumber(late.totalLate),
          totalSuspended: toNumber(suspension.totalSuspended),
          totalExpelled: toNumber(expelled.totalExpelled),
          totalDropOut: toNumber(dropOutLearners.totalDropOut),
          totalTransferred: toNumber(learnersTransferred.totalTransferred),
          totalCompletion: toNumber(completedLearners.totalCompletion),
          totalTeachers: toNumber(teachersTotal.totalTeachers),
          totalSupportStaff: toNumber(supportStaffTotal.totalSupportStaff),
          totalTeachersPresent: toNumber(teachersPresent.totalTeachersPresent),
          totalTeachersOfficialLeave: toNumber(teachersOfficialLeave.totalTeachersOfficialLeave),
          totalTeachersAbsentWithApology: toNumber(teachersAbsentWithApology.totalTeachersAbsentWithApology),
          totalTeachersAbsentWithoutApology: toNumber(teachersAbsentWithoutApology.totalTeachersAbsentWithoutApology),
          totalTeachersDeserter: toNumber(teachersDeserter.totalTeachersDeserter),
          totalTeachersSuspended: toNumber(teachersSuspended.totalTeachersSuspended),
          totalTeachersInterdicted: toNumber(teachersInterdicted.totalTeachersInterdicted),
          totalTeachersTransferred: toNumber(teachersTransferred.totalTeachersTransferred),
          totalTeachersRetired: toNumber(teachersRetired.totalTeachersRetired),
          totalFeesCollectedToday: toMoney(feesToday.totalFees),
          frequentlyActiveLearners: toNumber(dashboardExtras.frequentlyActiveLearners || 0),
          totalPwd: toNumber(extraStats.totalPwd || dashboardExtras.totalPwd || 0),
          totalSupportPresent: toNumber(extraStats.totalSupportPresent || 0),
          totalClasses: toNumber(extraStats.totalClasses || dashboardExtras.totalClasses || 0),
          totalStreams: toNumber(extraStats.totalStreams || dashboardExtras.totalStreams || 0),
          lessonsToday: toNumber(extraStats.lessonsToday || dashboardExtras.lessonsToday || 0)
        },
        attendanceBreakdown,
        dailyAttendanceList,
        performanceByClass,
        feeCollectionSummary,
        financeSessionSync: financeSession
          ? {
            academic_year: financeSession.academic_year_label,
            term_name: financeSession.term_name,
            capitation_received: toMoney(financeSession.capitation_received),
            fee_paid: toMoney(financeSession.fee_paid),
            grant_other: toMoney(financeSession.grant_other),
            available_balance: toMoney(financeSession.available_balance),
            outstanding_balance: toMoney(financeSession.outstanding_balance),
            liabilities: toMoney(financeSession.liabilities),
            budget_util_pct: budgetUtilPct
          }
          : null,
        pending_online_admission_requests: pendingOnlineAdmissionCount,
        alerts,
        announcements,
        ...dashboardExtras
      });
    })
  );

  const pendingAlertsCache = { value: null, expiresAt: 0 };

  app.get(
    "/api/dashboard/pending-alerts",
    auth,
    asyncHandler(async (req, res) => {
      const now = Date.now();
      if (pendingAlertsCache.value && pendingAlertsCache.expiresAt > now) {
        return res.json(pendingAlertsCache.value);
      }
      const normalizedRole = normalizeRole(req.user.role);
      const privilegedRoles = new Set([
        ROLES.ADMIN,
        ROLES.HEAD_OF_INSTITUTION,
        ROLES.SYSTEM_ADMINISTRATOR,
        ROLES.SYSTEM_DEVELOPER,
        ROLES.SUPER_SYSTEM_DEVELOPER
      ]);
      let pendingOnlineAdmissionCount = 0;
      if (privilegedRoles.has(normalizedRole)) {
        try {
          if (isAnySystemDeveloperRole(normalizedRole)) {
            const rows = await query(
              `SELECT COUNT(*) pending_count FROM online_admission_requests WHERE status = 'PENDING'`
            );
            pendingOnlineAdmissionCount = Number(rows[0]?.pending_count || 0);
          } else {
            const rows = await query(
              `SELECT COUNT(*) pending_count
               FROM online_admission_requests
               WHERE institution_id = ? AND status = 'PENDING'`,
              [req.user.institution_id]
            );
            pendingOnlineAdmissionCount = Number(rows[0]?.pending_count || 0);
          }
        } catch (_) {
          pendingOnlineAdmissionCount = 0;
        }
      }
      const payload = { pending_online_admission_requests: pendingOnlineAdmissionCount };
      pendingAlertsCache.value = payload;
      pendingAlertsCache.expiresAt = now + 45_000;
      res.json(payload);
    })
  );

  app.get(
    "/api/notifications/centre",
    auth,
    asyncHandler(async (req, res) => {
      const normalizedRole = normalizeRole(req.user.role);
      const institutionId = Number(req.user.institution_id || 0);
      const items = [];
      const pendingStatuses = ["PENDING", "SUBMITTED", "UNDER_REVIEW", "NEW", "MORE_INFO", "INTERVIEW_REQUESTED"];

      try {
        let admissionSql = `
          SELECT id, institution_id, learner_name, status, created_at
          FROM online_admission_requests
          WHERE status IN (${pendingStatuses.map(() => "?").join(", ")})`;
        const admissionParams = [...pendingStatuses];
        if (!isAnySystemDeveloperRole(normalizedRole)) {
          admissionSql += " AND institution_id = ?";
          admissionParams.push(institutionId);
        }
        admissionSql += ` AND COALESCE(learner_name, '') NOT LIKE '%Demo%'
          AND COALESCE(learner_name, '') NOT LIKE '%demo%'`;
        admissionSql += " ORDER BY created_at DESC LIMIT 40";
        const admissionRows = await query(admissionSql, admissionParams);
        admissionRows.forEach((row) => {
          items.push({
            id: row.id,
            kind: "admission_request",
            title: row.learner_name
              ? `Admission request — ${row.learner_name}`
              : `Admission request #${row.id}`,
            status: row.status,
            created_at: row.created_at,
            institution_id: row.institution_id
          });
        });
      } catch (_) {
        /* optional table */
      }

      if (isAnySystemDeveloperRole(normalizedRole)) {
        try {
          const appRows = await query(
            `SELECT id, reference_number, school_level, status, created_at, application_type
             FROM institution_applications
             WHERE status IN ('SUBMITTED', 'UNDER_REVIEW', 'ACCEPTED')
             ORDER BY created_at DESC
             LIMIT 30`
          );
          appRows.forEach((row) => {
            items.push({
              id: row.id,
              kind: "institution_application",
              title: row.application_type || row.school_level || row.reference_number || `Application #${row.id}`,
              status: row.status,
              created_at: row.created_at
            });
          });
        } catch (_) {
          /* optional table */
        }
      }

      try {
        let vacancySql = `
          SELECT id, institution_id, job_type, category, major_learning_area, status, created_at
          FROM vacancy_requests
          WHERE status IN ('SUBMITTED', 'UNDER_REVIEW')`;
        const vacancyParams = [];
        if (!isAnySystemDeveloperRole(normalizedRole)) {
          vacancySql += " AND institution_id = ?";
          vacancyParams.push(institutionId);
        }
        vacancySql += " ORDER BY created_at DESC LIMIT 30";
        const vacancyRows = await query(vacancySql, vacancyParams);
        vacancyRows.forEach((row) => {
          items.push({
            id: row.id,
            kind: "vacancy_request",
            title: row.job_type || row.category || row.major_learning_area
              ? `Vacancy request â€” ${row.job_type || row.category || row.major_learning_area}`
              : `Vacancy request #${row.id}`,
            status: row.status,
            created_at: row.created_at,
            institution_id: row.institution_id
          });
        });
      } catch (_) {
        /* optional table */
      }

      items.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
      res.json({ items: items.slice(0, 60) });
    })
  );

  app.get(
    "/api/search/global",
    auth,
    enforceAnyModuleAccess([
      MODULE_KEYS.SEARCH,
      MODULE_KEYS.DASHBOARD,
      MODULE_KEYS.ADMISSION,
      MODULE_KEYS.MANAGEMENT_TEACHERS,
      MODULE_KEYS.MANAGEMENT_NON_TEACHING,
      MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY
    ]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      try {
      const {
        q = "",
        target = "all",
        grade = "",
        class_form = "",
        stream = "",
        learner_status = "",
        teacher_category = "",
        limit = 20
      } = req.query;
      const institutionId = req.user.institution_id;
      const scopeAllInstitutions = canManageAcrossInstitutions(req.user);
      const isSystemDeveloper =
        isAnySystemDeveloperRole(req.user?.role) || isSuperSystemDeveloperUsername(req.user?.username);
      const normalizedTarget = cleanValue(target).toLowerCase();
      const peopleSearch =
        ["all", "learners", "learner", "grade", "stream", "teachers", "teacher", "staff", "parents", "parent", "bom"].includes(
          normalizedTarget
        );
      const rowLimit = parseBoundedInt(limit, {
        fallback: peopleSearch ? getUnlimitedListMax() : 20,
        min: 1,
        max: peopleSearch ? getUnlimitedListMax() : 100
      });

      const includeLearners = ["all", "learners", "learner", "grade", "stream"].includes(normalizedTarget);
      const includeTeachers = ["all", "teachers", "teacher", "staff"].includes(normalizedTarget);
      const includeSupportStaff = ["all", "staff"].includes(normalizedTarget);
      const includeParents = ["all", "parents", "parent"].includes(normalizedTarget);
      const includeBom = ["all", "bom"].includes(normalizedTarget);
      const includeInstitutions = ["all", "institutions", "institution"].includes(normalizedTarget);
      const includeUsers = ["all", "users", "user"].includes(normalizedTarget);
      const canSearchGlobalRegistry = canManageAcrossInstitutions(req.user);
      if (!canSearchGlobalRegistry && ["institutions", "institution", "users", "user"].includes(normalizedTarget)) {
        return res.status(403).json({
          error: "Institutions and users search scope is restricted to System Developer."
        });
      }

      const safeSearchRows = async (loader) => {
        try {
          return await loader();
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error("[search] scope failed, returning []:", error?.code || error?.message, error?.sqlMessage || "");
          return [];
        }
      };

      const learnerColumns =
        includeLearners || includeParents
          ? await getTableColumns("learners")
          : [];
      const learnerColumnSet = new Set(learnerColumns);
      const hasLearnerColumn = (columnName) => learnerColumnSet.has(columnName);
      const learnerSearchFields = (await getExistingColumns("learners", [
        "full_name",
        "admission_number",
        "upi_number",
        "assessment_number",
        "birth_certificate_number"
      ])).filter(Boolean);
      const parentSearchFields = (await getExistingColumns("learners", [
        "parent_full_name",
        "parent_phone",
        "parent_email",
        "full_name",
        "upi_number",
        "assessment_number",
        "birth_certificate_number"
      ])).filter(Boolean);

      const learnerExtraWhereParts = [];
      const learnerExtraParams = [];
      if (cleanValue(grade) && hasLearnerColumn("grade")) {
        learnerExtraWhereParts.push(" AND grade = ?");
        learnerExtraParams.push(cleanValue(grade));
      }
      if (cleanValue(class_form)) {
        const classFormParts = [];
        if (hasLearnerColumn("grade")) {
          classFormParts.push("grade = ?");
          learnerExtraParams.push(cleanValue(class_form));
        }
        if (hasLearnerColumn("form_name")) {
          classFormParts.push("form_name = ?");
          learnerExtraParams.push(cleanValue(class_form));
        }
        if (classFormParts.length) {
          learnerExtraWhereParts.push(` AND (${classFormParts.join(" OR ")})`);
        }
      }
      if (cleanValue(stream) && hasLearnerColumn("stream")) {
        learnerExtraWhereParts.push(" AND stream = ?");
        learnerExtraParams.push(cleanValue(stream));
      }
      if (cleanValue(learner_status) && hasLearnerColumn("status")) {
        learnerExtraWhereParts.push(" AND status = ?");
        learnerExtraParams.push(cleanValue(learner_status));
      }
      const learnerExtraWhere = learnerExtraWhereParts.join("");

      const teacherColumns = includeTeachers ? await getTableColumns("teacher_profiles") : [];
      const teacherColumnSet = new Set(teacherColumns);
      const teacherExtraWhereParts = [];
      const teacherExtraParams = [];
      if (cleanValue(teacher_category)) {
        const teacherCategoryColumn = teacherColumnSet.has("category")
          ? "category"
          : teacherColumnSet.has("employment_status")
            ? "employment_status"
            : null;
        if (teacherCategoryColumn) {
          teacherExtraWhereParts.push(` AND ${teacherCategoryColumn} = ?`);
          teacherExtraParams.push(cleanValue(teacher_category));
        }
      }
      const teacherExtraWhere = teacherExtraWhereParts.join("");

      const learnerRows = includeLearners
        ? await safeSearchRows(() => getPaginatedRows({
          table: "learners",
          institutionId: scopeAllInstitutions ? null : institutionId,
          scopeAllInstitutions,
          searchFields: learnerSearchFields,
          q,
          extraWhere: learnerExtraWhere,
          extraParams: learnerExtraParams,
          limit: rowLimit
        }))
        : [];
      const sortedLearnerRows = learnerRows
        .slice()
        .sort((a, b) => String(a.full_name || "").localeCompare(String(b.full_name || "")));
      const teacherRows = includeTeachers
        ? await safeSearchRows(async () => {
          const teacherSearchFields = await getExistingColumns("teacher_profiles", [
            "full_name",
            "id_number",
            "tsc_number",
            "major_subject",
            "other_subject"
          ]);
          const fallbackTeacherFields = teacherSearchFields.length
            ? teacherSearchFields
            : ["full_name", "id_number", "tsc_number"];
          return getPaginatedRows({
            table: "teacher_profiles",
            institutionId: scopeAllInstitutions ? null : institutionId,
            scopeAllInstitutions,
            searchFields: fallbackTeacherFields,
            q,
            extraWhere: teacherExtraWhere,
            extraParams: teacherExtraParams,
            limit: rowLimit
          });
        })
        : [];
      const sortedTeacherRows = teacherRows
        .slice()
        .sort((a, b) => String(a.full_name || "").localeCompare(String(b.full_name || "")));
      const supportStaffRows = includeSupportStaff
        ? await safeSearchRows(async () => {
          const supportSearchFields = await getExistingColumns("non_teaching_staff_profiles", [
            "full_name",
            "id_number",
            "staff_number",
            "job_title",
            "department"
          ]);
          const fallbackSupportFields = supportSearchFields.length
            ? supportSearchFields
            : ["full_name", "id_number", "staff_number"];
          return getPaginatedRows({
            table: "non_teaching_staff_profiles",
            institutionId: scopeAllInstitutions ? null : institutionId,
            scopeAllInstitutions,
            searchFields: fallbackSupportFields,
            q,
            limit: rowLimit
          });
        })
        : [];
      const sortedSupportStaffRows = supportStaffRows
        .slice()
        .sort((a, b) => String(a.full_name || "").localeCompare(String(b.full_name || "")));
      const parentRows = includeParents
        ? await safeSearchRows(() => getPaginatedRows({
          table: "learners",
          institutionId: scopeAllInstitutions ? null : institutionId,
          scopeAllInstitutions,
          searchFields: parentSearchFields,
          q,
          extraWhere: learnerExtraWhere,
          extraParams: learnerExtraParams,
          limit: rowLimit
        }))
        : [];
      const sortedParentRows = parentRows
        .slice()
        .sort((a, b) => String(a.parent_full_name || "").localeCompare(String(b.parent_full_name || "")));
      const usersColumns = includeBom || (includeUsers && isSystemDeveloper)
        ? await getTableColumns("users")
        : [];
      const usersColumnSet = new Set(usersColumns);
      const bomRows = includeBom
        ? await safeSearchRows(async () => {
          if (!usersColumnSet.has("institution_id") || !usersColumnSet.has("role")) {
            return [];
          }
          const selectColumns = [
            usersColumnSet.has("id") ? "id" : "NULL AS id",
            usersColumnSet.has("full_name") ? "full_name" : "NULL AS full_name",
            usersColumnSet.has("username") ? "username" : "NULL AS username",
            usersColumnSet.has("role") ? "role" : "NULL AS role",
            usersColumnSet.has("email") ? "email" : "NULL AS email",
            usersColumnSet.has("phone") ? "phone" : "NULL AS phone",
            usersColumnSet.has("is_active") ? "is_active" : "1 AS is_active",
            usersColumnSet.has("created_at") ? "created_at" : "NULL AS created_at"
          ];
          const searchable = ["full_name", "username", "email", "phone"].filter((column) => usersColumnSet.has(column));
          const bomFilterParts = searchable.map((column) => `${column} LIKE CONCAT('%', ?, '%')`);
          const bomWhereClause = bomFilterParts.length
            ? `? = '' OR ${bomFilterParts.join(" OR ")}`
            : "? = ''";
          const orderColumn = usersColumnSet.has("full_name")
            ? "full_name"
            : usersColumnSet.has("username")
              ? "username"
              : "id";
          return query(
            `SELECT ${selectColumns.join(", ")}
             FROM users
             WHERE institution_id = ?
               AND UPPER(REPLACE(role, ' ', '_')) IN (?, ?)
               AND (${bomWhereClause})
             ORDER BY ${orderColumn} ASC
             LIMIT ${rowLimit}`,
            [
              institutionId,
              ROLES.BOM,
              "BOARD_OF_MANAGEMENT",
              cleanValue(q),
              ...searchable.map(() => cleanValue(q))
            ]
          );
        })
        : [];
      let institutionRows = [];
      if (includeInstitutions && isSystemDeveloper) {
        institutionRows = await safeSearchRows(async () => {
          const institutionColumns = await getTableColumns("institutions");
          const institutionColumnSet = new Set(institutionColumns);
          const categorySelect = institutionColumnSet.has("category")
            ? "category"
            : institutionColumnSet.has("sub_county")
              ? "sub_county AS category"
              : "NULL AS category";
          const selectColumns = [
            institutionColumnSet.has("id") ? "id" : "NULL AS id",
            institutionColumnSet.has("institution_name") ? "institution_name" : "NULL AS institution_name",
            institutionColumnSet.has("institution_code") ? "institution_code" : "NULL AS institution_code",
            institutionColumnSet.has("county") ? "county" : "NULL AS county",
            categorySelect,
            institutionColumnSet.has("email") ? "email" : "NULL AS email",
            institutionColumnSet.has("phone") ? "phone" : "NULL AS phone",
            institutionColumnSet.has("is_active") ? "is_active" : "1 AS is_active",
            institutionColumnSet.has("created_at") ? "created_at" : "NULL AS created_at"
          ];
          const searchable = ["institution_name", "institution_code", "county", "sub_county", "category", "email", "phone"]
            .filter((column) => institutionColumnSet.has(column));
          const searchClause = searchable.length
            ? `? = '' OR ${searchable.map((column) => `${column} LIKE CONCAT('%', ?, '%')`).join(" OR ")}`
            : "? = ''";
          const orderColumn = institutionColumnSet.has("institution_name")
            ? "institution_name"
            : institutionColumnSet.has("institution_code")
              ? "institution_code"
              : "id";
          return query(
            `SELECT ${selectColumns.join(", ")}
             FROM institutions
             WHERE ${searchClause}
             ORDER BY ${orderColumn} ASC
             LIMIT ${rowLimit}`,
            [cleanValue(q), ...searchable.map(() => cleanValue(q))]
          );
        });
      }
      const userRows = includeUsers
        ? (isSystemDeveloper
          ? await safeSearchRows(async () => {
            const selectable = [
              usersColumnSet.has("id") ? "u.id" : "NULL AS id",
              usersColumnSet.has("institution_id") ? "u.institution_id" : "NULL AS institution_id",
              usersColumnSet.has("full_name") ? "u.full_name" : "NULL AS full_name",
              usersColumnSet.has("username") ? "u.username" : "NULL AS username",
              usersColumnSet.has("role") ? "u.role" : "NULL AS role",
              usersColumnSet.has("email") ? "u.email" : "NULL AS email",
              usersColumnSet.has("phone") ? "u.phone" : "NULL AS phone",
              usersColumnSet.has("is_active") ? "u.is_active" : "1 AS is_active",
              usersColumnSet.has("created_at") ? "u.created_at" : "NULL AS created_at",
              "i.institution_code AS institution_code"
            ];
            const searchable = ["u.full_name", "u.username", "u.role", "u.email", "u.phone", "i.institution_code"]
              .filter((column) => {
                const bare = column.includes(".") ? column.split(".")[1] : column;
                return usersColumnSet.has(bare) || bare === "institution_code";
              });
            const whereClause = searchable.length
              ? `? = '' OR ${searchable.map((column) => `${column} LIKE CONCAT('%', ?, '%')`).join(" OR ")}`
              : "? = ''";
            const orderColumn = usersColumnSet.has("full_name")
              ? "u.full_name"
              : usersColumnSet.has("username")
                ? "u.username"
                : "u.id";
            return query(
              `SELECT ${selectable.join(", ")}
               FROM users u
               LEFT JOIN institutions i ON i.id = u.institution_id
               WHERE ${whereClause}
               ORDER BY ${orderColumn} ASC
               LIMIT ${rowLimit}`,
              [cleanValue(q), ...searchable.map(() => cleanValue(q))]
            );
          })
          : [])
        : [];
      const filteredLearnerRows = normalizedTarget === "grade"
        ? sortedLearnerRows.filter((row) => cleanValue(grade) ? cleanValue(row.grade) === cleanValue(grade) : true)
        : normalizedTarget === "stream"
          ? sortedLearnerRows.filter((row) => {
            const streamMatches = cleanValue(stream) ? cleanValue(row.stream) === cleanValue(stream) : true;
            const gradeMatches = cleanValue(grade) ? cleanValue(row.grade) === cleanValue(grade) : true;
            return streamMatches && gradeMatches;
          })
          : sortedLearnerRows;

      res.json({
        filters_applied: {
          target: normalizedTarget || "all",
          grade: cleanValue(grade) || null,
          class_form: cleanValue(class_form) || null,
          stream: cleanValue(stream) || null,
          learner_status: cleanValue(learner_status) || null,
          teacher_category: cleanValue(teacher_category) || null,
          limit: rowLimit
        },
        totals: {
          learners: filteredLearnerRows.length,
          teachers: sortedTeacherRows.length,
          supportStaff: sortedSupportStaffRows.length,
          parents: sortedParentRows.length,
          bom: bomRows.length,
          institutions: institutionRows.length,
          users: userRows.length
        },
        learners: filteredLearnerRows,
        teachers: sortedTeacherRows,
        supportStaff: sortedSupportStaffRows,
        parents: sortedParentRows,
        bom: bomRows,
        institutions: institutionRows,
        users: userRows,
        parentsAndBom: [...sortedParentRows, ...bomRows]
      });
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[search] endpoint error:", err?.code || err?.message, err?.sqlMessage || "");
        return res.json({
          filters_applied: { target: "all", limit: Number(req.query?.limit) || 20 },
          totals: { learners: 0, teachers: 0, parents: 0, bom: 0, institutions: 0, users: 0 },
          learners: [], teachers: [], parents: [], bom: [], institutions: [], users: [], parentsAndBom: [],
          warning: "Search degraded (schema mismatch). Empty results returned."
        });
      }
    })
  );

  app.post(
    "/api/search/export/pdf",
    auth,
    enforceModuleAccess(MODULE_KEYS.SEARCH),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const scope = cleanValue(req.body?.scope || "search_record");
      const rowPayload = req.body?.row;
      if (!rowPayload || typeof rowPayload !== "object") {
        return res.status(400).json({ error: "row payload is required." });
      }
      const row = { ...rowPayload };
      delete row.password_hash;
      delete row.learner_password_hash;
      delete row.details_json;
      const lines = [
        "IMIS SEARCH RECORD EXPORT",
        `Scope: ${scope || "-"}`,
        `Generated At: ${dayjs().format("YYYY-MM-DD HH:mm:ss")}`,
        ""
      ];
      Object.entries(row).forEach(([key, value]) => {
        lines.push(`${toTitleCase(key)}: ${cleanValue(value) || "-"}`);
      });
      sendSimplePdf(
        res,
        `search-${scope.toLowerCase().replace(/[^a-z0-9]+/gi, "-")}-${Date.now()}`,
        lines
      );
    })
  );

  app.get(
    "/api/users",
    auth,
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION
    ]),
    asyncHandler(async (req, res) => {
      if (canManageAcrossInstitutions(req.user)) {
        const users = await query(
          `SELECT u.id, u.institution_id, u.full_name, u.username, u.role, u.email, u.phone, u.is_active, u.created_at,
                  u.institution_user_serial,
                  u.is_suspended, u.suspended_reason, u.status_reason,
                  i.institution_name, i.institution_code
           FROM users u
           INNER JOIN institutions i ON i.id = u.institution_id
           ORDER BY institution_id ASC, id DESC`
        );
        return res.json(users);
      }
      if (!isInstitutionLeadershipRole(req.user.role)) {
        const selfRows = await query(
          `SELECT u.id, u.institution_id, u.full_name, u.username, u.role, u.email, u.phone, u.is_active, u.created_at,
                  u.institution_user_serial,
                  u.is_suspended, u.suspended_reason, u.status_reason,
                  i.institution_name, i.institution_code
           FROM users u
           INNER JOIN institutions i ON i.id = u.institution_id
           WHERE u.id = ? AND u.institution_id = ?
           LIMIT 1`,
          [req.user.id, req.user.institution_id]
        );
        return res.json(selfRows);
      }
      const users = await query(
        `SELECT u.id, u.institution_id, u.full_name, u.username, u.role, u.email, u.phone, u.is_active, u.created_at,
                u.institution_user_serial,
                u.is_suspended, u.suspended_reason, u.status_reason,
                i.institution_name, i.institution_code
         FROM users u
         INNER JOIN institutions i ON i.id = u.institution_id
         WHERE u.institution_id = ?
           AND u.role NOT IN (?, ?)
         ORDER BY COALESCE(u.institution_user_serial, 999999) ASC, u.full_name ASC, u.id ASC`,
        [req.user.institution_id, ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]
      );
      const peerIds = await getPeerHoiUserIds(query, req.user.institution_id, req.user.id, req.user.role);
      res.json(excludePeerHoiUsers(users, peerIds));
    })
  );

  app.get(
    "/api/users/jurisdiction-meta",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (_req, res) => {
      const {
        KENYA_REGIONS,
        getCountiesForRegion,
        PLATFORM_INSTITUTION_CODES
      } = require("../../config/institutionCodeSchema");
      const counties = KENYA_REGIONS.flatMap((region) =>
        getCountiesForRegion(region.code).map((county) => ({
          code: county.code,
          name: county.name,
          region_code: region.code
        }))
      );
      res.json({
        regions: KENYA_REGIONS,
        counties,
        platform_codes: PLATFORM_INSTITUTION_CODES
      });
    })
  );

  app.post(
    "/api/users/preview-oversight-code",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const { buildOversightInstitutionCode } = require("../../config/institutionCodeSchema");
      const role = normalizeRole(req.body?.role || "MOD");
      const jurisdictionLevel = cleanValue(req.body?.jurisdiction_level || req.body?.level || "national").toLowerCase();
      const institutionCode = buildOversightInstitutionCode({
        role: role === ROLES.TSC ? ROLES.TSC : ROLES.MOD,
        jurisdictionLevel,
        regionCode: req.body?.region_code,
        countyCode: req.body?.county_code || req.body?.county,
        subCountyName: req.body?.sub_county
      });
      if (!institutionCode) {
        return res.status(400).json({ error: "Unable to derive institution code from supplied jurisdiction." });
      }
      res.json({ institution_code: institutionCode });
    })
  );

  app.post(
    "/api/users",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    enforceModuleAccess(MODULE_KEYS.REGISTRATION),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.SYSTEM_ADMINISTRATOR, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.HEAD_OF_INSTITUTION_2]),
    asyncHandler(async (req, res) => {
      const { full_name, role, email, phone } = req.body;
      const username = normalizeUsername(req.body?.username);
      const cleanedEmail = cleanOptionalValue(email);
      const cleanedPhone = cleanOptionalValue(phone);
      if (!full_name || !username || !role) {
        return res.status(400).json({ error: "full_name, username, and role are required." });
      }
      if (!cleanedEmail && !cleanedPhone) {
        return res.status(400).json({ error: "Either email or phone is required." });
      }
      const requestedPassword = cleanOptionalValue(req.body?.password);
      const shouldAutoGeneratePassword = parseTruthy(req.body?.auto_generate_password) || !requestedPassword;
      const password = shouldAutoGeneratePassword ? generateStrongPassword(12) : requestedPassword;
      const weakPasswordError = requireStrongPassword(password, "password");
      if (weakPasswordError) {
        return res.status(400).json({ error: weakPasswordError });
      }
      const usernameValidationError = validateUsername(username, "username");
      if (usernameValidationError) {
        return res.status(400).json({ error: usernameValidationError });
      }
      const normalizedRole = normalizeRole(role);
      if (!PUBLIC_ROLE_OPTIONS.includes(normalizedRole)) {
        return res.status(400).json({
          error: `role must be one of: ${PUBLIC_ROLE_OPTIONS.join(", ")}`
        });
      }
      if (isSuperSystemDeveloperUsername(username)) {
        if (normalizedRole !== ROLES.SUPER_SYSTEM_DEVELOPER) {
          return res.status(409).json({
            error: "Username ANYAMA254 is reserved for Super System Developer (SSD) platform registration only.",
            field: "username"
          });
        }
      }
      const assignableRoles = getAssignableRolesForActor(req.user);
      const institutionAdminRoles = getInstitutionAdminAssignableRolesForActor(req.user);
      const assignableForRequest = institutionAdminRoles.includes(normalizedRole)
        ? institutionAdminRoles
        : assignableRoles;
      if (!assignableForRequest.includes(normalizedRole)) {
        return res.status(403).json({
          error:
            "You are not allowed to register this role. Principal/HOI accounts are registered by the Super System Developer only. Principal/HOI and Principal/HOI 2 may register Deputy Principal/HOI and ICT Manager accounts."
        });
      }
      const roleCapacity = await checkSystemDeveloperAccountCapacity(normalizedRole);
      if (!roleCapacity.allowed) {
        const roleLabel = normalizedRole === ROLES.SUPER_SYSTEM_DEVELOPER
          ? "Super System Developer"
          : "System Developer";
        return res.status(409).json({
          error: `${roleLabel} registration limit reached. Maximum allowed is ${roleCapacity.max}.`,
          current_total: roleCapacity.total,
          max_allowed: roleCapacity.max
        });
      }
      const isNationalOversightRole = [ROLES.MOD, ROLES.TSC].includes(normalizedRole);
      const isPlatformDeveloperRole = [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER].includes(normalizedRole);
      let targetInstitutionId =
        isAnySystemDeveloperRole(req.user.role) && !isPlatformDeveloperRole
          ? Number(req.body?.institution_id || req.user.institution_id)
          : req.user.institution_id;
      if (isPlatformDeveloperRole) {
        targetInstitutionId = await resolveSystemDeveloperPlatformInstitutionId(normalizedRole);
      } else if (!targetInstitutionId && isNationalOversightRole) {
        const {
          buildOversightInstitutionCode,
          buildOversightScopePayload
        } = require("../../config/institutionCodeSchema");
        const scopeRaw = req.body?.oversight_scope || {};
        const scopePayload = buildOversightScopePayload({
          jurisdictionLevel: scopeRaw.level || scopeRaw.jurisdiction_level || "national",
          regionCode: scopeRaw.region_code,
          countyName: scopeRaw.county,
          countyCode: scopeRaw.county_code || scopeRaw.code_prefix,
          subCountyName: scopeRaw.sub_county,
          institutionCode: scopeRaw.institution_code
        });
        const oversightCode = buildOversightInstitutionCode({
          role: normalizedRole,
          jurisdictionLevel: scopePayload.level,
          regionCode: scopePayload.region_code,
          countyCode: scopePayload.county_code,
          subCountyName: scopePayload.sub_county
        });
        const requestedCode = cleanValue(scopeRaw.institution_code).toUpperCase();
        if (requestedCode && requestedCode !== oversightCode) {
          return res.status(409).json({
            error: "Institution code does not match the authorized code for this jurisdiction and role.",
            authorized_code: oversightCode
          });
        }
        if (String(scopePayload.level || "national").toLowerCase() === "national") {
          const nationalRows = await query(
            `SELECT id, institution_code FROM institutions WHERE institution_code = ? LIMIT 1`,
            [oversightCode]
          );
          if (nationalRows.length) {
            targetInstitutionId = Number(nationalRows[0].id);
          }
        }
        if (!targetInstitutionId) {
          targetInstitutionId = await resolveOrCreateInstitutionByCode({
            institutionCode: oversightCode,
            institutionName:
              normalizedRole === ROLES.TSC
                ? `TSC Oversight (${scopePayload.level})`
                : `MoE Oversight (${scopePayload.level})`,
            county: scopePayload.county || "National",
            subCounty: scopePayload.sub_county || scopePayload.level,
            category: "National Oversight"
          });
        }
      }
      if (!targetInstitutionId) {
        return res.status(400).json({ error: "institution_id is required for this operation." });
      }
      const hoiCapacity = await checkHeadOfInstitutionInstitutionCapacity(targetInstitutionId, normalizedRole);
      if (!hoiCapacity.allowed) {
        return res.status(409).json({
          error: hoiCapacity.error || "Only one Principal/HOI account is allowed per institution.",
          current_total: hoiCapacity.total,
          max_allowed: hoiCapacity.max,
          existing_user_id: hoiCapacity.existing_user_id || null
        });
      }
      const isRotationExempt = PASSWORD_ROTATION_EXEMPT_ROLES.has(normalizedRole);
      const passwordHash = await hashPassword(password);
      if (isAnySystemDeveloperRole(req.user.role) && !canManageAcrossInstitutions(req.user)) {
        const scopeError = await assertInstitutionScopeAccess(
          req,
          targetInstitutionId,
          "You can only register users within your assigned institutions."
        );
        if (scopeError) {
          return res.status(scopeError.status).json({ error: scopeError.error });
        }
      }
      const existingUser = await findInstitutionUsernameOwner(targetInstitutionId, username);
      if (existingUser) {
        return res.status(409).json({
          error: buildInstitutionUsernameConflictError(existingUser, normalizedRole),
          existing_user_id: existingUser.id,
          existing_role: existingUser.role
        });
      }
      const mustChangePassword = newUserMustChangePassword(normalizedRole, shouldAutoGeneratePassword);
      const assignedGradeInput = cleanOptionalValue(req.body?.assigned_grade);
      const assignedStreamInput = cleanOptionalValue(req.body?.assigned_stream);
      const isClassTeacherFlag = parseTruthy(req.body?.is_class_teacher);
      let effectiveRole = normalizedRole;
      let assignedGrade = null;
      let assignedStream = null;
      if (isClassTeacherFlag && [ROLES.TEACHER, ROLES.CLASS_TEACHER].includes(normalizedRole)) {
        effectiveRole = ROLES.CLASS_TEACHER;
      }
      if (effectiveRole === ROLES.CLASS_TEACHER) {
        if (!assignedGradeInput) {
          return res.status(400).json({ error: "assigned_grade is required for Class Teacher registration." });
        }
        assignedGrade = assignedGradeInput;
        assignedStream = assignedStreamInput || null;
      }
      const result = await query(
        `INSERT INTO users
          (institution_id, full_name, username, password_hash, password_last_changed_at, password_expires_at, must_change_password, role, email, phone, assigned_grade, assigned_stream, institution_user_serial, is_active, created_by)
         VALUES (?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          targetInstitutionId,
          full_name,
          username,
          passwordHash,
          isRotationExempt ? null : dayjs().add(PASSWORD_ROTATION_DAYS, "day").format("YYYY-MM-DD HH:mm:ss"),
          mustChangePassword,
          effectiveRole,
          cleanedEmail || null,
          cleanedPhone || null,
          assignedGrade,
          assignedStream,
          shouldAssignInstitutionUserSerial(normalizedRole)
            ? await nextInstitutionUserSerial(targetInstitutionId)
            : null,
          req.user.id
        ]
      );
      const institutionRows = await query(
        `SELECT institution_name, institution_code
         FROM institutions
         WHERE id = ?
         LIMIT 1`,
        [targetInstitutionId]
      );
      const institutionName = cleanValue(institutionRows[0]?.institution_name) || "Institution";
      const institutionCode = cleanValue(institutionRows[0]?.institution_code) || "-";
      await auditLog(req.user, "CREATE_USER", "users", result.insertId, {
        username,
        role: effectiveRole,
        institution_id: targetInstitutionId,
        assigned_grade: assignedGrade,
        assigned_stream: assignedStream,
        is_class_teacher: Boolean(isClassTeacherFlag || effectiveRole === ROLES.CLASS_TEACHER)
      });
      try {
        const { grantDefaultModulesForUser } = require("../../services/leadershipModuleGrantService");
        await grantDefaultModulesForUser(result.insertId, targetInstitutionId, effectiveRole, {
          createdBy: req.user.id
        });
      } catch (_) { /* non-blocking */ }
      const welcomeDispatchMode = cleanValue(req.body?.send_welcome_via).toUpperCase() || "BOTH";
      const welcomeDestination = {
        email: cleanedEmail,
        phone: cleanedPhone
      };
      if (welcomeDispatchMode === "EMAIL") {
        welcomeDestination.phone = null;
      } else if (welcomeDispatchMode === "SMS") {
        welcomeDestination.email = null;
      } else if (welcomeDispatchMode === "NONE") {
        welcomeDestination.email = null;
        welcomeDestination.phone = null;
      }
      const credentialMessage = [
        "WELCOME TO IMIS SYSTEM FOR BASIC EDUCATION LEARNING INSTITUTIONS.",
        "This account is issued under institutional digital-governance and data-protection obligations.",
        `Institution: ${institutionName}`,
        `Institution Code: ${institutionCode}`,
        `Username: ${username}`,
        `Temporary Password: ${password}`,
        `Role: ${effectiveRole}`,
        "",
        "By accessing this account, you agree to authorized use, confidentiality, and compliance policies.",
        "Please change this password immediately after first login."
      ].join("\n");
      let credentialDispatch = { email: false, sms: false };
      try {
        credentialDispatch = await dispatchImisWelcomeNotice({
          email: welcomeDestination.email,
          phone: welcomeDestination.phone,
          fullName: full_name,
          institutionName,
          institutionCode,
          username,
          temporaryPassword: password,
          role: effectiveRole,
          mode: "welcome",
          institutionId: targetInstitutionId
        });
      } catch (dispatchErr) {
        // eslint-disable-next-line no-console
        console.error("[CREATE_USER] welcome dispatch failed:", dispatchErr?.message || dispatchErr);
        credentialDispatch = { email: false, sms: false, error: dispatchErr?.message || "dispatch failed" };
      }
      const staffIdentitySync = await syncFromUserRegistry(query, targetInstitutionId, {
        userId: result.insertId,
        previous: {},
        updates: {
          full_name,
          email: cleanedEmail,
          phone: cleanedPhone,
          bioProfile: req.body?.bio_profile && typeof req.body.bio_profile === "object" ? req.body.bio_profile : {}
        }
      }).catch(() => ({ synced: false, reason: "sync_failed" }));
      const registrationModuleKeys = Array.isArray(req.body?.registration_module_keys)
        ? req.body.registration_module_keys.map((k) => cleanValue(k)).filter(Boolean)
        : [];
      if (registrationModuleKeys.length) {
        const entries = registrationModuleKeys.map((moduleKey) => ({
          module_key: moduleKey,
          permission_key: "ACCESS",
          can_access: true
        }));
        await saveBulkModuleAccessOverrides({
          targetUser: {
            id: result.insertId,
            institution_id: targetInstitutionId,
            role: effectiveRole
          },
          actorUserId: req.user.id,
          entries
        }).catch(() => null);
      }
      if (effectiveRole === ROLES.CLASS_TEACHER && assignedGrade) {
        await query(
          `INSERT INTO class_teacher_assignments
             (institution_id, grade, stream, teacher_name, user_id, assigned_by)
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             teacher_name = VALUES(teacher_name),
             user_id = VALUES(user_id),
             assigned_by = VALUES(assigned_by),
             updated_at = CURRENT_TIMESTAMP`,
          [
            targetInstitutionId,
            assignedGrade,
            assignedStream || "All",
            full_name,
            result.insertId,
            req.user.id
          ]
        ).catch(() => null);
      }
      res.status(201).json({
        id: result.insertId,
        message: "Saved successfully.",
        credential_dispatch: credentialDispatch,
        welcome_dispatch_mode: welcomeDispatchMode,
        generated_password: isAnySystemDeveloperRole(req.user.role) ? password : null,
        staff_identity_sync: staffIdentitySync
      });
    })
  );

  app.post(
    "/api/management/staff-portal-account",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const allowedStaffModule =
        (await hasModuleAccess(req.user, MODULE_KEYS.STAFF_SERVICE_PROVIDERS)) ||
        (await hasModuleAccess(req.user, MODULE_KEYS.MANAGEMENT_TEACHERS)) ||
        (await hasModuleAccess(req.user, MODULE_KEYS.MANAGEMENT_NON_TEACHING)) ||
        (await hasModuleAccess(req.user, MODULE_KEYS.MANAGEMENT_SERVICE_PROVIDERS)) ||
        (await hasModuleAccess(req.user, MODULE_KEYS.MANAGEMENT_BOM));
      if (!allowedStaffModule) {
        return res.status(403).json({ error: "Staff & Service Providers module access is required." });
      }
      const role = normalizeRole(req.body?.role || ROLES.TEACHER);
      const eligibleRoles = [ROLES.TEACHER, ROLES.NON_TEACHING_STAFF, ROLES.BOM, ROLES.SUPPLIER, ROLES.CONTRACTOR];
      if (!eligibleRoles.includes(role)) {
        return res.status(400).json({ error: `role must be one of: ${eligibleRoles.join(", ")}` });
      }
      const assignableRoles = getAssignableRolesForActor(req.user);
      if (!assignableRoles.includes(role)) {
        return res.status(403).json({ error: "You are not allowed to register this portal role." });
      }
      const full_name = cleanValue(req.body?.full_name);
      let username = normalizeUsername(req.body?.username || "");
      const email = cleanOptionalValue(req.body?.email);
      const phone = cleanOptionalValue(req.body?.phone);
      if (!username && email) {
        username = normalizeUsername(email.split("@")[0].replace(/[^a-z0-9]+/gi, "").slice(0, 40) || `user_${Date.now()}`);
      }
      if (!username && phone) {
        username = normalizeUsername(phone.replace(/\D/g, "").slice(-10) || `user_${Date.now()}`);
      }
      if (!full_name || !username) {
        return res.status(400).json({ error: "full_name and username (or email/phone to derive username) are required." });
      }
      if (!email && !phone) {
        return res.status(400).json({ error: "Either email or phone is required for welcome dispatch." });
      }
      const password = generateStrongPassword(12);
      const passwordHash = await hashPassword(password);
      const isRotationExempt = PASSWORD_ROTATION_EXEMPT_ROLES.has(role);
      const targetInstitutionId = Number(req.user.institution_id);
      const existingUser = await query(
        "SELECT id FROM users WHERE institution_id = ? AND UPPER(username) = ? LIMIT 1",
        [targetInstitutionId, username]
      );
      if (existingUser.length) {
        return res.status(409).json({ error: "Username already exists for this institution." });
      }
      const result = await query(
        `INSERT INTO users
          (institution_id, full_name, username, password_hash, password_last_changed_at, password_expires_at, must_change_password, role, email, phone, is_active, created_by)
         VALUES (?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, 1, ?)`,
        [
          targetInstitutionId,
          full_name,
          username,
          passwordHash,
          isRotationExempt ? null : dayjs().add(PASSWORD_ROTATION_DAYS, "day").format("YYYY-MM-DD HH:mm:ss"),
          newUserMustChangePassword(role, true),
          role,
          email || null,
          phone || null,
          req.user.id
        ]
      );
      const institutionRows = await query(`SELECT institution_name, institution_code FROM institutions WHERE id = ? LIMIT 1`, [
        targetInstitutionId
      ]);
      const institutionName = cleanValue(institutionRows[0]?.institution_name) || "Institution";
      const institutionCode = cleanValue(institutionRows[0]?.institution_code) || "-";
      await auditLog(req.user, "CREATE_STAFF_PORTAL_USER", "users", result.insertId, {
        username,
        role,
        institution_id: targetInstitutionId
      });
      let credentialDispatch = { email: false, sms: false };
      try {
        credentialDispatch = await dispatchImisWelcomeNotice({
          email: email || null,
          phone: phone || null,
          fullName: full_name,
          institutionName,
          institutionCode,
          username,
          temporaryPassword: password,
          role,
          mode: "welcome"
        });
      } catch (dispatchErr) {
        // eslint-disable-next-line no-console
        console.error("[CREATE_STAFF_PORTAL_USER] welcome dispatch failed:", dispatchErr?.message || dispatchErr);
        credentialDispatch = { email: false, sms: false, error: dispatchErr?.message || "dispatch failed" };
      }
      const staffIdentitySync = await syncFromUserRegistry(query, targetInstitutionId, {
        userId: result.insertId,
        previous: {},
        updates: {
          full_name,
          email,
          phone,
          bioProfile: req.body?.bio_profile && typeof req.body.bio_profile === "object" ? req.body.bio_profile : {}
        }
      }).catch(() => ({ synced: false, reason: "sync_failed" }));
      res.status(201).json({
        id: result.insertId,
        message: "Portal user registered; login instructions dispatched via email/SMS where configured.",
        credential_dispatch: credentialDispatch,
        username,
        staff_identity_sync: staffIdentitySync
      });
    })
  );

  app.get(
    "/api/templates/institution-streams.csv",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const csv = [
        "grade_or_form,stream_name",
        "Grade 1,East",
        "Grade 1,West",
        "Form 3,North"
      ].join("\n");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", "attachment; filename=\"institution-streams-template.csv\"");
      res.send(csv);
    })
  );

  app.get(
    "/api/templates/admission-bio-data.csv",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const csv = [
        "first_name,middle_name,last_name,other_names,admission_number,date_of_birth,date_of_admission,grade,form_name,stream,gender,parent_full_name,parent_phone,parent_email,learner_condition,disability_type,has_medical_condition,medical_condition_notes,status",
        "Jane,,Achieng,,ADM-001,2015-02-10,2026-01-08,Grade 5,,Blue,Female,Mary Achieng,+254712000000,mary@example.com,No,,No,,In Session"
      ].join("\n");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", "attachment; filename=\"admission-bio-data-template.csv\"");
      res.send(csv);
    })
  );

  app.get(
    "/api/public/online-admission/learning-areas",
    publicReadRateLimit,
    enforcePublicSecurity,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.query?.institution_id || 0);
      if (!institutionId) {
        return res.status(400).json({ error: "institution_id is required." });
      }
      const instOk = await query(`SELECT id FROM institutions WHERE id = ? AND is_active = 1 LIMIT 1`, [
        institutionId
      ]);
      if (!instOk.length) {
        return res.status(404).json({ error: "Institution not found or inactive." });
      }
      const rows = await query(
        `SELECT DISTINCT learning_area
         FROM cbc_curriculum_entries
         WHERE institution_id = ?
           AND learning_area IS NOT NULL
           AND TRIM(learning_area) <> ''
         ORDER BY learning_area ASC
         LIMIT 180`,
        [institutionId]
      );
      const learningAreas = (Array.isArray(rows) ? rows : [])
        .map((row) => cleanValue(row.learning_area))
        .filter(Boolean);
      res.json({ learning_areas: learningAreas });
    })
  );

  app.get(
    "/api/templates/staff-profiles.csv",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const profileType = cleanValue(req.query?.type || "teacher").toLowerCase();
      const csv = profileType === "support"
        ? [
          "full_name,staff_number,id_number,phone_number,email_address,position_department,postal_address,postal_code,town",
          "John Otieno,NTS-001,12345678,+254700000001,john@example.com,Accounts,P.O Box 1,00100,Nairobi"
        ].join("\n")
        : [
          "full_name,tsc_number,id_number,phone_number,email_address,category,major_subject,other_subject,postal_address,postal_code,town",
          "Grace Wanjiku,TSC12345,98765432,+254700000002,grace@example.com,Primary,English,Mathematics,P.O Box 2,20100,Nakuru"
        ].join("\n");
      const fileName = profileType === "support"
        ? "support-staff-profile-template.csv"
        : "teacher-profile-template.csv";
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
      res.send(csv);
    })
  );

  app.get(
    "/api/templates/lesson-plan.csv",
    auth,
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.SENIOR_TEACHER,
      ROLES.TEACHER
    ]),
    asyncHandler(async (_, res) => {
      const csv = [
        "academic_year,term,grade,form_name,stream,learning_area,strand,strand_description,sub_strand,sub_strand_description,lesson_title,learning_outcomes,resources,assessment_strategy,homework,teacher_notes",
        `${new Date().getFullYear()}/${new Date().getFullYear() + 1},Term One,Grade 7,,,Pre-Technical Studies,1.0 Foundation of Pre-Technical Studies,Core foundational competencies and practical orientation,1.1 Introduction to Pre-Technical Studies,Learners explain scope and importance of pre-technical learning,Introduction to Pre-Technical Studies,Learners describe pre-technical scope and identify applications in daily life,Textbook + projector + worksheet,Observation and rubric,Write two career paths linked to pre-technical studies,Adjust pace to learner readiness`
      ].join("\n");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", "attachment; filename=\"lesson-plan-template.csv\"");
      res.send(csv);
    })
  );

  app.get(
    "/api/templates/scheme-of-work.csv",
    auth,
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.SENIOR_TEACHER,
      ROLES.TEACHER
    ]),
    asyncHandler(async (_, res) => {
      const csv = [
        "academic_year,term,grade,form_name,stream,learning_area,strand,strand_description,sub_strand,sub_strand_description,week,lesson_focus,learning_experience,resources,assessment,remarks",
        `${new Date().getFullYear()}/${new Date().getFullYear() + 1},Term One,Grade 8,,,Social Studies,2.0 People and Relationships,Develops learner self-awareness and relational competencies,2.5 Building Healthy Relationships,Learners build healthy peer and community relationships,Week 2,Healthy Relationships,Discussion + case analysis + reflection,Textbook + chart + worksheet,Checklist + rubric,Institution-specific customization allowed`
      ].join("\n");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", "attachment; filename=\"scheme-of-work-template.csv\"");
      res.send(csv);
    })
  );

  app.get(
    "/api/templates/record-of-work.csv",
    auth,
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.SENIOR_TEACHER,
      ROLES.TEACHER
    ]),
    asyncHandler(async (_, res) => {
      const csv = [
        "date,academic_year,term,grade,form_name,stream,learning_area,strand,sub_strand,activity_done,evidence_of_learning,assessment_feedback,next_action,teacher_sign",
        `${new Date().toISOString().slice(0, 10)},${new Date().getFullYear()}/${new Date().getFullYear() + 1},Term One,Grade 9,,,Pre-Technical Studies,4.0 Tools and Production,4.1 Holding Tools,Demonstrated safe holding tools usage,Practical checklist complete,Most learners met expectation,Reinforce safety procedure for two learners,`
      ].join("\n");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", "attachment; filename=\"record-of-work-template.csv\"");
      res.send(csv);
    })
  );

  app.patch(
    "/api/users/:id/status",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const { is_active } = req.body;
      const userId = Number(req.params.id);
      const users = await query(
        `SELECT id, institution_id, username
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [userId]
      );
      if (!users.length) {
        return res.status(404).json({ error: "User account not found." });
      }
      const statusScopeAllowed = await hasInstitutionScopeAccess(req.user, users[0].institution_id);
      if (!statusScopeAllowed) {
        return res.status(403).json({ error: "You can only change user status within your assigned institution scope." });
      }
      await query("UPDATE users SET is_active = ? WHERE id = ? AND institution_id = ?", [
        Number(Boolean(is_active)),
        userId,
        users[0].institution_id
      ]);
      await auditLog(req.user, "CHANGE_USER_STATUS", "users", req.params.id, { is_active });
      res.json({ message: "User status updated." });
    })
  );

  app.patch(
    "/api/users/:id/password",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const userId = Number(req.params.id);
      const autoGeneratePassword = parseTruthy(req.body?.auto_generate_password);
      const requestedPassword = cleanValue(req.body?.new_password);
      const newPassword = autoGeneratePassword ? generateStrongPassword(12) : requestedPassword;
      if (!newPassword) {
        return res.status(400).json({ error: "new_password is required unless auto_generate_password is true." });
      }
      const weakNewPasswordError = requireStrongPassword(newPassword, "new_password");
      if (weakNewPasswordError) {
        return res.status(400).json({ error: weakNewPasswordError });
      }

      const users = await query(
        `SELECT u.id, u.institution_id, u.username, u.email, u.phone, u.full_name, u.role,
                i.institution_name, i.institution_code
         FROM users u
         LEFT JOIN institutions i ON i.id = u.institution_id
         WHERE u.id = ?
         LIMIT 1`,
        [userId]
      );
      if (!users.length) {
        return res.status(404).json({ error: "User account not found." });
      }
      const passwordScopeAllowed = await hasInstitutionScopeAccess(req.user, users[0].institution_id);
      if (!passwordScopeAllowed) {
        return res.status(403).json({ error: "You can only reset user passwords within your assigned institution scope." });
      }

      const passwordHash = await hashPassword(newPassword);
      await query(
        `UPDATE users
         SET password_hash = ?,
             password_last_changed_at = NOW(),
             password_expires_at = DATE_ADD(NOW(), INTERVAL ? DAY),
             must_change_password = 1,
             failed_login_attempts = 0,
             locked_until = NULL,
             last_failed_login_at = NULL
         WHERE id = ?`,
        [passwordHash, PASSWORD_ROTATION_DAYS, userId]
      );

      let credentialDispatch = null;
      if (autoGeneratePassword) {
        const account = users[0];
        credentialDispatch = await dispatchImisWelcomeNotice({
          email: account.email,
          phone: account.phone,
          fullName: account.full_name,
          institutionName: account.institution_name || "Institution",
          institutionCode: account.institution_code || "—",
          username: account.username,
          temporaryPassword: newPassword,
          role: account.role || "User",
          mode: "password_reset"
        });
      }

      await auditLog(req.user, autoGeneratePassword ? "AUTO_GENERATED_PASSWORD_RESET" : "RESET_USER_PASSWORD", "users", userId, {
        auto_generate_password: autoGeneratePassword,
        credential_dispatch: credentialDispatch
      });

      res.json({
        message: "Password reset successfully.",
        generated_password: autoGeneratePassword ? newPassword : null,
        credential_dispatch: credentialDispatch
      });
    })
  );

  app.delete(
    "/api/users/:id",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    // rev46 (item 7): HoI/Administrator may delete users in their institution.
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2
    ]),
    asyncHandler(async (req, res) => {
      if (!canActorDeletePeopleRecords(req.user)) {
        return res.status(403).json({
          error: "Not allowed. Only the Super System Developer, Principal/HOI, or HOI 2 may delete user accounts."
        });
      }
      const userId = Number(req.params.id);
      if (!userId) {
        return res.status(400).json({ error: "Valid user id is required." });
      }
      if (Number(req.user.id) === userId) {
        return res.status(400).json({ error: "You cannot delete your own account." });
      }
      const deletionReason = cleanValue(req.body?.deletion_reason || "");
      const passwordConfirm = cleanValue(req.body?.password_confirm || "");
      const ackText = cleanValue(req.body?.confirm_text || "").toUpperCase();
      if (!deletionReason || deletionReason.length < 6) {
        return res.status(400).json({
          error: "deletion_reason is required (>= 6 chars). All deletes are audited and irreversible."
        });
      }
      if (!passwordConfirm) {
        return res.status(400).json({ error: "password_confirm is required to authorise deletion." });
      }
      if (ackText !== "DELETE") {
        return res.status(400).json({
          error: "confirm_text must be the literal word 'DELETE' (third confirmation)."
        });
      }
      // Verify the actor's password.
      const actorRows = await query(
        "SELECT password_hash FROM users WHERE id = ? AND institution_id = ? LIMIT 1",
        [req.user.id, req.user.institution_id]
      );
      if (!actorRows.length) return res.status(401).json({ error: "Auth context missing." });
      const passwordOk = await verifyPassword(passwordConfirm, actorRows[0].password_hash);
      if (!passwordOk) {
        await auditLog(req.user, "DELETE_USER_PASSWORD_MISMATCH", "users", userId, {
          target_user_id: userId
        });
        return res.status(401).json({ error: "password_confirm is incorrect." });
      }
      const users = await query(
        `SELECT id, institution_id, username, role
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [userId]
      );
      if (!users.length) {
        return res.status(404).json({ error: "User account not found." });
      }
      const targetUser = users[0];
      const requesterRole = normalizeRole(req.user.role);
      const deleteScopeAllowed = await hasInstitutionScopeAccess(req.user, targetUser.institution_id);
      if (!deleteScopeAllowed) {
        return res.status(403).json({ error: "You can only delete users within your assigned institution scope." });
      }
      // HoI/Admin can never delete a developer-role account.
      if (
        [ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION].includes(requesterRole) &&
        isAnySystemDeveloperRole(targetUser.role)
      ) {
        return res
          .status(403)
          .json({ error: "Institution administrators cannot delete System/Super Developer accounts." });
      }
      if (!isSuperSystemDeveloperRole(requesterRole) && isAnySystemDeveloperRole(targetUser.role)) {
        return res.status(403).json({ error: "Only the Super System Developer can delete this account." });
      }
      if (isProtectedInstitutionLeaderRole(targetUser.role)) {
        return res.status(403).json({
          error: "Institution leadership and administrator accounts cannot be removed. Use username reset or contact the Super System Developer."
        });
      }
      await archiveRecycleBinItem({
        institutionId: targetUser.institution_id,
        entityName: "users",
        entityId: targetUser.id,
        payload: targetUser,
        deletedByUserId: req.user.id,
        deletedByRole: requesterRole,
        recycleContext: buildRecycleContextFromRequest(req, {
          description: `User account ${targetUser.username} deleted from registry. Reason: ${deletionReason}`,
          reason: deletionReason
        })
      });
      await deleteUserDependentRows(userId);
      await query("DELETE FROM users WHERE id = ? AND institution_id = ?", [userId, targetUser.institution_id]);
      await auditLog(req.user, "DELETE_USER", "users", userId, {
        username: targetUser.username,
        role: targetUser.role,
        institution_id: targetUser.institution_id,
        deletion_reason: deletionReason
      }, { institutionId: targetUser.institution_id });
      res.json({ message: "User deleted successfully and archived to recycle bin." });
    })
  );

  app.post(
    "/api/users/module-access",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACCESS_CONTROL),
    enforceAccessControlActors(),
    asyncHandler(async (req, res) => {
      const userId = Number(req.body?.user_id);
      const moduleKey = cleanValue(req.body?.module_key);
      const canAccess = parseTruthy(req.body?.can_access);
      if (!userId || !moduleKey) {
        return res.status(400).json({ error: "user_id and module_key are required." });
      }

      const users = await query(
        `SELECT id, institution_id, role
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [userId]
      );
      if (!users.length) {
        return res.status(404).json({ error: "Target user not found." });
      }

      const targetUser = users[0];
      if (
        isInstitutionScopedActor(targetUser.role) &&
        isInstitutionForbiddenRightsKey(moduleKey)
      ) {
        return res.status(403).json({
          error: "This module cannot be granted to institution users. It is reserved for the Super System Developer platform."
        });
      }
      const accessScopeAllowed = await hasInstitutionScopeAccess(req.user, targetUser.institution_id);
      if (!accessScopeAllowed) {
        return res.status(403).json({ error: "Cannot change module access for users outside your assigned institution scope." });
      }

      const actionKey = cleanValue(req.body?.action_key).toUpperCase() || "ACCESS";
      await query(
        `INSERT INTO user_module_access_overrides (institution_id, user_id, module_key, permission_key, can_access, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [targetUser.institution_id, userId, moduleKey, actionKey, Number(canAccess), req.user.id]
      );

      await auditLog(req.user, "MODULE_ACCESS_OVERRIDE", "user_module_access_overrides", userId, {
        module_key: moduleKey,
        action_key: actionKey,
        can_access: canAccess
      });

      res.json({
        message: "Module access override saved.",
        user_id: userId,
        module_key: moduleKey,
        action_key: actionKey,
        can_access: canAccess
      });
    })
  );

  app.post(
    "/api/users/module-access/bulk",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACCESS_CONTROL),
    enforceAccessControlActors(),
    asyncHandler(async (req, res) => {
      const userId = Number(req.body?.user_id);
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
      if (!userId || !entries.length) {
        return res.status(400).json({ error: "user_id and entries are required." });
      }
      const users = await query(
        `SELECT id, institution_id, role
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [userId]
      );
      if (!users.length) {
        return res.status(404).json({ error: "Target user not found." });
      }
      const targetUser = users[0];
      const bulkAccessScopeAllowed = await hasInstitutionScopeAccess(req.user, targetUser.institution_id);
      if (!bulkAccessScopeAllowed) {
        return res.status(403).json({ error: "Cannot change module access for users outside your assigned institution scope." });
      }
      const normalizedEntries = entries
        .map((item) => ({
          module_key: cleanValue(item?.module_key),
          permission_key: cleanValue(item?.action_key || item?.permission_key || "ACCESS").toUpperCase(),
          can_access: parseTruthy(item?.can_access)
        }))
        .filter((item) => item.module_key)
        .filter((item) => {
          if (!isInstitutionScopedActor(targetUser.role)) return true;
          if (!Number(item.can_access)) return true;
          return !isInstitutionForbiddenRightsKey(item.module_key);
        });
      if (!normalizedEntries.length) {
        return res.status(400).json({ error: "No valid module access entries provided." });
      }
      const bulkResult = await saveBulkModuleAccessOverrides({
        targetUser,
        actorUserId: req.user.id,
        entries: normalizedEntries
      });
      await auditLog(req.user, "MODULE_ACCESS_BULK_OVERRIDE", "user_module_access_overrides", userId, {
        entries: bulkResult.saved
      });
      res.json({
        message: "Module access matrix saved successfully.",
        user_id: userId,
        entries: bulkResult.saved
      });
    })
  );

  app.get(
    "/api/system/module-access/overrides",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACCESS_CONTROL),
    enforceAccessControlActors(),
    asyncHandler(async (req, res) => {
      const userId = Number(req.query?.user_id || 0);
      if (!userId) {
        return res.status(400).json({ error: "user_id query parameter is required." });
      }
      const users = await query(
        `SELECT id, institution_id, full_name, username, role
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [userId]
      );
      if (!users.length) {
        return res.status(404).json({ error: "Target user not found." });
      }
      const targetUser = users[0];
      const targetUserScopeError = await assertInstitutionScopeAccess(
        req,
        targetUser.institution_id,
        "Cannot view module overrides for users outside your assigned institution scope."
      );
      if (targetUserScopeError) {
        return res.status(targetUserScopeError.status).json({ error: targetUserScopeError.error });
      }
      const overrides = await query(
        `SELECT id, institution_id, user_id, module_key, permission_key, can_access, created_by_user_id, created_at
         FROM user_module_access_overrides
         WHERE user_id = ?
         ORDER BY id DESC`,
        [userId]
      );
      res.json({ user: targetUser, overrides });
    })
  );

  app.get(
    "/api/system/audit-logs",
    auth,
    enforceModuleAccess(MODULE_KEYS.SECURITY_AUDIT),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER
    ]),
    asyncHandler(async (req, res) => {
      const limit = parseBoundedInt(req.query?.limit, { fallback: 200, min: 1, max: 1000 });
      const institutionScope = canManageAcrossInstitutions(req.user)
        ? Number(req.query?.institution_id || 0)
        : req.user.institution_id;
      let whereClause = "";
      let params = [];
      const auditColumns = await getExistingColumns("activity_logs", [
        "id",
        "institution_id",
        "actor_user_id",
        "actor_role",
        "action",
        "entity_name",
        "entity_id",
        "details_json",
        "created_at"
      ]);
      const institutionColumns = await getExistingColumns("institutions", ["institution_code"]);
      const hasAuditDetails = auditColumns.includes("details_json");
      const hasInstitutionCode = institutionColumns.includes("institution_code");
      let scopeCode = "";
      let legacyJsonWhere = "";
      let legacyJsonParams = [];
      if (institutionScope) {
        whereClause = "WHERE a.institution_id = ?";
        params = [institutionScope];
        if (hasInstitutionCode) {
          const scopeRows = await query(`SELECT institution_code FROM institutions WHERE id = ? LIMIT 1`, [
            institutionScope
          ]);
          scopeCode = cleanValue(scopeRows[0]?.institution_code || "").toUpperCase();
        }
        if (hasAuditDetails && scopeCode) {
          legacyJsonWhere =
            "WHERE a.institution_id IS NULL AND UPPER(JSON_UNQUOTE(JSON_EXTRACT(a.details_json, '$.institution_code'))) = ?";
          legacyJsonParams = [scopeCode];
        }
      }
      const auditOrderBy = auditColumns.includes("id") ? "a.id DESC" : (auditColumns.includes("created_at") ? "a.created_at DESC" : "1 DESC");
      const hasCreatedAt = auditColumns.includes("created_at");
      const actorUserColumns = await getExistingColumns("users", ["username", "full_name"]);
      const hasActorUsername = actorUserColumns.includes("username");
      const safeAuditSelect = [
        auditColumns.includes("id") ? "a.id AS id" : "NULL AS id",
        auditColumns.includes("institution_id") ? "a.institution_id AS institution_id" : "NULL AS institution_id",
        hasInstitutionCode ? "i.institution_code AS joined_institution_code" : "NULL AS joined_institution_code",
        auditColumns.includes("actor_user_id") ? "a.actor_user_id AS actor_user_id" : "NULL AS actor_user_id",
        hasActorUsername ? "u.username AS actor_username" : "NULL AS actor_username",
        auditColumns.includes("actor_role") ? "a.actor_role AS actor_role" : "NULL AS actor_role",
        auditColumns.includes("action") ? "a.action AS action" : "'UNKNOWN' AS action",
        auditColumns.includes("entity_name") ? "a.entity_name AS entity_name" : "NULL AS entity_name",
        auditColumns.includes("entity_id") ? "a.entity_id AS entity_id" : "NULL AS entity_id",
        hasAuditDetails ? "a.details_json AS details_json" : "NULL AS details_json",
        auditColumns.includes("created_at") ? "a.created_at AS created_at" : "NOW() AS created_at"
      ];
      const auditFromJoin = `FROM activity_logs a
         LEFT JOIN institutions i ON i.id = a.institution_id
         ${hasActorUsername ? "LEFT JOIN users u ON u.id = a.actor_user_id" : ""}`;
      const recentIds = await fetchRecentActivityLogIds(query, {
        institutionId: institutionScope || null,
        limit,
        orderBy: auditColumns.includes("id") ? "id" : "created_at"
      });
      let logs = await fetchActivityLogsByIds(
        query,
        recentIds,
        safeAuditSelect.join(", "),
        auditFromJoin
      );
      if (legacyJsonWhere && logs.length < limit) {
        const legacyIdRows = await query(
          `SELECT a.id FROM activity_logs a ${legacyJsonWhere} LIMIT 50`,
          legacyJsonParams
        ).catch(() => []);
        const seen = new Set(logs.map((row) => Number(row.id)));
        const legacyIds = legacyIdRows
          .map((row) => Number(row.id))
          .filter((id) => id > 0 && !seen.has(id))
          .slice(0, Math.max(0, limit - logs.length));
        if (legacyIds.length) {
          const legacyLogs = await fetchActivityLogsByIds(
            query,
            legacyIds,
            safeAuditSelect.join(", "),
            auditFromJoin
          );
          logs = [...logs, ...legacyLogs];
          logs.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
          logs = logs.slice(0, limit);
        }
      }
      const normalizedLogs = logs.map((row) => {
        const details = parseStoredJson(row.details_json) || {};
        return {
          ...row,
          institution_code: cleanValue(details.institution_code || row.joined_institution_code) || null,
          username: cleanValue(details.username || details.user_name || row.actor_username) || null,
          password_correct: parseTruthy(details.password_correct),
          otp_correct: parseTruthy(details.otp_correct),
          ip_address: cleanValue(details.ip_address) || null,
          machine_name: cleanValue(details.machine_name) || null,
          user_agent: cleanValue(details.user_agent) || null,
          login_time: normalizeDateTime(details.login_time || details.request_time) || normalizeDateTime(row.created_at),
          logout_time: normalizeDateTime(details.logout_time) || null,
          activity_done: cleanValue(details.activity_done || details.action_note || row.action) || row.action,
          failure_reason:
            cleanValue(details.failure_detail) ||
            describeLoginFailureDetail(details.reason, details.field),
          failure_field: cleanOptionalValue(details.field),
          details_json: details
        };
      });
      const filteredLogs = isSuperSystemDeveloperRole(req.user.role)
        ? normalizedLogs
        : excludePeerHoiActivityLogs(
            normalizedLogs.filter((row) => normalizeRole(row.actor_role) !== ROLES.SUPER_SYSTEM_DEVELOPER),
            await getPeerHoiUserIds(query, req.user.institution_id, req.user.id, req.user.role)
          );
      const [failedLoginsRow] = await query(
        `SELECT COUNT(*) total
         FROM activity_logs a
         ${whereClause ? `${whereClause} AND` : "WHERE"} ${auditColumns.includes("action") ? "a.action" : "''"} IN ('LOGIN_FAILED', 'ACCOUNT_LOCKED')
         ${hasCreatedAt ? "AND a.created_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)" : ""}`,
        params
      );
      const [otpFailuresRow] = await query(
        `SELECT COUNT(*) total
         FROM activity_logs a
         ${whereClause ? `${whereClause} AND` : "WHERE"} ${auditColumns.includes("action") ? "a.action" : "''"} IN ('OTP_VERIFY_FAILED', 'OTP_EXHAUSTED')
         ${hasCreatedAt ? "AND a.created_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)" : ""}`,
        params
      );
      const postureRecommendations = [];
      if (!emailChannelReady()) {
        postureRecommendations.push("Email OTP channel is not configured. Set SENDGRID_API_KEY and SENDGRID_FROM_EMAIL.");
      }
      if (!smsChannelReady()) {
        postureRecommendations.push("SMS OTP channel is not configured. Set Africa's Talking or Twilio SMS credentials.");
      }
      if (!configuredJwtSecret) {
        postureRecommendations.push("JWT_SECRET is missing. Set a strong secret for production.");
      }
      if (String(process.env.ENABLE_CSP || "false").toLowerCase() !== "true") {
        postureRecommendations.push("ENABLE_CSP is disabled. Enable Content Security Policy in production.");
      }
      res.json({
        logs: filteredLogs,
        metrics: {
          failed_login_events_24h: Number(failedLoginsRow?.total || 0),
          otp_fail_events_24h: Number(otpFailuresRow?.total || 0)
        },
        security_posture: {
          jwt_secret_configured: Boolean(configuredJwtSecret),
          otp_default_channel: cleanValue(process.env.OTP_CHANNEL || "sms_email"),
          otp_email_ready: emailChannelReady(),
          otp_sms_ready: smsChannelReady(),
          csp_enabled: String(process.env.ENABLE_CSP || "false").toLowerCase() === "true",
          force_https: String(process.env.FORCE_HTTPS || "true").toLowerCase() !== "false",
          node_env: cleanValue(process.env.NODE_ENV || "development")
        },
        recommendations: postureRecommendations
      });
    })
  );

  app.get(
    "/api/system/performance",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      void req;
      const started = Date.now();
      const dbName = process.env.DB_NAME || "iims_school_system";
      const [[dbStats]] = await query(
        `SELECT
          (SELECT COUNT(*) FROM information_schema.processlist WHERE db = ?) AS active_connections,
          (SELECT VARIABLE_VALUE FROM information_schema.global_status WHERE VARIABLE_NAME = 'Slow_queries') AS slow_queries,
          (SELECT VARIABLE_VALUE FROM information_schema.global_status WHERE VARIABLE_NAME = 'Threads_connected') AS threads_connected,
          (SELECT VARIABLE_VALUE FROM information_schema.global_status WHERE VARIABLE_NAME = 'Threads_running') AS threads_running`,
        [dbName]
      ).catch(() => [{}]);
      const tableSizes = await query(
        `SELECT TABLE_NAME, TABLE_ROWS,
          ROUND((DATA_LENGTH + INDEX_LENGTH) / 1024 / 1024, 2) AS size_mb
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE()
         ORDER BY (DATA_LENGTH + INDEX_LENGTH) DESC
         LIMIT 20`
      ).catch(() => []);
      const cpus = os.cpus();
      const dbQueryTime = Date.now() - started;
      const memUsedPct = Math.round(((os.totalmem() - os.freemem()) / os.totalmem()) * 100);
      const recommendations = [];
      if (memUsedPct > 85) {
        recommendations.push({
          level: "CRITICAL",
          msg: `Memory at ${memUsedPct}% — consider upgrading VPS RAM or restarting PM2`
        });
      }
      if (Number(dbStats?.threads_running || 0) > 20) {
        recommendations.push({
          level: "HIGH",
          msg: `${dbStats.threads_running} DB threads running — possible query pile-up`
        });
      }
      if (Number(dbStats?.active_connections || 0) > 100) {
        recommendations.push({
          level: "MEDIUM",
          msg: `${dbStats.active_connections} DB connections active`
        });
      }
      if (!recommendations.length) {
        recommendations.push({ level: "OK", msg: "All systems operating within normal parameters" });
      }
      res.json({
        timestamp: new Date().toISOString(),
        system: {
          uptime_hours: Math.round(process.uptime() / 3600),
          node_version: process.version,
          platform: os.platform(),
          hostname: os.hostname()
        },
        cpu: {
          cores: cpus.length,
          load_avg_1m: Number(os.loadavg()[0].toFixed(2)),
          load_avg_5m: Number(os.loadavg()[1].toFixed(2))
        },
        memory: {
          total_mb: Math.round(os.totalmem() / 1048576),
          free_mb: Math.round(os.freemem() / 1048576),
          used_pct: memUsedPct,
          process_mb: Math.round(process.memoryUsage().heapUsed / 1048576)
        },
        database: {
          ...dbStats,
          query_time_ms: dbQueryTime,
          status: dbQueryTime < 100 ? "FAST" : dbQueryTime < 500 ? "OK" : "SLOW"
        },
        cache: getCacheStats(),
        table_sizes: tableSizes,
        recommendations
      });
    })
  );

  app.post(
    "/api/system/staff-profiles/sync-from-registry",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.body?.institution_id || req.user?.institution_id || 0);
      if (!institutionId) {
        return res.status(400).json({ error: "institution_id is required." });
      }
      const scopeError = await assertInstitutionScopeAccess(
        req,
        institutionId,
        "You can only sync staff profiles within your institution."
      );
      if (scopeError) return res.status(scopeError.status).json({ error: scopeError.error });
      const result = await syncAllProfilesFromUserRegistry(query, institutionId);
      res.json({ ok: true, ...result, message: `Synced ${result.synced || 0} staff profile(s) from user registry.` });
    })
  );

  app.get(
    "/api/system/registry",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.SYSTEM_ADMINISTRATOR, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.ICT_MANAGER, ROLES.MOD, ROLES.TSC]),
    asyncHandler(async (req, res) => {
      const scopedInstitutions = await loadInstitutionScopeOptions(req.user);
      const includeInstitutionRegistry = scopedInstitutions.length > 0;
      const scopedInstitutionIds = scopedInstitutions.map((item) => Number(item.id || 0)).filter((id) => id > 0);
      const institutionColumns = await getExistingColumns("institutions", [
        "institution_name",
        "institution_code",
        "county",
        "sub_county",
        "location",
        "village",
        "postal_address",
        "postal_code",
        "town",
        "institution_type",
        "institution_level",
        "category",
        "email",
        "phone",
        "is_active",
        "is_suspended",
        "status_reason",
        "suspended_reason",
        "created_at"
      ]);
      const institutions = scopedInstitutionIds.length
        ? await query(
          `SELECT id${institutionColumns.length ? `, ${institutionColumns.join(", ")}` : ""}
           FROM institutions
           WHERE id IN (${scopedInstitutionIds.map(() => "?").join(", ")})
           ORDER BY institution_name ASC`,
          scopedInstitutionIds
        )
        : [];
      const placeholders = scopedInstitutionIds.map(() => "?").join(", ");
      const canSeeAllUsers = canManageAcrossInstitutions(req.user);
      let users = scopedInstitutionIds.length
        ? await query(
          `SELECT u.id, u.institution_id, u.full_name, u.username, u.role, u.email, u.phone, u.is_active, u.is_suspended,
                  u.institution_user_serial, u.created_at,
                  i.institution_name, i.institution_code, i.county, i.category, i.institution_level
           FROM users u
           LEFT JOIN institutions i ON i.id = u.institution_id
           WHERE u.institution_id IN (${placeholders})
             AND ( ? = 1 OR u.role NOT IN (?, ?))
           ORDER BY COALESCE(u.institution_user_serial, 999999) ASC, u.full_name ASC, u.username ASC, u.id ASC`,
          [...scopedInstitutionIds, Number(canSeeAllUsers), ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]
        )
        : [];
      if (canSeeAllUsers) {
        const platformUsers = await query(
          `SELECT u.id, u.institution_id, u.full_name, u.username, u.role, u.email, u.phone, u.is_active, u.is_suspended,
                  u.institution_user_serial, u.created_at,
                  i.institution_name, i.institution_code, i.county, i.category, i.institution_level
           FROM users u
           LEFT JOIN institutions i ON i.id = u.institution_id
           WHERE u.role IN (?, ?)
           ORDER BY COALESCE(u.institution_user_serial, 999999) ASC, u.full_name ASC, u.username ASC, u.id ASC`,
          [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]
        );
        const merged = new Map(users.map((row) => [Number(row.id), row]));
        platformUsers.forEach((row) => merged.set(Number(row.id), row));
        users = Array.from(merged.values());
      }
      res.json({
        include_institution_registry: includeInstitutionRegistry,
        institutions,
        users
      });
    })
  );

  app.get(
    "/api/system/institution-documents/institutions",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (_req, res) => {
      const institutions = await query(
        `SELECT id, institution_name, institution_code
         FROM institutions
         ORDER BY institution_name ASC`
      );
      res.json({ institutions });
    })
  );

  app.get(
    "/api/system/institution-documents",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.query?.institution_id || 0);
      if (!institutionId) {
        return res.status(400).json({ error: "institution_id is required." });
      }
      const q = `%${cleanValue(req.query?.q || "")}%`;
      const documents = await query(
        `SELECT d.id, d.institution_id, d.module_key, d.submodule_key, d.document_type, d.document_title,
                d.notes, d.file_path, d.mime_type, d.created_at, i.institution_name, i.institution_code
         FROM institution_documents d
         INNER JOIN institutions i ON i.id = d.institution_id
         WHERE d.institution_id = ?
           AND (
             ? = '%%'
             OR d.document_type LIKE ?
             OR d.document_title LIKE ?
             OR d.module_key LIKE ?
             OR d.submodule_key LIKE ?
           )
         ORDER BY d.id DESC
         LIMIT 500`,
        [institutionId, q, q, q, q, q]
      );
      res.json({ documents });
    })
  );

  app.post(
    "/api/system/institution-documents",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.body?.institution_id || 0);
      const documentType = cleanValue(req.body?.document_type || "");
      const title = cleanValue(req.body?.document_title || "");
      const filePath = cleanOptionalValue(req.body?.file_path);
      if (!institutionId || !documentType || !title || !filePath) {
        return res.status(400).json({ error: "institution_id, document_type, document_title and file_path are required." });
      }
      const exists = await query("SELECT id FROM institutions WHERE id = ? LIMIT 1", [institutionId]);
      if (!exists.length) {
        return res.status(404).json({ error: "Institution not found." });
      }
      const result = await query(
        `INSERT INTO institution_documents
          (institution_id, module_key, submodule_key, document_type, document_title, notes, file_path, mime_type, uploaded_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          cleanOptionalValue(req.body?.module_key),
          cleanOptionalValue(req.body?.submodule_key),
          documentType,
          title,
          cleanOptionalValue(req.body?.notes),
          filePath,
          cleanOptionalValue(req.body?.mime_type),
          Number(req.user.id || 0) || null
        ]
      );
      await auditLog(req.user, "UPSERT_INSTITUTION_DOCUMENT", "institution_documents", result.insertId, {
        institution_id: institutionId,
        document_type: documentType,
        module_key: cleanOptionalValue(req.body?.module_key),
        submodule_key: cleanOptionalValue(req.body?.submodule_key)
      });
      res.status(201).json({ id: result.insertId, message: "Institution document mapped successfully." });
    })
  );

  app.delete(
    "/api/system/institution-documents/:id",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.DELETE),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      if (!id) return res.status(400).json({ error: "Valid document id is required." });
      const rows = await query(
        "SELECT id, institution_id FROM institution_documents WHERE id = ? LIMIT 1",
        [id]
      );
      if (!rows.length) return res.status(404).json({ error: "Institution document not found." });
      const docInstitutionId = Number(rows[0].institution_id || 0);
      const actorInstitutionId = Number(req.user?.institution_id || 0);
      if (docInstitutionId && actorInstitutionId && docInstitutionId !== actorInstitutionId) {
        return res.status(403).json({ error: "Document is outside your institution scope." });
      }
      const result = await query(
        "DELETE FROM institution_documents WHERE id = ? AND institution_id = ?",
        [id, docInstitutionId || actorInstitutionId]
      );
      if (!result.affectedRows) return res.status(404).json({ error: "Institution document not found." });
      await auditLog(req.user, "DELETE_INSTITUTION_DOCUMENT", "institution_documents", id, {
        institution_id: docInstitutionId || actorInstitutionId
      });
      res.json({ message: "Institution document removed." });
    })
  );

  app.get(
    "/api/system/registry/institutions/:id/view",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.SYSTEM_ADMINISTRATOR, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.params.id);
      if (!institutionId) return res.status(400).json({ error: "Valid institution id is required." });
      const institutionColumns = await getExistingColumns("institutions", [
        "institution_name",
        "institution_code",
        "email",
        "phone",
        "county",
        "sub_county",
        "location",
        "village",
        "postal_address",
        "postal_code",
        "town",
        "institution_type",
        "institution_level",
        "is_active",
        "is_suspended",
        "status_reason",
        "suspended_reason",
        "created_at"
      ]);
      const rows = await query(
        `SELECT id, ${institutionColumns.join(", ")}
         FROM institutions
         WHERE id = ?
         LIMIT 1`,
        [institutionId]
      );
      if (!rows.length) {
        return res.status(404).json({ error: "Institution not found." });
      }
      const institution = rows[0];
      const viewInstitutionScopeError = await assertInstitutionScopeAccess(req, institution.id, "You can only view institutions in your assigned scope.");
      if (viewInstitutionScopeError) {
        return res.status(viewInstitutionScopeError.status).json({ error: viewInstitutionScopeError.error });
      }
      res.json({ institution });
    })
  );

  app.patch(
    "/api/system/registry/institutions/:id",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.SYSTEM_ADMINISTRATOR, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.params.id);
      if (!institutionId) return res.status(400).json({ error: "Valid institution id is required." });
      const institutionColumns = await getExistingColumns("institutions", [
        "institution_name",
        "institution_code",
        "email",
        "phone",
        "county",
        "sub_county",
        "location",
        "village",
        "postal_address",
        "postal_code",
        "town",
        "institution_type",
        "institution_level"
      ]);
      const rows = await query(
        `SELECT id, ${institutionColumns.join(", ")}
         FROM institutions
         WHERE id = ?
         LIMIT 1`,
        [institutionId]
      );
      if (!rows.length) return res.status(404).json({ error: "Institution not found." });
      const editInstitutionScopeError = await assertInstitutionScopeAccess(req, institutionId, "You can only edit institutions in your assigned scope.");
      if (editInstitutionScopeError) {
        return res.status(editInstitutionScopeError.status).json({ error: editInstitutionScopeError.error });
      }
      const existingInstitution = rows[0];
      const institution_name = cleanOptionalValue(req.body?.institution_name);
      const email = cleanOptionalValue(req.body?.email);
      const phone = cleanOptionalValue(req.body?.phone);
      const county = cleanOptionalValue(req.body?.county);
      const sub_county = cleanOptionalValue(req.body?.sub_county);
      const location = cleanOptionalValue(req.body?.location);
      const village = cleanOptionalValue(req.body?.village);
      const postal_address = cleanOptionalValue(req.body?.postal_address);
      const postal_code = cleanOptionalValue(req.body?.postal_code);
      const town = cleanOptionalValue(req.body?.town);
      const institution_type = cleanOptionalValue(req.body?.institution_type);
      const institution_level = cleanOptionalValue(req.body?.institution_level);
      const nextInstitutionName = institution_name ?? existingInstitution.institution_name;
      const nextInstitutionEmail = email ?? existingInstitution.email;
      const nextInstitutionPhone = phone ?? existingInstitution.phone;
      const updatePairs = [];
      const updateParams = [];
      const updatable = {
        institution_name,
        email,
        phone,
        county,
        sub_county,
        location,
        village,
        postal_address,
        postal_code,
        town,
        institution_type,
        institution_level
      };
      Object.entries(updatable).forEach(([column, value]) => {
        if (!institutionColumns.includes(column)) return;
        updatePairs.push(`${column} = COALESCE(?, ${column})`);
        updateParams.push(value);
      });
      if (updatePairs.length) {
        await query(
          `UPDATE institutions
           SET ${updatePairs.join(", ")}
           WHERE id = ?`,
          [...updateParams, institutionId]
        );
      }
      const shouldDispatchFreshWelcome =
        (institution_name !== null && cleanValue(institution_name) !== cleanValue(existingInstitution.institution_name)) ||
        (email !== null && cleanValue(email) !== cleanValue(existingInstitution.email)) ||
        (phone !== null && cleanValue(phone) !== cleanValue(existingInstitution.phone));
      let usersNotified = 0;
      if (shouldDispatchFreshWelcome) {
        const institutionUsers = await query(
          `SELECT id, username, full_name, role, email, phone
           FROM users
           WHERE institution_id = ?
           ORDER BY id ASC`,
          [institutionId]
        );
        for (const user of institutionUsers) {
          const generatedPassword = generateStrongPassword(12);
          const passwordHash = await hashPassword(generatedPassword);
          // eslint-disable-next-line no-await-in-loop
          await query(
            `UPDATE users
             SET password_hash = ?,
                 password_last_changed_at = NOW(),
                 password_expires_at = DATE_ADD(NOW(), INTERVAL ? DAY),
                 must_change_password = 1,
                 failed_login_attempts = 0,
                 locked_until = NULL,
                 last_failed_login_at = NULL
             WHERE id = ?`,
            [passwordHash, PASSWORD_ROTATION_DAYS, Number(user.id || 0)]
          );
          // eslint-disable-next-line no-await-in-loop
          await dispatchImisWelcomeNotice({
            email: cleanOptionalValue(user.email),
            phone: cleanOptionalValue(user.phone),
            fullName: user.full_name,
            institutionName: nextInstitutionName || "Institution",
            institutionCode: existingInstitution.institution_code || "—",
            username: user.username || "—",
            temporaryPassword: generatedPassword,
            role: user.role || "User",
            mode: "welcome"
          });
          usersNotified += 1;
        }
      }
      await auditLog(req.user, "UPDATE_REGISTRY_INSTITUTION", "institutions", institutionId, {
        institution_name,
        email,
        phone,
        users_notified: usersNotified,
        fresh_welcome_dispatched: shouldDispatchFreshWelcome
      });
      res.json({
        message: "Institution saved successfully.",
        users_notified: usersNotified,
        fresh_welcome_dispatched: shouldDispatchFreshWelcome
      });
    })
  );

  app.patch(
    "/api/system/registry/institutions/:id/status",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.SYSTEM_ADMINISTRATOR, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.params.id);
      if (!institutionId) return res.status(400).json({ error: "Valid institution id is required." });
      const rows = await query("SELECT id FROM institutions WHERE id = ? LIMIT 1", [institutionId]);
      if (!rows.length) return res.status(404).json({ error: "Institution not found." });
      const institutionStatusScopeError = await assertInstitutionScopeAccess(req, institutionId, "You can only change status for institutions in your assigned scope.");
      if (institutionStatusScopeError) {
        return res.status(institutionStatusScopeError.status).json({ error: institutionStatusScopeError.error });
      }
      const isActive = req.body?.is_active;
      const isSuspended = req.body?.is_suspended;
      const reason = cleanOptionalValue(req.body?.reason) || null;
      const institutionStatusColumns = await getExistingColumns("institutions", [
        "is_active",
        "is_suspended",
        "status_reason",
        "suspended_reason"
      ]);
      const updatePairs = [];
      const updateParams = [];
      if (institutionStatusColumns.includes("is_active") && isActive !== undefined) {
        updatePairs.push("is_active = ?");
        updateParams.push(Number(Boolean(isActive)));
      }
      if (institutionStatusColumns.includes("is_suspended") && isSuspended !== undefined) {
        updatePairs.push("is_suspended = ?");
        updateParams.push(Number(Boolean(isSuspended)));
      }
      if (institutionStatusColumns.includes("status_reason") && reason && isActive !== undefined && Number(Boolean(isActive)) === 0) {
        updatePairs.push("status_reason = ?");
        updateParams.push(reason);
      }
      if (institutionStatusColumns.includes("suspended_reason") && reason && isSuspended !== undefined && Number(Boolean(isSuspended)) === 1) {
        updatePairs.push("suspended_reason = ?");
        updateParams.push(reason);
      }
      if (updatePairs.length) {
        await query(
          `UPDATE institutions
           SET ${updatePairs.join(", ")}
           WHERE id = ?`,
          [...updateParams, institutionId]
        );
      }
      await auditLog(req.user, "CHANGE_INSTITUTION_STATUS", "institutions", institutionId, {
        is_active: isActive,
        is_suspended: isSuspended,
        reason
      });
      res.json({ message: "Institution status updated." });
    })
  );

  app.delete(
    "/api/system/registry/institutions/:id",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.params.id);
      if (!institutionId) return res.status(400).json({ error: "Valid institution id is required." });
      if (institutionId === Number(req.user.institution_id)) {
        return res.status(400).json({ error: "You cannot delete your own active institution." });
      }
      const institutions = await query(
        `SELECT *
         FROM institutions
         WHERE id = ?
         LIMIT 1`,
        [institutionId]
      );
      if (!institutions.length) return res.status(404).json({ error: "Institution not found." });
      const institution = institutions[0];
      const users = await query("SELECT * FROM users WHERE institution_id = ?", [institutionId]);
      await archiveRecycleBinItem({
        institutionId,
        entityName: "institutions",
        entityId: institutionId,
        payload: {
          ...institution,
          __cascade_users: users
        },
        deletedByUserId: req.user.id
      });
      const deleteReason = "Institution moved to recycle bin";
      const userStatusColumns = await getExistingColumns("users", [
        "is_active",
        "is_suspended",
        "status_reason",
        "suspended_reason"
      ]);
      const userUpdatePairs = [];
      const userUpdateParams = [];
      if (userStatusColumns.includes("is_active")) {
        userUpdatePairs.push("is_active = 0");
      }
      if (userStatusColumns.includes("is_suspended")) {
        userUpdatePairs.push("is_suspended = 1");
      }
      if (userStatusColumns.includes("status_reason")) {
        userUpdatePairs.push("status_reason = COALESCE(status_reason, ?)");
        userUpdateParams.push(deleteReason);
      }
      if (userStatusColumns.includes("suspended_reason")) {
        userUpdatePairs.push("suspended_reason = COALESCE(suspended_reason, ?)");
        userUpdateParams.push(deleteReason);
      }
      if (userUpdatePairs.length) {
        await query(
          `UPDATE users
           SET ${userUpdatePairs.join(", ")}
           WHERE institution_id = ?`,
          [...userUpdateParams, institutionId]
        );
      }
      const institutionStatusColumns = await getExistingColumns("institutions", [
        "is_active",
        "is_suspended",
        "status_reason",
        "suspended_reason"
      ]);
      const institutionUpdatePairs = [];
      const institutionUpdateParams = [];
      if (institutionStatusColumns.includes("is_active")) {
        institutionUpdatePairs.push("is_active = 0");
      }
      if (institutionStatusColumns.includes("is_suspended")) {
        institutionUpdatePairs.push("is_suspended = 1");
      }
      if (institutionStatusColumns.includes("status_reason")) {
        institutionUpdatePairs.push("status_reason = COALESCE(status_reason, ?)");
        institutionUpdateParams.push(deleteReason);
      }
      if (institutionStatusColumns.includes("suspended_reason")) {
        institutionUpdatePairs.push("suspended_reason = COALESCE(suspended_reason, ?)");
        institutionUpdateParams.push(deleteReason);
      }
      if (institutionUpdatePairs.length) {
        await query(
          `UPDATE institutions
           SET ${institutionUpdatePairs.join(", ")}
           WHERE id = ?`,
          [...institutionUpdateParams, institutionId]
        );
      }
      await auditLog(req.user, "DELETE_INSTITUTION", "institutions", institutionId, {
        institution_code: institution.institution_code,
        users_deactivated: users.length,
        mode: "SOFT_DELETE_TO_RECYCLE_BIN"
      });
      res.json({ message: "Institution moved to recycle bin and deactivated successfully." });
    })
  );

  app.get(
    "/api/system/registry/users/:id/view",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.SYSTEM_ADMINISTRATOR, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.HEAD_OF_INSTITUTION_2, ROLES.DEPUTY_HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const userId = Number(req.params.id);
      if (!userId) return res.status(400).json({ error: "Valid user id is required." });
      const rows = await query(
        `SELECT u.id, u.institution_id, u.full_name, u.username, u.role, u.email, u.phone, u.is_active, u.is_suspended,
                u.assigned_grade, u.assigned_stream, u.institution_user_serial,
                u.status_reason, u.suspended_reason, u.created_at,
                i.institution_name, i.institution_code
         FROM users u
         LEFT JOIN institutions i ON i.id = u.institution_id
         WHERE u.id = ?
         LIMIT 1`,
        [userId]
      );
      if (!rows.length) return res.status(404).json({ error: "User not found." });
      const user = rows[0];
      const viewUserScopeError = await assertInstitutionScopeAccess(req, user.institution_id, "You can only view users in your assigned institution scope.");
      if (viewUserScopeError) {
        return res.status(viewUserScopeError.status).json({ error: viewUserScopeError.error });
      }
      res.json({ user });
    })
  );

  app.patch(
    "/api/system/registry/users/:id",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.SYSTEM_ADMINISTRATOR, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.HEAD_OF_INSTITUTION_2, ROLES.DEPUTY_HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const userId = Number(req.params.id);
      if (!userId) return res.status(400).json({ error: "Valid user id is required." });
      const rows = await query(
        `SELECT id, institution_id
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [userId]
      );
      if (!rows.length) return res.status(404).json({ error: "User not found." });
      const target = rows[0];
      const editUserScopeError = await assertInstitutionScopeAccess(req, target.institution_id, "You can only edit users in your assigned institution scope.");
      if (editUserScopeError) {
        return res.status(editUserScopeError.status).json({ error: editUserScopeError.error });
      }
      const userRows = await query(
        `SELECT id, institution_id, username, role, full_name, email, phone
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [userId]
      );
      if (!userRows.length) return res.status(404).json({ error: "User not found." });
      const user = userRows[0];
      const rawUsername = cleanOptionalValue(req.body?.username);
      const username = rawUsername !== null ? normalizeUsername(rawUsername) : null;
      const full_name = cleanOptionalValue(req.body?.full_name);
      const email = cleanOptionalValue(req.body?.email);
      const phone = cleanOptionalValue(req.body?.phone);
      const role = cleanOptionalValue(req.body?.role);
      const assigned_grade = cleanOptionalValue(req.body?.assigned_grade);
      const assigned_stream = cleanOptionalValue(req.body?.assigned_stream);
      const bioProfile =
        req.body?.bio_profile && typeof req.body.bio_profile === "object" ? req.body.bio_profile : null;
      if (username !== null) {
        const usernameValidationError = validateUsername(username, "username");
        if (usernameValidationError) {
          return res.status(400).json({ error: usernameValidationError });
        }
        const duplicate = await query(
          `SELECT id
           FROM users
           WHERE institution_id = ? AND UPPER(username) = ? AND id <> ?
           LIMIT 1`,
          [user.institution_id, username, userId]
        );
        if (duplicate.length) {
          return res.status(409).json({ error: "Username already exists for this institution." });
        }
      }
      const nextName = full_name ?? user.full_name;
      const nextEmail = email ?? user.email;
      const nextPhone = phone ?? user.phone;
      const detailsChanged =
        (full_name !== null && cleanValue(full_name) !== cleanValue(user.full_name)) ||
        (email !== null && cleanValue(email) !== cleanValue(user.email)) ||
        (phone !== null && cleanValue(phone) !== cleanValue(user.phone)) ||
        (username !== null && cleanValue(username) !== cleanValue(user.username));
      let generatedPassword = null;
      let credentialDispatch = null;
      if (detailsChanged) {
        generatedPassword = generateStrongPassword(12);
        const passwordHash = await hashPassword(generatedPassword);
        await query(
          `UPDATE users
           SET full_name = COALESCE(?, full_name),
               username = COALESCE(?, username),
               email = COALESCE(?, email),
               phone = COALESCE(?, phone),
               password_hash = ?,
               password_last_changed_at = NOW(),
               password_expires_at = DATE_ADD(NOW(), INTERVAL ? DAY),
               must_change_password = 1,
               failed_login_attempts = 0,
               locked_until = NULL,
               last_failed_login_at = NULL
           WHERE id = ?`,
          [full_name, username, email, phone, passwordHash, PASSWORD_ROTATION_DAYS, userId]
        );
        const institutionRows = await query(
          "SELECT institution_name, institution_code FROM institutions WHERE id = ? LIMIT 1",
          [user.institution_id]
        );
        const institutionName = cleanValue(institutionRows[0]?.institution_name || "-");
        const institutionCode = cleanValue(institutionRows[0]?.institution_code || "-");
        credentialDispatch = await dispatchImisWelcomeNotice({
          email: nextEmail,
          phone: nextPhone,
          fullName: nextName || user.full_name,
          institutionName,
          institutionCode,
          username: username || user.username || "—",
          temporaryPassword: generatedPassword,
          role: user.role || "User",
          mode: "password_reset"
        });
      } else {
        await query(
          `UPDATE users
           SET full_name = COALESCE(?, full_name),
               username = COALESCE(?, username),
               email = COALESCE(?, email),
               phone = COALESCE(?, phone),
               role = COALESCE(?, role),
               assigned_grade = COALESCE(?, assigned_grade),
               assigned_stream = COALESCE(?, assigned_stream)
           WHERE id = ?`,
          [full_name, username, email, phone, role, assigned_grade, assigned_stream, userId]
        );
      }
      let staffIdentitySync = null;
      const identityTouched =
        (full_name !== null && cleanValue(full_name) !== cleanValue(user.full_name)) ||
        (email !== null && cleanValue(email) !== cleanValue(user.email)) ||
        (phone !== null && cleanValue(phone) !== cleanValue(user.phone)) ||
        (role !== null && cleanValue(role) !== cleanValue(user.role)) ||
        Boolean(bioProfile && Object.keys(bioProfile).length);
      if (identityTouched || bioProfile) {
        staffIdentitySync = await syncFromUserRegistry(query, user.institution_id, {
          userId,
          previous: {
            full_name: user.full_name,
            email: user.email,
            phone: user.phone
          },
          updates: {
            full_name: full_name ?? user.full_name,
            email: email ?? user.email,
            phone: phone ?? user.phone,
            bioProfile: bioProfile || {}
          }
        }).catch(() => ({ synced: false, reason: "sync_failed" }));
      }
      await auditLog(req.user, "UPDATE_REGISTRY_USER", "users", userId, {
        username,
        full_name,
        email,
        phone,
        details_changed: detailsChanged,
        fresh_welcome_dispatched: detailsChanged,
        staff_identity_sync: staffIdentitySync
      });
      res.json({
        message: "User saved successfully.",
        fresh_welcome_dispatched: detailsChanged,
        generated_password: canManageAcrossInstitutions(req.user) ? generatedPassword : null,
        credential_dispatch: credentialDispatch,
        staff_identity_sync: staffIdentitySync
      });
    })
  );

  app.patch(
    "/api/system/registry/users/:id/status",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.SYSTEM_ADMINISTRATOR, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.HEAD_OF_INSTITUTION_2, ROLES.DEPUTY_HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const userId = Number(req.params.id);
      if (!userId) return res.status(400).json({ error: "Valid user id is required." });
      const rows = await query(
        `SELECT id, institution_id, role
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [userId]
      );
      if (!rows.length) return res.status(404).json({ error: "User not found." });
      const target = rows[0];
      const statusUserScopeError = await assertInstitutionScopeAccess(req, target.institution_id, "You can only change user status in your assigned institution scope.");
      if (statusUserScopeError) {
        return res.status(statusUserScopeError.status).json({ error: statusUserScopeError.error });
      }
      const isActive = req.body?.is_active;
      const isSuspended = req.body?.is_suspended;
      const reason = cleanOptionalValue(req.body?.reason) || null;
      const userStatusColumns = await getExistingColumns("users", [
        "is_active",
        "is_suspended",
        "status_reason",
        "suspended_reason"
      ]);
      const updatePairs = [];
      const updateParams = [];
      if (userStatusColumns.includes("is_active") && isActive !== undefined) {
        updatePairs.push("is_active = ?");
        updateParams.push(Number(Boolean(isActive)));
      }
      if (userStatusColumns.includes("is_suspended") && isSuspended !== undefined) {
        updatePairs.push("is_suspended = ?");
        updateParams.push(Number(Boolean(isSuspended)));
      }
      if (userStatusColumns.includes("status_reason") && reason && isActive !== undefined && Number(Boolean(isActive)) === 0) {
        updatePairs.push("status_reason = ?");
        updateParams.push(reason);
      }
      if (userStatusColumns.includes("suspended_reason") && reason && isSuspended !== undefined && Number(Boolean(isSuspended)) === 1) {
        updatePairs.push("suspended_reason = ?");
        updateParams.push(reason);
      }
      if (updatePairs.length) {
        await query(
          `UPDATE users
           SET ${updatePairs.join(", ")}
           WHERE id = ?`,
          [...updateParams, userId]
        );
      }
      await auditLog(req.user, "CHANGE_REGISTRY_USER_STATUS", "users", userId, {
        is_active: isActive,
        is_suspended: isSuspended,
        reason
      });
      res.json({ message: "User status updated." });
    })
  );

  app.get(
    "/api/system/recycle-bin",
    auth,
    enforceModuleAccess(MODULE_KEYS.RECYCLE_BIN),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.ICT_MANAGER,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION
    ]),
    asyncHandler(async (req, res) => {
      await purgeExpiredRecycleBinItems();
      await normalizeLegacyRecycleBinVisibility();
      const limit = parseBoundedInt(req.query?.limit, { fallback: 200, min: 1, max: 1000 });
      const statusFilter = cleanValue(req.query?.status).toUpperCase();
      const visibilityScope = determineRecycleVisibilityScope(req.user);
      const scopeParam = cleanValue(req.query?.scope).toLowerCase();
      const requestedScope =
        Number(req.query?.institution_id || 0) ||
        (scopeParam === "institution" ? Number(req.user?.institution_id || 0) : 0) ||
        null;
      const institutionScopeWhenGlobal = visibilityScope.includeAllInstitutions ? requestedScope : null;

      if (!visibilityScope.includeAllInstitutions && visibilityScope.scopeInstitutionId) {
        await backfillRecycleBinFromDeleteLogs(query, archiveRecycleBinItem, {
          institutionId: visibilityScope.scopeInstitutionId
        });
      } else if (institutionScopeWhenGlobal) {
        await backfillRecycleBinFromDeleteLogs(query, archiveRecycleBinItem, {
          institutionId: institutionScopeWhenGlobal
        });
      } else if (visibilityScope.includeAllInstitutions && !institutionScopeWhenGlobal) {
        await backfillAllInstitutionsRecycleBin(query, archiveRecycleBinItem, { limit: 500 });
      }

      let sql = `SELECT id, institution_id, entity_name, entity_id, archived_payload_json, deleted_by_user_id, deleted_at,
                        restored_at, restored_by_user_id, permanently_deleted_at, permanently_deleted_by_user_id,
                        status, hidden_for_roles_json
                 FROM recycle_bin_items
                 WHERE 1=1`;
      const params = [];
      if (visibilityScope.includeAllInstitutions) {
        if (institutionScopeWhenGlobal && Number(institutionScopeWhenGlobal) > 0) {
          sql += " AND institution_id = ?";
          params.push(Number(institutionScopeWhenGlobal));
        }
      } else {
        const scopedId = Number(visibilityScope.scopeInstitutionId || 0);
        if (!scopedId) {
          return res.json({
            items: [],
            retention_years: INSTITUTION_RECYCLE_RETENTION_YEARS,
            enterprise_retention_years: ENTERPRISE_RECYCLE_RETENTION_YEARS,
            recycle_scope_notice: "Recycle bin scoped to institution, but no institution id is linked to your user."
          });
        }
        sql += " AND institution_id = ?";
        params.push(scopedId);
      }
      if (statusFilter) {
        if (statusFilter === "TRASHED" && isAnySystemDeveloperRole(req.user.role)) {
          sql += " AND status IN ('TRASHED', 'DELETED', 'ARCHIVED_RETAINED')";
        } else {
          sql += " AND status = ?";
          params.push(statusFilter);
        }
      }
      sql += ` ORDER BY id DESC LIMIT ${limit}`;
      const rows = await query(sql, params);
      const peerIds = isSuperSystemDeveloperRole(req.user.role)
        ? []
        : await getPeerHoiUserIds(query, req.user.institution_id, req.user.id, req.user.role);
      const filteredRows = excludePeerHoiRecycleItems(rows, peerIds, req.user.id);
      const normalizedRows = filterRecycleRowsForActor(req.user.role, filteredRows, {
        roleHiddenFromItem,
        shouldRecycleBinEntryExposeDeleterViewer,
        isAnySystemDeveloperRole
      }).map((row) => normalizeRecycleListRow(row, parseArchivedRecycleMeta));
      res.json({
        items: normalizedRows,
        retention_years: isAnySystemDeveloperRole(req.user.role)
          ? ENTERPRISE_RECYCLE_RETENTION_YEARS
          : INSTITUTION_RECYCLE_RETENTION_YEARS,
        institution_retention_years: INSTITUTION_RECYCLE_RETENTION_YEARS,
        enterprise_retention_years: ENTERPRISE_RECYCLE_RETENTION_YEARS,
        data_retention_policy: "Records are never auto-destroyed; institution visibility minimum 5 years, SSD archive minimum 15 years."
      });
    })
  );

  app.post(
    "/api/system/recycle-bin/:id/restore",
    auth,
    enforceModuleAccess(MODULE_KEYS.RECYCLE_BIN),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION
    ]),
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const recycleId = Number(req.params.id);
      if (!recycleId) return res.status(400).json({ error: "Valid recycle bin item id is required." });
      const rows = await query(
        `SELECT *
         FROM recycle_bin_items
         WHERE id = ?
         LIMIT 1`,
        [recycleId]
      );
      if (!rows.length) {
        return res.status(404).json({ error: "Recycle bin item not found." });
      }
      const item = rows[0];
      if (!shouldRecycleBinEntryExposeDeleterViewer(req.user.role, item)) {
        return res.status(403).json({ error: "This recycle-bin record is retained for supervisory review only." });
      }
      const restoreScopeError = await assertInstitutionScopeAccess(req, item.institution_id, "You can only restore items from your assigned institution scope.");
      if (restoreScopeError) {
        return res.status(restoreScopeError.status).json({ error: restoreScopeError.error });
      }
      if (cleanValue(item.status).toUpperCase() !== "TRASHED") {
        return res.status(409).json({ error: "Only trashed items can be restored." });
      }
      const entityName = resolveRecycleRestoreTable(item.entity_name);
      if (!isSafeTableIdentifier(entityName)) {
        return res.status(400).json({ error: "Stored entity cannot be restored safely." });
      }
      const columns = await getTableColumns(entityName);
      if (!columns.length) {
        return res.status(404).json({ error: "Target table no longer exists; cannot restore item." });
      }
      const payload = parseStoredJson(item.archived_payload_json);
      if (!payload || typeof payload !== "object") {
        return res.status(400).json({ error: "Archived payload is invalid and cannot be restored." });
      }
      const insertPayload = await prepareRecycleInsertPayload(payload, entityName);
      if (!Object.keys(insertPayload).length) {
        const backfilled = payload?.__recycle_meta?.backfilled;
        if (backfilled) {
          return res.status(422).json({
            error: "This item was rebuilt from audit logs only and does not contain the full deleted record. It cannot be restored automatically. Records deleted after the archive fix include a full snapshot and can be restored."
          });
        }
        return res.status(400).json({
          error: "No matching columns found for restoration.",
          hint: "The archived payload does not match the current database table. Contact ICT if this item was deleted before the recycle-bin fix."
        });
      }
      const restoredRecordId = Number(insertPayload.id || item.entity_id || 0);
      if (entityName === "exam_batch_numbers" && insertPayload.batch_number) {
        const instId = Number(insertPayload.institution_id || item.institution_id || 0);
        const dup = await query(
          `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
          [instId, insertPayload.batch_number]
        );
        if (dup.length) {
          return res.status(409).json({
            error: `Batch ${insertPayload.batch_number} already exists (id ${dup[0].id}). Open Batch Number Database to confirm it is active.`
          });
        }
      }
      if (restoredRecordId) {
        const existing = await query(`SELECT id FROM ${entityName} WHERE id = ? LIMIT 1`, [restoredRecordId]);
        if (existing.length) {
          return res.status(409).json({ error: "A record with this ID already exists. Cannot restore." });
        }
      }
      const insertColumns = Object.keys(insertPayload);
      const placeholders = insertColumns.map(() => "?").join(", ");
      await query(
        `INSERT INTO ${entityName} (${insertColumns.join(", ")})
         VALUES (${placeholders})`,
        insertColumns.map((column) => insertPayload[column])
      );
      await query(
        `UPDATE recycle_bin_items
         SET status = 'RESTORED',
             restored_at = NOW(),
             restored_by_user_id = ?
         WHERE id = ?`,
        [req.user.id, recycleId]
      );
      await auditLog(req.user, "RESTORE_RECYCLE_BIN_ITEM", "recycle_bin_items", recycleId, {
        entity_name: entityName,
        entity_id: item.entity_id
      });
      res.json({
        message: "Recycle bin item restored successfully.",
        recycle_bin_id: recycleId,
        entity_name: entityName,
        restored_record_id: restoredRecordId || null
      });
    })
  );

  app.delete(
    "/api/system/recycle-bin/:id",
    auth,
    enforceModuleAccess(MODULE_KEYS.RECYCLE_BIN),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER
    ]),
    enforcePermission(PERMISSIONS.DELETE),
    asyncHandler(async (req, res) => {
      if (!canActorDeleteAnyRecords(req.user)) {
        return res.status(403).json({
          error: "Deputy Principal/HOI cannot permanently delete recycle bin items."
        });
      }
      const recycleId = Number(req.params.id);
      if (!recycleId) return res.status(400).json({ error: "Valid recycle bin item id is required." });
      const rows = await query(
        `SELECT id, institution_id, status, entity_name, entity_id, archived_payload_json
         FROM recycle_bin_items
         WHERE id = ?
         LIMIT 1`,
        [recycleId]
      );
      if (!rows.length) {
        return res.status(404).json({ error: "Recycle bin item not found." });
      }
      const item = rows[0];
      if (!shouldRecycleBinEntryExposeDeleterViewer(req.user.role, item)) {
        return res.status(403).json({ error: "This recycle-bin record is retained for supervisory review only." });
      }
      const purgeDecision = canPurgeRecycleItem(req.user, item);
      if (!purgeDecision.allowed) {
        return res.status(403).json({ error: "You can only purge items from your institution scope." });
      }
      const confirmations = Array.isArray(req.body?.confirmations) ? req.body.confirmations : [];
      if (!verifyThreeStepDeleteConfirm(confirmations)) {
        return res.status(400).json({
          error:
            "Three-step confirmation required. Send confirmations: ['YES','CONFIRM','DELETE'] in the request body."
        });
      }
      const normalizedRole = normalizeRole(req.user.role);
      if (isAnySystemDeveloperRole(normalizedRole)) {
        await query(
          `UPDATE recycle_bin_items
           SET status = 'DELETED',
               hidden_for_roles_json = NULL,
               permanently_deleted_at = NOW(),
               permanently_deleted_by_user_id = ?
           WHERE id = ?`,
          [req.user.id, recycleId]
        );
      } else {
        const hiddenRoles = new Set(parseHiddenRoles(item.hidden_for_roles_json));
        hiddenRoles.add(normalizedRole);
        await query(
          `UPDATE recycle_bin_items
           SET status = CASE WHEN status = 'TRASHED' THEN 'DELETED' ELSE status END,
               hidden_for_roles_json = ?,
               permanently_deleted_at = COALESCE(permanently_deleted_at, NOW()),
               permanently_deleted_by_user_id = COALESCE(permanently_deleted_by_user_id, ?)
           WHERE id = ?`,
          [JSON.stringify(Array.from(hiddenRoles)), req.user.id, recycleId]
        );
      }
      await auditLog(req.user, "PURGE_RECYCLE_BIN_ITEM", "recycle_bin_items", recycleId, {
        entity_name: item.entity_name,
        entity_id: item.entity_id,
        mode: purgeDecision.mode
      });
      const responseMessage = purgeDecision.mode === "SYSTEM_DEVELOPER_PURGE"
        ? "Recycle bin item permanently deleted."
        : "Item removed from your recycle bin view. It remains visible to System Developer for retention control.";
      res.json({
        message: responseMessage,
        recycle_bin_id: recycleId,
        purge_mode: purgeDecision.mode
      });
    })
  );

  async function buildSystemOpsOverview({ actorUser, requestedInstitutionId = null }) {
    const institutionScope = canManageAcrossInstitutions(actorUser)
      ? (Number(requestedInstitutionId || 0) || null)
      : Number(actorUser.institution_id || 0) || null;
    const whereClause = institutionScope ? "WHERE institution_id = ?" : "";
    const scopeParams = institutionScope ? [institutionScope] : [];
    const countRows = async (tableName) => {
      const columns = await getTableColumns(tableName);
      if (!columns.length) return null;
      const rows = await query(`SELECT COUNT(*) AS total FROM ${tableName} ${whereClause}`, scopeParams);
      return Number(rows[0]?.total || 0);
    };
    const moduleChecks = [];
    const pushModule = (moduleKey, moduleLabel, totalRows) => {
      const numeric = Number(totalRows);
      const isMissing = totalRows === null || !Number.isFinite(numeric);
      moduleChecks.push({
        module_key: moduleKey,
        module_label: moduleLabel,
        total_rows: isMissing ? null : numeric,
        status: isMissing ? "MISSING_TABLE" : (numeric > 0 ? "HEALTHY" : "EMPTY"),
        summary: isMissing
          ? "Underlying table is missing."
          : numeric > 0
            ? "Module data available."
            : "No rows found; module is enabled but currently empty."
      });
    };
    pushModule("admission", "Admission Learners", await countRows("learners"));
    pushModule("management-teacher-resources", "Teacher Resources", await countRows("teacher_resources"));
    pushModule("attendance", "Attendance", await countRows("attendance_records"));
    pushModule("academic-exams", "Academic Exams", await countRows("academic_exams"));
    pushModule("academic-marks", "Academic Marks", await countRows("academic_marks"));
    pushModule("finance-fee-structure", "Fee Structures", await countRows("finance_fee_structures"));
    pushModule("finance-fee-payments", "Fee Payments", await countRows("finance_fee_payments"));
    pushModule("finance-payroll", "Payroll", await countRows("finance_payroll_records"));
    pushModule("finance-salary-advance", "Salary Advances", await countRows("finance_salary_advances"));
    pushModule("finance-procurement", "Procurement", await countRows("finance_procurement_records"));
    pushModule("communication-messages", "Communication Queue", await countRows("communication_messages"));
    pushModule("learner-materials", "Learner Materials", await countRows("learner_resources"));
    pushModule("welfare-contributions", "Welfare Contributions", await countRows("welfare_contributions"));
    pushModule("welfare-loans", "Welfare Loans", await countRows("welfare_loans"));
    pushModule("laws", "Laws / Policies", await countRows("laws_regulations_policies"));
    const [failedLoginsRow] = await query(
      `SELECT COUNT(*) AS total
       FROM activity_logs
       ${whereClause ? `${whereClause} AND` : "WHERE"} action IN ('LOGIN_FAILED', 'ACCOUNT_LOCKED')
         AND created_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)`,
      scopeParams
    );
    const [otpFailureRow] = await query(
      `SELECT COUNT(*) AS total
       FROM activity_logs
       ${whereClause ? `${whereClause} AND` : "WHERE"} action IN ('OTP_VERIFY_FAILED', 'OTP_EXHAUSTED')
         AND created_at >= DATE_SUB(NOW(), INTERVAL 1 DAY)`,
      scopeParams
    );
    const [queuedMessageRow] = await query(
      `SELECT COUNT(*) AS total
       FROM communication_messages
       ${whereClause ? `${whereClause} AND` : "WHERE"} status = 'Queued'`,
      scopeParams
    ).catch(() => [{ total: 0 }]);
    const [incidentOpenRow] = await query(
      `SELECT COUNT(*) AS total
       FROM system_security_incidents
       ${whereClause ? `${whereClause} AND` : "WHERE"} status IN ('OPEN', 'IN_PROGRESS')`,
      scopeParams
    ).catch(() => [{ total: 0 }]);
    const recommendations = [];
    const modulesMissingData = moduleChecks.filter((item) => item.status === "EMPTY").map((item) => item.module_label);
    if (modulesMissingData.length) {
      recommendations.push(`Module data currently empty: ${modulesMissingData.slice(0, 8).join(", ")}.`);
    }
    if (Number(failedLoginsRow?.total || 0) > 40) {
      recommendations.push("High failed login volume detected in the last 24h. Review account lock policies and IP patterns.");
    }
    if (Number(otpFailureRow?.total || 0) > 30) {
      recommendations.push("High OTP failure volume detected in the last 24h. Investigate channel delivery reliability and brute force attempts.");
    }
    if (!emailChannelReady()) {
      recommendations.push("Email channel is not ready. Configure SENDGRID credentials.");
    }
    if (!smsChannelReady()) {
      recommendations.push("SMS channel is not ready. Configure SMS provider credentials.");
    }
    if (!configuredJwtSecret) {
      recommendations.push("JWT secret not configured for production hardening.");
    }
    return {
      institution_scope: institutionScope,
      metrics: {
        failed_login_events_24h: Number(failedLoginsRow?.total || 0),
        otp_fail_events_24h: Number(otpFailureRow?.total || 0),
        queued_messages: Number(queuedMessageRow?.total || 0),
        open_security_incidents: Number(incidentOpenRow?.total || 0)
      },
      security_posture: {
        jwt_secret_configured: Boolean(configuredJwtSecret),
        otp_email_ready: emailChannelReady(),
        otp_sms_ready: smsChannelReady(),
        csp_enabled: String(process.env.ENABLE_CSP || "false").toLowerCase() === "true",
        force_https: String(process.env.FORCE_HTTPS || "true").toLowerCase() !== "false"
      },
      module_health: moduleChecks,
      recommendations
    };
  }

  app.get(
    "/api/system/ops/overview",
    auth,
    enforceModuleAccess(MODULE_KEYS.SYSTEM_OPS_CENTER),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION
    ]),
    asyncHandler(async (req, res) => {
      const overview = await buildSystemOpsOverview({
        actorUser: req.user,
        requestedInstitutionId: req.query?.institution_id
      });
      const limit = parseBoundedInt(req.query?.snapshot_limit, { fallback: 20, min: 1, max: 100 });
      const params = [];
      let where = "WHERE 1=1";
      if (overview.institution_scope) {
        where += " AND institution_id = ?";
        params.push(overview.institution_scope);
      }
      const snapshots = await query(
        `SELECT id, institution_id, module_key, module_label, status, total_rows, metric_payload_json, created_at
         FROM system_module_health_snapshots
         ${where}
         ORDER BY id DESC
         LIMIT ${limit}`,
        params
      ).catch(() => []);
      res.json({ ...overview, recent_snapshots: snapshots.map((row) => ({ ...row, metric_payload_json: parseStoredJson(row.metric_payload_json) || null })) });
    })
  );

  app.post(
    "/api/system/ops/snapshots",
    auth,
    enforceModuleAccess(MODULE_KEYS.SYSTEM_OPS_CENTER),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION
    ]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const overview = await buildSystemOpsOverview({
        actorUser: req.user,
        requestedInstitutionId: req.body?.institution_id
      });
      let created = 0;
      for (const moduleRow of overview.module_health) {
        // eslint-disable-next-line no-await-in-loop
        await query(
          `INSERT INTO system_module_health_snapshots
            (institution_id, module_key, module_label, status, total_rows, metric_payload_json, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            overview.institution_scope || req.user.institution_id,
            moduleRow.module_key,
            moduleRow.module_label,
            moduleRow.status,
            moduleRow.total_rows,
            JSON.stringify({ summary: moduleRow.summary, metrics: overview.metrics, posture: overview.security_posture }),
            String(req.user.id || "")
          ]
        );
        created += 1;
      }
      await auditLog(req.user, "CREATE_SYSTEM_MODULE_HEALTH_SNAPSHOT", "system_module_health_snapshots", null, {
        created_rows: created,
        institution_scope: overview.institution_scope || req.user.institution_id
      });
      res.status(201).json({ message: "System module health snapshots created.", created_rows: created });
    })
  );

  app.get(
    "/api/system/security/incidents",
    auth,
    enforceModuleAccess(MODULE_KEYS.SYSTEM_INCIDENT_RESPONSE),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION
    ]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionScope = canManageAcrossInstitutions(req.user)
        ? (Number(req.query?.institution_id || 0) || null)
        : Number(req.user.institution_id || 0) || null;
      const statusFilter = cleanValue(req.query?.status || "").toUpperCase();
      const severityFilter = cleanValue(req.query?.severity || "").toUpperCase();
      const limit = parseBoundedInt(req.query?.limit, { fallback: 100, min: 1, max: 1000 });
      const whereParts = ["1=1"];
      const params = [];
      if (institutionScope) {
        whereParts.push("institution_id = ?");
        params.push(institutionScope);
      }
      if (statusFilter) {
        whereParts.push("status = ?");
        params.push(statusFilter);
      }
      if (severityFilter) {
        whereParts.push("severity = ?");
        params.push(severityFilter);
      }
      const rows = await query(
        `SELECT id, institution_id, incident_code, incident_type, severity, status, title, description, affected_module,
                source_channel, details_json, response_actions, assigned_to_user_id, resolution_notes, detected_at, resolved_at, created_at, updated_at
         FROM system_security_incidents
         WHERE ${whereParts.join(" AND ")}
         ORDER BY detected_at DESC, id DESC
         LIMIT ${limit}`,
        params
      );
      res.json(rows.map((row) => ({ ...row, details_json: parseStoredJson(row.details_json) || null })));
    })
  );

  app.post(
    "/api/system/security/incidents",
    auth,
    enforceModuleAccess(MODULE_KEYS.SYSTEM_INCIDENT_RESPONSE),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION
    ]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const incidentType = cleanValue(req.body?.incident_type || "GENERAL");
      const severity = cleanValue(req.body?.severity || "MEDIUM").toUpperCase();
      const title = cleanValue(req.body?.title || "");
      const description = cleanValue(req.body?.description || "");
      if (!title || !description) {
        return res.status(400).json({ error: "title and description are required." });
      }
      const institutionId = canManageAcrossInstitutions(req.user)
        ? (Number(req.body?.institution_id || 0) || Number(req.user.institution_id || 0))
        : Number(req.user.institution_id || 0);
      const incidentCode = `INC-${dayjs().format("YYYYMMDD")}-${String(Math.floor(Math.random() * 100000)).padStart(5, "0")}`;
      const result = await query(
        `INSERT INTO system_security_incidents
          (institution_id, incident_code, incident_type, severity, status, title, description, affected_module, source_channel,
           details_json, response_actions, assigned_to_user_id, resolution_notes, detected_at, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)`,
        [
          institutionId,
          incidentCode,
          incidentType,
          severity || "MEDIUM",
          "OPEN",
          title,
          description,
          cleanOptionalValue(req.body?.affected_module),
          cleanOptionalValue(req.body?.source_channel),
          req.body?.details_json === undefined ? null : JSON.stringify(req.body.details_json),
          cleanOptionalValue(req.body?.response_actions),
          cleanOptionalValue(req.body?.assigned_to_user_id),
          cleanOptionalValue(req.body?.resolution_notes),
          String(req.user.id || "")
        ]
      );
      await auditLog(req.user, "CREATE_SECURITY_INCIDENT", "system_security_incidents", result.insertId, {
        incident_code: incidentCode,
        incident_type: incidentType,
        severity
      });
      res.status(201).json({ id: result.insertId, incident_code: incidentCode, message: "Security incident created." });
    })
  );

  app.patch(
    "/api/system/security/incidents/:id(\\d+)",
    auth,
    enforceModuleAccess(MODULE_KEYS.SYSTEM_INCIDENT_RESPONSE),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION
    ]),
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const incidentId = Number(req.params.id || 0);
      if (!incidentId) {
        return res.status(400).json({ error: "Valid incident id is required." });
      }
      const institutionScope = canManageAcrossInstitutions(req.user)
        ? (Number(req.body?.institution_id || 0) || null)
        : Number(req.user.institution_id || 0);
      const updates = [];
      const params = [];
      const fields = [
        "incident_type",
        "severity",
        "status",
        "title",
        "description",
        "affected_module",
        "source_channel",
        "response_actions",
        "assigned_to_user_id",
        "resolution_notes"
      ];
      fields.forEach((field) => {
        if (!Object.prototype.hasOwnProperty.call(req.body || {}, field)) return;
        updates.push(`${field} = ?`);
        if (field === "severity" || field === "status") {
          params.push(cleanOptionalValue(req.body?.[field]) ? cleanValue(req.body[field]).toUpperCase() : null);
        } else {
          params.push(cleanOptionalValue(req.body?.[field]));
        }
      });
      if (Object.prototype.hasOwnProperty.call(req.body || {}, "details_json")) {
        updates.push("details_json = ?");
        params.push(req.body?.details_json === undefined ? null : JSON.stringify(req.body.details_json));
      }
      if (Object.prototype.hasOwnProperty.call(req.body || {}, "status")) {
        const normalized = cleanValue(req.body?.status).toUpperCase();
        if (normalized === "RESOLVED") {
          updates.push("resolved_at = COALESCE(resolved_at, NOW())");
        }
      }
      if (!updates.length) {
        return res.status(400).json({ error: "No incident fields provided for update." });
      }
      const where = institutionScope ? " AND institution_id = ?" : "";
      const whereParams = institutionScope ? [institutionScope] : [];
      await query(
        `UPDATE system_security_incidents
         SET ${updates.join(", ")}, updated_at = NOW()
         WHERE id = ?${where}`,
        [...params, incidentId, ...whereParams]
      );
      await auditLog(req.user, "UPDATE_SECURITY_INCIDENT", "system_security_incidents", incidentId, pickFields(req.body || {}, [...fields, "details_json"]));
      res.json({ message: "Security incident updated." });
    })
  );

  app.post(
    "/api/profile/change-credentials",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    asyncHandler(async (req, res) => {
      const { current_password, new_username, new_password } = req.body;
      const requesterRole = normalizeRole(req.user.role);
      const users = await query("SELECT * FROM users WHERE id = ? AND institution_id = ? LIMIT 1", [
        req.user.id,
        req.user.institution_id
      ]);
      if (!users.length) {
        return res.status(404).json({ error: "User account not found." });
      }
      const user = users[0];
      const valid = await verifyPassword(current_password || "", user.password_hash);
      if (!valid) {
        return res.status(401).json({ error: "Current password is incorrect." });
      }

      const updates = [];
      const params = [];

      if (new_username) {
        const normalizedNewUsername = normalizeUsername(new_username);
        if (![ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN].includes(requesterRole)) {
          return res.status(403).json({
            error: "Only the System Developer or HoI/Administrator can change usernames."
          });
        }
        const usernameValidationError = validateUsername(normalizedNewUsername, "new_username");
        if (usernameValidationError) {
          return res.status(400).json({ error: usernameValidationError });
        }
        const duplicates = await query(
          `SELECT id
           FROM users
           WHERE institution_id = ? AND UPPER(username) = ? AND id <> ?
           LIMIT 1`,
          [req.user.institution_id, normalizedNewUsername, user.id]
        );
        if (duplicates.length) {
          return res.status(409).json({ error: "new_username is already in use." });
        }
        updates.push("username = ?");
        params.push(normalizedNewUsername);
      }
      if (new_password) {
        const weakNewPasswordError = requireStrongPassword(new_password, "new_password");
        if (weakNewPasswordError) {
          return res.status(400).json({ error: weakNewPasswordError });
        }
        updates.push("password_hash = ?");
        params.push(await hashPassword(new_password));
        updates.push("password_last_changed_at = NOW()");
        updates.push("password_expires_at = DATE_ADD(NOW(), INTERVAL ? DAY)");
        params.push(PASSWORD_ROTATION_DAYS);
        updates.push("must_change_password = 0");
        updates.push("failed_login_attempts = 0");
        updates.push("locked_until = NULL");
        updates.push("last_failed_login_at = NULL");
      }

      if (!updates.length) {
        return res.status(400).json({ error: "No credential changes submitted." });
      }

      await query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, [...params, user.id]);
      await auditLog(req.user, "CHANGE_OWN_CREDENTIALS", "users", user.id, { new_username });
      res.json({ message: "Credentials updated successfully." });
    })
  );

  app.get("/api/profile", auth, asyncHandler(async (req, res) => {
    const rows = await query(
      `SELECT u.id, u.institution_id, u.role, u.full_name, u.username, u.email, u.phone, u.created_at,
              i.institution_name
       FROM users u
       LEFT JOIN institutions i ON i.id = u.institution_id
       WHERE u.id = ? AND u.institution_id = ?
       LIMIT 1`,
      [req.user.id, req.user.institution_id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: "Profile not found." });
    }
    const profile = rows[0];
    res.json({
      id: profile.id,
      institution_id: profile.institution_id,
      institution_name: profile.institution_name || null,
      role: profile.role,
      full_name: profile.full_name,
      username: profile.username,
      email: profile.email,
      phone: profile.phone,
      created_at: profile.created_at
    });
  }));

  app.post(
    "/api/profile/request-update-otp",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    asyncHandler(async (req, res) => {
      const requesterRole = normalizeRole(req.user.role);
      const updateType = cleanValue(req.body?.update_type || "profile_update");
      const passwordChange = updateType === "password_change" || Boolean(req.body?.password_change);
      if (
        !passwordChange &&
        [ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN].includes(requesterRole)
      ) {
        return res.json({
          message: "OTP is optional for your role for non-password changes. Proceed directly.",
          otp_required: false
        });
      }
      const requestedChannelRaw = cleanValue(req.body?.otp_channel || "email").toLowerCase();
      const requestedProfileChannel = ["both", "sms_email", "email_sms"].includes(requestedChannelRaw)
        ? "sms_email"
        : requestedChannelRaw;
      const meRows = await query(
        `SELECT id, institution_id, username, email, phone
         FROM users
         WHERE id = ? AND institution_id = ?
         LIMIT 1`,
        [req.user.id, req.user.institution_id]
      );
      if (!meRows.length) {
        return res.status(404).json({ error: "Profile user not found." });
      }
      const me = meRows[0];
      const deliveryPlan =
        buildParallelOtpDeliveries(requestedProfileChannel, {
          otp_email: me.email,
          otp_phone: me.phone,
          destination: `${me.username}@profile`
        }) ||
        buildParallelOtpDeliveries("console", {
          otp_email: me.email,
          otp_phone: me.phone,
          destination: me.username
        });
      if (!deliveryPlan?.channels?.length) {
        return res.status(400).json({
          error: "OTP could not be dispatched. Add email and mobile to your profile and configure SMTP/SMS."
        });
      }
      const identity = `profile-update:${me.username}`;
      const otpSession = await createOtpSession({
        identity,
        role: "PROFILE_UPDATE",
        institutionId: me.institution_id,
        payload: { user_id: me.id, update_type: updateType },
        destination: deliveryPlan.primaryDestination,
        channel: deliveryPlan.primaryChannel,
        deliveryPlan
      });
      await auditLog(req.user, "PROFILE_UPDATE_OTP_REQUESTED", "otp_sessions", null, {
        update_type: updateType,
        otp_channels: otpSession.sendResults || []
      });
      // rev46 (item 2): OTP code MUST NEVER reach any browser. Even SuperDev
      // must read OTPs from server logs / Security & Audit, not the response.
      res.json({
        message: "OTP dispatched. Check email or SMS.",
        otp_required: true,
        otp_channels_used: deliveryPlan.channels.map((c) => c.channel),
        otp_expires_in_minutes: Number(process.env.OTP_EXPIRY_MINUTES || 10)
      });
    })
  );

  app.post(
    "/api/profile/update",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    asyncHandler(async (req, res) => {
      const requesterRole = normalizeRole(req.user.role);
      const email = cleanOptionalValue(req.body?.email);
      const phone = cleanOptionalValue(req.body?.phone);
      const newPassword = cleanOptionalValue(req.body?.new_password);
      const otpCode = cleanOptionalValue(req.body?.otp_code);
      const phoneChanged =
        phone !== undefined &&
        phone !== null &&
        String(phone).trim() !== String(user.phone || "").trim();
      const requireOtp =
        Boolean(newPassword) || phoneChanged || ![ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN].includes(requesterRole);

      const users = await query(
        `SELECT id, institution_id, username, password_hash, email, phone
         FROM users
         WHERE id = ? AND institution_id = ?
         LIMIT 1`,
        [req.user.id, req.user.institution_id]
      );
      if (!users.length) {
        return res.status(404).json({ error: "Profile not found." });
      }
      const user = users[0];

      if (requireOtp) {
        if (!otpCode) {
          return res.status(400).json({ error: "OTP code is required for this profile update." });
        }
        const otpRows = await query(
          `SELECT id
           FROM otp_sessions
           WHERE identity_value = ?
             AND role_name = 'PROFILE_UPDATE'
             AND otp_code = ?
             AND is_used = 0
             AND expires_at > NOW()
           ORDER BY id DESC
           LIMIT 1`,
          [`profile-update:${user.username}`, otpCode]
        );
        if (!otpRows.length) {
          return res.status(401).json({ error: "Invalid or expired OTP code." });
        }
        await query("UPDATE otp_sessions SET is_used = 1 WHERE id = ?", [otpRows[0].id]);
      }

      const updates = [];
      const params = [];
      if (email !== null) {
        updates.push("email = ?");
        params.push(email);
      }
      if (phone !== null) {
        updates.push("phone = ?");
        params.push(phone);
      }
      if (newPassword) {
        const weakPasswordError = requireStrongPassword(newPassword, "new_password");
        if (weakPasswordError) {
          return res.status(400).json({ error: weakPasswordError });
        }
        updates.push("password_hash = ?");
        params.push(await hashPassword(newPassword));
        updates.push("password_last_changed_at = NOW()");
        updates.push("password_expires_at = DATE_ADD(NOW(), INTERVAL ? DAY)");
        params.push(PASSWORD_ROTATION_DAYS);
        updates.push("must_change_password = 0");
        updates.push("failed_login_attempts = 0");
        updates.push("locked_until = NULL");
        updates.push("last_failed_login_at = NULL");
      }
      if (!updates.length) {
        return res.status(400).json({ error: "No profile changes supplied." });
      }
      await query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, [...params, user.id]);
      await auditLog(req.user, "PROFILE_UPDATED", "users", user.id, {
        email_updated: email !== null,
        phone_updated: phone !== null,
        password_updated: Boolean(newPassword),
        otp_used: requireOtp
      });
      res.json({ message: "Profile updated successfully." });
    })
  );

  app.post(
    "/api/management/teacher-resources/auto-generate",
    auth,
    enforceModuleAccess(MODULE_KEYS.MANAGEMENT_TEACHER_RESOURCES),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const { teacher_profile_id, resource_type, grade, term, strand, sub_strand } = req.body;
      const generated = [
        `Auto-generated ${resource_type} for ${grade} (${term})`,
        `Curriculum focus: Strand ${strand}, Sub-strand ${sub_strand}`,
        "Objectives: Define competency goals, learner engagement and assessment method.",
        "Learning materials: CBC approved text, learner workbook and rubric.",
        "Evaluation: Continuous assessment aligned to CBC standards."
      ].join("\n");

      const result = await query(
        `INSERT INTO teacher_resources
         (institution_id, teacher_profile_id, resource_type, title, description, grade, term, strand, sub_strand, auto_generated, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          req.user.institution_id,
          teacher_profile_id || null,
          resource_type || "Lesson Plan",
          `${resource_type || "Lesson Plan"} - ${grade || "General"}`,
          generated,
          grade || null,
          term || null,
          strand || null,
          sub_strand || null,
          req.user.id
        ]
      );
      await auditLog(req.user, "AUTO_GENERATE_TEACHER_RESOURCE", "teacher_resources", result.insertId);
      res.status(201).json({ id: result.insertId, generatedDocument: generated });
    })
  );

  app.get(
    "/api/parent/results",
    auth,
    enforceModuleAccess(MODULE_KEYS.PARENT_RESULTS),
    enforceRole([ROLES.PARENT]),
    asyncHandler(async (req, res) => {
      const rows = await query(
        `SELECT *
         FROM academic_marks
         WHERE institution_id = ? AND learner_id = ?
         ORDER BY year DESC, term DESC`,
        [req.user.institution_id, req.user.learner_id]
      );
      res.json(rows);
    })
  );

  app.get(
    "/api/parent/results/export/pdf",
    auth,
    enforceModuleAccess(MODULE_KEYS.PARENT_RESULTS),
    enforceRole([ROLES.PARENT, ROLES.BOM]),
    asyncHandler(async (req, res) => {
      let rows = [];
      if (req.user.role === ROLES.PARENT) {
        rows = await query(
          `SELECT learner_name, subject, marks, percentage, cbc_grade_band, term, year
           FROM academic_marks
           WHERE institution_id = ? AND learner_id = ?
           ORDER BY year DESC, term DESC`,
          [req.user.institution_id, req.user.learner_id]
        );
      } else {
        rows = await query(
          `SELECT learner_name, subject, marks, percentage, cbc_grade_band, term, year
           FROM academic_marks
           WHERE institution_id = ?
           ORDER BY year DESC, term DESC
           LIMIT 1000`,
          [req.user.institution_id]
        );
      }
      sendSimplePdf(
        res,
        "learner-results",
        rows.map(
          (row) =>
            `${row.learner_name} | ${row.subject} | ${row.marks} | ${row.cbc_grade_band} | ${row.term} ${row.year}`
        )
      );
    })
  );

  app.get(
    "/api/communication/chat-placeholder",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.PARENT, ROLES.TEACHER, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      res.json({
        message:
          "Parent/Teacher chat endpoint placeholder is enabled. Plug a websocket service for live chat."
      });
    })
  );

  app.post(
    "/api/communication/messages/recipient-preview",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const recipientRole = cleanValue(req.body?.recipient_role);
      if (!recipientRole) {
        return res.status(400).json({ error: "recipient_role is required." });
      }
      const contacts = await resolveCommunicationRecipients({
        institutionId: req.user.institution_id,
        recipientRole,
        recipientContact: ""
      });
      res.json({
        recipient_role: recipientRole,
        total_contacts: contacts.length,
        first_contact: contacts[0] || null,
        contacts: contacts.slice(0, 20)
      });
    })
  );

  app.get(
    "/api/communication/messages/recipient-preview",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const recipientRole = cleanValue(req.query?.recipient_role);
      if (!recipientRole) {
        return res.status(400).json({ error: "recipient_role is required." });
      }
      const contacts = await resolveCommunicationRecipients({
        institutionId: req.user.institution_id,
        recipientRole,
        recipientContact: ""
      });
      res.json({
        recipient_role: recipientRole,
        total_contacts: contacts.length,
        first_contact: contacts[0] || null,
        contacts: contacts.slice(0, 20)
      });
    })
  );

  app.post(
    "/api/communication/messages/dispatch",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const { message_type, recipient_role, recipient_contact, message_body } = req.body;
      const results = await dispatchCommunicationMessage({
        institutionId: req.user.institution_id,
        messageType: message_type,
        recipientRole: recipient_role,
        recipientContact: recipient_contact,
        messageBody: message_body,
        createdByUserId: req.user.id
      });
      await auditLog(req.user, "DISPATCH_COMMUNICATION_MESSAGE", "communication_messages", null, {
        message_type,
        recipient_role,
        recipient_contact,
        total_recipients: results.length
      });
      res.status(201).json({
        message: "Communication dispatch completed.",
        total_recipients: results.length,
        success_count: results.filter((item) => item.status === "Sent").length,
        failed_count: results.filter((item) => item.status === "Failed").length,
        results
      });
    })
  );

  app.post(
    "/api/communication/messages/bulk-dispatch",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const { items = [] } = req.body;
      if (!Array.isArray(items) || !items.length) {
        return res.status(400).json({ error: "items array is required." });
      }
      const aggregate = [];
      for (const item of items) {
        // eslint-disable-next-line no-await-in-loop
        const rows = await dispatchCommunicationMessage({
          institutionId: req.user.institution_id,
          messageType: item.message_type,
          recipientRole: item.recipient_role,
          recipientContact: item.recipient_contact,
          messageBody: item.message_body,
          createdByUserId: req.user.id
        });
        aggregate.push(...rows);
      }
      await auditLog(req.user, "BULK_DISPATCH_COMMUNICATION_MESSAGE", "communication_messages", null, {
        total_items: items.length,
        total_recipients: aggregate.length
      });
      res.status(201).json({
        message: "Bulk communication dispatch completed.",
        total_items: items.length,
        total_recipients: aggregate.length,
        success_count: aggregate.filter((item) => item.status === "Sent").length,
        failed_count: aggregate.filter((item) => item.status === "Failed").length
      });
    })
  );

  app.post(
    "/api/communication/messages/:id(\\d+)/dispatch",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const result = await dispatchQueuedMessageRecord({
        institutionId: req.user.institution_id,
        recordId: Number(req.params.id),
        actorUserId: req.user.id
      });
      await auditLog(req.user, "DISPATCH_COMMUNICATION_MESSAGE_RECORD", "communication_messages", req.params.id, {
        status: result.status,
        recipient_contact: result.recipient_contact,
        error: result.error || null
      });
      res.json({
        message: result.status === "Sent" ? "Message dispatched successfully." : "Message dispatch failed.",
        result
      });
    })
  );

  app.post(
    "/api/communication/messages/dispatch-queued",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const requestedLimit = Number(req.body?.limit || 50);
      const limit = Math.min(Math.max(Number.isFinite(requestedLimit) ? requestedLimit : 50, 1), 500);
      const queuedRows = await query(
        `SELECT id, message_type, recipient_contact, message_body
         FROM communication_messages
         WHERE institution_id = ? AND status = 'Queued'
         ORDER BY id ASC
         LIMIT ${limit}`,
        [req.user.institution_id]
      );
      const results = [];
      for (const row of queuedRows) {
        // eslint-disable-next-line no-await-in-loop
        results.push(await dispatchStoredCommunicationRow(row));
      }
      const dispatched = results.filter((item) => item.status === "Sent").length;
      const failed = results.filter((item) => item.status === "Failed").length;
      await auditLog(req.user, "DISPATCH_QUEUED_COMMUNICATION_MESSAGES", "communication_messages", null, {
        processed: results.length,
        dispatched,
        failed
      });
      res.json({
        message: "Queued communication dispatch completed.",
        processed: results.length,
        dispatched,
        failed,
        results
      });
    })
  );

  app.get(
    "/api/communication/messages/delivery-summary",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const rows = await query(
        `SELECT message_type, status, COUNT(*) total
         FROM communication_messages
         WHERE institution_id = ?
         GROUP BY message_type, status
         ORDER BY message_type, status`,
        [req.user.institution_id]
      );
      const recentFailed = await query(
        `SELECT id, message_type, recipient_role, recipient_contact, message_body, status, created_at
         FROM communication_messages
         WHERE institution_id = ? AND status = 'Failed'
         ORDER BY id DESC
         LIMIT 20`,
        [req.user.institution_id]
      );
      const queuedRows = await query(
        `SELECT id, message_type, recipient_role, recipient_contact, created_at
         FROM communication_messages
         WHERE institution_id = ? AND status = 'Queued'
         ORDER BY id ASC
         LIMIT 50`,
        [req.user.institution_id]
      );
      res.json({ summary: rows, recent_failed: recentFailed, queued: queuedRows });
    })
  );

  app.post(
    "/api/communication/chat/rooms",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.PARENT, ROLES.TEACHER, ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const roomKey = cleanValue(req.body?.room_key);
      const participantRoles = Array.isArray(req.body?.participant_roles) ? req.body.participant_roles : [];
      const roomData = await ensureChatRoom({
        institutionId: req.user.institution_id,
        roomKey,
        participantRoles,
        createdByUserId: req.user.id
      });
      await auditLog(req.user, "CHAT_ROOM_UPSERT", "communication_chat_rooms", roomData.room?.id || null, {
        room_key: roomKey,
        participant_roles: participantRoles
      });
      res.status(201).json({ message: "Chat room is ready.", room: roomData.room });
    })
  );

  app.get(
    "/api/communication/chat/rooms",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.PARENT, ROLES.TEACHER, ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const rooms = await query(
        `SELECT r.id, r.room_key, r.participant_roles_json, r.is_active, r.created_at, r.updated_at,
                COALESCE(msg.messages_count, 0) messages_count,
                msg.last_message_at,
                msg.preview_message
         FROM communication_chat_rooms r
         LEFT JOIN (
           SELECT institution_id,
                  thread_key,
                  COUNT(*) messages_count,
                  MAX(created_at) last_message_at,
                  SUBSTRING_INDEX(GROUP_CONCAT(message_body ORDER BY id DESC SEPARATOR '||'), '||', 1) preview_message
           FROM communication_chat_messages
           WHERE institution_id = ?
           GROUP BY institution_id, thread_key
         ) msg ON msg.institution_id = r.institution_id AND msg.thread_key = r.room_key
         WHERE r.institution_id = ? AND r.is_active = 1
         ORDER BY COALESCE(msg.last_message_at, r.updated_at) DESC
         LIMIT 200`,
        [req.user.institution_id, req.user.institution_id]
      );
      res.json({
        rooms: rooms.map((room) => {
          const participantRoles = parseStoredJson(room.participant_roles_json) || [];
          return {
            ...room,
            participant_roles: participantRoles,
            participants_count: participantRoles.length
          };
        })
      });
    })
  );

  app.post(
    "/api/communication/chat/rooms/:roomKey/messages",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.PARENT, ROLES.TEACHER, ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const roomKey = cleanValue(decodeURIComponent(req.params.roomKey || ""));
      const messageBody = cleanValue(req.body?.message_body);
      if (!roomKey) {
        return res.status(400).json({ error: "roomKey is required." });
      }
      if (!messageBody) {
        return res.status(400).json({ error: "message_body is required." });
      }
      await ensureChatRoom({
        institutionId: req.user.institution_id,
        roomKey,
        participantRoles: req.body?.participant_roles || [],
        createdByUserId: req.user.id
      });
      const senderName = cleanValue(req.user.full_name) || cleanValue(req.user.username) || "Unknown Sender";
      const insert = await query(
        `INSERT INTO communication_chat_messages
          (institution_id, thread_key, sender_user_id, sender_role, sender_name, audience_role, message_body)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.institution_id,
          roomKey,
          String(req.user.id),
          normalizeRole(req.user.role),
          senderName,
          normalizeRole(req.body?.audience_role) || null,
          messageBody
        ]
      );
      await auditLog(req.user, "CHAT_MESSAGE_SEND", "communication_chat_messages", insert.insertId, {
        thread_key: roomKey
      });
      res.status(201).json({ id: insert.insertId, message: "Chat message sent.", room_key: roomKey });
    })
  );

  app.get(
    "/api/communication/chat/rooms/:roomKey/messages",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.PARENT, ROLES.TEACHER, ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const roomKey = cleanValue(decodeURIComponent(req.params.roomKey || ""));
      const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
      if (!roomKey) {
        return res.status(400).json({ error: "roomKey is required." });
      }
      const rows = await query(
        `SELECT id, thread_key, sender_user_id, sender_role, sender_name, audience_role, message_body, is_read, created_at
         FROM communication_chat_messages
         WHERE institution_id = ? AND thread_key = ?
         ORDER BY id DESC
         LIMIT ${limit}`,
        [req.user.institution_id, roomKey]
      );
      res.json({ room_key: roomKey, messages: rows.reverse() });
    })
  );

  app.post(
    "/api/communication/chat/messages",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.PARENT, ROLES.TEACHER, ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const { conversation_key, recipient_role, message_body } = req.body;
      const threadKey =
        cleanValue(conversation_key) || `${req.user.institution_id}:${normalizeRole(req.user.role)}:${cleanValue(recipient_role)}`;
      if (!cleanValue(message_body)) {
        return res.status(400).json({ error: "message_body is required." });
      }
      await ensureChatRoom({
        institutionId: req.user.institution_id,
        roomKey: threadKey,
        participantRoles: [req.user.role, recipient_role].filter(Boolean),
        createdByUserId: req.user.id
      });
      const senderName = cleanValue(req.user.full_name) || cleanValue(req.user.username) || "Unknown Sender";
      const insert = await query(
        `INSERT INTO communication_chat_messages
          (institution_id, thread_key, sender_user_id, sender_role, sender_name, audience_role, message_body)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.institution_id,
          threadKey,
          String(req.user.id),
          normalizeRole(req.user.role),
          senderName,
          normalizeRole(recipient_role) || null,
          cleanValue(message_body)
        ]
      );
      await auditLog(req.user, "CHAT_MESSAGE_SEND", "communication_chat_messages", insert.insertId, {
        thread_key: threadKey
      });
      res.status(201).json({ id: insert.insertId, message: "Chat message sent.", conversation_key: threadKey });
    })
  );

  app.get(
    "/api/communication/chat/messages",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.PARENT, ROLES.TEACHER, ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const conversationKey = cleanValue(req.query.conversation_key);
      const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
      if (!conversationKey) {
        return res.status(400).json({ error: "conversation_key query parameter is required." });
      }
      const rows = await query(
        `SELECT id, thread_key AS conversation_key, sender_user_id, sender_role, sender_name, audience_role AS recipient_role, message_body, created_at
         FROM communication_chat_messages
         WHERE institution_id = ? AND thread_key = ?
         ORDER BY id DESC
         LIMIT ${limit}`,
        [req.user.institution_id, conversationKey]
      );
      res.json(rows.reverse());
    })
  );

  app.get(
    "/api/communication/chat/conversations",
    auth,
    enforceModuleAccess(MODULE_KEYS.COMMUNICATION_MESSAGES),
    enforceRole([ROLES.PARENT, ROLES.TEACHER, ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN]),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const rows = await query(
        `SELECT thread_key AS conversation_key, MAX(created_at) last_message_at, COUNT(*) total_messages
         FROM communication_chat_messages
         WHERE institution_id = ?
         GROUP BY thread_key
         ORDER BY last_message_at DESC
         LIMIT 200`,
        [req.user.institution_id]
      );
      res.json(rows);
    })
  );

  app.get("/", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "index.html"));
  });

  app.get("/privacy", (_, res) => {
    res.redirect(302, "/privacy.html");
  });
  app.get("/privacy-policy", (_, res) => {
    res.redirect(302, "/privacy.html");
  });

  app.get("/terms", (_, res) => {
    res.redirect(302, "/terms.html");
  });
  app.get("/terms-of-service", (_, res) => {
    res.redirect(302, "/terms.html");
  });

  app.get("/about", (_, res) => {
    res.redirect(302, "/about.html");
  });
  app.get("/about.html", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "about.html"));
  });

  app.get("/contact", (_, res) => {
    res.redirect(302, "/contact.html");
  });
  app.get("/contact.html", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "contact.html"));
  });

  app.get("/accessibility", (_, res) => {
    res.redirect(302, "/accessibility.html");
  });
  app.get("/accessibility.html", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "accessibility.html"));
  });

  app.get("/status", (_, res) => {
    res.redirect(302, "/status.html");
  });
  app.get("/status.html", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "status.html"));
  });

  app.get("/cookies", (_, res) => {
    res.redirect(302, "/cookies.html");
  });
  app.get("/cookie-notice", (_, res) => {
    res.redirect(302, "/cookies.html");
  });
  app.get("/cookies.html", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "cookies.html"));
  });

  app.get("/security", (_, res) => {
    res.redirect(302, "/security.html");
  });
  app.get("/security.html", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "security.html"));
  });

  app.get("/support-compliance", (_, res) => {
    res.redirect(302, "/support-compliance.html");
  });

  app.get("/support-compliance.html", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "support-compliance.html"));
  });

  app.get("/compliance", (_, res) => {
    res.redirect(302, "/compliance.html");
  });
  app.get("/compliance.html", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "compliance.html"));
  });

  app.get("/support", (_, res) => {
    res.redirect(302, "/support.html");
  });
  app.get("/support.html", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "support.html"));
  });
  app.get("/privacy.html", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "privacy.html"));
  });
  app.get("/terms.html", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "terms.html"));
  });
  app.get("/opensearch.xml", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "opensearch.xml"));
  });
  app.get("/llms.txt", (_, res) => {
    res.sendFile(path.join(process.cwd(), "public", "llms.txt"));
  });

  // === rev47 (item 18): Social Studies map engine ===
  const SOCIAL_STUDIES_MAP_FEATURE_TYPES = [
    "RIVER", "ROAD", "FOREST", "MOUNTAIN", "RAILWAY", "SETTLEMENT", "LAKE",
    "ECONOMIC_ACTIVITY", "VEGETATION", "DRAINAGE", "CLIMATE", "TRANSPORT", "PHYSICAL_FEATURE"
  ];

  app.get(
    "/api/social-studies/maps",
    auth,
    asyncHandler(async (req, res) => {
      const role = normalizeRole(req.user.role);
      const institutionId = Number(req.user.institution_id);
      const isDev = role === ROLES.SUPER_SYSTEM_DEVELOPER || role === ROLES.SYSTEM_DEVELOPER;
      const rows = await query(
        `SELECT id, institution_id, title, scope, level, geometry_url, features_json, notes, is_active, created_at
         FROM social_studies_map_templates
         WHERE is_active = 1
           AND (scope = 'GLOBAL' OR institution_id = ? ${isDev ? "OR ?" : ""})
         ORDER BY scope DESC, title ASC`,
        isDev ? [institutionId, 1] : [institutionId]
      );
      res.json({
        feature_types: SOCIAL_STUDIES_MAP_FEATURE_TYPES,
        maps: rows.map((row) => ({
          ...row,
          features_json: row.features_json ? safeParseJson(row.features_json) : null
        }))
      });
    })
  );

  app.post(
    "/api/social-studies/maps",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const b = req.body || {};
      const title = cleanValue(b.title || "");
      if (!title) return res.status(400).json({ error: "title is required." });
      const role = normalizeRole(req.user.role);
      const isDev = role === ROLES.SUPER_SYSTEM_DEVELOPER || role === ROLES.SYSTEM_DEVELOPER;
      const { rejectGlobalScopeBody } = require("../../utils/globalTemplateGuard");
      if (rejectGlobalScopeBody(req, res)) return;
      const scope = isDev && cleanValue(b.scope || "").toUpperCase() === "GLOBAL" ? "GLOBAL" : "INSTITUTION";
      const features = Array.isArray(b.features) ? b.features.slice(0, 200) : [];
      const result = await query(
        `INSERT INTO social_studies_map_templates
          (institution_id, title, scope, level, geometry_url, features_json, notes, uploaded_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          scope === "GLOBAL" ? null : Number(req.user.institution_id),
          title,
          scope,
          cleanValue(b.level || "") || null,
          cleanValue(b.geometry_url || "") || null,
          JSON.stringify(features),
          cleanValue(b.notes || "") || null,
          req.user.id
        ]
      );
      await auditLog(req.user, "MAP_TEMPLATE_CREATE", "social_studies_map_templates", result.insertId, { title, scope });
      res.status(201).json({ id: result.insertId, message: "Map template saved." });
    })
  );

  app.post(
    "/api/social-studies/maps/:id/generate-questions",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      if (!id) return res.status(400).json({ error: "Map id required." });
      const rows = await query(
        `SELECT institution_id, title, features_json FROM social_studies_map_templates WHERE id = ? LIMIT 1`,
        [id]
      );
      if (!rows.length) return res.status(404).json({ error: "Map not found." });
      const map = rows[0];
      const features = safeParseJson(map.features_json) || [];
      const TOPIC_TEMPLATES = {
        RIVER: ["State two economic activities along {label}.", "Explain how {label} influences settlement patterns.", "Describe the source and mouth of {label}."],
        ROAD: ["Describe the importance of {label} to trade.", "Mention two factors that influence the alignment of {label}."],
        FOREST: ["Give two reasons for the presence of {label}.", "State two products obtained from {label}."],
        MOUNTAIN: ["Explain how {label} affects climate of the surrounding region.", "Describe the formation of {label}."],
        RAILWAY: ["State two settlements served by {label}.", "Explain the economic importance of {label}."],
        SETTLEMENT: ["Give two reasons for the growth of {label}.", "State two challenges facing {label}."],
        LAKE: ["Describe the drainage of {label}.", "Mention two economic activities carried out at {label}."]
      };
      const generated = [];
      for (const feature of features) {
        const type = String(feature?.type || "").toUpperCase();
        const label = cleanValue(feature?.label || feature?.name || "the feature");
        const templates = TOPIC_TEMPLATES[type] || ["Describe {label} and its significance."];
        for (const t of templates) {
          generated.push({
            topic: type || "PHYSICAL_FEATURE",
            question_text: t.replace("{label}", label),
            marks: 2,
            difficulty: "MEDIUM",
            source: "TEMPLATE"
          });
        }
      }
      for (const q of generated.slice(0, 80)) {
        // eslint-disable-next-line no-await-in-loop
        await query(
          `INSERT INTO social_studies_map_questions
            (map_template_id, institution_id, topic, question_text, marks, difficulty, source, approved)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
          [id, map.institution_id, q.topic, q.question_text, q.marks, q.difficulty, q.source]
        );
      }
      await auditLog(req.user, "MAP_QUESTIONS_GENERATED", "social_studies_map_questions", id, { count: generated.length });
      res.json({ generated: generated.length, requires_approval: true });
    })
  );

  app.get(
    "/api/social-studies/map-questions",
    auth,
    asyncHandler(async (req, res) => {
      const role = normalizeRole(req.user.role);
      const institutionId = Number(req.user.institution_id);
      const isDev = role === ROLES.SUPER_SYSTEM_DEVELOPER || role === ROLES.SYSTEM_DEVELOPER;
      const where = isDev ? "1 = 1" : "(institution_id = ? OR institution_id IS NULL)";
      const params = isDev ? [] : [institutionId];
      const rows = await query(
        `SELECT id, map_template_id, institution_id, topic, question_text, marks, difficulty, source, approved, created_at
         FROM social_studies_map_questions
         WHERE ${where}
         ORDER BY id DESC
         LIMIT 500`,
        params
      );
      res.json({ rows });
    })
  );

  app.post(
    "/api/social-studies/map-questions/:id/approve",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      if (!id) return res.status(400).json({ error: "Question id required." });
      await query(`UPDATE social_studies_map_questions SET approved = 1 WHERE id = ?`, [id]);
      res.json({ message: "Question approved." });
    })
  );
}

module.exports = { registerMiscLegacyRoutes };
