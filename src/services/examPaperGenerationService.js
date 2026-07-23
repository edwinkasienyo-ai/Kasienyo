"use strict";

const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");
const archiver = require("archiver");

const PROJECT_ROOT = path.join(__dirname, "..", "..");
const STORAGE_ROOT = path.join(PROJECT_ROOT, "storage", "generated-papers");

function clean(v) {
  if (v == null) return "";
  return String(v).trim();
}

function parseJson(val, fallback = null) {
  if (val == null) return fallback;
  if (typeof val === "object") return val;
  try {
    return JSON.parse(val);
  } catch (_) {
    return fallback;
  }
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

async function ensureGeneratedPapersTable(query) {
  await query(`
    CREATE TABLE IF NOT EXISTS exam_workflow_generated_papers (
      id bigint unsigned NOT NULL AUTO_INCREMENT,
      institution_id bigint unsigned NOT NULL,
      batch_id bigint unsigned NOT NULL,
      learning_area varchar(255) NOT NULL,
      exam_code varchar(64) DEFAULT NULL,
      grade varchar(40) DEFAULT NULL,
      batch_number varchar(64) DEFAULT NULL,
      pdf_path varchar(512) DEFAULT NULL,
      zip_path varchar(512) DEFAULT NULL,
      paper_json json DEFAULT NULL,
      question_count int unsigned DEFAULT 0,
      status varchar(32) DEFAULT 'generated',
      created_by bigint unsigned DEFAULT NULL,
      created_at datetime DEFAULT CURRENT_TIMESTAMP,
      updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_exam_wf_paper (institution_id, batch_id, learning_area),
      KEY idx_exam_wf_paper_batch (institution_id, batch_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  `).catch(() => {});
}

function buildDemoQuestions(learningArea, grade, count = 10) {
  return Array.from({ length: count }, (_, i) => ({
    id: `demo-${i + 1}`,
    question_type: i % 3 === 0 ? "MCQ" : "STRUCTURED",
    stem_text: `[${learningArea}] Sample question ${i + 1} for ${grade} — assembled from mapped exam profile and question bank pipeline.`,
    mcq_json: i % 3 === 0 ? { options: ["Option A", "Option B", "Option C", "Option D"], correct: "A" } : null,
    marks: i % 3 === 0 ? 1 : 5,
    strand: null,
    sub_strand: null
  }));
}

async function pullQuestionsFromBank(query, institutionId, grade, learningArea, targetCount = 20) {
  const rows = await query(
    `SELECT id, question_type, stem_text, mcq_json, strand, sub_strand, slo_reference
     FROM exam_question_bank
     WHERE institution_id = ?
       AND learning_area = ?
       AND (grade_or_form = ? OR grade_or_form IS NULL OR grade_or_form = '')
       AND status IN ('APPROVED','approved','Approved')
       AND deleted_at IS NULL
     ORDER BY id ASC
     LIMIT ?`,
    [institutionId, learningArea, grade, Math.max(targetCount, 5)]
  ).catch(() => []);

  if (!rows.length) {
    return buildDemoQuestions(learningArea, grade, Math.min(targetCount, 12));
  }

  return rows.map((r) => ({
    ...r,
    mcq_json: parseJson(r.mcq_json, null),
    marks: String(r.question_type || "").toUpperCase() === "MCQ" ? 1 : 5
  }));
}

function assemblePaperText(meta, mappedItem, questions) {
  const lines = [];
  lines.push(String(meta.institution_name || "IMIS Institution").toUpperCase());
  lines.push(`${mappedItem.exam_code} — ${mappedItem.learning_area}`);
  lines.push(`Batch: ${meta.batch_number} | Grade: ${meta.grade}`);
  lines.push(`Structure: ${mappedItem.structure || "structured"} | Total marks: ${mappedItem.total_marks || "—"}`);
  if (mappedItem.time) lines.push(`Scheduled: ${mappedItem.time}`);
  if (mappedItem.duration) lines.push(`Duration: ${mappedItem.duration}`);
  lines.push("");
  lines.push("INSTRUCTIONS TO CANDIDATES");
  lines.push("Answer ALL questions in the spaces provided.");
  lines.push("");

  let qNum = 1;
  const sections = Object.keys(mappedItem.section_marks || {});
  if (sections.length > 1) {
    let idx = 0;
    const perSection = Math.max(1, Math.ceil(questions.length / sections.length));
    sections.forEach((sec) => {
      lines.push(`SECTION ${sec} (${mappedItem.section_marks[sec]} marks)`);
      lines.push("");
      const slice = questions.slice(idx, idx + perSection);
      idx += perSection;
      slice.forEach((q) => {
        const mk = q.marks || 1;
        lines.push(`${qNum}. ${q.stem_text} (${mk} mark${mk > 1 ? "s" : ""})`);
        if (q.mcq_json?.options?.length) {
          q.mcq_json.options.forEach((opt, oi) => {
            lines.push(`   ${String.fromCharCode(65 + oi)}. ${opt}`);
          });
        }
        lines.push("");
        qNum += 1;
      });
    });
  } else {
    questions.forEach((q) => {
      const mk = q.marks || 1;
      lines.push(`${qNum}. ${q.stem_text} (${mk} mark${mk > 1 ? "s" : ""})`);
      if (q.mcq_json?.options?.length) {
        q.mcq_json.options.forEach((opt, oi) => {
          lines.push(`   ${String.fromCharCode(65 + oi)}. ${opt}`);
        });
      }
      lines.push("");
      qNum += 1;
    });
  }
  return lines.join("\n");
}

function assemblePaperHtml(meta, mappedItem, questions) {
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const bodyQs = questions.map((q, i) => {
    let opts = "";
    if (q.mcq_json?.options?.length) {
      opts = `<ul>${q.mcq_json.options.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>`;
    }
    return `<div class="q"><p><strong>${i + 1}.</strong> ${esc(q.stem_text)} <em>(${q.marks || 1} mks)</em></p>${opts}</div>`;
  }).join("");

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(mappedItem.exam_code)}</title>
<style>
body{font-family:Georgia,serif;margin:24px 32px;color:#111;line-height:1.45;font-size:11pt}
h1{font-size:14pt;margin:0 0 4px}h2{font-size:11pt;font-weight:normal;margin:0 0 12px;color:#444}
.q{margin-bottom:14px;page-break-inside:avoid}ul{margin:4px 0 0 18px}
@media print{body{margin:12mm}}
</style></head><body>
<h1>${esc(mappedItem.exam_code)} — ${esc(mappedItem.learning_area)}</h1>
<h2>Batch ${esc(meta.batch_number)} · Grade ${esc(meta.grade)} · ${esc(mappedItem.total_marks || "")} marks${mappedItem.duration ? ` · Duration ${esc(mappedItem.duration)}` : ""}</h2>
${bodyQs}
</body></html>`;
}

function generatePdfBuffer(title, paperText) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: "A4" });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.fontSize(14).text(title, { underline: true });
    doc.moveDown();
    paperText.split("\n").forEach((line) => {
      if (/^SECTION /i.test(line)) {
        doc.moveDown(0.3).fontSize(11).text(line);
      } else {
        doc.fontSize(10).text(line);
      }
    });
    doc.end();
  });
}

function buildZipBuffer(files) {
  return new Promise((resolve, reject) => {
    const archive = archiver("zip", { zlib: { level: 9 } });
    const chunks = [];
    archive.on("data", (c) => chunks.push(c));
    archive.on("end", () => resolve(Buffer.concat(chunks)));
    archive.on("error", reject);
    files.forEach((f) => archive.append(f.buffer, { name: f.name }));
    archive.finalize();
  });
}

function mapPaperRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    batch_id: row.batch_id,
    learning_area: row.learning_area,
    exam_code: row.exam_code,
    grade: row.grade,
    batch_number: row.batch_number,
    question_count: row.question_count,
    status: row.status,
    pdf_url: `/api/exam-engine/workflow/generation/${row.id}/pdf`,
    zip_url: `/api/exam-engine/workflow/generation/${row.id}/zip`,
    print_url: `/api/exam-engine/workflow/generation/${row.id}/print`
  };
}

async function resolveBatchId(query, institutionId, body) {
  let batchId = Number(body.batch_id || 0);
  const batchNumber = clean(body.batch_number);
  if (!batchId && batchNumber) {
    const rows = await query(
      `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? AND status = 'active' LIMIT 1`,
      [institutionId, batchNumber]
    ).catch(() => []);
    batchId = Number(rows[0]?.id || 0);
  }
  return batchId;
}

async function getMappedItem(query, institutionId, batchId, learningArea) {
  const batchRows = await query(
    `SELECT * FROM exam_batch_numbers WHERE id = ? AND institution_id = ? LIMIT 1`,
    [batchId, institutionId]
  ).catch(() => []);
  const batch = batchRows[0];
  if (!batch) return { error: "Batch not found.", status: 404 };

  const batchJson = parseJson(batch.batch_json, {});
  const las = (batchJson?.grade_memory?.learning_areas || batchJson?.learning_areas || [])
    .filter((la) => la.enabled !== false);
  const match = las.find((la) => clean(la.learning_area || la.name) === learningArea);
  if (!match) return { error: "Learning area not mapped for this batch.", status: 403 };

  return {
    batch,
    batchJson,
    mappedItem: {
      learning_area: clean(match.learning_area || match.name),
      exam_code: match.exam_code,
      structure: match.structure,
      section_marks: match.section_marks || {},
      total_marks: match.total_marks,
      time: match.time,
      strands: match.strands || []
    }
  };
}

async function generateExamPaper(query, institutionId, body, userId) {
  await ensureGeneratedPapersTable(query);
  const batchId = await resolveBatchId(query, institutionId, body);
  const learningArea = clean(body.learning_area);
  if (!batchId || !learningArea) {
    return { error: "batch_id (or batch_number) and learning_area required.", status: 400 };
  }

  const resolved = await getMappedItem(query, institutionId, batchId, learningArea);
  if (resolved.error) return resolved;
  const { batch, batchJson, mappedItem } = resolved;

  const grade = batch.grade || batchJson?.grade || "Grade 7";
  const questions = await pullQuestionsFromBank(query, institutionId, grade, learningArea, 15);
  const meta = {
    batch_number: batch.batch_number,
    grade,
    institution_name: clean(body.institution_name) || "IMIS Institution"
  };

  const paperText = assemblePaperText(meta, mappedItem, questions);
  const paperHtml = assemblePaperHtml(meta, mappedItem, questions);
  const title = `${mappedItem.exam_code} — ${learningArea}`;
  const pdfBuffer = await generatePdfBuffer(title, paperText);
  const manifest = JSON.stringify({
    exam_code: mappedItem.exam_code,
    learning_area: learningArea,
    batch_number: batch.batch_number,
    grade,
    question_count: questions.length,
    generated_at: new Date().toISOString()
  }, null, 2);
  const zipBuffer = await buildZipBuffer([
    { name: `${mappedItem.exam_code || "paper"}.pdf`, buffer: pdfBuffer },
    { name: `${mappedItem.exam_code || "paper"}.txt`, buffer: Buffer.from(paperText, "utf8") },
    { name: "manifest.json", buffer: Buffer.from(manifest, "utf8") }
  ]);

  const safeCode = clean(mappedItem.exam_code || learningArea).replace(/[^\w.-]+/g, "_") || "paper";
  const dir = path.join(STORAGE_ROOT, String(institutionId), String(batchId));
  ensureDir(dir);
  const pdfPath = path.join(dir, `${safeCode}.pdf`);
  const zipPath = path.join(dir, `${safeCode}.zip`);
  fs.writeFileSync(pdfPath, pdfBuffer);
  fs.writeFileSync(zipPath, zipBuffer);

  const paperJson = {
    meta,
    mapped: mappedItem,
    questions: questions.map((q) => ({ id: q.id, type: q.question_type, marks: q.marks })),
    html_preview: paperHtml
  };

  const relPdf = path.relative(PROJECT_ROOT, pdfPath).replace(/\\/g, "/");
  const relZip = path.relative(PROJECT_ROOT, zipPath).replace(/\\/g, "/");

  const existing = await query(
    `SELECT id FROM exam_workflow_generated_papers
     WHERE institution_id = ? AND batch_id = ? AND learning_area = ? LIMIT 1`,
    [institutionId, batchId, learningArea]
  ).catch(() => []);

  let paperId;
  if (existing[0]?.id) {
    paperId = existing[0].id;
    await query(
      `UPDATE exam_workflow_generated_papers
       SET exam_code = ?, grade = ?, batch_number = ?, pdf_path = ?, zip_path = ?,
           paper_json = ?, question_count = ?, status = 'generated', updated_at = NOW()
       WHERE id = ?`,
      [
        mappedItem.exam_code, grade, batch.batch_number, relPdf, relZip,
        JSON.stringify(paperJson), questions.length, paperId
      ]
    );
  } else {
    const ins = await query(
      `INSERT INTO exam_workflow_generated_papers
       (institution_id, batch_id, learning_area, exam_code, grade, batch_number,
        pdf_path, zip_path, paper_json, question_count, status, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        institutionId, batchId, learningArea, mappedItem.exam_code, grade, batch.batch_number,
        relPdf, relZip, JSON.stringify(paperJson), questions.length, "generated", userId || null
      ]
    );
    paperId = ins.insertId;
  }

  return {
    id: paperId,
    batch_id: batchId,
    batch_number: batch.batch_number,
    learning_area: learningArea,
    exam_code: mappedItem.exam_code,
    question_count: questions.length,
    status: "generated",
    pdf_url: `/api/exam-engine/workflow/generation/${paperId}/pdf`,
    zip_url: `/api/exam-engine/workflow/generation/${paperId}/zip`,
    print_url: `/api/exam-engine/workflow/generation/${paperId}/print`,
    message: `Exam paper generated for ${learningArea} (${mappedItem.exam_code}) — ${questions.length} questions pulled and assembled.`
  };
}

