"use strict";

const fs = require("fs");
const path = require("path");

const TEMPLATE_DIR = path.join(process.cwd(), "public", "modules", "examinations", "templates");

function writeUtf8IfChanged(filePath, content) {
  const next = String(content ?? "");
  try {
    if (fs.readFileSync(filePath, "utf8") === next) return false;
  } catch (_) {
    /* missing file */
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, next, "utf8");
  return true;
}

const STRUCTURE_MAP = {
  unified: {
    template_type: "exam-layout-unified-ab",
    detail: "A_B",
    structure_label: "Single Paper (Unified)",
    title: "SINGLE PAPER (UNIFIED)"
  },
  structured: {
    template_type: "exam-layout-section-abc",
    detail: "A_B_C",
    structure_label: "Structured Paper (Sections A, B & C)",
    title: "STRUCTURED PAPER (SECTIONS A, B & C)"
  },
  "multi-section": {
    template_type: "exam-layout-multisection-pp123",
    detail: "PAPER_1_2_3",
    structure_label: "Multi-Section Paper (Paper 1, 2 & 3)",
    title: "MULTI-SECTION PAPER (PAPER 1, 2 & 3)"
  }
};

const SAMPLE_SECTION_A = `
<div class="exam-dual exam-dual--mcq">
  <div class="exam-dual__col">
    <div class="exam-q"><span class="exam-q__no">1.</span> The tool used to cut wood is: <em>(1 mark)</em><br/>
    <span class="exam-q__opts">A. Hammer<br/>B. Saw<br/>C. Chisel<br/>D. File</span></div>
    <div class="exam-q"><span class="exam-q__no">2.</span> Which of the following is a natural material? <em>(1 mark)</em><br/>
    <span class="exam-q__opts">A. Plastic<br/>B. Wood<br/>C. Rubber<br/>D. Concrete</span></div>
  </div>
  <div class="exam-dual__col">
    <div class="exam-q"><span class="exam-q__no">6.</span> Which of the following describes fire safety? <em>(1 mark)</em><br/>
    <span class="exam-q__opts">A. ...<br/>B. ...<br/>C. ...<br/>D. ...</span></div>
  </div>
</div>
`.trim();

const SAMPLE_SECTION_B = `
<div class="exam-q"><span class="exam-q__no">9.</span> List any two computer hardware components. <em>(2 mks)</em><br/>a. ................................................<br/>b. ................................................</div>
<div class="exam-q"><span class="exam-q__no">10.</span> State three examples of safety in the workshop. <em>(3 mks)</em><br/>a. ................................................<br/>b. ................................................<br/>c. ................................................</div>
<div class="exam-q"><span class="exam-q__no">14.</span> Name the tools shown below. <em>(4 mks)</em></div>
`.trim();

const SAMPLE_SECTION_C = `
<div class="exam-q"><span class="exam-q__no">7.</span> Read the scenario below and answer the questions that follow.<br/>
<span class="exam-q__stem">A learner is preparing a simple project using basic materials...</span>
(a) State two safety precautions. <em>(2 marks)</em><br/>
(b) Explain how the learner can improve the outcome. <em>(4 marks)</em></div>
`.trim();

