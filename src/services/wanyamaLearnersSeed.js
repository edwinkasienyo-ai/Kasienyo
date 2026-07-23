"use strict";

const fs = require("fs");
const path = require("path");
const { query } = require("../config/db");
const { filterRowByTableColumns } = require("../utils/tableColumns");
const profileSvc = require("./institutionProfileService");

const WANYAMA_LEARNERS = {
  "Grade 7": [
    "BRIAN CHRIS",
    "JOHN KERICKS",
    "JOHNSON OGUTU",
    "ASHA KENNETH",
    "STEVE BIKO",
    "CLINTON ODHIAMBO",
    "GEORGE ORWA",
    "JOHN JACKUIL",
    "GEOFREY ONYANGO",
    "WAINE ZACKY",
    "BRIGHTONE MAGAMBO",
    "JOHN TREVOR",
    "ASHLEY EVANS",
    "SAMUEL BRANDON",
    "MAURICE OTIENO",
    "RITZAM ISAIAH",
    "BRARIL MILTON",
    "FRANKLINE ODHIAMBO",
    "MOSES OKOTH",
    "MICHEAEL ONYANGO",
    "BROMICKS ODHIAMBO",
    "JASMIL JEREMY",
    "DORCAS AKEYO",
    "SHERYL ANYANGO",
    "MARION AKOTH",
    "MOVESTER CLARY",
    "BERYL SHERYL",
    "FLOVIA AKOTH",
    "VICTORIN ATIENO",
    "TREEZAH ACHIENG",
    "CHRISTINE ATIENO",
    "EMMACULATE ATIENO",
    "ROSELINE ANYANGO",
    "VICTORIA ANYANGO",
    "BEYONCE AKINYI",
    "MELVIN FAVOUR",
    "LINDA SHANNEL",
    "JOY ASHLEY MUHENGE",
    "NANCY ABONG'O",
    "VELMA DOAN",
    "CARREN HEZZLINE",
    "FAITH ADRA",
    "JOY FABIOLA"
  ],
  "Grade 8": [
    "SAMWEL ONYANGO",
    "BRIGHTON ASHLEYCOLE",
    "EMMANCE OTIENO",
    "SALIVER ODHIAMBO",
    "EVANCE ONYANYO",
    "PETER OTIENO",
    "KEPHERS OCHIENG",
    "DISMAS OLUOCH",
    "OKOTH VELMA",
    "GLORIOUS FEIZA",
    "EURELIA OKUMBE",
    "HAZARIA BAN OKELLO",
    "PENNY ODIRA",
    "MERITA OBURU",
    "ESMENTER ODIDA",
    "DAVID OTIENO",
    "DANIEL OTIENO",
    "WITNEY MAGDALENE",
    "JUSTIN MESHACK",
    "JOHN FINLEY",
    "JACKLINE ATIENO",
    "MILKA ACHIENG",
    "SANDRRA VIOLA",
    "QUINTER VELMA",
    "EVERLYN AOKO",
    "JUNIOUR WASHINGTON",
    "MARION ADHIAMBO",
    "FIDEL CASTRO",
    "FELIX OKOMO",
    "GERISSON JUMA",
    "EPHY AUMA",
    "STANLEY OPIYO",
    "WAINE ROONEY",
    "DAVID OCHANDA",
    "IRENE ANYANGO",
    "STEPHANE MIDEVA",
    "WILLIAM CHUCHU",
    "MARTIN ONYANGO"
  ],
  "Grade 9": [
    "Roselyne Adhiambo",
    "JANE AKINYI",
    "JANE SHELDER",
    "AURELIA ACHIENG",
    "WEAVENEY ANNE",
    "DORCAS ATIENO",
    "DEBRA OLGA",
    "SHERYL ACHIENG",
    "IVY MERCY",
    "QUEENTER ACHIENG",
    "ESTHER ATIENO",
    "CINDY SCOVIA",
    "ANNE AKINYI",
    "MARY IVY",
    "JOYLINE AKOTH",
    "CHRISTINE AKINYI",
    "PRINZIA ACHIENG",
    "IRENE AKINYI",
    "ELIZABETH AKINYI",
    "CHRIS OCHIENG",
    "FANTON KERRY",
    "LAWRENCE LYONCE",
    "GODWIN OMONDI",
    "WYCLIFFE OLUOCH",
    "JUNIOR OCHIENG",
    "EMANUEL ODHIAMBO",
    "LENOX BAHATI",
    "MAXWEL CLINTON",
    "VINCENT ODHIAMBO",
    "WASHINGTON ODONGO",
    "KEVINE OTIENO",
    "ELVINCE OKOTH",
    "EUGENE MESHACK",
    "BRIGHTON OTIENO",
    "BILLY CLINTON",
    "BRIGHTON JUNIOR",
    "TEDDY OCHIENG",
    "LAWRENCE OCHIENG",
    "BENEDICT CHRISTIAN",
    "LEVY OTIENO",
    "IAN OCHIENG",
    "FABRIGAS OKINYI",
    "JOB OTIENO",
    "DAVID OTIENO",
    "Nicole Brittney",
    "CAROLYN ANYANGO"
  ]
};

