#!/usr/bin/env node
"use strict";
/**
 * Seed approved public_resource_library rows — full grade × learning-area matrix.
 * Safe to re-run — skips titles that already exist.
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const paths = require("../config/paths");
const { buildCatalogEntries } = require("./data/public-resource-catalog-matrix");

const uploadDir = path.join(paths.resolveStorageRoot(), "public-resources");
const SAMPLES = buildCatalogEntries("2026");

async function main() {
  if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

  let inserted = 0;
  let skipped = 0;

  for (const sample of SAMPLES) {
    const exists = await query(
      `SELECT id FROM public_resource_library WHERE title = ? LIMIT 1`,
      [sample.title]
    );
    if (exists.length) {
      skipped += 1;
      continue;
    }

    const absFile = path.join(uploadDir, sample.file_name);
    if (!fs.existsSync(absFile)) {
      const body = `${sample.title}\n\n${sample.description}\n\nTHE-IMIS Public Resource Library.\n`;
      fs.writeFileSync(absFile, body, "utf8");
    }
    const relPath = path.join("public-resources", sample.file_name);

    await query(
      `INSERT INTO public_resource_library
        (resource_type, document_subtype, title, description, file_path, file_name, mime_type, file_size,
         price_kes, grade, learning_area, term, academic_year, is_approved, approved_at, download_count)
       VALUES (?, ?, ?, ?, ?, ?, 'text/plain', ?, ?, ?, ?, ?, ?, 1, NOW(), ?)`,
      [
        sample.resource_type,
        sample.document_subtype || null,
        sample.title,
        sample.description,
        relPath,
        sample.file_name,
        fs.statSync(absFile).size,
        sample.price_kes ?? 0,
        sample.grade,
        sample.learning_area,
        sample.term,
        sample.academic_year,
        Math.floor(Math.random() * 25)
      ]
    );
    inserted += 1;
  }

  const total = await query(`SELECT COUNT(*) AS c FROM public_resource_library WHERE is_approved = 1`);
  console.log(JSON.stringify({
    catalog_size: SAMPLES.length,
    inserted,
    skipped,
    approved_total: Number(total[0]?.c || 0)
  }, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
