#!/usr/bin/env node
"use strict";
/** Seed one global institution_templates row for restore pentest. */
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const existing = await query(
    `SELECT id FROM institution_templates WHERE institution_id IS NULL LIMIT 1`
  );
  if (existing.length) {
    console.log(JSON.stringify({ seeded: false, id: existing[0].id }));
    process.exit(0);
  }
  const result = await query(
    `INSERT INTO institution_templates
      (institution_id, template_kind, title, format, storage_path, version, is_active, uploaded_by_user_id)
     VALUES (NULL, 'MERIT_LIST', 'Global Merit Layout (test seed)', 'PDF', '/uploads/institution-templates/global/seed-merit.pdf', 1, 1, NULL)`
  );
  console.log(JSON.stringify({ seeded: true, id: result.insertId }));
  process.exit(0);
})().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
