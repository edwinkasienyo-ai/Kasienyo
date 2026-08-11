#!/usr/bin/env node
"use strict";
/**
 * Normalize learner gender (Male/Female) for Joel Omino (3) and Wanyama (4).
 * Uses first-name heuristics for blank/invalid values only.
 * Usage: node scripts/fix-learner-gender-joel-wanyama.js [--dry-run]
 */
require("dotenv").config();
const { query } = require("../src/config/db");

const INSTITUTIONS = [
  Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3),
  Number(process.env.WANYAMA_INSTITUTION_ID || 4)
];
const DRY = process.argv.includes("--dry-run");

const FEMALE_FIRST = new Set([
  "MARY", "MARIA", "MARTHA", "MARGARET", "GRACE", "FAITH", "HOPE", "RUTH", "ROSE", "RACHEL",
  "REBECCA", "SARAH", "SANDRA", "SHARON", "SUSAN", "SYLVIA", "NAOMI", "NANCY", "NICOLE",
  "BRAVIA", "BERYL", "BETTY", "BEATRICE", "BRENDA", "BRIDGET", "CAROL", "CAROLINE", "CAROLYN",
  "CHRISTINE", "CHRISTINA", "CYNTHIA", "CATHERINE", "DORCAS", "DORINE", "DOREEN", "DOROTHY",
  "DIANA", "DEBORAH", "DELPHINE", "DAMARIS", "ELIZABETH", "EMMA", "ESTHER", "EVELYN", "EVELINE",
  "FLORENCE", "GLORIA", "GLADYS", "GERTRUDE", "GIFT", "HELEN", "HELENA", "HILDA", "IRENE", "IRIS",
  "IMELDA", "IMMACULATE", "JANET", "JANICE", "JENNIFER", "JUDITH", "JUDY", "JACKLINE", "JACKLYN",
  "JANE", "JANET", "JULIA", "JULIANA", "JULIE", "JOY", "JOYCE", "KEVINE", "KEILA", "KEYLA", "KELLY",
  "LINDA", "LIZ", "LIZI", "LUCY", "MAUREEN", "MAURINE", "MARION", "MELISSA", "MERCY", "MICHELLE",
  "MILKA", "MILLICENT", "MIRIAM", "MONICA", "NATASHA", "NATALIE", "PATRICIA", "PAULINE", "PENINA",
  "PENNY", "PHOEBE", "PRISCILLA", "QUEEN", "QUINTER", "REGINA", "RITA", "ROSELINE", "ROSELYN",
  "STELLA", "TABITHA", "TERESA", "TRACY", "VALERIE", "VELMA", "VERA", "VERONICA", "VICTORIA",
  "VIDAH", "VONIA", "WENDY", "WINNIE", "YVONNE", "ZAINAB", "ZIPPORAH",
  "ACHIENG", "AKINYI", "ATIANO", "ADHIAMBO", "ANYANGO", "AKOTH", "ATIENO", "AWUOR", "BABRA",
  "BARBRA", "BERNICE", "CONCEPTA", "EMMACULATE", "JASMINE", "JESINTER", "JUSTINE", "MERITA",
  "MITCHELLE", "MOVESTER", "PHRAIZIA", "PHREZIAH", "PHRASIA", "RAVIA", "SANDRRA", "SHERYL",
  "TREEZAH", "VICTORIN", "WITNEY", "AVRIL", "AGOROT", "AGOROL", "FABRIGAS", "FIDELIS", "GRANIS",
  "MORAA", "VAILARY", "YODAR", "ESMENTER", "EVERLYN", "FLOVIA", "GLORIOUS", "HAZARIA", "LEAH",
  "LEILA", "JOAN"
]);

