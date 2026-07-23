#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const rows = await query(
    `SELECT id, institution_name, institution_code, postal_address, phone, email
     FROM institutions
     WHERE institution_code = '043/CS/001'
        OR LOWER(institution_name) LIKE '%wanyama%'
        OR LOWER(institution_name) LIKE '%wanyama primary%'
        OR (LOWER(institution_name) LIKE '%primary%' AND LOWER(institution_name) LIKE '%junior%' AND LOWER(institution_name) LIKE '%wany%')
        OR LOWER(postal_address) LIKE '%40305%'
     ORDER BY id LIMIT 50`
  );
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
