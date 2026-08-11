"use strict";

const dayjs = require("dayjs");
const { ROLES } = require("../src/config/constants");
const { describeLoginFailureDetail } = require("../src/bootstrap/shared");
const marksEntrySuspension = require("../src/services/marksEntrySuspensionService");
const {
  listLoginAttempts,
  humanizeFailureReason
} = require("../src/services/loginAttemptLogger");

const ONLINE_WINDOW_MINUTES = 45;
const DEVELOPER_ROLES = new Set([ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER]);
const LOGIN_MAX_ATTEMPTS = Number(process.env.LOGIN_MAX_ATTEMPTS || 5);

function mountSecurityUsersRoutes(app, deps) {
  const {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforceRole,
    MODULE_KEYS,
    query,
    auditLog,
    cleanValue,
    cleanOptionalValue,
    parseStoredJson,
    normalizeRole,
    normalizeDateTime,
    hasInstitutionScopeAccess,
    isSuperSystemDeveloperRole,
    hashPassword,
    generateStrongPassword,
    requireStrongPassword,
    dispatchCredentialNotice,
    PASSWORD_ROTATION_DAYS,
    validateUsername,
    assertInstitutionScopeAccess,
    resolveTenantInstitutionId
  } = deps;

  async function loadScopedUser(userId, actor) {
    const rows = await query(
      `SELECT u.id, u.institution_id, u.username, u.role, u.full_name, u.email, u.phone,
              u.failed_login_attempts, u.locked_until, u.is_active, u.is_suspended,
              i.institution_name, i.institution_code
       FROM users u
       LEFT JOIN institutions i ON i.id = u.institution_id
       WHERE u.id = ?
       LIMIT 1`,
      [userId]
    );
    if (!rows.length) return { error: "User account not found.", status: 404 };
    const target = rows[0];
    const allowed = await hasInstitutionScopeAccess(actor, target.institution_id);
    if (!allowed) {
      return { error: "You can only manage users within your institution scope.", status: 403 };
    }
    if (!isSuperSystemDeveloperRole(actor.role) && DEVELOPER_ROLES.has(normalizeRole(target.role))) {
      return { error: "Institution administrators cannot modify platform developer accounts.", status: 403 };
    }
    return { user: target };
  }

  async function loadFailedLoginAttempts(institutionId, filters = {}) {
    if (!institutionId) return [];
    const instRows = await query(`SELECT institution_code FROM institutions WHERE id = ? LIMIT 1`, [institutionId]);
    const scopeCode = cleanValue(instRows[0]?.institution_code || "").toUpperCase();
    return listLoginAttempts({
      institutionId,
      institutionCode: scopeCode,
      success: false,
      username: filters.username,
      ip: filters.ip,
      from: filters.from,
      to: filters.to,
      limit: filters.limit || 100
    });
  }

  async function loadSuccessfulLoginAttempts(institutionId, filters = {}) {
    if (!institutionId) return [];
    const instRows = await query(`SELECT institution_code FROM institutions WHERE id = ? LIMIT 1`, [institutionId]);
    const scopeCode = cleanValue(instRows[0]?.institution_code || "").toUpperCase();
    return listLoginAttempts({
      institutionId,
      institutionCode: scopeCode,
      success: true,
      username: filters.username,
      ip: filters.ip,
      from: filters.from,
      to: filters.to,
      limit: filters.limit || 100
    });
  }

  async function buildUsersDirectory(institutionId, { hideDevelopers = true, attemptFilters = {} } = {}) {
    const params = [];
    let where = "WHERE u.is_active = 1";
    if (institutionId) {
      where += " AND u.institution_id = ?";
      params.push(institutionId);
    }
    if (hideDevelopers) {
      where += " AND u.role NOT IN (?, ?)";
      params.push(ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER);
    }
    const hasMarksEntryCol = await marksEntrySuspension.userMarksEntrySuspensionColumns(query);
    const users = await query(
      `SELECT u.id, u.username, u.role, u.full_name, u.institution_id,
              ${hasMarksEntryCol ? "u.marks_entry_suspended," : "0 AS marks_entry_suspended,"}
              i.institution_name, i.institution_code
       FROM users u
       LEFT JOIN institutions i ON i.id = u.institution_id
       ${where}
       ORDER BY u.username ASC`,
      params
    );

    const sessionParams = institutionId ? [institutionId, ONLINE_WINDOW_MINUTES] : [ONLINE_WINDOW_MINUTES];
    const sessionWhere = institutionId
      ? "WHERE u.institution_id = ? AND ls.revoked_at IS NULL AND ls.last_seen >= DATE_SUB(NOW(), INTERVAL ? MINUTE)"
      : "WHERE ls.revoked_at IS NULL AND ls.last_seen >= DATE_SUB(NOW(), INTERVAL ? MINUTE)";
    const activeSessions = await query(
      `SELECT ls.user_id, ls.created_at AS session_started_at, ls.last_seen,
              ls.geo_ip AS ip_address, ls.geo_country, ls.geo_city, ls.device_fingerprint
       FROM login_sessions ls
       INNER JOIN users u ON u.id = ls.user_id
       ${sessionWhere}
       ORDER BY ls.last_seen DESC`,
      sessionParams
    ).catch(() => []);

    const sessionByUser = new Map();
    activeSessions.forEach((row) => {
      const uid = Number(row.user_id || 0);
      if (!uid || sessionByUser.has(uid)) return;
      sessionByUser.set(uid, row);
    });

    const latestLogs = await query(
      `SELECT a.actor_user_id AS user_id, a.action, a.details_json, a.created_at
       FROM activity_logs a
       INNER JOIN (
         SELECT actor_user_id, MAX(id) AS max_id
         FROM activity_logs
         ${institutionId ? "WHERE institution_id = ?" : ""}
         GROUP BY actor_user_id
       ) latest ON latest.max_id = a.id`,
      institutionId ? [institutionId] : []
    ).catch(() => []);

    const latestByUser = new Map();
    latestLogs.forEach((row) => {
      const uid = Number(row.user_id || 0);
      if (!uid) return;
      const details = parseStoredJson(row.details_json) || {};
      latestByUser.set(uid, {
        action: row.action,
        created_at: row.created_at,
        ip_address: cleanValue(details.ip_address),
        machine_name: cleanValue(details.machine_name),
        geo_city: cleanOptionalValue(details.geo_city),
        geo_country: cleanOptionalValue(details.geo_country),
        location:
          cleanOptionalValue(details.location) ||
          [cleanOptionalValue(details.geo_city), cleanOptionalValue(details.geo_country)].filter(Boolean).join(", ") ||
          null,
        activity_done: cleanValue(details.activity_done || row.action),
        login_time: normalizeDateTime(details.login_time || details.request_time) || normalizeDateTime(row.created_at),
        logout_time: normalizeDateTime(details.logout_time)
      });
    });

    const online = [];
    const offline = [];
    users.forEach((user) => {
      const uid = Number(user.id);
      const session = sessionByUser.get(uid);
      const activity = latestByUser.get(uid) || {};
      const isOnline = Boolean(session);
      const sessionStarted = session?.session_started_at || activity.login_time || null;
      const lastSeen = session?.last_seen || activity.created_at || activity.logout_time || activity.login_time || null;
      const geoCity = session?.geo_city || activity.geo_city || null;
      const geoCountry = session?.geo_country || activity.geo_country || null;
      const location =
        activity.location ||
        [geoCity, geoCountry].filter(Boolean).join(", ") ||
        null;
      const row = {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role,
        institution_name: user.institution_name,
        institution_code: user.institution_code,
        time_in: sessionStarted,
        session_started_at: sessionStarted,
        ip_address: session?.ip_address || activity.ip_address || null,
        geo_city: geoCity,
        geo_country: geoCountry,
        location,
        machine_name: activity.machine_name || null,
        last_activity: isOnline ? "Active session" : activity.activity_done || activity.action || null,
        time_out: isOnline ? null : activity.logout_time || null,
        is_online: isOnline,
        last_seen_at: lastSeen,
        last_login_at: activity.login_time || sessionStarted || null,
        marks_entry_suspended: Number(user.marks_entry_suspended || 0) === 1
      };
      if (isOnline) online.push(row);
      else offline.push(row);
    });
    offline.sort((a, b) => {
      const ta = a.last_seen_at ? Date.parse(a.last_seen_at) : 0;
      const tb = b.last_seen_at ? Date.parse(b.last_seen_at) : 0;
      return tb - ta;
    });
    const failedAttempts = await loadFailedLoginAttempts(institutionId, attemptFilters);
    const successfulAttempts = await loadSuccessfulLoginAttempts(institutionId, attemptFilters);
    return {
      online,
      offline,
      failed_attempts: failedAttempts,
      successful_attempts: successfulAttempts,
      total: users.length
    };
  }

  app.get(
    "/api/security/users-directory",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACCESS_CONTROL),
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
      const scope = cleanValue(req.query?.scope || "institution").toLowerCase();
      if (scope === "enterprise" && !isSuperSystemDeveloperRole(req.user.role)) {
        return res.status(403).json({
          error: "Enterprise user directory is restricted to Super System Developer."
        });
      }
      let institutionId = Number(req.user.institution_id || 0);
      if (scope === "enterprise") {
        institutionId = Number(req.query?.institution_id || 0);
        if (!institutionId) {
          return res.status(400).json({ error: "institution_id is required for enterprise scope." });
        }
        const scopeError = await deps.assertInstitutionScopeAccess?.(
          req,
          institutionId,
          "You can only view users for institutions in your assigned scope."
        );
        if (scopeError) return res.status(scopeError.status).json({ error: scopeError.error });
      }
      if (!institutionId) {
        return res.status(400).json({ error: "Institution scope is required." });
      }
      const attemptFilters = {
        username: cleanValue(req.query?.username),
        ip: cleanValue(req.query?.ip),
        from: cleanValue(req.query?.from),
        to: cleanValue(req.query?.to),
        limit: Number(req.query?.limit || 100)
      };
      const payload = await buildUsersDirectory(institutionId, {
        hideDevelopers: !isSuperSystemDeveloperRole(req.user.role),
        attemptFilters
      });
      res.json(payload);
    })
  );

  app.get(
    "/api/security/login-attempts",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACCESS_CONTROL),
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
      let institutionId = Number(req.user.institution_id || 0);
      const scope = cleanValue(req.query?.scope || "institution").toLowerCase();
      if (scope === "enterprise") {
        institutionId = Number(req.query?.institution_id || 0);
      }
      if (!institutionId) {
        return res.status(400).json({ error: "Institution scope is required." });
      }
      const successParam = cleanValue(req.query?.success);
      let success = null;
      if (successParam === "1" || successParam === "true") success = true;
      if (successParam === "0" || successParam === "false") success = false;
      const instRows = await query(`SELECT institution_code FROM institutions WHERE id = ? LIMIT 1`, [institutionId]);
      const scopeCode = cleanValue(instRows[0]?.institution_code || "").toUpperCase();
      const attempts = await listLoginAttempts({
        institutionId,
        institutionCode: scopeCode,
        success,
        username: cleanValue(req.query?.username),
        ip: cleanValue(req.query?.ip),
        from: cleanValue(req.query?.from),
        to: cleanValue(req.query?.to),
        limit: Number(req.query?.limit || 100)
      });
      res.json({
        attempts,
        count: attempts.length,
        filters: {
          success,
          username: cleanValue(req.query?.username) || null,
          ip: cleanValue(req.query?.ip) || null,
          from: cleanValue(req.query?.from) || null,
          to: cleanValue(req.query?.to) || null
        }
      });
    })
  );

  app.post(
    "/api/security/accounts/:id/marks-entry/deactivate",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACCESS_CONTROL),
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
      const userId = Number(req.params.id || 0);
      const scoped = await loadScopedUser(userId, req.user);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const result = await marksEntrySuspension.setMarksEntrySuspended(
        query,
        userId,
        scoped.user.institution_id,
        true,
        req.user?.id
      );
      if (result.error) return res.status(result.status || 400).json({ error: result.error });
      await auditLog(req.user, "MARKS_ENTRY_USER_DEACTIVATE", "users", userId, {
        username: scoped.user.username,
        institution_id: scoped.user.institution_id
      });
      res.json(result);
    })
  );

  app.post(
    "/api/security/accounts/:id/marks-entry/reactivate",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACCESS_CONTROL),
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
      const userId = Number(req.params.id || 0);
      const scoped = await loadScopedUser(userId, req.user);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const result = await marksEntrySuspension.setMarksEntrySuspended(
        query,
        userId,
        scoped.user.institution_id,
        false,
        req.user?.id
      );
      if (result.error) return res.status(result.status || 400).json({ error: result.error });
      await auditLog(req.user, "MARKS_ENTRY_USER_REACTIVATE", "users", userId, {
        username: scoped.user.username,
        institution_id: scoped.user.institution_id
      });
      res.json(result);
    })
  );

  app.get(
    "/api/security/marks-entry-status",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      const userId = Number(req.user?.id || 0);
      if (!institutionId || !userId) {
        return res.json({ marks_entry_suspended: false });
      }
      const suspended = await marksEntrySuspension.isMarksEntrySuspended(query, userId, institutionId);
      res.json({
        marks_entry_suspended: suspended,
        marks_entry_suspension_message: suspended
          ? marksEntrySuspension.MARKS_ENTRY_SUSPENSION_USER_MESSAGE
          : null
      });
    })
  );

  app.post(
    "/api/security/accounts/:id/unlock",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACCESS_CONTROL),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER
    ]),
    asyncHandler(async (req, res) => {
      const userId = Number(req.params.id || 0);
      const scoped = await loadScopedUser(userId, req.user);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      await query(
        `UPDATE users
         SET failed_login_attempts = 0,
             locked_until = NULL,
             last_failed_login_at = NULL
         WHERE id = ? AND institution_id = ?`,
        [userId, scoped.user.institution_id]
      );
      await auditLog(req.user, "SECURITY_ACCOUNT_UNLOCK", "users", userId, {
        username: scoped.user.username
      });
      res.json({ message: "User account unblocked successfully." });
    })
  );

  app.post(
    "/api/security/accounts/:id/reset-password",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACCESS_CONTROL),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER
    ]),
    asyncHandler(async (req, res) => {
      const userId = Number(req.params.id || 0);
      const scoped = await loadScopedUser(userId, req.user);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const newPassword = generateStrongPassword(12);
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
         WHERE id = ? AND institution_id = ?`,
        [passwordHash, PASSWORD_ROTATION_DAYS, userId, scoped.user.institution_id]
      );
      const credentialDispatch = await dispatchCredentialNotice({
        email: scoped.user.email,
        phone: scoped.user.phone,
        subject: "IMIS Temporary Password",
        message: [
          "Your IMIS password has been reset by an institution administrator.",
          `Username: ${scoped.user.username}`,
          `Temporary Password: ${newPassword}`,
          "Please log in and change this password immediately."
        ].join("\n")
      });
      await auditLog(req.user, "SECURITY_ACCOUNT_PASSWORD_RESET", "users", userId, {
        username: scoped.user.username,
        credential_dispatch: credentialDispatch
      });
      res.json({
        message: "Temporary password generated and dispatch attempted.",
        credential_dispatch: credentialDispatch
      });
    })
  );

  app.patch(
    "/api/security/accounts/:id/username",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACCESS_CONTROL),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER
    ]),
    asyncHandler(async (req, res) => {
      const userId = Number(req.params.id || 0);
      const newUsername = cleanValue(req.body?.new_username);
      const usernameValidationError = validateUsername(newUsername, "new_username");
      if (usernameValidationError) {
        return res.status(400).json({ error: usernameValidationError });
      }
      const scoped = await loadScopedUser(userId, req.user);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const duplicate = await query(
        `SELECT id FROM users WHERE institution_id = ? AND username = ? AND id <> ? LIMIT 1`,
        [scoped.user.institution_id, newUsername, userId]
      );
      if (duplicate.length) {
        return res.status(409).json({ error: "Username already exists for this institution." });
      }
      const generatedPassword = generateStrongPassword(12);
      const passwordHash = await hashPassword(generatedPassword);
      await query(
        `UPDATE users
         SET username = ?,
             password_hash = ?,
             password_last_changed_at = NOW(),
             password_expires_at = DATE_ADD(NOW(), INTERVAL ? DAY),
             must_change_password = 1,
             failed_login_attempts = 0,
             locked_until = NULL
         WHERE id = ? AND institution_id = ?`,
        [newUsername, passwordHash, PASSWORD_ROTATION_DAYS, userId, scoped.user.institution_id]
      );
      const credentialDispatch = await dispatchCredentialNotice({
        email: scoped.user.email,
        phone: scoped.user.phone,
        subject: "IMIS Updated Login Credentials",
        message: [
          "Your IMIS login username was updated by an administrator.",
          `Username: ${newUsername}`,
          `Temporary Password: ${generatedPassword}`,
          "Please log in and change this password immediately."
        ].join("\n")
      });
      await auditLog(req.user, "SECURITY_ACCOUNT_USERNAME_RESET", "users", userId, {
        previous_username: scoped.user.username,
        new_username: newUsername,
        credential_dispatch: credentialDispatch
      });
      res.json({
        message: "Username updated and welcome credentials dispatch attempted.",
        credential_dispatch: credentialDispatch
      });
    })
  );

  app.get(
    "/api/security/locked-accounts",
    auth,
    enforceModuleAccess(MODULE_KEYS.ACCESS_CONTROL),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER
    ]),
    asyncHandler(async (req, res) => {
      const params = [LOGIN_MAX_ATTEMPTS];
      let where = `WHERE u.is_active = 1 AND (
        (u.locked_until IS NOT NULL AND u.locked_until > NOW())
        OR COALESCE(u.is_suspended, 0) = 1
        OR (COALESCE(u.failed_login_attempts, 0) >= ? AND u.last_failed_login_at >= DATE_SUB(NOW(), INTERVAL 48 HOUR))
      )`;
      if (!isSuperSystemDeveloperRole(req.user.role)) {
        const institutionId = resolveTenantInstitutionId(req);
        if (!institutionId) {
          return res.status(400).json({ error: "Institution scope is required." });
        }
        const scopeError = await deps.assertInstitutionScopeAccess?.(
          req,
          institutionId,
          "You can only view locked accounts within your institution."
        );
        if (scopeError) return res.status(scopeError.status).json({ error: scopeError.error });
        where += " AND u.institution_id = ? AND u.role NOT IN (?, ?)";
        params.push(institutionId, ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER);
      }
      const items = await query(
        `SELECT u.id, u.username, u.full_name, u.role, u.institution_id,
                u.locked_until, u.failed_login_attempts, u.is_suspended, u.last_failed_login_at,
                u.updated_at, i.institution_name
         FROM users u
         LEFT JOIN institutions i ON i.id = u.institution_id
         ${where}
         ORDER BY COALESCE(u.locked_until, u.last_failed_login_at, u.updated_at) DESC
         LIMIT 200`,
        params
      );
      res.json({ items });
    })
  );
}

module.exports = { mountSecurityUsersRoutes };
