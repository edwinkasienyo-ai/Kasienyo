#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const institutionId = 4;
  const rows = await query(
    `SELECT id, batch_number, batch_json FROM exam_batch_numbers
     WHERE institution_id = ? AND status != 'archived' ORDER BY id`,
    [institutionId]
  );
  const openedAt = new Date().toISOString();
  for (const row of rows) {
    let bj = row.batch_json;
    if (typeof bj === "string") {
      try { bj = JSON.parse(bj); } catch (_) { bj = {}; }
    }
    bj = bj || {};
    bj.entry_window = {
      ...(bj.entry_window || {}),
      active: true,
      start: "2026-07-01 00:00:00",
      end: "2026-12-31 23:59:59",
      opened_at: openedAt,
      closed_at: null
    };
    await query(
      `UPDATE exam_batch_numbers SET batch_json = ?, updated_at = NOW() WHERE id = ? AND institution_id = ?`,
      [JSON.stringify(bj), row.id, institutionId]
    );
  }
  const verify = await query(
    `SELECT id, batch_number, status FROM exam_batch_numbers WHERE institution_id = ? ORDER BY id`,
    [institutionId]
  );
  process.stdout.write(JSON.stringify({ opened: rows.length, batches: verify }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
