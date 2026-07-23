"use strict";

const fs = require("fs");
const path = require("path");

const STATE_PATH = path.join(process.cwd(), "data", "system-security-state.json");

const DEFAULT_STATE = {
  lock_system: false,
  read_only_mode: false,
  freeze_database: false,
  disable_apis: false,
  disable_exports: false,
  disable_imports: false,
  recovery_mode: false,
  locked_institution_ids: [],
  locked_modules: [],
  updated_at: null,
  updated_by: null,
  note: ""
};

let cachedState = null;

function readStateFile() {
  try {
    if (!fs.existsSync(STATE_PATH)) return { ...DEFAULT_STATE };
    const raw = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
    return { ...DEFAULT_STATE, ...(raw || {}) };
  } catch (_) {
    return { ...DEFAULT_STATE };
  }
}

function writeStateFile(next) {
  const dir = path.dirname(STATE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(next, null, 2));
  cachedState = next;
  return next;
}

function getSecurityState() {
  if (!cachedState) cachedState = readStateFile();
  return { ...cachedState };
}

function isEmergencyRole(role = "") {
  const r = String(role || "").trim().toUpperCase();
  return r === "SUPER_SYSTEM_DEVELOPER" || r === "SYSTEM_DEVELOPER";
}

function updateSecurityState(patch = {}, actor = null) {
  const current = getSecurityState();
  const next = {
    ...current,
    lock_system: Boolean(patch.lock_system ?? current.lock_system),
    read_only_mode: Boolean(patch.read_only_mode ?? current.read_only_mode),
    freeze_database: Boolean(patch.freeze_database ?? current.freeze_database),
    disable_apis: Boolean(patch.disable_apis ?? current.disable_apis),
    disable_exports: Boolean(patch.disable_exports ?? current.disable_exports),
    disable_imports: Boolean(patch.disable_imports ?? current.disable_imports),
    recovery_mode: Boolean(patch.recovery_mode ?? current.recovery_mode),
    locked_institution_ids: Array.isArray(patch.locked_institution_ids)
      ? patch.locked_institution_ids.map(Number).filter(Boolean)
      : current.locked_institution_ids,
    locked_modules: Array.isArray(patch.locked_modules)
      ? patch.locked_modules.map((m) => String(m || "").trim()).filter(Boolean)
      : current.locked_modules,
    note: patch.note != null ? String(patch.note || "").trim() : current.note,
    updated_at: new Date().toISOString(),
    updated_by: actor ? { id: actor.id, role: actor.role, username: actor.username } : current.updated_by
  };
  return writeStateFile(next);
}

function resetSecurityState(actor = null) {
  return writeStateFile({
    ...DEFAULT_STATE,
    updated_at: new Date().toISOString(),
    updated_by: actor ? { id: actor.id, role: actor.role, username: actor.username } : null
  });
}

function normalizeApiPath(req) {
  const raw = String(req?.originalUrl || req?.url || req?.path || "").split("?")[0];
  if (raw.startsWith("/api")) return raw;
  return `/api${raw.startsWith("/") ? raw : `/${raw}`}`;
}

function isSecurityOperationalPath(pathName = "") {
  const p = String(pathName || "");
  return (
    p.startsWith("/api/security/emergency") ||
    p.startsWith("/api/security/sms") ||
    p === "/api/test-sms" ||
    p === "/api/health/messaging/test-sms" ||
    p.startsWith("/api/auth/logout") ||
    p === "/api/auth/rotate-token"
  );
}

function evaluateApiRequest(req) {
  const state = getSecurityState();
  const pathName = normalizeApiPath(req);
  const method = String(req.method || "GET").toUpperCase();
  const role = String(req.user?.role || "").trim().toUpperCase();
  const institutionId = Number(req.user?.institution_id || 0);
  const emergencyBypass = isEmergencyRole(role) && isSecurityOperationalPath(pathName);

  if (pathName.startsWith("/api/security/emergency") || pathName.startsWith("/api/auth/login")) {
    return null;
  }

  if (state.lock_system && !emergencyBypass) {
    return {
      status: 503,
      body: {
        error: "System lockdown active. Only emergency administrators may access the platform.",
        security_state: "lock_system"
      }
    };
  }

  if (state.disable_apis && !emergencyBypass && method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    return {
      status: 503,
      body: { error: "API write operations disabled (kill switch).", security_state: "disable_apis" }
    };
  }

  if (
    institutionId > 0 &&
    Array.isArray(state.locked_institution_ids) &&
    state.locked_institution_ids.includes(institutionId) &&
    !emergencyBypass
  ) {
    return {
      status: 503,
      body: { error: "This institution is locked.", security_state: "institution_locked" }
    };
  }

  const mutating = ["POST", "PUT", "PATCH", "DELETE"].includes(method);
  if (!mutating || emergencyBypass) return null;

  if (state.freeze_database) {
    return {
      status: 423,
      body: { error: "Database freeze active — viewing only.", security_state: "freeze_database" }
    };
  }

  if (state.read_only_mode) {
    return {
      status: 423,
      body: { error: "Read-only mode active — changes blocked.", security_state: "read_only_mode" }
    };
  }

  if (state.disable_exports && pathName.includes("/export")) {
    return { status: 403, body: { error: "Exports disabled.", security_state: "disable_exports" } };
  }

  if (state.disable_imports && (pathName.includes("/import") || pathName.includes("/upload"))) {
    return { status: 403, body: { error: "Imports disabled.", security_state: "disable_imports" } };
  }

  return null;
}

module.exports = {
  getSecurityState,
  updateSecurityState,
  resetSecurityState,
  evaluateApiRequest,
  normalizeApiPath,
  isEmergencyRole,
  isSecurityOperationalPath,
  STATE_PATH
};
