#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
query(`SELECT id, batch_number, grade, term, exam_session, status FROM exam_batch_numbers WHERE institution_id=3 ORDER BY id DESC LIMIT 30`)
  .then((rows) => { console.log(JSON.stringify(rows, null, 2)); process.exit(0); })
  .catch((e) => { console.error(e); process.exit(1); });
