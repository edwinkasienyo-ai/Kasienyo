require("dotenv").config();
const { query } = require("../src/config/db");
const svc = require("../src/services/assessmentAcademic/reports/provisionalMeritListService");
const { parseWanyamaProvisionalPdf } = require("../src/services/wanyamaProvisionalMeritParser");
(async () => {
  const parsed = await parseWanyamaProvisionalPdf("C:/Users/PSC-0013/Downloads/THE Provisional Merit List 26-27-02-ET-SEL-001.pdf");
  const pdfNames = new Set();
  for (const g of [9, 8, 7]) for (const l of parsed.grades[g].learners) pdfNames.add(l.name);
  const reg = await query(
    `SELECT l.full_name, l.grade FROM learners l
     JOIN exam_candidate_registrations r ON r.learner_id=l.id AND r.batch_id=58
     WHERE l.institution_id=4 ORDER BY l.full_name`
  );
  const notInPdf = reg.filter((l) => !pdfNames.has(l.full_name.toUpperCase()));
  console.log("Registered not in PDF parse:", notInPdf);
  const r = await svc.buildProvisionalMeritListReport(query, 4, 58, { fresh: true });
  console.log("Merit mean:", r.schoolKpi?.meanScore, "assessed:", r.schoolKpi?.assessed);
  process.exit(0);
})();
