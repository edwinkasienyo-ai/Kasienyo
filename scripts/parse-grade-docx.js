"use strict";

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

function readDocx(filePath) {
  const tmp = path.join(require("os").tmpdir(), `docx-parse-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  fs.mkdirSync(tmp, { recursive: true });
  const zipCopy = path.join(tmp, "file.zip");
  fs.copyFileSync(filePath, zipCopy);
  execSync(
    `powershell -NoProfile -Command "Expand-Archive -LiteralPath '${zipCopy.replace(/'/g, "''")}' -DestinationPath '${tmp.replace(/'/g, "''")}' -Force"`,
    { stdio: "pipe" }
  );
  const xml = fs.readFileSync(path.join(tmp, "word", "document.xml"), "utf8");
  const paras = xml.split(/<w:p[\s>]/).slice(1).map((chunk) => {
    return [...chunk.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
  }).filter((p) => String(p || "").trim());
  return paras;
}

const grades = process.argv.slice(2).length ? process.argv.slice(2) : ["7", "8", "9"];
grades.forEach((g) => {
  const file = path.join("C:", "Users", "PSC-0013", "Downloads", `GRADE ${g}.docx`);
  console.log(`=== GRADE ${g} ===`);
  if (!fs.existsSync(file)) {
    console.log("MISSING:", file);
    return;
  }
  const paras = readDocx(file);
  paras.forEach((p) => console.log(p));
  console.log("");
});
