"use strict";

/**
 * Live template activation — bust preview caches without restart.
 */
const cacheService = require("../../src/services/cacheService");

async function refreshTemplateCaches({ institutionId = 0, templateKey = "" } = {}) {
  const parts = { institution_id: Number(institutionId || 0), template_key: String(templateKey || "") };
  await cacheService.delPrefix("template-preview").catch(() => {});
  await cacheService.delPrefix("document-template").catch(() => {});
  await cacheService.delPrefix("dashboard-summary").catch(() => {});
  await cacheService.del("system-config", {}).catch(() => {});
  return {
    refreshed_at: new Date().toISOString(),
    institution_id: parts.institution_id,
    template_key: parts.template_key || "all"
  };
}

module.exports = { refreshTemplateCaches };
