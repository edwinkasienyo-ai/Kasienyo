"use strict";

const SESSION_TIMEOUT_MS = 60 * 60 * 1000;

/** @type {Map<string, number>} sessionId -> last activity epoch ms */
const sessionActivity = new Map();

function sessionIdFromCustomer(customer) {
  if (!customer?.id) return null;
  return `store:${customer.id}`;
}

function touchSession(sessionId) {
  if (!sessionId) return;
  sessionActivity.set(sessionId, Date.now());
}

function isSessionExpired(sessionId) {
  const last = sessionActivity.get(sessionId);
  if (!last) return true;
  return Date.now() - last > SESSION_TIMEOUT_MS;
}

function clearSession(sessionId) {
  if (sessionId) sessionActivity.delete(sessionId);
}

/** Express middleware — resource-store customer routes only */
function resourceStoreSessionGuard(readCustomer) {
  return (req, res, next) => {
    const customer = readCustomer(req);
    if (!customer?.id) return next();
    const sid = sessionIdFromCustomer(customer);
    if (isSessionExpired(sid)) {
      clearSession(sid);
      return res.status(401).json({
        error: "Session expired due to inactivity. Please log in again.",
        session_expired: true
      });
    }
    touchSession(sid);
    req.resourceStoreSessionId = sid;
    next();
  };
}

function registerStoreLogin(sessionId) {
  touchSession(sessionId);
}

module.exports = {
  SESSION_TIMEOUT_MS,
  sessionIdFromCustomer,
  touchSession,
  isSessionExpired,
  clearSession,
  resourceStoreSessionGuard,
  registerStoreLogin
};