async function resolveWanyamaInstitution(options = {}) {
  const explicitId = Number(options.institutionId || process.env.WANYAMA_INSTITUTION_ID || 0);
  if (explicitId) {
    const rows = await query(
      `SELECT id, institution_name, institution_code FROM institutions WHERE id = ? LIMIT 1`,
      [explicitId]
    );
    if (!rows.length) throw new Error(`Institution id ${explicitId} not found.`);
    return rows[0];
  }
  const byCode = await query(
    `SELECT id, institution_name, institution_code FROM institutions WHERE institution_code = ? LIMIT 1`,
    ["043/CS/001"]
  );
  if (byCode.length) return byCode[0];
  const patterns = ["%wanyama%", "%wanyama comprehensive%", "%primary & junior%"];
  for (const pattern of patterns) {
    const rows = await query(
      `SELECT id, institution_name, institution_code
       FROM institutions
       WHERE LOWER(institution_name) LIKE ?
       ORDER BY id ASC
       LIMIT 1`,
      [pattern]
    );
    if (rows.length) return rows[0];
  }
  throw new Error(
    "Wanyama institution not found. Register the institution first or run with WANYAMA_INSTITUTION_ID=<id>."
  );
}

async function copyLogoForInstitution(institutionId) {
  const stablePublicPath = "/images/wanyama-school-logo.png";
  const stableDiskPath = path.join(__dirname, "..", "..", "public", "images", "wanyama-school-logo.png");
  const candidates = [
    stableDiskPath,
    path.join(__dirname, "..", "..", "assets", "wanyama-school-logo.png")
  ];
  const source = candidates.find((p) => fs.existsSync(p));
  if (!source) return stablePublicPath;
  fs.mkdirSync(path.dirname(stableDiskPath), { recursive: true });
  if (source !== stableDiskPath) {
    fs.copyFileSync(source, stableDiskPath);
  }
  const destDir = path.join(__dirname, "..", "..", "public", "uploads", "institution-profile", String(institutionId));
  fs.mkdirSync(destDir, { recursive: true });
  const destFile = "wanyama-logo.png";
  fs.copyFileSync(source, path.join(destDir, destFile));
  return stablePublicPath;
}

async function seedWanyamaProfileAndLearners(options = {}) {
  const force = Boolean(options.force);
  const institutionIdArg = Number(options.institutionId || 0) || null;
  const institution = await resolveWanyamaInstitution({ institutionId: institutionIdArg });
  const institutionId = Number(institution.id);

  const logoPath = (await copyLogoForInstitution(institutionId)) || "";
  const profilePayload = {
    motto: "Strive to Excel",
    postal_address: "P. O. BOX 243-40305; MBITA",
    phones: ["0720739573", "0143441781"],
    emails: ["wanyamaprimary@gmail.com", "wanyamajuniorschool@gmail.com"]
  };
  if (logoPath) profilePayload.logo_file_path = logoPath;

  await profileSvc.saveInstitutionProfile(query, institutionId, profilePayload);

  const rows = [];
  Object.entries(WANYAMA_LEARNERS).forEach(([grade, names]) => {
    names.forEach((fullName, index) => {
      const parsed = profileSvc.splitLearnerName(fullName);
      if (!parsed) return;
      const gradeKey = grade.replace(/\s+/g, "").toUpperCase();
      rows.push({
        full_name: parsed.full_name,
        first_name: parsed.first_name,
        last_name: parsed.last_name,
        grade,
        stream: "All",
        status: "Active",
        admission_number: `WNY-${gradeKey}-${String(index + 1).padStart(3, "0")}`
      });
    });
  });

  let created = 0;
  let skipped = 0;
  let serial = 0;
  if (force) {
    const importResult = await profileSvc.importLearnerRows(query, institutionId, rows, null);
    created = importResult.created;
    skipped = importResult.skipped;
  } else {
    for (const row of rows) {
      const exists = await query(
        `SELECT id FROM learners WHERE institution_id = ? AND admission_number = ? LIMIT 1`,
        [institutionId, row.admission_number]
      );
      if (exists.length) {
        skipped += 1;
        continue;
      }
      serial += 1;
      const parsed = profileSvc.splitLearnerName(row.full_name);
      const base = {
        institution_id: institutionId,
        full_name: parsed.full_name,
        first_name: parsed.first_name,
        last_name: parsed.last_name,
        admission_number: row.admission_number,
        grade: row.grade,
        stream: row.stream,
        status: row.status,
        birth_certificate_number: `BC/043/WNY/${String(serial).padStart(4, "0")}`,
        date_of_admission: "2026-01-06",
        nationality: "Kenyan",
        county: "Homa Bay",
        sub_county: "Suba",
        location: "Mbita",
        year_joined: 2026,
        term_joined: "Term 1"
      };
      const insertRow = await filterRowByTableColumns("learners", base);
      const cols = Object.keys(insertRow);
      await query(
        `INSERT INTO learners (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        Object.values(insertRow)
      );
      created += 1;
    }
  }

  return {
    institution_id: institutionId,
    institution_name: institution.institution_name,
    profile: profilePayload,
    learners: {
      total: rows.length,
      created,
      skipped
    }
  };
}

module.exports = { seedWanyamaProfileAndLearners, WANYAMA_LEARNERS };
