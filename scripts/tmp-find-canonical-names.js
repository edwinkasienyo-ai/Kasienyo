#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

(async () => {
  const names = ["BRANAM","BRIGHTONE","BRIGHTON","NAPHTALI","NAFTAL","VICTOR","NDEGE","VIDAH","WHITE","VIVIEN","ROZYL","LEILA","PAVINE","VIOLA","MARGARET","DIANA","VONIA","VEALER","IDAH","IOLA","ICTOR","RANNAM"];
  const rows = await query(
    `SELECT id, full_name, stream, admission_number, status FROM learners
     WHERE institution_id=3 AND grade='Grade 9' AND status='Active' ORDER BY stream, full_name`
  );
  const hit = rows.filter((r) => {
    const u = normalizeName(r.full_name);
    return names.some((n) => u.includes(n));
  });
  console.log(JSON.stringify(hit, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
