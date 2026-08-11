const fs = require("fs");
const pdf = require("pdf-parse");
const { parseGradeSection, parseLearnerLine } = require("../src/services/wanyamaProvisionalMeritParser");

(async () => {
  const text = (await pdf(fs.readFileSync("C:/Users/PSC-0013/Downloads/THE Provisional Merit List 26-27-02-ET-SEL-001.pdf"))).text;
  for (const g of [9, 8, 7]) {
    const parsed = parseGradeSection(text, g);
    const marker = `▸ GRADE ${g} — All Learners`;
    const start = text.indexOf(marker);
    const next = text.slice(start + marker.length).search(/▸ GRADE \d+ — All Learners/);
    const chunk = next >= 0 ? text.slice(start, start + marker.length + next) : text.slice(start);
    const lines = chunk.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const failed = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!/^\d{1,2}[A-Z]/.test(line)) continue;
      const nextLine = lines[i + 1] || "";
      if (!/^\d{2,4}(EE|ME|AE|BE)/i.test(nextLine)) {
        failed.push({ line, nextLine });
        continue;
      }
      if (!parseLearnerLine(line, nextLine)) failed.push({ line, nextLine, reason: "parseLearnerLine null" });
    }
    console.log("Grade", g, "parsed", parsed.length, "failed", failed.length);
    failed.slice(0, 5).forEach((f) => console.log(JSON.stringify(f)));
  }
})();
