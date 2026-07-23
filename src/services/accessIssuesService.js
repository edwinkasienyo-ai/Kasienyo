"use strict";

const { ROLES } = require("../config/constants");
const {
  fetchRecentActivityLogIds,
  fetchActivityLogsByIds
} = require("../utils/activityLogQuery");

function cleanValue(v) {
  return v == null ? "" : String(v).trim();
}

function parseDetails(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return {};
  }
}

function mapIssueType(details = {}) {
  const reason = cleanValue(details.reason).toUpperCase();
  const field = cleanValue(details.field).toLowerCase();
  if (reason === "INVALID_INSTITUTION_CODE" || field === "institution_code") {
    return { key: "wrong_institution_code", title: "Wrong Institution Code" };
  }
  if (field === "username" || reason === "INVALID_USERNAME_FORMAT") {
    return { key: "wrong_username", title: "Wrong Username" };
  }
  if (field === "password" || reason === "INVALID_CREDENTIALS" || reason === "PASSWORD_EXPIRED") {
    return { key: "wrong_password", title: "Wrong Password" };
  }
  if (reason === "PORTAL_ROLE_MISMATCH" || field === "portal_role") {
    return { key: "wrong_portal_role", title: "Wrong Portal Role" };
  }
  if (reason === "ACCOUNT_TEMPORARILY_LOCKED") {
    return { key: "account_locked", title: "Account Locked" };
  }
  return { key: "other", title: "Access Issue" };
}

function buildIssueDescription(details = {}, issueTitle = "Access Issue") {
  const reason = cleanValue(details.reason);
  const field = cleanValue(details.field);
  if (reason && field) return `${issueTitle}: ${reason} (${field})`;
  if (reason) return `${issueTitle}: ${reason}`;
  if (field) return `${issueTitle}: field ${field}`;
  return issueTitle;
}

async function listAccessIssues(deps, req) {
  const { query, normalizeRole, isAnySystemDeveloperRole, canManageAcrossInstitutions } = deps;
  const limit = Math.min(Math.max(Number(req.query?.limit || 300), 1), 1000);
  const accessScope = cleanValue(req.query?.access_scope || req.query?.scope).toLowerCase();
  const actorRole = normalizeRole(req.user?.role || "");
  const enterpriseView =
    accessScope === "enterprise" ||
    (isAnySystemDeveloperRole(actorRole) && accessScope !== "institution");

  let institutionScope = null;
  if (!enterpriseView || !canManageAcrossInstitutions(req.user)) {
    institutionScope = Number(req.user?.institution_id || 0) || null;
  } else if (Number(req.query?.institution_id || 0) > 0) {
    institutionScope = Number(req.query.institution_id);
  }

  const actionFilter = ["LOGIN_FAILED", "ACCOUNT_LOCKED", "OTP_VERIFY_FAILED", "OTP_EXHAUSTED"];
  const recentIds = await fetchRecentActivityLogIds(query, {
    institutionId: institutionScope,
    limit,
    actionIn: actionFilter,
    recentDays: 14
  });
  let extraWhere = "";
  const extraParams = [];
  if (!isAnySystemDeveloperRole(actorRole)) {
    extraWhere = "(actor_role IS NULL OR actor_role NOT IN (?, ?))";
    extraParams.push(ROLES.SUPER_SYSTEM_DEVELOPER, ROLES.SYSTEM_DEVELOPER);
  }
  const filteredIds =
    extraWhere && recentIds.length
      ? (
          await query(
            `SELECT id FROM activity_logs
             WHERE id IN (${recentIds.map(() => "?").join(", ")})
               AND ${extraWhere}
             ORDER BY id DESC
             LIMIT ${limit}`,
            [...recentIds, ...extraParams]
          )
        ).map((row) => Number(row.id))
      : recentIds.slice(0, limit);

  const rows = await fetchActivityLogsByIds(
    query,
    filteredIds,
    `a.id, a.institution_id, a.actor_user_id, a.actor_role, a.action, a.entity_name, a.entity_id,
            a.details_json, a.created_at,
            i.institution_code, i.institution_name`,
    `FROM activity_logs a
     LEFT JOIN institutions i ON i.id = a.institution_id`
  );

  const totals = {
    all: 0,
    wrong_username: 0,
    wrong_password: 0,
    wrong_institution_code: 0,
    wrong_portal_role: 0,
    account_locked: 0,
    other: 0
  };

  const issues = rows.map((row) => {
    const details = parseDetails(row.details_json);
    const mapped = mapIssueType(details);
    totals.all += 1;
    if (Object.prototype.hasOwnProperty.call(totals, mapped.key)) {
      totals[mapped.key] += 1;
    } else {
      totals.other += 1;
    }
    return {
      id: row.id,
      issue_type: mapped.key,
      issue_title: mapped.title,
      issue_description: buildIssueDescription(details, mapped.title),
      username: cleanValue(details.username) || null,
      attempted_institution_code:
        cleanValue(details.institution_code) || cleanValue(row.institution_code) || null,
      institution_code: cleanValue(row.institution_code) || null,
      institution_name: cleanValue(row.institution_name) || null,
      portal_role: cleanValue(details.portal_role_requested || details.portal_role) || null,
      ip_address: cleanValue(details.ip_address) || null,
      machine_name: cleanValue(details.machine_name) || null,
      recorded_at: row.created_at,
      action: row.action
    };
  });

  return { issues, totals, scope: enterpriseView ? "enterprise" : "institution" };
}

module.exports = { listAccessIssues, mapIssueType };