const MALE_FIRST = new Set([
  "JOHN", "JAMES", "JOSEPH", "PETER", "PAUL", "DAVID", "DANIEL", "MICHAEL", "MARK", "MATTHEW",
  "ANDREW", "ANTHONY", "BRIAN", "BENSON", "CHARLES", "CHRISTOPHER", "COLLINS", "DENNIS", "EDWIN",
  "EMMANUEL", "ERIC", "EVANS", "FELIX", "FRANCIS", "FRANK", "FRED", "GEORGE", "GABRIEL", "GODWIN",
  "HENRY", "HARRISON", "ISAAC", "IVAN", "JACKSON", "JACOB", "JARED", "JASON", "JEFF", "JEREMIAH",
  "JESSE", "JIM", "JOEL", "JONATHAN", "JOSHUA", "JULIUS", "JUSTIN", "KEN", "KENNETH", "KEVIN",
  "KELVIN", "KENNEDY", "LAWRENCE", "LEON", "LEWIS", "LUCAS", "LUKE", "MARTIN", "MAURICE", "MAXWELL",
  "MOSES", "MUTUKU", "NICHOLAS", "NICK", "NOAH", "NORMAN", "OBED", "ODHIAMBO", "OKOTH", "OLIVER",
  "OMONDI", "ONyANGO", "OSCAR", "OSCAR", "PATRICK", "PHILIP", "RAYMOND", "RICHARD", "ROBERT",
  "RONALD", "ROY", "SAMUEL", "SIMON", "STEPHEN", "STEVEN", "TIMOTHY", "TONY", "VICTOR", "VINCENT",
  "WALTER", "WILLIAM", "WILSON", "WESLEY", "XAVIER", "YUSUF", "ZACHARY", "ALLAN", "ARTHUR", "BEN",
  "CALVIN", "CLIFFORD", "CYRUS", "DUNCAN", "ELIJAH", "EMMANUEL", "EUGENE", "FESTUS", "GILBERT",
  "GORDON", "GRAHAM", "HILLARY", "HUMPHREY", "IAN", "JAPHET", "JEROME", "JOB", "JONAH", "JORDAN",
  "KAMAU", "KIPCHUMBA", "KIPKORIR", "KIPLAGAT", "KIPNGENO", "KIPRUTO", "KIPTOO", "KIPYEGON",
  "LABAN", "LAMECK", "LAWRENCE", "LEVI", "LIONEL", "LUCAS", "MAURICE", "MESHACK", "MILLER", "MUTAI",
  "MUTUA", "MWANGI", "NDUNGU", "NELSON", "NGUGI", "NICHOLAS", "NJERI", "NJOROGE", "NYAMWEYA",
  "OBED", "OBRIEN", "ODHIAMBO", "ODONGO", "OKELLO", "OKOTH", "OKUMU", "OLIVER", "OMARI", "OMONDI",
  "ONYANGO", "OTHIENO", "OTIENo", "OWINO", "PATRICK", "PETER", "PHILIP", "RAPHAEL", "RAYMOND",
  "REUBEN", "RICHARD", "ROBERT", "ROGERS", "RONALD", "ROY", "RUTHERFORD", "SAMUEL", "SIMON",
  "STANLEY", "STEPHEN", "STEVEN", "TIMOTHY", "TONY", "TREVOR", "VICTOR", "VINCENT", "WALTER",
  "WESLEY", "WILFRED", "WILLIAM", "WILSON", "XAVIER", "YUSUF", "ZACHARY", "ZEPHANIAH"
]);

function normalizeGender(raw) {
  const g = String(raw || "").trim().toLowerCase();
  if (g === "male" || g === "m" || g === "boy" || g === "boys") return "Male";
  if (g === "female" || g === "f" || g === "girl" || g === "girls") return "Female";
  return null;
}

function inferFromName(fullName) {
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  const first = parts[0].toUpperCase().replace(/[^A-Z]/g, "");
  if (FEMALE_FIRST.has(first)) return "Female";
  if (MALE_FIRST.has(first)) return "Male";
  return null;
}

async function main() {
  console.log(`=== Fix learner gender (Joel Omino + Wanyama) ${DRY ? "[DRY RUN]" : ""} ===`);
  let updated = 0;
  let skipped = 0;
  let alreadyOk = 0;

  for (const instId of INSTITUTIONS) {
    const rows = await query(
      `SELECT id, full_name, first_name, gender FROM learners WHERE institution_id = ? ORDER BY id`,
      [instId]
    );
    console.log(`Institution ${instId}: ${rows.length} learners`);
    for (const row of rows) {
      const current = normalizeGender(row.gender);
      if (current) {
        if (current !== row.gender) {
          if (!DRY) {
            await query(`UPDATE learners SET gender = ? WHERE id = ?`, [current, row.id]);
          }
          updated++;
        } else {
          alreadyOk++;
        }
        continue;
      }
      const inferred = inferFromName(row.first_name || row.full_name);
      if (!inferred) {
        skipped++;
        continue;
      }
      if (!DRY) {
        await query(`UPDATE learners SET gender = ? WHERE id = ?`, [inferred, row.id]);
      }
      updated++;
    }
  }

  console.log(`Done. Updated/normalized: ${updated}, already OK: ${alreadyOk}, could not infer: ${skipped}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
