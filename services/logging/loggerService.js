"use strict";

const fs = require("fs");
const path = require("path");
const paths = require("../../config/paths");

const CHANNELS = {
  system: "system",
  errors: "errors",
  security: "security",
  uploads: "uploads",
  audit: "audit",
  queues: "queues",
  api: "api"
};

function channelPath(channel = "system") {
  const key = CHANNELS[channel] ? channel : "system";
  return path.join(paths.resolveLogsRoot(), key, `${key}.log`);
}

function append(channel, payload = {}) {
  paths.ensureDir(path.dirname(channelPath(channel)));
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    channel,
    ...payload
  });
  fs.appendFileSync(channelPath(channel), `${line}\n`, "utf8");
}

function info(channel, message, meta = {}) {
  append(channel, { level: "info", message, ...meta });
}

function error(channel, message, meta = {}) {
  append(channel, { level: "error", message, ...meta });
}

function audit(action, meta = {}) {
  append("audit", { level: "audit", action, ...meta });
}

module.exports = {
  CHANNELS,
  channelPath,
  append,
  info,
  error,
  audit
};
