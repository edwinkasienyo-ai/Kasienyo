"use strict";

const {
  MODULE_KEYS,
  OTP_RESEND_COOLDOWN_SECONDS,
  PASSWORD_ROTATION_DAYS,
  PERMISSIONS,
  ROLES,
  ROLE_PERMISSIONS,
  accountMutationCooldown,
  accountMutationRateLimit,
  archiveRecycleBinItem,
  assertInstitutionAgreementAccess,
  assertInstitutionScopeAccess,
  asyncHandler,
  auditLog,
  auth,
  buildAgreementLines,
  buildInstitutionLetterheadBootstrap,
  buildInstitutionRegisteredNotice,
  buildInstitutionScopedPortalMeta,
  buildRecycleContextFromRequest,
  canManageAcrossInstitutions,
  canRegisterInstitution,
  canRegisterInstitutionUsers,
  canRegisterPrivilegedUsers,
  checkOtpRequestCooldown,
  cleanOptionalValue,
  cleanValue,
  dispatchCredentialNotice,
  dispatchImisWelcomeNotice,
  enforceModuleAccess,
  enforcePermission,
  enforcePublicSecurity,
  enforceRole,
  evaluatePasswordRotation,
  generateStrongPassword,
  getAssignableRolesForActor,
  getClientPolicySnapshot,
  getExistingColumns,
  getPostalDetails,
  hasAllowedPhonePrefix,
  hasInstitutionScopeAccess,
  hasModuleAccess,
  hashPassword,
  isAnySystemDeveloperRole,
  isInstitutionLeadershipRole,
  isTeachingStaffRole,
  issueToken,
  listInstitutionApprovedModuleKeys,
  loadInstitutionAgreementContext,
  loadInstitutionScopeOptions,
  newUserMustChangePassword,
  nextInstitutionCode,
  normalizePhoneInput,
  normalizeRole,
  parseTruthy,
  publicWriteRateLimit,
  query,
  requireStrongPassword,
  resolveActorInstitutionId,
  resolveCounty,
  resolveInstitutionCategory,
  sendSimplePdf,
  toPortal,
  upload,
  userHasActiveEntryAuth,
  validateUsername,
  normalizeUsername
} = require("../shared");

