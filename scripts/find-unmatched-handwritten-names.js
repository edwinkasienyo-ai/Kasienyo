#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

const SEARCHES = [
  { sheet: "Derrick Gift", grade: "Grade 8", stream: "Orange", tokens: ["GIFT", "DERRICK"] },
  { sheet: "Derrrick Onsaire", grade: "Grade 8", stream: "Orange", tokens: ["ONSAIRE", "ONSARE"] },
  { sheet: "Fidel Andy", grade: "Grade 8", stream: "Orange", tokens: ["FIDEL", "ANDY"] },
  { sheet: "Fidel Castro", grade: "Grade 8", stream: "Orange", tokens: ["FIDEL", "CASTRO"] },
  { sheet: "Felix Hyden", grade: "Grade 8", stream: "Orange", tokens: ["FELIX", "HYDEN", "HAYDEN"] },
  { sheet: "Louise Charls", grade: "Grade 8", stream: "Orange", tokens: ["LOUISE", "CHARL"] },
  { sheet: "Nadra Hortalia", grade: "Grade 8", stream: "Orange", tokens: ["NADRA", "HORTAL"] },
  { sheet: "Olgah Mellany", grade: "Grade 8", stream: "Orange", tokens: ["OLGAH", "MELLAN"] },
  { sheet: "Trevis Omondi", grade: "Grade 8", stream: "Orange", tokens: ["TREVIS", "OMONDI"] },
  { sheet: "Holyfild Opondo", grade: "Grade 8", stream: "Blue", tokens: ["HOLY", "OPONDO"] },
  { sheet: "Isaya Ogola", grade: "Grade 8", stream: "Blue", tokens: ["ISAYA", "OGOLA"] },
  { sheet: "Loreen Myangasi", grade: "Grade 8", stream: "Blue", tokens: ["LOREEN", "MYANGASI"] },
  { sheet: "Maryanne Whitney", grade: "Grade 8", stream: "Blue", tokens: ["MARYANNE", "WHITNEY"] },
  { sheet: "Avril Carte", grade: "Grade 9", stream: "Yellow", tokens: ["AVRIL", "CARTE", "CARTER"] },
  { sheet: "Agarot Mou", grade: "Grade 9", stream: "Yellow", tokens: ["AGAROT", "MOU"] },
  { sheet: "Doreen Ochuodho", grade: "Grade 9", stream: "Yellow", tokens: ["DOREEN", "OCHUODHO", "OCHUOD"] },
  { sheet: "Doreen Okoth", grade: "Grade 9", stream: "Yellow", tokens: ["DOREEN", "OKOTH"] },
  { sheet: "Mitchelle Khandy", grade: "Grade 9", stream: "Yellow", tokens: ["MITCHELL", "KHANDY", "KHANDY"] },
  { sheet: "Bramy Waren", grade: "Grade 9", stream: "Orange", tokens: ["BRAMY", "WAREN", "BRIAN"] },
  { sheet: "France Osana", grade: "Grade 9", stream: "Orange", tokens: ["FRANCE", "OSANA"] },
  { sheet: "Kevin Oloth", grade: "Grade 9", stream: "Orange", tokens: ["KEVIN", "OLOTH", "OLOTH"] },
  { sheet: "Leilo Davine", grade: "Grade 9", stream: "Orange", tokens: ["LEILO", "DAVINE", "LEILA"] },
  { sheet: "Magret Joel", grade: "Grade 9", stream: "Orange", tokens: ["MAGRET", "JOEL", "MARGARET"] },
  { sheet: "Nadra Hortalia broad", grade: "Grade 8", stream: "Orange", tokens: ["NADRA", "HORTAL", "HORTALIA", "NADIA"] },
  { sheet: "Olgah Mellany broad", grade: "Grade 8", stream: "Orange", tokens: ["OLGA", "MELLAN", "MELANY", "OLGAH"] },
  { sheet: "Holyfild broad", grade: "Grade 8", stream: "Blue", tokens: ["HOLY", "HOLIF", "OPONDO", "HOLYF"] },
  { sheet: "Isaya broad", grade: "Grade 8", stream: "Blue", tokens: ["ISAYA", "OGOLA", "ISAI"] },
  { sheet: "Loreen broad", grade: "Grade 8", stream: "Blue", tokens: ["LOREEN", "MYANGASI", "LORINE"] },
  { sheet: "Agarot broad", grade: "Grade 9", stream: "Yellow", tokens: ["AGAR", "AGAROT", "MOU"] },
  { sheet: "Doreen Ochuodho broad", grade: "Grade 9", stream: "Yellow", tokens: ["DOREEN", "OCHUOD", "OCHUODHO", "OCHUDO"] },
  { sheet: "Doreen Okoth broad", grade: "Grade 9", stream: "Yellow", tokens: ["DOREEN", "OKOTH"] },
  { sheet: "Mitchelle broad", grade: "Grade 9", stream: "Yellow", tokens: ["MITCHELL", "KHANDY", "KHAND", "MICHELLE"] },
  { sheet: "Bramy broad", grade: "Grade 9", stream: "Orange", tokens: ["BRAM", "BRIAN", "WAREN", "WARREN"] },
  { sheet: "France Osana broad", grade: "Grade 9", stream: "Orange", tokens: ["FRANCE", "OSANA", "FRANC"] },
  { sheet: "Kevin Oloth broad", grade: "Grade 9", stream: "Orange", tokens: ["KEVIN", "OLOTH", "KEVINE", "OINDO"] }
];

(async () => {
  for (const s of SEARCHES) {
    const rows = await query(
      `SELECT id, full_name, grade, stream FROM learners
       WHERE institution_id=3 AND grade=? AND stream=?`,
      [s.grade, s.stream]
    );
    const hits = rows.filter((r) => {
      const u = r.full_name.toUpperCase();
      return s.tokens.some((t) => u.includes(t));
    });
    console.log(`\n${s.sheet} (${s.grade} ${s.stream}):`);
    if (!hits.length) console.log("  (no hits)");
    hits.slice(0, 6).forEach((h) => console.log(`  -> ${h.full_name} [id=${h.id}]`));
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
