#!/usr/bin/env node
"use strict";
/**
 * Fix G9 learner gender from authority map + name inference (batch #56 context).
 * Usage: node scripts/apply-g9-gender-fix-batch56.js [--dry-run]
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const DRY = process.argv.includes("--dry-run");

const AUTHORITY = {
  "JOB OCHIENG": "M",
  "TRIZA AGUTU": "F",
  "SHERIL AKINYI": "F",
  "SHERYL CHRISTINE": "F",
  "WESLEY OMONDI": "M",
  "WESLEY FRANCIS": "M",
  "KELLY OGUTU": "F",
  "ALEXANDER PETER": "M",
  "ALEX OTIENO": "M",
  "JUDITH MORAA": "F",
  "HOPE GLORIA": "F",
  "BRAVIA NICOLE": "F",
  "ANGEL ATIENO": "F",
  "ANN LINCY": "F",
  "BABRA ATIENO": "F",
  "ASHLEY ADHIAMBO": "F",
  "ASHLEY TIM": "F"
};

const FEMALE_FIRST = new Set([
  "JUDITH", "TRIZA", "SHERIL", "SHERYL", "SHARON", "SHARLET", "SHANTEL", "HOPE", "GRACE", "FAITH",
  "MARY", "MARIA", "MONICA", "NAOMI", "NICOLE", "RUTH", "ROSE", "BRENDA", "BEATRICE", "BRAVIA",
  "CHELSEA", "CINDY", "DIANE", "ELIZABETH", "EMMY", "EUPHEMIA", "FLORENCE", "GLORIA", "GLORINE",
  "JOYCE", "JOAN", "JUDITH", "KELLY", "LAVENDER", "LEILA", "MARGARET", "MARIA", "PRINCESS", "RITA",
  "SELFRY", "SHALATE", "SYLVIA", "VICTORINE", "VIVIEN", "WINNIE", "WENDY", "ANN", "ANGEL", "ANGELA",
  "AGLINE", "ALISON", "AMELINA", "AVRIL", "BAHATI", "BENITA", "BERYL", "BLESSINGS", "BRIANA",
  "CHARLOTTE", "CHRISTINE", "DORINE", "EVERLINE", "EVY", "FAITH", "GLORY", "HILGARD", "IVET",
  "JENIFER", "JULIET", "KEILA", "KEYSHIA", "KIMBERLY", "LACRISHIAN", "MARION", "MARVEL", "MARY",
  "MAXMIRIAM", "MITCHEL", "NELLY", "PAULINE", "PHEMIA", "PRECIOUS", "RIHANA", "SHANTEL", "STACY",
  "TALIA", "TASHLEY", "TELMA", "VIOLET", "VIOLA", "VIDAH", "VONIA", "VIVIAN", "ANNABEL", "BABRA",
  "ASHLEY", "QUEENCY", "SHANEL", "SHENAN", "TAMIRA", "VALLARY", "WENDY", "FREZIA", "LAURA", "LIZZA"
]);

const MALE_FIRST = new Set([
  "JOB", "JOHANES", "JOHANNES", "DANIEL", "FRANK", "MIGUEL", "LEON", "BRIAN", "BRAVIN", "BRANNAM",
  "CLINTON", "COLLINS", "DAVID", "DENIS", "EMMANUEL", "ERICK", "ESAU", "EUGINE", "EVANS", "EVANCE",
  "FABRIGAS", "FIDEL", "FIDELIS", "FRANKLINE", "GEORGE", "HARUN", "HILLARY", "JACOB", "JAMES", "JIMMY",
  "JOHN", "JOSEPH", "JUSTUS", "KENNEDY", "KHAN", "LENOX", "LINCOLN", "MARK", "MICHAEL", "MIKE", "MARTIN",
  "NAFTALLY", "PAUL", "POLICUP", "RALPH", "BOB", "RONNY", "RYAN", "SAMUEL", "STANLEY", "TEDDY", "TIMOTHY",
  "VICTOR", "VINCENT", "WALTER", "WAYNE", "WILLIAM", "WESLEY", "ZADOCK", "ALEX", "ALEXANDER", "ALLAN",
  "ANSLEM", "ARION", "BEN", "BOAZ", "BYRON", "BYRONE", "CECIL", "CHRISTIAN", "CLEMENT", "EDWIN", "FREDRICK",
  "HEZZY", "JUSTINE", "MAXWELL", "RAYMOND", "ROONEY", "TOBBY", "ROMICK", "HAIL", "FERDINAND", "EZEKIEL",
  "DERICK", "DWAYNE", "CLYDE", "CHRIS", "CHRISPINE", "BRIGHTON", "ARNOLD", "CALVIN", "DISMAS", "GEORGE"
]);

function inferGender(name) {
  const parts = normalizeName(name).split(/\s+/).filter(Boolean);
  const first = parts[0] || "";
  if (AUTHORITY[normalizeName(name)]) return AUTHORITY[normalizeName(name)];
  if (FEMALE_FIRST.has(first)) return "F";
  if (MALE_FIRST.has(first)) return "M";
  return null;
}

(async () => {
  const rows = await query(
    `SELECT id, full_name, gender, stream FROM learners
     WHERE institution_id=? AND status='Active' AND grade='Grade 9' ORDER BY stream, full_name`,
    [JOEL]
  );
  let updated = 0;
  for (const row of rows) {
    const name = normalizeName(row.full_name);
    const g = AUTHORITY[name] || inferGender(row.full_name);
    if (!g) continue;
    const cur = String(row.gender || "").trim().toUpperCase();
    const norm = cur.startsWith("F") ? "F" : cur.startsWith("M") ? "M" : "";
    if (norm === g) continue;
    if (!DRY) await query(`UPDATE learners SET gender=? WHERE id=?`, [g, row.id]);
    updated += 1;
    console.log(`  ${row.stream} ${row.full_name}: ${norm || "—"} → ${g}`);
  }
  console.log(`\n[gender] ${DRY ? "Would update" : "Updated"} ${updated} / ${rows.length}`);
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
