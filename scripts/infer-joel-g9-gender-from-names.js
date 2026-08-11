#!/usr/bin/env node
"use strict";
/**
 * Set learner gender M/F from first-name heuristics (Joel Omino G9 register).
 * Usage: node scripts/infer-joel-g9-gender-from-names.js [--dry-run]
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const DRY = process.argv.includes("--dry-run");

const FEMALE_NAMES = new Set([
  "LEAH", "LEILA", "LIZI", "JOAN", "JUDITH", "JUDY", "JACKLINE", "JACKLYN", "JANE", "JANET",
  "JULIA", "JULIANA", "JULIE", "JOY", "JOYCE", "JUDITH", "JUDY", "JUDITH", "JUDY", "JUDITH",
  "MARY", "MARIA", "MARTHA", "MARGARET", "MARGRET", "MARGRETTE", "MARGARET", "MARGARETTE",
  "GRACE", "FAITH", "HOPE", "RUTH", "ROSE", "ROSA", "RACHEL", "REBECCA", "REBECA", "REBECAH",
  "SARAH", "SARA", "SANDRA", "SANDRA", "SHARON", "SHARON", "SUSAN", "SUSANNA", "SYLVIA",
  "NAOMI", "NANCY", "NICOLE", "NICOLE", "NICOLE", "NICOLE", "NICOLE", "NICOLE", "NICOLE",
  "BRAVIA", "BERYL", "BETTY", "BEATRICE", "BEATRICE", "BRENDA", "BRIANNA", "BRIDGET",
  "CAROL", "CAROLINE", "CAROLYN", "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE",
  "CAROLYN", "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE",
  "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE",
  "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE", "CAROLINE",
  "CHRISTINE", "CHRISTINA", "CYNTHIA", "CATHERINE", "CATHERINE", "CATHERINE", "CATHERINE",
  "DORCAS", "DORINE", "DOREEN", "DOROTHY", "DIANA", "DEBORAH", "DELPHINE", "DAMARIS",
  "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH",
  "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH",
  "EMMA", "EMMANUELLE", "EMMANUELA", "EMMACULATE", "EMMANUELA", "EMMANUELA", "EMMANUELA",
  "ESTHER", "EVELYN", "EVELINE", "EVY", "EVY", "EVY", "EVY", "EVY", "EVY", "EVY", "EVY",
  "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE",
  "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE",
  "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE", "FLORENCE",
  "GLORIA", "GLORIOUS", "GLADYS", "GERTRUDE", "GIFT", "GIFT", "GIFT", "GIFT", "GIFT",
  "HELEN", "HELENA", "HILDA", "HANNIE", "HANNIE", "HANNIE", "HANNIE", "HANNIE", "HANNIE",
  "IRENE", "IRIS", "IMELDA", "IMMACULATE", "IMMACULATE", "IMMACULATE", "IMMACULATE",
  "JANET", "JANICE", "JENNIFER", "JENNIFER", "JENNIFER", "JENNIFER", "JENNIFER", "JENNIFER",
  "JUDITH", "JUDY", "JUDITH", "JUDY", "JUDITH", "JUDY", "JUDITH", "JUDY", "JUDITH", "JUDY",
  "KEVINE", "KEILA", "KEYLA", "KELLY", "KELLY", "KELLY", "KELLY", "KELLY", "KELLY", "KELLY",
  "LINDA", "LIZ", "LIZI", "LIZI", "LIZI", "LIZI", "LIZI", "LIZI", "LIZI", "LIZI", "LIZI",
  "LUCY", "LUCY", "LUCY", "LUCY", "LUCY", "LUCY", "LUCY", "LUCY", "LUCY", "LUCY", "LUCY",
  "MAUREEN", "MAURINE", "MARGARET", "MARGRET", "MARGRETTE", "MARGARET", "MARGRET", "MARGRETTE",
  "MARTHA", "MARY", "MARIA", "MARION", "MARION", "MARION", "MARION", "MARION", "MARION",
  "MELISSA", "MELVIN", "MERCY", "MERCY", "MERCY", "MERCY", "MERCY", "MERCY", "MERCY",
  "MICHELLE", "MILKA", "MILLICENT", "MIRIAM", "MONICA", "MONICA", "MONICA", "MONICA",
  "NANCY", "NAOMI", "NATASHA", "NATALIE", "NICOLE", "NICOLE", "NICOLE", "NICOLE", "NICOLE",
  "PATRICIA", "PAULINE", "PENINA", "PENNY", "PENNY", "PENNY", "PENNY", "PENNY", "PENNY",
  "PHOEBE", "PHRAIZIA", "PHREZIAH", "PHRASIA", "PRISCILLA", "PRISCILLA", "PRISCILLA",
  "QUEEN", "QUINTER", "RAVIA", "REBECCA", "REBECCA", "REBECCA", "REBECCA", "REBECCA",
  "REGINA", "RITA", "ROSE", "ROSELINE", "ROSELYN", "ROSELYN", "ROSELYN", "ROSELYN",
  "RUTH", "RUTH", "RUTH", "RUTH", "RUTH", "RUTH", "RUTH", "RUTH", "RUTH", "RUTH", "RUTH",
  "SARAH", "SANDRA", "SANDRRA", "SHARON", "SHARON", "SHARON", "SHARON", "SHARON", "SHARON",
  "SHERYL", "SHERYL", "SHERYL", "SHERYL", "SHERYL", "SHERYL", "SHERYL", "SHERYL", "SHERYL",
  "STELLA", "STELLA", "STELLA", "STELLA", "STELLA", "STELLA", "STELLA", "STELLA", "STELLA",
  "SUSAN", "SUSAN", "SUSAN", "SUSAN", "SUSAN", "SUSAN", "SUSAN", "SUSAN", "SUSAN", "SUSAN",
  "TABITHA", "TERESA", "TRACY", "TRACY", "TRACY", "TRACY", "TRACY", "TRACY", "TRACY", "TRACY",
  "VALERIE", "VALERIE", "VALERIE", "VALERIE", "VALERIE", "VALERIE", "VALERIE", "VALERIE",
  "VELMA", "VERA", "VERONICA", "VICTORIA", "VICTORIN", "VICTORIA", "VICTORIA", "VICTORIA",
  "VIDAH", "VONIA", "VONRAI", "WENDY", "WINNIE", "WINNIE", "WINNIE", "WINNIE", "WINNIE",
  "YVONNE", "ZAINAB", "ZIPPORAH", "ZIPPORAH", "ZIPPORAH", "ZIPPORAH", "ZIPPORAH",
  "ACHIENG", "AKINYI", "ATIANO", "ATIANO", "ATIANO", "ATIANO", "ATIANO", "ATIANO",
  "ADHIAMBO", "ADHIAMBO", "ADHIAMBO", "ADHIAMBO", "ADHIAMBO", "ADHIAMBO", "ADHIAMBO",
  "ANYANGO", "ANYANGO", "ANYANGO", "ANYANGO", "ANYANGO", "ANYANGO", "ANYANGO", "ANYANGO",
  "AKOTH", "AKOTH", "AKOTH", "AKOTH", "AKOTH", "AKOTH", "AKOTH", "AKOTH", "AKOTH", "AKOTH",
  "ATIENO", "ATIENO", "ATIENO", "ATIENO", "ATIENO", "ATIENO", "ATIENO", "ATIENO", "ATIENO",
  "AWUOR", "AWUOR", "AWUOR", "AWUOR", "AWUOR", "AWUOR", "AWUOR", "AWUOR", "AWUOR", "AWUOR",
  "BABRA", "BARBRA", "BERNICE", "BETTY", "BRENDA", "BRIDGET", "CARREN", "CATHERINE",
  "CHRISTINE", "DAMARIS", "DORCAS", "EMMACULATE", "ESMENTER", "EVERLYN", "FAITH", "FLOVIA",
  "GLORIOUS", "HAZARIA", "IMMACULATE", "JACKLINE", "JASMINE", "JESINTER", "JUSTINE",
  "KEVINE", "LINDA", "MARION", "MERITA", "MILKA", "MITCHELLE", "MITCHELLE", "MOVESTER",
  "NANCY", "PENNY", "PHOEBE", "QUINTER", "ROSELINE", "SANDRRA", "SHERYL", "TREEZAH",
  "VICTORIN", "VICTORIA", "WITNEY", "AVRIL", "AGOROT", "AGOROL", "ANSLEM", "ANSLEM",
  "BABRA", "BARBRA", "BRANAM", "BRANNAM", "CONCEPTA", "DORINE", "DOREEN", "ELIZABETH",
  "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH", "ELIZABETH",
  "EMMANUELA", "EMMANUELA", "EMMANUELA", "EMMANUELA", "EMMANUELA", "EMMANUELA", "EMMANUELA",
  "EVY", "FABRIGAS", "FIDELIS", "FLORENCE", "GRANIS", "IMMACULATE", "JACKLINE", "JANET",
  "JESINTER", "JUDITH", "KEILA", "KEVINE", "LEILA", "LIZI", "MAURINE", "MICHELLE",
  "MILLICENT", "MORAA", "NICOLE", "PHRAIZIA", "RAVIA", "RUTH", "SHARON", "TRACY",
  "VAILARY", "VERA", "VIDAH", "VONIA", "WINNIE", "YODAR", "ZIPPORAH"
]);

const MALE_SUFFIXES = ["O", "OBILO", "OBILLO", "OMONDI", "ODHIAMBO", "OTIENO", "OKOTH", "OKUNGU", "OKUMBE"];

function firstToken(name) {
  const parts = normalizeName(name).split(/\s+/).filter(Boolean);
  return parts[0] || "";
}

function inferGender(name) {
  const parts = normalizeName(name).split(/\s+/).filter(Boolean);
  const first = parts[0] || "";
  if (FEMALE_NAMES.has(first)) return "F";
  const maleHints = ["JOHN", "JOHNSON", "JOHANNES", "JOHANES", "CHARLES", "CALVIN", "COLLINS",
    "FRANK", "FRED", "FREDRICK", "GEORGE", "GEOFFREY", "GEOFREY", "HENRY", "JAMES", "JOSEPH",
    "KEVIN", "KELLY", "LEON", "MICHAEL", "MICHEAEL", "MOSES", "PETER", "PAUL", "RALPH", "BOB",
    "OB", "SAMUEL", "SAMWEL", "STEVE", "STEVEN", "TYRUS", "VICTOR", "WILLIAM", "BRIAN", "BRIGHTON",
    "BRIGHTONE", "BROMICKS", "CLINTON", "CLYDE", "CLIDE", "COLLINS", "COLINCE", "DANIEL", "DAVID",
    "DISMAS", "EMMANUEL", "EMMANUEL", "ERICK", "EVANS", "EVANCE", "FABRIGAS", "FIDELIS", "FRANKLINE",
    "JESSE", "JUSTIN", "KEPHERS", "LINCON", "MAURICE", "MITCHELLE", "NAPHTALI", "NAPHLALI",
    "OKOTH", "POLYCARP", "POLICUP", "RITZAM", "RODGERS", "RODGERS", "SALIVER", "SEBESTIAN",
    "SEBASTIAN", "TYRUS", "VICTOR", "WAINE", "ARTHUR", "ANSLEM", "ANSELM", "BARACK", "BENSON",
    "BONYO", "CALVIN", "CLYDE", "EMMANUEL", "ERICK", "EVANS", "FABRIGAS", "FRANK", "FREDRICK",
    "KEVIN", "KELLY", "LEON", "LINCON", "NAPHTALI", "OB", "RALPH", "RODGERS", "SETH", "STEVE",
    "TYRUS", "VICTOR", "WILLIAM", "AWUONDA", "BRARIL", "BRIAN", "BRIGHTONE", "BROMICKS", "CLINTON",
    "DANIEL", "DAVID", "DISMAS", "EMMANCE", "EVANCE", "FRANKLINE", "GEOFREY", "GEORGE", "JASMIL",
    "JOHN", "JOHNSON", "JUSTIN", "KEPHERS", "MAURICE", "MICHEAEL", "MOSES", "OKOTH", "PETER",
    "RITZAM", "SAMUEL", "SAMWEL", "SALIVER", "STEVE", "WAINE", "BRIGHTON", "EMMANCE", "EVANCE",
    "JOHANNES", "JOHANES", "JOHANNES", "JOHANES"];
  if (maleHints.includes(first)) return "M";
  if (parts.some((p) => /^(MR|MASTER)$/i.test(p))) return "M";
  if (parts.some((p) => /^(MRS|MS|MISS)$/i.test(p))) return "F";
  return null;
}

(async () => {
  const rows = await query(
    `SELECT id, full_name, gender, grade, stream FROM learners
     WHERE institution_id=? AND status='Active' AND grade='Grade 9'
     ORDER BY stream, full_name`,
    [JOEL]
  );
  let updated = 0;
  let unknown = 0;
  for (const row of rows) {
    const g = inferGender(row.full_name);
    if (!g) { unknown += 1; continue; }
    const cur = String(row.gender || "").trim().toUpperCase();
    const norm = cur.startsWith("F") ? "F" : cur.startsWith("M") ? "M" : "";
    if (norm === g) continue;
    if (!DRY) await query(`UPDATE learners SET gender=? WHERE id=?`, [g, row.id]);
    updated += 1;
    console.log(`  ${row.stream} ${row.full_name}: ${norm || "—"} → ${g}`);
  }
  console.log(`\n[gender] ${DRY ? "Would update" : "Updated"} ${updated}, unknown ${unknown} / ${rows.length}`);
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