function registerInstitutionLegacyRoutes(app) {

  app.post("/api/public/register-institution", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    return res.status(403).json({
      error:
        "Public institution registration is disabled. Log in and use Register (Institution/User) inside the system."
    });
  }));

  app.post("/api/public/register-user", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    return res.status(403).json({
      error:
        "Public user registration is disabled. Log in and use Register (Institution/User) inside the system."
    });
  }));

  app.get("/api/public/institutions", asyncHandler(async (_, res) => {
    return res.status(403).json({
      error:
        "Public institution registry access is disabled. Log in and use Institutions & Users Registry inside the system."
    });
  }));

  app.get("/api/public/institutions/:id/agreement.pdf", asyncHandler(async (_, res) => {
    return res.status(403).json({
      error: "Agreement documents require authentication. Sign in and use the registration center or institution tools."
    });
  }));

  app.post("/api/public/institutions/:id/agreement/send", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (_, res) => {
    return res.status(403).json({
      error: "Sending agreements requires authentication. Sign in and use the registration center."
    });
  }));

  const HOI_UNBLOCK_ROLES = [ROLES.HEAD_OF_INSTITUTION, ROLES.DEPUTY_HEAD_OF_INSTITUTION, ROLES.ADMIN];

  async function findHoiUnblockAccount(institutionCode, email, phone) {
    const code = cleanValue(institutionCode);
    const emailValue = cleanOptionalValue(email);
    const phoneValue = cleanOptionalValue(phone);
    if (!code) {
      return { error: "institution_code is required.", status: 400 };
    }
    if (!emailValue && !phoneValue) {
      return { error: "Registered email or phone is required.", status: 400 };
    }
    const rolePlaceholders = HOI_UNBLOCK_ROLES.map(() => "?").join(", ");
    const params = [code, ...HOI_UNBLOCK_ROLES];
    let contactClause = "";
    if (emailValue && phoneValue) {
      contactClause = " AND u.email = ? AND u.phone = ?";
      params.push(emailValue, phoneValue);
    } else if (emailValue) {
      contactClause = " AND u.email = ?";
      params.push(emailValue);
    } else {
      contactClause = " AND u.phone = ?";
      params.push(phoneValue);
    }
    const rows = await query(
      `SELECT u.id, u.username, u.email, u.phone, u.role, u.institution_id, u.locked_until
       FROM users u
       INNER JOIN institutions i ON i.id = u.institution_id
       WHERE i.institution_code = ?
         AND u.role IN (${rolePlaceholders})
         AND u.is_active = 1
         ${contactClause}
       ORDER BY u.id DESC
       LIMIT 1`,
      params
    );
    if (!rows.length) {
      return { error: "No Principal/HOI account matched the supplied details.", status: 404 };
    }
    const account = rows[0];
    if (emailValue && cleanValue(account.email) !== cleanValue(emailValue)) {
      return { error: "Email does not match our records.", status: 401 };
    }
    if (phoneValue && cleanValue(account.phone) !== cleanValue(phoneValue)) {
      return { error: "Phone does not match our records.", status: 401 };
    }
    return { account };
  }

  app.post("/api/public/hoi-unblock/send-otp", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    const institution_code = cleanOptionalValue(req.body?.institution_code);
    const email = cleanOptionalValue(req.body?.email);
    const phone = cleanOptionalValue(req.body?.phone);
    const lookup = await findHoiUnblockAccount(institution_code, email, phone);
    if (lookup.error) {
      return res.status(lookup.status || 400).json({ error: lookup.error });
    }
    const account = lookup.account;
    const identity = `hoiunblock:${account.username.toLowerCase()}`;
    const otpCooldown = checkOtpRequestCooldown(identity);
    if (!otpCooldown.allowed) {
      return res.status(429).json({
        error: "OTP already requested recently. Please wait before requesting another code.",
        otp_resend_available_after_seconds: otpCooldown.remainingSeconds
      });
    }
    const emailDest = cleanValue(account.email);
    const phoneDest = cleanValue(account.phone);
    const deliveryPlan =
      buildParallelOtpDeliveries("sms_email", {
        otp_email: emailDest,
        otp_phone: phoneDest,
        identity,
        destination: emailDest || phoneDest
      }) ||
      buildParallelOtpDeliveries(emailDest ? "email" : "sms", {
        otp_email: emailDest,
        otp_phone: phoneDest,
        identity,
        destination: emailDest || phoneDest
      });
    if (!deliveryPlan) {
      return res.status(400).json({ error: "No OTP delivery channel is available for this account." });
    }
    const otpSession = await createOtpSession({
      identity,
      role: "PUBLIC_HOI_UNBLOCK",
      institutionId: account.institution_id,
      payload: {
        username: account.username,
        institution_id: account.institution_id,
        recovery_type: "HOI_UNBLOCK",
        email: emailDest || null,
        phone: phoneDest || null
      },
      destination: deliveryPlan.primaryDestination,
      channel: deliveryPlan.primaryChannel,
      deliveryPlan
    });
    await auditLog(
      { institution_id: account.institution_id || null, id: account.id || null, role: "PUBLIC" },
      "PUBLIC_HOI_UNBLOCK_OTP_REQUESTED",
      "otp_sessions",
      null,
      { username: account.username, otp_expires_at: otpSession.expiresAt }
    );
    return res.json({
      message: "OTP sent to the registered Principal/HOI contact.",
      otp_channel_used: deliveryPlan.primaryChannel,
      otp_delivery_log: otpSession.sendResults || [],
      otp_resend_available_after_seconds: OTP_RESEND_COOLDOWN_SECONDS
    });
  }));

  app.post("/api/public/hoi-unblock", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    const institution_code = cleanOptionalValue(req.body?.institution_code);
    const email = cleanOptionalValue(req.body?.email);
    const phone = cleanOptionalValue(req.body?.phone);
    const otp = cleanOptionalValue(req.body?.otp);
    const newPassword = cleanOptionalValue(req.body?.new_password);
    const confirmPassword = cleanOptionalValue(req.body?.confirm_password);
    if (!otp) {
      return res.status(400).json({ error: "OTP code is required." });
    }
    if (!newPassword || !confirmPassword) {
      return res.status(400).json({ error: "New password and confirm password are required." });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: "New password and confirm password must match." });
    }
    const weakNewPasswordError = requireStrongPassword(newPassword, "new_password");
    if (weakNewPasswordError) {
      return res.status(400).json({ error: weakNewPasswordError });
    }
    const lookup = await findHoiUnblockAccount(institution_code, email, phone);
    if (lookup.error) {
      return res.status(lookup.status || 400).json({ error: lookup.error });
    }
    const account = lookup.account;
    const sessions = await query(
      `SELECT * FROM otp_sessions
       WHERE identity_value = ?
         AND role_name = 'PUBLIC_HOI_UNBLOCK'
         AND otp_code = ?
         AND is_used = 0
         AND expires_at > NOW()
       ORDER BY id DESC
       LIMIT 1`,
      [`hoiunblock:${account.username.toLowerCase()}`, otp]
    );
    if (!sessions.length) {
      return res.status(401).json({ error: "Invalid or expired OTP." });
    }
    await query("UPDATE otp_sessions SET is_used = 1 WHERE id = ?", [sessions[0].id]);
    const passwordHash = await hashPassword(newPassword);
    await query(
      `UPDATE users
       SET password_hash = ?,
           password_last_changed_at = NOW(),
           password_expires_at = DATE_ADD(NOW(), INTERVAL ? DAY),
           must_change_password = 0,
           failed_login_attempts = 0,
           locked_until = NULL,
           last_failed_login_at = NULL
       WHERE id = ? AND institution_id = ?`,
      [passwordHash, PASSWORD_ROTATION_DAYS, account.id, account.institution_id]
    );
    const credentialDispatch = await dispatchCredentialNotice({
      email: account.email,
      phone: account.phone,
      subject: "IMIS Principal/HOI Account Unblocked",
      message: [
        "Your Principal/HOI IMIS account has been unblocked.",
        `Username: ${account.username}`,
        "You can now sign in with your new password."
      ].join("\n")
    });
    await auditLog(
      { institution_id: account.institution_id || null, id: account.id || null, role: "PUBLIC" },
      "PUBLIC_HOI_UNBLOCK",
      "users",
      account.id,
      { username: account.username, credential_dispatch: credentialDispatch }
    );
    return res.json({
      message: "Principal/HOI account unblocked successfully. You can now log in.",
      credential_dispatch: credentialDispatch
    });
  }));

  app.post("/api/public/institutions/register", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    return res.status(403).json({
      error:
        "Public institution registration is disabled. Log in and use Register (Institution/User) inside the system."
    });
  }));

  app.post("/api/public/users/register", publicWriteRateLimit, enforcePublicSecurity, asyncHandler(async (req, res) => {
    return res.status(403).json({
      error:
        "Public user registration is disabled. Log in and use Register (Institution/User) inside the system."
    });
  }));

  app.get("/api/portal/current", auth, asyncHandler(async (req, res) => {
    const candidateModules = Object.values(MODULE_KEYS);
    const allowedModules = [];
    for (const moduleKey of candidateModules) {
      // Apply per-user overrides on top of deny-by-default role setup.
      // eslint-disable-next-line no-await-in-loop
      if (await hasModuleAccess(req.user, moduleKey)) {
        allowedModules.push(moduleKey);
      }
    }
    if (
      isTeachingStaffRole(req.user.role)
      && req.user.institution_id
      && !isInstitutionLeadershipRole(req.user.role)
    ) {
      const hasEntryAuth = await userHasActiveEntryAuth(req.user.id, req.user.institution_id);
      if (hasEntryAuth) {
        [MODULE_KEYS.ACADEMIC_EXAMS, MODULE_KEYS.ACADEMIC_MARKS].forEach((key) => {
          if (!allowedModules.includes(key)) allowedModules.push(key);
        });
      }
    }
    const passwordPolicy = evaluatePasswordRotation(req.user);
    const institution_scope_options = await loadInstitutionScopeOptions(req.user);
    const institutionMeta = await buildInstitutionScopedPortalMeta(req.user.institution_id);
    const letterheadMeta = req.user.institution_id
      ? await buildInstitutionLetterheadBootstrap(req.user.institution_id)
      : {};
    const institutionAllowedModules = isInstitutionLeadershipRole(req.user.role) && req.user.institution_id
      ? [...await listInstitutionApprovedModuleKeys(req.user.institution_id)]
      : [];
    let institutionName = "";
    let institutionCode = "";
    if (req.user.institution_id) {
      const instRows = await query(
        `SELECT institution_name, institution_code FROM institutions WHERE id = ? LIMIT 1`,
        [req.user.institution_id]
      );
      if (instRows.length) {
        institutionName = cleanValue(instRows[0].institution_name);
        institutionCode = cleanValue(instRows[0].institution_code);
      }
    }
    res.json({
      role: req.user.role,
      username: cleanValue(req.user.username || ""),
      portal: toPortal(req.user.role),
      portal_type: req.user.portal_type || (req.user.is_super_system_developer ? "enterprise" : "institution"),
      is_institution_portal: Boolean(req.user.is_institution_portal),
      is_super_system_developer: Boolean(req.user.is_super_system_developer),
      is_primary_super_system_developer: Boolean(req.user.is_primary_super_system_developer),
      institution_id: req.user.institution_id,
      institution_name: institutionName,
      institution_code: institutionCode,
      assigned_grade: cleanOptionalValue(req.user.assigned_grade) || null,
      assigned_stream: cleanOptionalValue(req.user.assigned_stream) || null,
      institution_module_policy: getClientPolicySnapshot(),
      institution_allowed_modules: institutionAllowedModules,
      permissions: ROLE_PERMISSIONS[req.user.role] || [],
      allowed_modules: allowedModules,
      assignable_roles: getAssignableRolesForActor(req.user),
      can_register_institution: canRegisterInstitution(req.user),
      can_register_users: canRegisterInstitutionUsers(req.user),
      can_register_privileged_users: canRegisterPrivilegedUsers(req.user),
      must_change_password: Boolean(req.user.must_change_password),
      password_last_changed_at: req.user.password_last_changed_at || null,
      password_expires_at: req.user.password_expires_at || null,
      password_days_remaining: passwordPolicy.remainingDays,
      institution_scope_options,
      ...institutionMeta,
      ...letterheadMeta
    });
  }));

  app.post(
    "/api/portal/switch-institution",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.MOD, ROLES.TSC]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.body?.institution_id || 0);
      if (!institutionId) {
        return res.status(400).json({ error: "institution_id is required." });
      }
      const allowed = await hasInstitutionScopeAccess(req.user, institutionId);
      if (!allowed) {
        return res.status(403).json({ error: "You are not assigned to this institution." });
      }
      const institutions = await query(
        `SELECT id, institution_name, institution_code
         FROM institutions
         WHERE id = ?
         LIMIT 1`,
        [institutionId]
      );
      if (!institutions.length) {
        return res.status(404).json({ error: "Institution not found." });
      }
      const switchedPayload = {
        ...req.user,
        institution_id: institutionId
      };
      const token = issueToken(switchedPayload);
      await auditLog(req.user, "OVERSIGHT_SWITCH_INSTITUTION", "institutions", institutionId, {
        from_institution_id: req.user.institution_id,
        to_institution_id: institutionId,
        actor_role: req.user.role,
        session_note: "New JWT issued; scope is token-bound not server-global"
      });
      res.json({
        message: "Institution scope switched successfully.",
        token,
        institution: institutions[0]
      });
    })
  );

  app.post(
    "/api/institutions/preview-code",
    auth,
    enforceModuleAccess(MODULE_KEYS.REGISTRATION),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const countyInput = cleanOptionalValue(req.body?.county);
      const countyCodeInput = cleanOptionalValue(req.body?.county_code);
      const categoryInput = cleanOptionalValue(req.body?.category);
      const subCountyInput = cleanOptionalValue(req.body?.sub_county);
      const subCountyAbbrevInput = cleanOptionalValue(req.body?.sub_county_abbrev);
      const countyRecord = resolveCounty({ countyCode: countyCodeInput, countyName: countyInput });
      if (!countyRecord) {
        return res.status(400).json({ error: "Select a valid county." });
      }
      const categoryRecord = resolveInstitutionCategory({
        categoryCode: categoryInput,
        categoryLabel: categoryInput
      });
      if (!categoryRecord) {
        return res.status(400).json({ error: "Select a valid institution category." });
      }
      const institutionCode = await nextInstitutionCode({
        countyCode: countyRecord.code,
        categoryCode: categoryRecord.code,
        subCountyName: subCountyInput,
        subCountyAbbrev: subCountyAbbrevInput
      });
      res.json({
        county: countyRecord.name,
        county_code: countyRecord.code,
        category: categoryRecord.label,
        category_code: categoryRecord.code,
        institution_code: institutionCode
      });
    })
  );

  app.post(
    "/api/institutions",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    enforceModuleAccess(MODULE_KEYS.REGISTRATION),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const institutionName = cleanValue(req.body?.institution_name);
      const institutionEmail = cleanOptionalValue(req.body?.email);
      const institutionPhone = normalizePhoneInput(req.body?.phone);
      const countyInput = cleanOptionalValue(req.body?.county);
      const countyCodeInput = cleanOptionalValue(req.body?.county_code);
      const categoryInput = cleanOptionalValue(req.body?.category);
      const subCounty = cleanOptionalValue(req.body?.sub_county);
      const location = cleanOptionalValue(req.body?.location);
      const village = cleanOptionalValue(req.body?.village);
      const postalAddress = cleanOptionalValue(req.body?.postal_address);
      const postalCodeInputRaw = cleanOptionalValue(req.body?.postal_code);
      const postalCodeInput = postalCodeInputRaw === "__manual__"
        ? cleanOptionalValue(req.body?.postal_code_manual)
        : postalCodeInputRaw;
      const townInput = cleanOptionalValue(req.body?.town);
      const sendAgreementEmail = parseTruthy(req.body?.send_agreement_email);

      const adminFullName = cleanValue(req.body?.admin_full_name);
      const adminUsername = normalizeUsername(req.body?.admin_username);
      if (adminUsername) {
        const adminUsernameValidationError = validateUsername(adminUsername, "admin_username");
        if (adminUsernameValidationError) {
          return res.status(400).json({ error: adminUsernameValidationError });
        }
      }
      const adminPasswordInput = cleanValue(req.body?.admin_password);
      const portalRoleRaw = normalizeRole(cleanValue(req.body?.portal_role));
      const portalRole = [ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION].includes(portalRoleRaw)
        ? portalRoleRaw
        : ROLES.HEAD_OF_INSTITUTION;

      if (!institutionName) {
        return res.status(400).json({ error: "institution_name is required." });
      }

      const countyRecord = resolveCounty({ countyCode: countyCodeInput, countyName: countyInput });
      if (!countyRecord) {
        return res.status(400).json({ error: "Select a valid county." });
      }
      const categoryRecord = resolveInstitutionCategory({
        categoryCode: categoryInput,
        categoryLabel: categoryInput
      });
      if (!categoryRecord) {
        return res.status(400).json({ error: "Select a valid institution category." });
      }

      const postalDetails = getPostalDetails(postalCodeInput);
      const normalizedTown = townInput || postalDetails?.town || null;
      const shouldCreateAdminAccount = Boolean(adminFullName && adminUsername);
      const adminPassword = shouldCreateAdminAccount ? (adminPasswordInput || generateStrongPassword(14)) : null;
      if (adminPasswordInput && shouldCreateAdminAccount) {
        const weakAdminPasswordError = requireStrongPassword(adminPassword, "admin_password");
        if (weakAdminPasswordError) {
          return res.status(400).json({ error: weakAdminPasswordError });
        }
      }
      if (institutionPhone && !hasAllowedPhonePrefix(institutionPhone)) {
        return res.status(400).json({
          error: "Institution phone must start with 07, 01, +254, or +."
        });
      }

      if (!institutionName) {
        return res.status(400).json({
          error: "institution_name is required."
        });
      }

      // Avoid duplicate institution_code under concurrent registrations by retrying on duplicate-key conflict.
      let institutionCode = "";
      let institutionInsert = null;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        institutionCode = await nextInstitutionCode({
          countyCode: countyRecord.code,
          categoryCode: categoryRecord.code,
          subCountyName: subCounty
        });
        try {
          institutionInsert = await query(
            `INSERT INTO institutions
              (institution_name, institution_code, email, phone, county, category, sub_county, location, village, postal_address)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              institutionName,
              institutionCode,
              institutionEmail,
              institutionPhone,
              countyRecord.name,
              categoryRecord.label,
              subCounty,
              location,
              normalizedTown || village,
              postalAddress
            ]
          );
          break;
        } catch (error) {
          if (error?.code !== "ER_DUP_ENTRY" || attempt === 4) {
            throw error;
          }
        }
      }
      if (!institutionInsert?.insertId) {
        return res.status(409).json({ error: "Unable to allocate a unique institution code. Please retry." });
      }
      const institutionId = institutionInsert.insertId;
      let credentialDispatch = null;
      if (shouldCreateAdminAccount) {
        const passwordHash = await hashPassword(adminPassword);
        const adminInsert = await query(
          `INSERT INTO users
            (institution_id, full_name, username, password_hash, password_last_changed_at, password_expires_at, must_change_password, role, email, phone, is_active)
           VALUES (?, ?, ?, ?, NOW(), DATE_ADD(NOW(), INTERVAL ? DAY), ?, ?, ?, ?, 1)`,
          [
            institutionId,
            adminFullName,
            adminUsername,
            passwordHash,
            PASSWORD_ROTATION_DAYS,
            newUserMustChangePassword(portalRole, true),
            portalRole,
            institutionEmail,
            institutionPhone
          ]
        );
        const adminUserId = Number(adminInsert?.insertId || 0);
        if (adminUserId) {
          await provisionInstitutionPortalDefaults(query, {
            institutionId,
            userId: adminUserId,
            role: portalRole,
            createdByUserId: req.user?.id || null
          });
        }

        credentialDispatch = await dispatchImisWelcomeNotice({
          email: institutionEmail,
          phone: institutionPhone,
          fullName: adminFullName,
          institutionName,
          institutionCode,
          username: adminUsername,
          temporaryPassword: adminPassword,
          role: portalRole,
          mode: "welcome",
          institutionId
        });
      } else if (institutionEmail || institutionPhone) {
        const notice = buildInstitutionRegisteredNotice({
          institutionName,
          institutionCode,
          email: institutionEmail,
          phone: institutionPhone
        });
        credentialDispatch = await dispatchCredentialNotice({
          email: institutionEmail,
          phone: institutionPhone,
          subject: notice.subject,
          message: notice.text,
          smsText: notice.smsText,
          institutionId
        });
      } else {
        await ensureInstitutionRecycleBinAccess(query, {
          institutionId,
          createdByUserId: req.user?.id || null
        });
      }

      const institutionRecord = {
        id: institutionId,
        institution_name: institutionName,
        institution_code: institutionCode,
        county: countyRecord.name,
        category: categoryRecord.label,
        email: institutionEmail,
        phone: institutionPhone
      };

      let agreementEmailDispatch = null;
      if (sendAgreementEmail && institutionEmail) {
        try {
          agreementEmailDispatch = await dispatchCredentialNotice({
            email: institutionEmail,
            phone: null,
            subject: "IMIS Service Agreement Letter",
            message: buildAgreementLines({
              institution: institutionRecord,
              adminUser: { username: adminUsername }
            }).join("\n")
          });
        } catch (agreementErr) {
          agreementEmailDispatch = {
            emailSent: false,
            smsSent: false,
            errors: [agreementErr?.message || "Agreement email dispatch failed."]
          };
        }
      }

      await auditLog(req.user, "REGISTER_INSTITUTION", "institutions", institutionId, {
        institution_name: institutionName,
        institution_code: institutionCode,
        county: countyRecord.name,
        county_code: countyRecord.code,
        category: categoryRecord.label,
        category_code: categoryRecord.code,
        postal_address: postalAddress,
        admin_username: adminUsername || null,
        admin_role: shouldCreateAdminAccount ? portalRole : null
      });

      res.status(201).json({
        message: shouldCreateAdminAccount
          ? "Institution and administrator account registered successfully."
          : "Institution registered successfully.",
        institution_id: institutionId,
        institution_code: institutionCode,
        admin_username: adminUsername || null,
        admin_password: null,
        county: countyRecord.name,
        county_code: countyRecord.code,
        category: categoryRecord.label,
        category_code: categoryRecord.code,
        postal_address: postalAddress,
        postal_code: postalDetails?.postal_code || postalCodeInput || null,
        town: normalizedTown,
        agreement_pdf_url: `/api/institutions/${institutionId}/agreement.pdf`,
        credential_dispatch: credentialDispatch,
        agreement_email_dispatch: agreementEmailDispatch
      });
    })
  );

  app.get(
    "/api/institutions/:id/agreement.pdf",
    auth,
    enforceModuleAccess(MODULE_KEYS.REGISTRATION),
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.params.id);
      if (!institutionId) {
        return res.status(400).json({ error: "Valid institution id is required." });
      }
      const institution = await loadInstitutionAgreementContext(institutionId);
      const accessError = await assertInstitutionAgreementAccess(req, institution);
      if (accessError) {
        return res.status(accessError.status).json({ error: accessError.error });
      }
      const lines = buildAgreementLines({
        institution,
        adminUser: { username: institution.admin_username || "-" }
      });
      sendSimplePdf(
        res,
        `institution-agreement-${institution.institution_code || institution.id}`,
        lines
      );
    })
  );

  app.post(
    "/api/institutions/:id/agreement/send",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    enforceModuleAccess(MODULE_KEYS.REGISTRATION),
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.params.id);
      if (!institutionId) {
        return res.status(400).json({ error: "Valid institution id is required." });
      }
      const institution = await loadInstitutionAgreementContext(institutionId);
      const accessError = await assertInstitutionAgreementAccess(req, institution);
      if (accessError) {
        return res.status(accessError.status).json({ error: accessError.error });
      }
      const lines = buildAgreementLines({
        institution,
        adminUser: { username: institution.admin_username || "-" }
      });
      const dispatch = await dispatchCredentialNotice({
        email: institution.email,
        phone: null,
        subject: "IMIS Service Agreement Letter",
        message: lines.join("\n")
      });
      await auditLog(req.user, "AGREEMENT_DISPATCH", "institutions", institution.id, {
        institution_code: institution.institution_code,
        credential_dispatch: dispatch
      });
      res.json({
        message: "Agreement dispatch completed.",
        institution_id: institution.id,
        credential_dispatch: dispatch
      });
    })
  );

  // === rev41: Per-institution streams (manual entry) ===
  app.get(
    "/api/institutions/streams",
    auth,
    asyncHandler(async (req, res) => {
      const requestedInstitutionId = Number(req.query?.institution_id || 0);
      let institutionId = Number(req.user.institution_id);
      if (requestedInstitutionId > 0) {
        if (requestedInstitutionId !== institutionId) {
          if (canManageAcrossInstitutions(req.user)) {
            institutionId = requestedInstitutionId;
          } else if (isAnySystemDeveloperRole(req.user.role)) {
            const scopeError = await assertInstitutionScopeAccess(
              req,
              requestedInstitutionId,
              "You can only load streams for institutions in your assignment scope."
            );
            if (scopeError) {
              return res.status(scopeError.status).json({ error: scopeError.error });
            }
            institutionId = requestedInstitutionId;
          } else {
            return res.status(403).json({ error: "You cannot load streams for another institution." });
          }
        } else {
          institutionId = requestedInstitutionId;
        }
      }
      const grade = cleanValue(req.query?.grade || "");
      const rows = grade
        ? await query(
            `SELECT id, grade_or_form, stream_name, is_active, created_at
             FROM institution_streams
             WHERE institution_id = ?
               AND COALESCE(is_active, 1) = 1
               AND (grade_or_form = ? OR grade_or_form IS NULL OR grade_or_form = '')
             ORDER BY stream_name ASC`,
            [institutionId, grade]
          )
        : await query(
            `SELECT id, grade_or_form, stream_name, is_active, created_at
             FROM institution_streams
             WHERE institution_id = ?
               AND COALESCE(is_active, 1) = 1
             ORDER BY grade_or_form, stream_name ASC`,
            [institutionId]
          );
      res.json({ streams: rows });
    })
  );

  app.post(
    "/api/institutions/streams",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const grade = cleanValue(req.body?.grade_or_form || "") || null;
      const name = cleanValue(req.body?.stream_name || "");
      if (!name) return res.status(400).json({ error: "stream_name is required." });
      try {
        const result = await query(
          `INSERT INTO institution_streams (institution_id, grade_or_form, stream_name, created_by_user_id)
           VALUES (?, ?, ?, ?)`,
          [institutionId, grade, name, String(req.user.id || "")]
        );
        await auditLog(req.user, "CREATE_STREAM", "institution_streams", result.insertId, { grade_or_form: grade, stream_name: name });
        res.status(201).json({ id: result.insertId, message: "Stream added." });
      } catch (err) {
        if (err?.code === "ER_DUP_ENTRY") {
          return res.status(409).json({ error: "Stream already exists for this grade." });
        }
        throw err;
      }
    })
  );

  app.delete(
    "/api/institutions/streams/:id",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.ICT_MANAGER]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const id = Number(req.params.id || 0);
      const existingRows = await query(
        `SELECT * FROM institution_streams WHERE id = ? AND institution_id = ? LIMIT 1`,
        [id, institutionId]
      );
      if (!existingRows.length) return res.status(404).json({ error: "Stream not found." });
      const target = existingRows[0];
      await archiveRecycleBinItem({
        institutionId,
        entityName: "institution_streams",
        entityId: id,
        payload: target,
        deletedByUserId: req.user.id,
        deletedByRole: req.user.role,
        recycleContext: buildRecycleContextFromRequest(req, {
          description: `Stream "${cleanValue(target.stream_name || target.stream)}" removed`
        })
      });
      const result = await query(
        `DELETE FROM institution_streams WHERE id = ? AND institution_id = ?`,
        [id, institutionId]
      );
      if (!result.affectedRows) return res.status(404).json({ error: "Stream not found." });
      await auditLog(req.user, "DELETE_STREAM", "institution_streams", id, {});
      res.json({ message: "Stream removed." });
    })
  );

  app.patch(
    "/api/institutions/streams/:id",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.ICT_MANAGER, ROLES.TEACHER]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const id = Number(req.params.id || 0);
      const streamName = cleanValue(req.body?.stream_name || "");
      if (!streamName) return res.status(400).json({ error: "stream_name is required." });
      const result = await query(
        `UPDATE institution_streams
         SET stream_name = ?
         WHERE id = ? AND institution_id = ?`,
        [streamName, id, institutionId]
      );
      if (!result.affectedRows) return res.status(404).json({ error: "Stream not found." });
      await auditLog(req.user, "UPDATE_STREAM", "institution_streams", id, { stream_name: streamName });
      res.json({ message: "Stream updated.", id, stream_name: streamName });
    })
  );

  app.post(
    "/api/institutions/streams/bulk",
    auth,
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
      if (!entries.length) {
        return res.status(400).json({ error: "entries[] is required." });
      }
      let created = 0;
      let skipped = 0;
      for (const entry of entries) {
        const grade = cleanOptionalValue(entry?.grade_or_form);
        const streamName = cleanValue(entry?.stream_name || "");
        if (!streamName) {
          skipped += 1;
          // eslint-disable-next-line no-continue
          continue;
        }
        try {
          // eslint-disable-next-line no-await-in-loop
          await query(
            `INSERT INTO institution_streams (institution_id, grade_or_form, stream_name, created_by_user_id)
             VALUES (?, ?, ?, ?)`,
            [institutionId, grade, streamName, String(req.user.id || "")]
          );
          created += 1;
        } catch (error) {
          if (error?.code === "ER_DUP_ENTRY") {
            skipped += 1;
            // eslint-disable-next-line no-continue
            continue;
          }
          throw error;
        }
      }
      await auditLog(req.user, "BULK_CREATE_STREAM", "institution_streams", null, {
        attempted: entries.length,
        created,
        skipped
      });
      res.json({ message: "Streams bulk upload processed.", attempted: entries.length, created, skipped });
    })
  );

  app.post(
    "/api/institutions/streams/sync-from-learners",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const pairs = await query(
        `SELECT DISTINCT TRIM(grade) AS grade_or_form, TRIM(stream) AS stream_name
         FROM learners
         WHERE institution_id = ?
           AND TRIM(COALESCE(stream, '')) <> ''
           AND TRIM(COALESCE(grade, '')) <> ''
         UNION
         SELECT DISTINCT TRIM(form_name) AS grade_or_form, TRIM(stream) AS stream_name
         FROM learners
         WHERE institution_id = ?
           AND TRIM(COALESCE(stream, '')) <> ''
           AND TRIM(COALESCE(form_name, '')) <> ''`,
        [institutionId, institutionId]
      );
      let created = 0;
      let skipped = 0;
      for (const row of pairs) {
        const grade = cleanOptionalValue(row.grade_or_form);
        const streamName = cleanValue(row.stream_name || "");
        if (!streamName) {
          skipped += 1;
          // eslint-disable-next-line no-continue
          continue;
        }
        try {
          // eslint-disable-next-line no-await-in-loop
          await query(
            `INSERT INTO institution_streams (institution_id, grade_or_form, stream_name, created_by_user_id)
             VALUES (?, ?, ?, ?)`,
            [institutionId, grade, streamName, String(req.user.id || "")]
          );
          created += 1;
        } catch (error) {
          if (error?.code === "ER_DUP_ENTRY") {
            skipped += 1;
            // eslint-disable-next-line no-continue
            continue;
          }
          throw error;
        }
      }
      await auditLog(req.user, "SYNC_STREAMS_FROM_LEARNERS", "institution_streams", null, {
        institution_id: institutionId,
        attempted: pairs.length,
        created,
        skipped
      });
      res.json({
        message: `Imported ${created} stream(s) from learner records (${skipped} already existed or skipped).`,
        attempted: pairs.length,
        created,
        skipped
      });
    })
  );

  app.get(
    "/api/institutions/letterhead",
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
      const institutionId = resolveActorInstitutionId(req);
      if (!institutionId) {
        return res.status(400).json({ error: "institution_id is required for this account." });
      }
      const scopeError = await assertInstitutionScopeAccess(req, institutionId, "You cannot view this institution branding.");
      if (scopeError) return res.status(scopeError.status).json({ error: scopeError.error });
      const cols = await getExistingColumns("institutions", [
        "institution_name",
        "institution_code",
        "email",
        "phone",
        "postal_address",
        "postal_code",
        "town",
        "county",
        "letterhead_file_path",
        "watermark_file_path",
        "admission_letter_template_text",
        "admission_letter_template_file_url"
      ]);
      const rows = await query(
        `SELECT id, ${cols.join(", ")}
         FROM institutions
         WHERE id = ?
         LIMIT 1`,
        [institutionId]
      );
      if (!rows.length) {
        return res.status(404).json({ error: "Institution not found." });
      }
      res.json(rows[0]);
    })
  );

  app.patch(
    "/api/institutions/letterhead",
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
      const institutionId = resolveActorInstitutionId(req);
      if (!institutionId) {
        return res.status(400).json({ error: "institution_id is required for this account." });
      }
      const scopeError = await assertInstitutionScopeAccess(req, institutionId, "You cannot update this institution branding.");
      if (scopeError) return res.status(scopeError.status).json({ error: scopeError.error });

      const removeLetterhead = Boolean(req.body?.remove_letterhead);
      const removeWatermark = Boolean(req.body?.remove_watermark);
      const letterheadFilePath = removeLetterhead
        ? null
        : Object.prototype.hasOwnProperty.call(req.body || {}, "letterhead_file_path")
          ? cleanOptionalValue(req.body.letterhead_file_path)
          : undefined;
      const watermarkFilePath = removeWatermark
        ? null
        : Object.prototype.hasOwnProperty.call(req.body || {}, "watermark_file_path")
          ? cleanOptionalValue(req.body.watermark_file_path)
          : undefined;
      const admissionLetterTemplateText = Object.prototype.hasOwnProperty.call(req.body || {}, "admission_letter_template_text")
        ? cleanOptionalValue(req.body.admission_letter_template_text)
        : undefined;
      const admissionLetterTemplateFileUrl = Object.prototype.hasOwnProperty.call(req.body || {}, "admission_letter_template_file_url")
        ? cleanOptionalValue(req.body.admission_letter_template_file_url)
        : undefined;

      const sets = [];
      const params = [];
      if (letterheadFilePath !== undefined) {
        sets.push("letterhead_file_path = ?");
        params.push(letterheadFilePath);
      }
      if (watermarkFilePath !== undefined) {
        sets.push("watermark_file_path = ?");
        params.push(watermarkFilePath);
      }
      if (admissionLetterTemplateText !== undefined) {
        sets.push("admission_letter_template_text = ?");
        params.push(admissionLetterTemplateText);
      }
      if (admissionLetterTemplateFileUrl !== undefined) {
        sets.push("admission_letter_template_file_url = ?");
        params.push(admissionLetterTemplateFileUrl);
      }
      if (!sets.length) {
        return res.status(400).json({ error: "No branding fields supplied to update." });
      }
      const brandingPaths = [letterheadFilePath, watermarkFilePath, admissionLetterTemplateFileUrl].filter((p) => p);
      const globalTemplateLeak = brandingPaths.some((p) =>
        /institution-templates\/global\b/i.test(String(p)) || /\/global\//i.test(String(p))
      );
      if (globalTemplateLeak) {
        return res.status(403).json({
          error: "Institution branding cannot reference shared global template files. Upload institution-specific assets only.",
          code: "GLOBAL_TEMPLATE_PATH_FORBIDDEN"
        });
      }
      params.push(institutionId);
      await query(`UPDATE institutions SET ${sets.join(", ")} WHERE id = ?`, params);
      await auditLog(req.user, "UPDATE_INSTITUTION_LETTERHEAD", "institutions", institutionId, {
        letterhead_file_path: letterheadFilePath,
        watermark_file_path: watermarkFilePath,
        remove_letterhead: removeLetterhead,
        remove_watermark: removeWatermark,
        has_admission_letter_template_text: Boolean(admissionLetterTemplateText),
        admission_letter_template_file_url: admissionLetterTemplateFileUrl
      });
      const refreshed = await query(
        `SELECT id, institution_name, institution_code, letterhead_file_path, watermark_file_path,
                admission_letter_template_text, admission_letter_template_file_url
         FROM institutions WHERE id = ? LIMIT 1`,
        [institutionId]
      );
      res.json({ message: "Institution letterhead and watermark saved.", institution: refreshed[0] || null });
    })
  );

  app.get(
    "/api/institutions/:id/agreement-template",
    auth,
    enforceModuleAccess(MODULE_KEYS.REGISTRATION),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.params.id);
      const institution = await loadInstitutionAgreementContext(institutionId);
      const accessError = await assertInstitutionAgreementAccess(req, institution);
      if (accessError) return res.status(accessError.status).json({ error: accessError.error });
      res.json({
        institution_id: institution.id,
        agreement_template_text: institution.agreement_template_text || "",
        agreement_template_file_url: institution.agreement_template_file_url || ""
      });
    })
  );

  app.put(
    "/api/institutions/:id/agreement-template",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    enforceModuleAccess(MODULE_KEYS.REGISTRATION),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.params.id);
      const institution = await loadInstitutionAgreementContext(institutionId);
      const accessError = await assertInstitutionAgreementAccess(req, institution);
      if (accessError) return res.status(accessError.status).json({ error: accessError.error });
      const templateText = cleanOptionalValue(req.body?.agreement_template_text);
      const templateFileUrl = cleanOptionalValue(req.body?.agreement_template_file_url);
      await query(
        `UPDATE institutions
         SET agreement_template_text = ?, agreement_template_file_url = ?
         WHERE id = ?`,
        [templateText, templateFileUrl, institutionId]
      );
      await auditLog(req.user, "UPSERT_AGREEMENT_TEMPLATE", "institutions", institutionId, {
        has_template_text: Boolean(templateText),
        has_template_file_url: Boolean(templateFileUrl)
      });
      res.json({ message: "Agreement template saved successfully." });
    })
  );

  app.delete(
    "/api/institutions/:id/agreement-template",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    enforceModuleAccess(MODULE_KEYS.REGISTRATION),
    enforceRole([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.params.id);
      const institution = await loadInstitutionAgreementContext(institutionId);
      const accessError = await assertInstitutionAgreementAccess(req, institution);
      if (accessError) return res.status(accessError.status).json({ error: accessError.error });
      await query(
        `UPDATE institutions
         SET agreement_template_text = NULL, agreement_template_file_url = NULL
         WHERE id = ?`,
        [institutionId]
      );
      await auditLog(req.user, "DELETE_AGREEMENT_TEMPLATE", "institutions", institutionId, {});
      res.json({ message: "Agreement template deleted successfully." });
    })
  );

  app.patch(
    "/api/institutions/:id/status",
    auth,
    accountMutationRateLimit,
    accountMutationCooldown,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.params.id);
      const { is_active, is_suspended, status_reason } = req.body || {};
      if (!institutionId) {
        return res.status(400).json({ error: "Valid institution id is required." });
      }
      const institutions = await query(
        `SELECT id, institution_name, institution_code
         FROM institutions
         WHERE id = ?
         LIMIT 1`,
        [institutionId]
      );
      if (!institutions.length) {
        return res.status(404).json({ error: "Institution not found." });
      }
      const institutionScopeError = await assertInstitutionScopeAccess(
        req,
        institutionId,
        "You can only manage institution status within your assigned institution scope."
      );
      if (institutionScopeError) {
        return res.status(institutionScopeError.status).json({ error: institutionScopeError.error });
      }
      const normalizedRole = normalizeRole(req.user.role);
      if (!isAnySystemDeveloperRole(normalizedRole) && Number(is_active) === 0) {
        return res.status(403).json({ error: "Only System Developer can deactivate an institution." });
      }
      const nextActive = Number(typeof is_active === "boolean" || typeof is_active === "number" ? is_active : 1) === 1 ? 1 : 0;
      const nextSuspended = Number(typeof is_suspended === "boolean" || typeof is_suspended === "number" ? is_suspended : 0) === 1 ? 1 : 0;
      const reason = cleanOptionalValue(status_reason);
      await query(
        `UPDATE institutions
         SET is_active = ?, is_suspended = ?, status_reason = ?, status_updated_at = NOW(), status_updated_by_user_id = ?
         WHERE id = ?`,
        [nextActive, nextSuspended, reason, req.user.id, institutionId]
      );
      await auditLog(req.user, "CHANGE_INSTITUTION_STATUS", "institutions", institutionId, {
        is_active: nextActive,
        is_suspended: nextSuspended,
        status_reason: reason
      });
      res.json({ message: "Institution status updated successfully." });
    })
  );

  app.get(
    "/api/institutions/documents",
    auth,
    enforceModuleAccess(MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY),
    enforcePermission(PERMISSIONS.VIEW),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id || 0);
      if (!institutionId) {
        return res.status(400).json({ error: "institution scope is missing." });
      }
      const documentType = cleanOptionalValue(req.query?.document_type);
      const moduleKey = cleanOptionalValue(req.query?.module_key);
      const rows = await query(
        `SELECT id, module_key, submodule_key, document_type, document_title, notes, file_path, mime_type, created_at
         FROM institution_documents
         WHERE institution_id = ?
           AND (? IS NULL OR document_type = ?)
           AND (? IS NULL OR module_key = ?)
         ORDER BY id DESC`,
        [institutionId, documentType, documentType, moduleKey, moduleKey]
      );
      res.json({ documents: rows });
    })
  );

  // === rev44: Institutional registers & records (per document type) ===
  const INSTITUTIONAL_REGISTER_TYPES = [
    "Registration certificate of the institution",
    "Institutions' books of accounts",
    "Registers of the institutions' movable and immovable assets",
    "Admissions registers",
    "Parents register",
    "Visitors books",
    "Daily attendance registers for learners",
    "Learners progress reports",
    "Register of learners' transfers, drop-out and completion",
    "School title deed / land allotment letter",
    "Register of disciplinary action taken against learners",
    "Inventory of instructional materials, stationery, equipment and assistive devices",
    "Syllabi",
    "Approved list of text books and other instructional material",
    "Other records recommended by the Education Standards Quality Assurance Council"
  ];

  app.get(
    "/api/institutional-registers/types",
    auth,
    asyncHandler(async (_req, res) => {
      res.json({ types: INSTITUTIONAL_REGISTER_TYPES });
    })
  );

  app.get(
    "/api/institutional-registers",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const rows = await query(
        `SELECT id, register_type, title, description, file_path, file_name, created_at
         FROM institutional_registers
         WHERE institution_id = ?
         ORDER BY register_type ASC, id DESC`,
        [institutionId]
      );
      res.json({ rows });
    })
  );

  app.post(
    "/api/institutional-registers",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const b = req.body || {};
      const register_type = cleanValue(b.register_type || "");
      if (!register_type) return res.status(400).json({ error: "register_type is required (select it FIRST)." });
      const result = await query(
        `INSERT INTO institutional_registers
          (institution_id, register_type, title, description, file_path, file_name, uploaded_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          register_type,
          cleanValue(b.title || ""),
          cleanValue(b.description || ""),
          cleanValue(b.file_path || ""),
          cleanValue(b.file_name || ""),
          String(req.user.id || "")
        ]
      );
      await auditLog(req.user, "UPLOAD_REGISTER", "institutional_registers", result.insertId, { register_type });
      res.status(201).json({ id: result.insertId, message: "Register/record uploaded." });
    })
  );

  app.delete(
    "/api/institutional-registers/:id",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const id = Number(req.params.id || 0);
      const result = await query(
        `DELETE FROM institutional_registers WHERE id = ? AND institution_id = ?`,
        [id, institutionId]
      );
      if (!result.affectedRows) return res.status(404).json({ error: "Record not found." });
      res.json({ message: "Register entry removed." });
    })
  );
}

module.exports = { registerInstitutionLegacyRoutes };
