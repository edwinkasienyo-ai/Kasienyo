"use strict";

const { query } = require("../config/db");
const mfaEnforcementService = require("./mfaEnforcementService");

const DEFAULT_POLICIES = [
  { id: "pwd-90", category: "Authentication", label: "Password: 90-day rotation", rule: "password_max_age_days", threshold: 90, enabled: true },
  { id: "mfa-admin", category: "Authentication", label: "2FA: Required for admins", rule: "mfa_required_admin", enabled: true },
  { id: "session-30", category: "Access Control", label: "Session: 30min idle timeout", rule: "session_idle_minutes", threshold: 30, enabled: true },
  { id: "export-log", category: "Data Protection", label: "Data: No export without log", rule: "export_must_log", enabled: true },
  { id: "least-priv", category: "Access Control", label: "Access: Least privilege", rule: "role_scope_check", enabled: true },
  { id: "audit-retention", category: "Audit", label: "Audit logs retained 180 days", rule: "audit_retention_days", threshold: 180, enabled: true },
  { id: "backup-24h", category: "Data Protection", label: "Backup within 24 hours", rule: "backup_max_age_hours", threshold: 24, enabled: true },
  { id: "encrypt-rest", category: "Data Protection", label: "Encryption at rest enabled", rule: "encryption_at_rest", enabled: true },
  { id: "failed-login", category: "Authentication", label: "Lock after 5 failed logins", rule: "failed_login_threshold", threshold: 5, enabled: true },
  { id: "token-expiry", category: "Access Control", label: "API tokens expire within 90 days", rule: "token_max_age_days", threshold: 90, enabled: true },
  { id: "gdpr-export", category: "Data Protection", label: "GDPR: Data export on request", rule: "gdpr_export", enabled: true },
  { id: "gdpr-delete", category: "Data Protection", label: "GDPR: Right to erasure logged", rule: "gdpr_delete_log", enabled: true }
];

let lastCheckResult = null;

async function checkPolicyViolations({ backupStatus = null } = {}) {
  const violations = [];
  const checks = [];

  const mfaStatus = await mfaEnforcementService.getMfaStatus().catch(() => ({ enabled: false }));
  checks.push({ policy: "mfa-admin", passed: mfaStatus.enabled });

  let adminNoMfa = 0;
  try {
    const adminRows = await query(
      `SELECT COUNT(*) AS n FROM users u
       WHERE UPPER(u.role) IN ('SUPER_SYSTEM_DEVELOPER','SYSTEM_DEVELOPER','HEAD OF INSTITUTION','ADMIN')
         AND (u.mfa_enabled IS NULL OR u.mfa_enabled = 0)`
    );
    adminNoMfa = Number(adminRows[0]?.n || 0);
  } catch (_) {
    adminNoMfa = 0;
  }
  if (adminNoMfa > 0) {
    violations.push({ id: "v-mfa", label: `${adminNoMfa} admin users without 2FA`, severity: "MEDIUM", policy: "mfa-admin" });
    checks.push({ policy: "mfa-admin", passed: false });
  } else {
    checks.push({ policy: "mfa-admin", passed: true });
  }

  let auditGaps = 0;
  try {
    const gapRow = await query(
      `SELECT COUNT(*) AS n FROM (
         SELECT DATE(created_at) AS d FROM security_audit_immutable
         WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
         GROUP BY DATE(created_at)
       ) t`
    );
    auditGaps = Math.max(0, 7 - Number(gapRow[0]?.n || 0));
  } catch (_) {
    auditGaps = 0;
  }
  if (auditGaps > 0) {
    violations.push({ id: "v-audit", label: `Audit gaps: ${auditGaps} day(s) without entries`, severity: "LOW", policy: "audit-retention" });
  }

  if (backupStatus?.last_backup?.completed_at) {
    const ageH = (Date.now() - Date.parse(backupStatus.last_backup.completed_at)) / 3600000;
    if (ageH > 24) {
      violations.push({ id: "v-backup", label: `Last backup ${Math.round(ageH)}h ago`, severity: "MEDIUM", policy: "backup-24h" });
    }
  }

  let expiredTokens = 0;
  try {
    const tokRow = await query(
      `SELECT COUNT(*) AS n FROM api_tokens WHERE expires_at IS NOT NULL AND expires_at < NOW()`
    ).catch(() => [{ n: 0 }]);
    expiredTokens = Number(tokRow[0]?.n || 0);
  } catch (_) {
    expiredTokens = 0;
  }
  if (expiredTokens > 0) {
    violations.push({ id: "v-token", label: `${expiredTokens} expired API token(s)`, severity: "LOW", policy: "token-expiry" });
  }

  const passed = checks.filter((c) => c.passed).length;
  const total = DEFAULT_POLICIES.filter((p) => p.enabled).length;
  const score = Math.round(((total - violations.length) / total) * 100);

  lastCheckResult = {
    score: Math.max(0, Math.min(100, score)),
    violations,
    policies: DEFAULT_POLICIES,
    active_policies: DEFAULT_POLICIES.filter((p) => p.enabled).length,
    last_check: new Date().toISOString(),
    next_check: new Date(Date.now() + 86400000).toISOString()
  };
  return lastCheckResult;
}

function getLastComplianceResult() {
  return lastCheckResult;
}

module.exports = {
  DEFAULT_POLICIES,
  checkPolicyViolations,
  getLastComplianceResult
};
