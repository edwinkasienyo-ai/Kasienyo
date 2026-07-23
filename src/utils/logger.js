"use strict";

const LOG_LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };

function resolveLevel() {
  const env = String(process.env.LOG_LEVEL || "").trim().toLowerCase();
  if (env && Object.prototype.hasOwnProperty.call(LOG_LEVELS, env)) {
    return LOG_LEVELS[env];
  }
  return String(process.env.NODE_ENV || "").toLowerCase() === "production"
    ? LOG_LEVELS.error
    : LOG_LEVELS.info;
}

let activeLevel = resolveLevel();

function shouldLog(level) {
  return LOG_LEVELS[level] <= activeLevel;
}

function bind(method) {
  return (...args) => {
    if (!shouldLog(method === "log" ? "info" : method)) return;
    // eslint-disable-next-line no-console
    console[method === "log" ? "log" : method](...args);
  };
}

const logger = {
  error: bind("error"),
  warn: bind("warn"),
  info: bind("info"),
  debug: bind("debug"),
  log: bind("log"),
  refreshLevel() {
    activeLevel = resolveLevel();
  }
};

module.exports = { logger, LOG_LEVELS };
