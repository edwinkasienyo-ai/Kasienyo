#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");
const assets = "C:/Users/PSC-0013/.cursor/projects/c-Users-PSC-0013-Desktop-BASIC-EDUCATION/assets";
if (!fs.existsSync(assets)) {
  console.log("no assets dir");
  process.exit(0);
}
const files = fs.readdirSync(assets).filter((f) => /\.(png|jpg|jpeg)$/i.test(f));
console.log("total images:", files.length);
for (const f of files) {
  const st = fs.statSync(path.join(assets, f));
  console.log(st.mtime.toISOString().slice(0, 10), f.slice(0, 120));
}