function escapeHtml(value = "") {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeStructure(raw = "unified") {
  const key = String(raw || "unified").toLowerCase().trim();
  if (key === "structured" || key === "abc" || key === "section-abc") return "structured";
  if (key === "multi" || key === "multi-section" || key === "multisection") return "multi-section";
  return "unified";
}

function baseStyles() {
  return `
    @page { size: A4; margin: 12mm 14mm 16mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: 11pt;
      line-height: 1.35;
      color: #111;
      margin: 0;
      background: #fff;
    }
    .exam-sheet { max-width: 210mm; margin: 0 auto; padding: 8mm 10mm 14mm; }
    .exam-top-rule { border-top: 3px solid #0f3860; margin-bottom: 6px; }
    .exam-header { text-align: center; border-bottom: 2px solid #0f3860; padding-bottom: 8px; margin-bottom: 10px; }
    .exam-header__logo-row { display: flex; align-items: center; justify-content: center; gap: 14px; margin-bottom: 6px; }
    .exam-header__logo { width: 72px; height: 72px; object-fit: contain; }
    .exam-header__logo-ph {
      width: 72px; height: 72px; border: 1px dashed #94a3b8; display: flex; align-items: center;
      justify-content: center; font-size: 9pt; color: #64748b; background: #f8fafc;
    }
    .exam-header__kjse { font-size: 10pt; font-weight: 700; letter-spacing: 0.04em; color: #0f3860; text-transform: uppercase; }
    .exam-header__school { font-size: 14pt; font-weight: 700; margin: 4px 0; color: #0f172a; }
    .exam-header__sba { font-size: 12pt; font-weight: 700; letter-spacing: 0.06em; margin: 2px 0; }
    .exam-header__subject { font-size: 12pt; font-weight: 700; text-transform: uppercase; margin-top: 4px; }
    .exam-header__grade { font-size: 11pt; font-weight: 600; margin-top: 2px; }
    .exam-meta {
      display: grid; grid-template-columns: repeat(5, 1fr); gap: 0; border: 1.5px solid #0f3860;
      margin: 10px 0 8px; font-size: 9.5pt;
    }
    .exam-meta__cell { border-right: 1px solid #0f3860; padding: 5px 6px; text-align: center; }
    .exam-meta__cell:last-child { border-right: none; }
    .exam-meta__label { display: block; font-size: 8pt; font-weight: 700; text-transform: uppercase; color: #0f3860; }
    .exam-meta__value { display: block; margin-top: 2px; font-weight: 600; }
    .exam-structure-bar {
      border: 1.5px solid #0f3860; padding: 5px 8px; font-size: 10pt; font-weight: 700;
      text-align: center; margin-bottom: 8px; background: #f0f6fc;
    }
    .exam-dual {
      display: grid; grid-template-columns: 1fr 1fr; gap: 0; border: 1.5px solid #0f3860; margin-bottom: 8px;
    }
    .exam-dual__col { padding: 8px 10px; min-height: 120px; }
    .exam-dual__col + .exam-dual__col { border-left: 1.5px solid #0f3860; }
    .exam-dual__title { font-size: 9.5pt; font-weight: 700; text-transform: uppercase; margin-bottom: 6px; color: #0f3860; }
    .exam-dual__line { margin: 5px 0; font-size: 10pt; }
    .exam-dual__blank { display: inline-block; min-width: 140px; border-bottom: 1px solid #111; }
    .exam-instructions {
      display: grid; grid-template-columns: 88px 1fr; gap: 10px; border: 1.5px solid #0f3860;
      padding: 8px 10px; margin-bottom: 12px; align-items: start;
    }
    .exam-instructions__qr {
      width: 80px; height: 80px; border: 1px solid #cbd5e1; display: flex; align-items: center;
      justify-content: center; font-size: 8pt; color: #64748b; text-align: center; background: #f8fafc;
    }
    .exam-instructions__qr img { width: 100%; height: 100%; object-fit: contain; }
    .exam-instructions__title { font-weight: 700; font-size: 10pt; margin-bottom: 4px; text-transform: uppercase; }
    .exam-instructions ol { margin: 0; padding-left: 18px; font-size: 10pt; }
    .exam-section { margin-top: 14px; page-break-inside: avoid; }
    .exam-section__head {
      font-size: 11pt; font-weight: 700; border-bottom: 1px solid #0f3860; padding-bottom: 3px;
      margin-bottom: 8px; text-transform: uppercase;
    }
    .exam-section__hint { font-style: italic; font-size: 10pt; margin-bottom: 8px; }
    .exam-q { margin: 8px 0 10px; }
    .exam-q__no { font-weight: 700; margin-right: 4px; }
    .exam-q__opts { display: block; margin: 4px 0 0 18px; }
    .exam-q__stem { display: block; margin: 4px 0 6px 18px; font-style: italic; }
    .exam-footer {
      margin-top: 18px; padding-top: 6px; border-top: 1px solid #94a3b8;
      display: flex; justify-content: space-between; font-size: 9pt; color: #475569;
    }
    .exam-design-tag {
      font-size: 8pt; color: #64748b; text-align: right; margin-top: 4px;
    }
    .exam-page-break { page-break-after: always; }
    @media print {
      .exam-sheet { padding: 0; max-width: none; }
      .exam-page-break { page-break-after: always; }
    }
  `;
}

function renderLogo(logoUrl) {
  const src = String(logoUrl || "").trim();
  if (src) {
    return `<img class="exam-header__logo" src="${escapeHtml(src)}" alt="School logo" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" /><div class="exam-header__logo-ph" style="display:none;">LOGO</div>`;
  }
  return `<div class="exam-header__logo-ph">LOGO</div>`;
}

function renderQr(qrCode) {
  const src = String(qrCode || "").trim();
  if (src && /^https?:\/\//i.test(src)) {
    return `<img src="${escapeHtml(src)}" alt="QR code" />`;
  }
  if (src && src.startsWith("data:image")) {
    return `<img src="${src}" alt="QR code" />`;
  }
  return "QR<br/>CODE";
}

function sectionBlocks(structure, data = {}) {
  const sectionA = data.section_a || SAMPLE_SECTION_A;
  const sectionB = data.section_b || SAMPLE_SECTION_B;
  const sectionC = data.section_c || SAMPLE_SECTION_C;

  if (structure === "structured") {
    return `
      <section class="exam-section">
        <div class="exam-section__head">Section A — Objective ({{section_a_marks}} Marks)</div>
        <div class="exam-section__hint">Answer all questions in this section. Each question carries one (1) mark.</div>
        ${sectionA}
      </section>
      <section class="exam-section">
        <div class="exam-section__head">Section B — Structured ({{section_b_marks}} Marks)</div>
        <div class="exam-section__hint">Answer all questions in this section.</div>
        ${sectionB}
      </section>
      <section class="exam-section">
        <div class="exam-section__head">Section C — Application ({{section_c_marks}} Marks)</div>
        <div class="exam-section__hint">Answer all questions in this section.</div>
        ${sectionC}
      </section>`;
  }

  if (structure === "multi-section") {
    return `
      <section class="exam-section">
        <div class="exam-section__head">Paper 1 — Theory ({{paper_1_marks}} Marks)</div>
        <div class="exam-section__hint">Answer all questions in this paper.</div>
        ${sectionA}
        ${sectionB}
      </section>
      <section class="exam-section">
        <div class="exam-section__head">Paper 2 — Practical ({{paper_2_marks}} Marks)</div>
        <div class="exam-section__hint">Perform the tasks as instructed by the examiner.</div>
        ${sectionB}
      </section>
      <section class="exam-section">
        <div class="exam-section__head">Paper 3 — Drawing ({{paper_3_marks}} Marks)</div>
        <div class="exam-section__hint">Use the space provided for sketches and labelled diagrams.</div>
        ${sectionC}
      </section>`;
  }

  return `
    <section class="exam-section">
      <div class="exam-section__head">Section A — Objective ({{section_a_marks}} Marks)</div>
      <div class="exam-section__hint">Answer all questions in this section.</div>
      ${sectionA}
    </section>
    <section class="exam-section">
      <div class="exam-section__head">Section B — Structured ({{section_b_marks}} Marks)</div>
      <div class="exam-section__hint">Answer all questions in this section.</div>
      ${sectionB}
    </section>`;
}

function buildExamDesignHtml(structureRaw = "unified", data = {}) {
  const structure = normalizeStructure(structureRaw);
  const meta = STRUCTURE_MAP[structure] || STRUCTURE_MAP.unified;
  const d = {
    institution_name: data.institution_name || "Joel Omino Comprehensive School",
    school_logo: data.school_logo || "",
    learning_area: data.learning_area || "Pre-Technical Studies",
    grade_or_form: data.grade_or_form || "Grade 8",
    exam_type: data.exam_type || data.exam_session || "Midterm",
    academic_year: data.academic_year || "2026/2027",
    term: data.term || "Term One",
    duration: data.duration || data.exam_duration || "1 hr 30 Min",
    institution_code: data.institution_code || data.ic_code || "IC-001",
    structure_label: data.structure_label || meta.structure_label,
    design_title: data.design_title || meta.title,
    serial_number: data.serial_number || "________________",
    qr_code: data.qr_code || "",
    section_a_marks: data.section_a_marks || "30",
    section_b_marks: data.section_b_marks || "60",
    section_c_marks: data.section_c_marks || "25",
    paper_1_marks: data.paper_1_marks || "40",
    paper_2_marks: data.paper_2_marks || "35",
    paper_3_marks: data.paper_3_marks || "25",
    date: data.date || new Date().toISOString().slice(0, 10),
    page_label: data.page_label || "Page 1 of ___",
    ...data
  };

  const bodySections = sectionBlocks(structure, d);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(d.learning_area)} — ${escapeHtml(meta.structure_label)}</title>
  <style>${baseStyles()}</style>
</head>
<body>
  <article class="exam-sheet">
    <div class="exam-top-rule"></div>
    <header class="exam-header">
      <div class="exam-header__logo-row">
        ${renderLogo(d.school_logo)}
        <div>
          <div class="exam-header__kjse">The Kenya Junior School Examination</div>
          <div class="exam-header__school">${escapeHtml(d.institution_name)}</div>
        </div>
      </div>
      <div class="exam-header__sba">School Based Assessment</div>
      <div class="exam-header__subject">${escapeHtml(d.learning_area)}</div>
      <div class="exam-header__grade">${escapeHtml(d.grade_or_form)}</div>
    </header>

    <div class="exam-meta">
      <div class="exam-meta__cell"><span class="exam-meta__label">Duration</span><span class="exam-meta__value">${escapeHtml(d.duration)}</span></div>
      <div class="exam-meta__cell"><span class="exam-meta__label">Session</span><span class="exam-meta__value">${escapeHtml(d.exam_type)}</span></div>
      <div class="exam-meta__cell"><span class="exam-meta__label">Year</span><span class="exam-meta__value">${escapeHtml(d.academic_year)}</span></div>
      <div class="exam-meta__cell"><span class="exam-meta__label">Term</span><span class="exam-meta__value">${escapeHtml(d.term)}</span></div>
      <div class="exam-meta__cell"><span class="exam-meta__label">IC Code</span><span class="exam-meta__value">${escapeHtml(d.institution_code)}</span></div>
    </div>

    <div class="exam-structure-bar">Structure: ${escapeHtml(d.structure_label)}</div>

    <div class="exam-dual">
      <div class="exam-dual__col">
        <div class="exam-dual__title">Candidate Details</div>
        <div class="exam-dual__line">Name: <span class="exam-dual__blank">&nbsp;</span></div>
        <div class="exam-dual__line">Admission No: <span class="exam-dual__blank">&nbsp;</span></div>
        <div class="exam-dual__line">Serial No: <span class="exam-dual__blank">${escapeHtml(d.serial_number)}</span></div>
        <div class="exam-dual__line">Date / Time: <span class="exam-dual__blank">&nbsp;</span></div>
        <div class="exam-dual__line">Learner Signature: <span class="exam-dual__blank">&nbsp;</span></div>
      </div>
      <div class="exam-dual__col">
        <div class="exam-dual__title">For Official Use Only</div>
        <div class="exam-dual__line">Section A Marks: <span class="exam-dual__blank">&nbsp;</span></div>
        <div class="exam-dual__line">Section B Marks: <span class="exam-dual__blank">&nbsp;</span></div>
        <div class="exam-dual__line">Section C Marks: <span class="exam-dual__blank">&nbsp;</span></div>
        <div class="exam-dual__line">Total: <span class="exam-dual__blank">&nbsp;</span></div>
        <div class="exam-dual__line">Percentage: <span class="exam-dual__blank">&nbsp;</span></div>
        <div class="exam-dual__line">Examiner: <span class="exam-dual__blank">&nbsp;</span></div>
      </div>
    </div>

    <div class="exam-instructions">
      <div class="exam-instructions__qr">${renderQr(d.qr_code)}</div>
      <div>
        <div class="exam-instructions__title">Instructions to Candidates</div>
        <ol>
          <li>Follow all directions on this paper.</li>
          <li>Write your name, admission number and sign in the spaces provided.</li>
          <li>Section A: select one letter (A–D) per question unless otherwise stated.</li>
          <li>Section B/C: answer define, describe, state, explain and identify prompts clearly.</li>
          <li>Mobile phones and unauthorised materials are not allowed in the examination room.</li>
        </ol>
      </div>
    </div>

    ${bodySections}

    <footer class="exam-footer">
      <span>${escapeHtml(d.institution_name)} · ${escapeHtml(d.learning_area)} · ${escapeHtml(d.grade_or_form)}</span>
      <span>${escapeHtml(d.page_label)}</span>
      <span>${escapeHtml(d.date)}</span>
    </footer>
    <div class="exam-design-tag">${escapeHtml(d.design_title)} · IMIS Exam Design Template</div>
  </article>
</body>
</html>`;

  return {
    html,
    structure,
    template_type: meta.template_type,
    structure_label: meta.structure_label,
    filename: `exam-design-${structure}.html`
  };
}

function buildAllDesignsHtml(data = {}) {
  const parts = ["unified", "structured", "multi-section"].map((structure, index, list) => {
    const built = buildExamDesignHtml(structure, data);
    const pageBreak = index < list.length - 1 ? '<div class="exam-page-break"></div>' : "";
    const bodyMatch = built.html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    const inner = bodyMatch ? bodyMatch[1] : built.html;
    return `${inner}${pageBreak}`;
  });

  const sample = buildExamDesignHtml("unified", data);
  const headMatch = sample.html.match(/<head[^>]*>([\s\S]*)<\/head>/i);
  const headInner = headMatch ? headMatch[1] : `<style>${baseStyles()}</style>`;
  const institution = data.institution_name || "School";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(institution)} — Exam Design Templates (All Structures)</title>
  ${headInner}
</head>
<body>
  ${parts.join("\n")}
</body>
</html>`;
}