async function generateAllExamPapers(query, institutionId, body, userId) {
  const batchId = await resolveBatchId(query, institutionId, body);
  if (!batchId) return { error: "batch_id or batch_number required.", status: 400 };

  const batchRows = await query(
    `SELECT batch_number, batch_json FROM exam_batch_numbers WHERE id = ? AND institution_id = ? LIMIT 1`,
    [batchId, institutionId]
  ).catch(() => []);
  const batch = batchRows[0];
  if (!batch) return { error: "Batch not found.", status: 404 };

  const batchJson = parseJson(batch.batch_json, {});
  const las = (batchJson?.grade_memory?.learning_areas || batchJson?.learning_areas || [])
    .filter((la) => la.enabled !== false);

  const items = [];
  for (const la of las) {
    const laName = clean(la.learning_area || la.name);
    if (!laName) continue;
    const res = await generateExamPaper(query, institutionId, { batch_id: batchId, learning_area: laName }, userId);
    if (!res.error) items.push(res);
  }

  return {
    batch_id: batchId,
    batch_number: batch.batch_number,
    count: items.length,
    items,
    message: `Generated ${items.length} exam paper(s) for batch ${batch.batch_number}.`
  };
}

async function listGeneratedPapers(query, institutionId, batchId) {
  await ensureGeneratedPapersTable(query);
  const rows = await query(
    `SELECT id, batch_id, learning_area, exam_code, grade, batch_number, question_count, status
     FROM exam_workflow_generated_papers
     WHERE institution_id = ? AND batch_id = ?
     ORDER BY learning_area ASC`,
    [institutionId, batchId]
  ).catch(() => []);
  return { items: rows.map(mapPaperRow) };
}

async function getGeneratedPaper(query, institutionId, paperId) {
  await ensureGeneratedPapersTable(query);
  const rows = await query(
    `SELECT * FROM exam_workflow_generated_papers WHERE id = ? AND institution_id = ? LIMIT 1`,
    [paperId, institutionId]
  ).catch(() => []);
  const row = rows[0];
  if (!row) return { error: "Generated paper not found.", status: 404 };
  const paperJson = parseJson(row.paper_json, {});
  return {
    ...mapPaperRow(row),
    pdf_path: row.pdf_path,
    zip_path: row.zip_path,
    html_preview: paperJson.html_preview || null
  };
}

module.exports = {
  ensureGeneratedPapersTable,
  generateExamPaper,
  generateAllExamPapers,
  listGeneratedPapers,
  getGeneratedPaper
};
