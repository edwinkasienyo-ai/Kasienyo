"use strict";

/**
 * Renders PDF pages to PNG (no Python required). Uses pdf-img-convert.
 * npm run extract:pretechnical-pdf-images
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "QuestionBank", "Pre-Technical-Studies", "_pdf-assets");

const PDFS = [
  { grade: "Grade 7", file: "C:\\Users\\PSC-0013\\Desktop\\Grade 7.pdf" },
  { grade: "Grade 8", file: "C:\\Users\\PSC-0013\\Desktop\\Grade 8 Pre.pdf" },
  { grade: "Grade 9", file: "C:\\Users\\PSC-0013\\Desktop\\Grade 9 Pre.pdf" }
];

async function main() {
  let convert;
  try {
    convert = require("pdf-img-convert");
  } catch {
    console.error("Install first: npm install pdf-img-convert --save-dev");
    process.exit(1);
  }

  for (const { grade, file } of PDFS) {
    if (!fs.existsSync(file)) {
      console.warn("Skip (missing):", file);
      continue;
    }
    const outDir = path.join(ROOT, grade, "pages");
    fs.mkdirSync(outDir, { recursive: true });
    console.log(`Rendering ${grade} …`);
    const maxPages = Number(process.env.PDF_MAX_PAGES || 40);
    const images = await convert.convert(file, {
      width: 1100,
      base64: true,
      page_numbers: Array.from({ length: maxPages }, (_, i) => i + 1)
    });
    let saved = 0;
    images.forEach((b64, idx) => {
      if (!b64) return;
      const page = idx + 1;
      const buf = Buffer.from(b64, "base64");
      fs.writeFileSync(path.join(outDir, `page-${String(page).padStart(4, "0")}.png`), buf);
      saved++;
    });
    console.log(`  ${grade}: ${saved} page images → ${outDir}`);
  }
  console.log("\nDone. Run: npm run generate:pretechnical-bank:append");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
