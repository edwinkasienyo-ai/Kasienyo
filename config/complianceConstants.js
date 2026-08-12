"use strict";

/** ⚠ PENDING LEGAL CONFIRMATION — set DPA_RESPONSE_WINDOW_DAYS in .env once counsel confirms the statutory window. */
const DPA_RESPONSE_WINDOW_DAYS = (() => {
  const raw = process.env.DPA_RESPONSE_WINDOW_DAYS;
  if (raw === undefined || raw === null || String(raw).trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
})();

module.exports = {
  DPA_RESPONSE_WINDOW_DAYS
};
