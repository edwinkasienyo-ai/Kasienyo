#!/usr/bin/env node
"use strict";
/** Reset failed comms messages to pending and run one worker tick. */
require("dotenv").config({ path: "/var/www/imis/.env" });
const { query } = require("/var/www/imis/src/config/db");
const { runCommsWorkerTick } = require("/var/www/imis/src/services/comms/commsWorker");
const { pingProvider } = require("/var/www/imis/src/services/comms/commsService");

async function main() {
  const instId = 3;
  const r = await query(
    `UPDATE comms_messages SET status='pending', attempt_count=0, last_error=NULL, updated_at=NOW()
     WHERE institution_id=? AND status IN ('failed','retry')`,
    [instId]
  );
  console.log("[retry-all] reset rows:", r?.affectedRows ?? r);
  await pingProvider(query, instId, 3).then((h) => console.log("[ping]", h.online ? "online" : "offline", h.detail)).catch((e) => console.warn("[ping]", e.message));
  for (let i = 0; i < 5; i++) {
    await runCommsWorkerTick(query);
    await new Promise((r) => setTimeout(r, 2000));
  }
  const rows = await query(
    `SELECT id,status,last_error FROM comms_messages WHERE institution_id=? ORDER BY id`,
    [instId]
  );
  console.table(rows);
}

main().catch((e) => { console.error(e); process.exit(1); });
