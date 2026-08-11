const fs = require("fs");

function extractTopLevelNames(filePath, startLine, endLine) {
  const lines = fs.readFileSync(filePath, "utf8").split("\n");
  const slice = lines.slice(startLine - 1, endLine);
  const names = new Set();

  const patterns = [
    /^\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/,
    /^\s*const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(?.*=>/,
    /^\s*const\s+([A-Za-z_$][\w$]*)\s*=\s*require\(/,
    /^\s*let\s+([A-Za-z_$][\w$]*)\s*=/,
    /^\s*const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:new\s+)?multer/
  ];

  const requireNames = new Set();

  slice.forEach((line) => {
    for (let i = 0; i < patterns.length; i++) {
      const p = patterns[i];
      const m = line.match(p);
      if (m) {
        if (i === 2) {
          requireNames.add(m[1]);
        } else {
          names.add(m[1]);
        }
        break;
      }
    }
  });

  return { names: [...names].sort(), requireNames: [...requireNames].sort() };
}

const [, , filePath, startLine, endLine] = process.argv;
if (!filePath || !startLine || !endLine) {
  console.error("Usage: node scripts/extract-top-level-names.js <file> <startLine> <endLine>");
  process.exit(1);
}
const result = extractTopLevelNames(filePath, Number(startLine), Number(endLine));
console.log("--- Top-level declarations (export these) ---");
console.log(result.names.join("\n"));
console.log("\n--- Local requires (keep at top of shared.js, do not export) ---");
console.log(result.requireNames.join("\n"));
console.log(`\n--- Count: ${result.names.length} names, ${result.requireNames.length} local requires ---`);