function loadStaticTemplateFile(name) {
  const filePath = path.join(TEMPLATE_DIR, name);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, "utf8");
}

function writeStaticTemplates() {
  if (!fs.existsSync(TEMPLATE_DIR)) {
    fs.mkdirSync(TEMPLATE_DIR, { recursive: true });
  }
  const files = {
    "exam-design-unified.html": "unified",
    "exam-design-structured-abc.html": "structured",
    "exam-design-multi-section-123.html": "multi-section",
    "cbc-exam-template.html": "unified"
  };
  for (const [fileName, structure] of Object.entries(files)) {
    const built = buildExamDesignHtml(structure, {});
    let html = built.html;
    if (fileName.startsWith("cbc-")) {
      html = html.replace(/Joel Omino Comprehensive School/g, "{{institution_name}}");
      html = html.replace(/Pre-Technical Studies/g, "{{learning_area}}");
      html = html.replace(/Grade 8/g, "{{grade_or_form}}");
    }
    writeUtf8IfChanged(path.join(TEMPLATE_DIR, fileName), html);
  }
  writeUtf8IfChanged(path.join(TEMPLATE_DIR, "exam-design-all.html"), buildAllDesignsHtml({}));
}

function resolveInstitutionDesignData(institutionRow = {}, overrides = {}) {
  const letterhead = String(institutionRow.letterhead_file_path || "").trim();
  const logoUrl = letterhead
    ? letterhead.startsWith("/") || letterhead.startsWith("http")
      ? letterhead
      : `/uploads/${letterhead.replace(/^[/\\]+/, "")}`
    : "";
  return {
    institution_name: overrides.institution_name || institutionRow.institution_name || "Institution",
    institution_code: overrides.institution_code || institutionRow.institution_code || "IC-001",
    school_logo: overrides.school_logo || logoUrl,
    learning_area: overrides.learning_area || "Pre-Technical Studies",
    grade_or_form: overrides.grade_or_form || "Grade 8",
    exam_type: overrides.exam_type || overrides.exam_session || "Midterm",
    academic_year: overrides.academic_year || `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`,
    term: overrides.term || "Term One",
    duration: overrides.duration || "1 hr 30 Min",
    ...overrides
  };
}

module.exports = {
  STRUCTURE_MAP,
  TEMPLATE_DIR,
  normalizeStructure,
  buildExamDesignHtml,
  buildAllDesignsHtml,
  writeStaticTemplates,
  loadStaticTemplateFile,
  resolveInstitutionDesignData,
  baseStyles
};
