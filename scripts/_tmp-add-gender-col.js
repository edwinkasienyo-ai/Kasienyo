#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  try {
    await query("ALTER TABLE teacher_profiles ADD COLUMN gender VARCHAR(16) NULL");
    console.log("gender column added");
  } catch (e) {
    console.log(e.message);
  }
  process.exit(0);
})();
