"use strict";
const fs = require("fs");
const path = require("path");
const file = path.join(__dirname, "..", "src", "app.js");
let s = fs.readFileSync(file, "utf8");
s = s.replace(/\$\{code\}\s*[^\$]+\s*\$\{town/g, "${code} - ${town");
fs.writeFileSync(file, s);
console.log("Fixed postal labels in app.js");
