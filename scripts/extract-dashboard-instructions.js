const fs = require("fs");
const path = require("path");

const md = fs.readFileSync(
  "c:/Users/PSC-0013/Downloads/IMIS_DASHBOARD_CURSOR_INSTRUCTIONS.md",
  "utf8"
);
const root = path.join(__dirname, "..", "public");

function extractBlock(afterMarker, lang) {
  const i = md.indexOf(afterMarker);
  if (i < 0) return null;
  const fence = "```" + lang;
  const start = md.indexOf(fence, i);
  if (start < 0) return null;
  const contentStart = start + fence.length + 1;
  const end = md.indexOf("```", contentStart);
  return md.slice(contentStart, end);
}

function write(rel, content) {
  if (!content) {
    console.warn("SKIP (missing):", rel);
    return;
  }
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content.trim() + "\n");
  console.log("WROTE:", rel, content.length, "chars");
}

write("css/dashboard-themes.css", extractBlock("### File: `css/dashboard-themes.css`", "css"));
write("css/dashboard-widgets.css", extractBlock("### File: `css/dashboard-widgets.css`", "css"));

const dataBlock = extractBlock("### File: `js/dashboard-data.js`", "javascript");
write("js/dashboard-data.js", dataBlock);

write("js/dashboard-charts.js", extractBlock("### File: `js/dashboard-charts.js`", "javascript"));
write("js/dashboard-institution.js", extractBlock("### File: `js/dashboard-institution.js`", "javascript"));
write("js/dashboard-teacher.js", extractBlock("### File: `js/dashboard-teacher.js`", "javascript"));
write("js/dashboard-tsc.js", extractBlock("### File: `js/dashboard-tsc.js`", "javascript"));
write("js/dashboard-moe.js", extractBlock("### File: `js/dashboard-moe.js`", "javascript"));
write("js/dashboard-parent.js", extractBlock("### File: `js/dashboard-parent.js`", "javascript"));

const loaderStart = md.indexOf("const IMIS_DASHBOARD_LOADER = {");
const loaderEnd = md.indexOf(
  "document.addEventListener('DOMContentLoaded', () => IMIS_DASHBOARD_LOADER.init());",
  loaderStart
);
if (loaderStart >= 0 && loaderEnd >= 0) {
  write(
    "js/dashboard-loader.js",
    md.slice(
      loaderStart,
      loaderEnd + "document.addEventListener('DOMContentLoaded', () => IMIS_DASHBOARD_LOADER.init());".length
    )
  );
}
