#!/usr/bin/env node
"use strict";

/** Push COMMS_SMS_* from .env into comms_providers.config_json for all institutions. */
require("dotenv").config();
const { query } = require("../src/config/db");
const { encryptConfigSecrets } = require("../src/services/comms/commsEncryption");
const {
  ensureCommsTables,
  defaultProviderConfig,
  listProviders
} = require("../src/services/comms/commsRepository");

async function main() {
  const cfg = defaultProviderConfig();
  if (!cfg.api_username || !cfg.api_password || !cfg.device_id) {
    console.error("[sync-comms-sms] Missing COMMS_SMS_API_USER, COMMS_SMS_API_PASSWORD, or COMMS_SMS_DEVICE_ID in .env");
    process.exit(1);
  }

  const instRows = await query(`SELECT DISTINCT id FROM institutions ORDER BY id`).catch(() => []);
  const ids = instRows.length ? instRows.map((r) => r.id) : [3];

  for (const institutionId of ids) {
    await ensureCommsTables(query);
    const providers = await listProviders(query, institutionId);
    const sms = providers.filter((p) => p.channel === "sms");
    if (!sms.length) {
      console.log(`[sync-comms-sms] institution ${institutionId}: no SMS provider — run comms migration first`);
      continue;
    }
    for (const row of sms) {
      let current = {};
      try {
        current = JSON.parse(row.config_json || "{}");
      } catch (_) {
        current = {};
      }
      const merged = encryptConfigSecrets({ ...cfg, ...current, ...cfg });
      await query(
        `UPDATE comms_providers SET config_json = ?, updated_at = NOW() WHERE id = ? AND institution_id = ?`,
        [JSON.stringify(merged), row.id, institutionId]
      );
      console.log(`[sync-comms-sms] institution ${institutionId} provider ${row.id} (${row.name}) updated`);
    }
  }

  console.log("[sync-comms-sms] Done. Restart: pm2 restart imis");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
