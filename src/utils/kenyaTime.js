"use strict";

/** IMIS wall-clock timezone — East Africa Time (Kenya). */
const IMIS_TZ = "Africa/Nairobi";
const EAT_OFFSET = "+03:00";

function pad2(n) {
  return String(n).padStart(2, "0");
}

/** Parse MySQL DATETIME or datetime-local as EAT wall clock (ms since epoch). */
function parseEatMs(value) {
  if (value == null || value === "") return NaN;
  const raw = String(value).trim();
  if (!raw || raw.startsWith("0000-00-00")) return NaN;
  const naive = raw.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (naive) {
    const sec = naive[4] || "00";
    return new Date(`${naive[1]}T${naive[2]}:${naive[3]}:${sec}${EAT_OFFSET}`).getTime();
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? NaN : d.getTime();
}

/** Store datetime-local / MySQL values as naive EAT wall clock (no UTC shift). */
function normalizeEatDatetime(value) {
  if (value == null || value === "") return null;
  const raw = String(value).trim();
  if (!raw || raw.startsWith("0000-00-00")) return null;
  const naive = raw.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (naive) {
    return `${naive[1]} ${naive[2]}:${naive[3]}:${naive[4] || "00"}`;
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IMIS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(d);
  const pick = (type) => parts.find((p) => p.type === type)?.value || "00";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}:${pick("second")}`;
}

/** datetime-local value (YYYY-MM-DDTHH:mm) from stored EAT wall clock. */
function formatEatDatetimeLocal(value) {
  if (value == null || value === "") return "";
  const raw = String(value).trim();
  const naive = raw.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/);
  if (naive) return `${naive[1]}T${naive[2]}:${naive[3]}`;
  const ms = parseEatMs(raw);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IMIS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(d);
  const pick = (type) => parts.find((p) => p.type === type)?.value || "00";
  return `${pick("year")}-${pick("month")}-${pick("day")}T${pick("hour")}:${pick("minute")}`;
}

/** Human-readable EAT display for banners, emails, and status bars. */
function formatEatDisplay(value, { hour12 = true } = {}) {
  if (value == null || value === "") return "—";
  const raw = String(value).trim();
  if (!raw || raw.startsWith("0000-00-00")) return "—";
  const ms = parseEatMs(raw);
  if (!Number.isFinite(ms)) return raw.replace("T", " ").slice(0, 16);
  return new Date(ms).toLocaleString("en-KE", {
    timeZone: IMIS_TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12
  });
}

/** Compact display: "2 Jul 2026 · 6:00 pm" */
function formatEatDisplayCompact(value) {
  if (value == null || value === "") return null;
  const ms = parseEatMs(value);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  const datePart = d.toLocaleDateString("en-KE", {
    timeZone: IMIS_TZ,
    day: "numeric",
    month: "short",
    year: "numeric"
  });
  const timePart = d.toLocaleTimeString("en-KE", {
    timeZone: IMIS_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });
  return `${datePart} · ${timePart}`;
}

/** Print footer / audit timestamp in EAT. */
function formatEatPrintTimestamp(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IMIS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(d);
  const pick = (type) => parts.find((p) => p.type === type)?.value || "00";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}:${pick("second")}`;
}

function formatEatPrintDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: IMIS_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).formatToParts(d);
  const pick = (type) => parts.find((p) => p.type === type)?.value || "00";
  return `${pick("day")}/${pick("month")}/${pick("year")}`;
}

function formatEatPrintTime(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: IMIS_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(d);
  const pick = (type) => parts.find((p) => p.type === type)?.value || "00";
  return `${pick("hour")}:${pick("minute")}`;
}

function eatNowMs() {
  return Date.now();
}

module.exports = {
  IMIS_TZ,
  EAT_OFFSET,
  parseEatMs,
  normalizeEatDatetime,
  formatEatDatetimeLocal,
  formatEatDisplay,
  formatEatDisplayCompact,
  formatEatPrintTimestamp,
  formatEatPrintDate,
  formatEatPrintTime,
  eatNowMs
};
