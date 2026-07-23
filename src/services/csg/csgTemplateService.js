"use strict";

const { listTemplates, upsertTemplate } = require("./csgRepository");

const ALLOWED_VARS = /^[a-z][a-z0-9_]{0,48}$/i;

function renderTemplate(bodyTemplate, variables = {}) {
  let out = String(bodyTemplate || "");
  for (const [key, value] of Object.entries(variables)) {
    if (!ALLOWED_VARS.test(key)) continue;
    const safe = String(value ?? "").replace(/[<>]/g, "");
    out = out.replace(new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, "gi"), safe);
  }
  return out.trim();
}

async function getTemplates(query, institutionId) {
  return listTemplates(query, institutionId);
}

async function saveTemplate(query, institutionId, payload) {
  if (!payload.template_key || !payload.body_template || !payload.name) {
    throw new Error("template_key, name, and body_template are required.");
  }
  return upsertTemplate(query, institutionId, payload);
}

async function previewTemplate(bodyTemplate, variables = {}) {
  return renderTemplate(bodyTemplate, variables);
}

module.exports = {
  renderTemplate,
  getTemplates,
  saveTemplate,
  previewTemplate,
  ALLOWED_VARS
};
