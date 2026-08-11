require("dotenv").config();
const fs = require("fs");
const pdf = require("pdf-parse");
const { query } = require("../src/config/db");
(async () => {
  const r = await query(
    `SELECT l.id, l.full_name, l.grade, COUNT(m.id) n
     FROM learners l
     JOIN exam_candidate_registrations reg ON reg.learner_id=l.id AND reg.batch_id=58
     LEFT JOIN exam_marks_records m ON m.learner_id=l.id AND m.batch_id=58
     WHERE l.institution_id=4
     GROUP BY l.id HAVING n<9 ORDER BY n, l.full_name`
  );
  console.log("Incomplete:", JSON.stringify(r, null, 2));

  const text = (await pdf(fs.readFileSync("C:/Users/PSC-0013/Downloads/THE Provisional Merit List 26-27-02-ET-SEL-001.pdf"))).text;
  const lines = text.split(/\r?\n/).filter((l) => /STANLEY/i.test(l));
  console.log("STANLEY PDF lines:", lines);

  const marks = await query(
    `SELECT learning_area, marks, special_code FROM exam_marks_records
     WHERE institution_id=4 AND batch_id=58 AND learner_id=(SELECT id FROM learners WHERE institution_id=4 AND full_name LIKE 'STANLEY OPIYO%' LIMIT 1)`
  );
  console.log("STANLEY marks:", marks);
  process.exit(0);
})();
