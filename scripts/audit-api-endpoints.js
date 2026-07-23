"use strict";
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const dash = fs.readFileSync(path.join(root, "public/dashboard.js"), "utf8");
const app = fs.readFileSync(path.join(root, "src/app.js"), "utf8");
const jsDir = path.join(root, "public/js");
const extra = fs.readdirSync(jsDir).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(path.join(jsDir, f), "utf8")).join("\n");
const corpus = dash + "\n" + extra;
const re = /["'](\/api\/[^"'?]+)/g;
const eps = new Set();
let m;
while ((m = re.exec(corpus))) {
  eps.add(m[1].split("?")[0].replace(/\/$/, ""));
}
const missing = [...eps].filter((e) => !app.includes(e)).sort();
console.log("Frontend API refs:", eps.size);
console.log("Missing in app.js:", missing.length);
missing.forEach((e) => console.log(e));
