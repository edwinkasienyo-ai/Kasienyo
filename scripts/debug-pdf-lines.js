#!/usr/bin/env node
"use strict";
const fs = require("fs");
const pdf = require("pdf-parse");

(async () => {
  const buf = fs.readFileSync("C:/Users/PSC-0013/Downloads/GRADE NINE HEADSTART TERM 2 2026.pdf");
  const d = await pdf(buf);
  const names = ["DANIEL PHILIP", "SHERIL AKINYI", "FIDELIS OMULO", "WILLIAM ONYANGO"];
  for (const name of names) {
    const re = new RegExp(`[BYOV][A-Z\\s\\-']*${name.replace(/\s+/g, "\\s+")}\\d+`, "i");
    const m = d.text.match(re);
    console.log(name, "=>", m ? m[0] : "NOT FOUND");
    if (m) {
      const digits = m[0].replace(/^[^0-9]+/, "").replace(/^[BYOV]+/i, "");
      const full = m[0].match(/\d+$/)?.[0];
      console.log("  digits:", full, "len:", full?.length);
    }
  }
})();
