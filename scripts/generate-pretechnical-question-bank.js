"use strict";

/**
 * Pre-Technical Studies question bank — Section A (MCQ) + Section B
 *
 * Usage:
 *   node scripts/generate-pretechnical-question-bank.js           # first full build (overwrite json/docx)
 *   node scripts/generate-pretechnical-question-bank.js --append  # ADD questions; keeps existing; dedupes stems
 */

const fs = require("fs");
const path = require("path");
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  PageBreak,
  ImageRun
} = require("docx");
const { PRE_TECHNICAL_JSS_LIBRARY } = require("../src/config/cbcLibrary.js");
const { getQuestionsForSubStrand } = require("./pretechnical-question-factories.js");
const { getSupplementQuestionsForSubStrand, buildImageMcq } = require("./pretechnical-question-supplement.js");
const {
  loadExistingBank,
  filterNewMcq,
  filterNewSectionB,
  pickImagesForGrade
} = require("./question-bank-utils.js");

const ROOT = path.join(__dirname, "..", "QuestionBank", "Pre-Technical-Studies");
const ASSETS = path.join(ROOT, "_pdf-assets");
const IS_APPEND = process.argv.includes("--append");
const TARGETS = IS_APPEND ? { mcq: 50, sectionB: 30 } : { mcq: 80, sectionB: 45 };

const PDF_NOTE =
  "Textbooks are scanned PDFs. Questions follow CBC strands/sub-strands and KNEC-style format. Images from textbook pages where available.";

function safeDirName(value) {
  return String(value || "general")
    .replace(/[<>:"/\\|?*]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

function letterOptions(options, correct) {
  const letters = ["A", "B", "C", "D"];
  const mapped = options.slice(0, 4).map((text, i) => ({ letter: letters[i], text }));
  let correctLetter = "A";
  mapped.forEach((o, i) => {
    if (o.text === correct) correctLetter = letters[i];
  });
  return { mapped, correctLetter };
}

function imageParagraph(imagePath) {
  if (!imagePath || !fs.existsSync(imagePath)) return null;
  try {
    const data = fs.readFileSync(imagePath);
    const ext = path.extname(imagePath).toLowerCase().replace(".", "") || "png";
    return new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new ImageRun({
          data,
          type: ext === "jpg" ? "jpg" : "png",
          transformation: { width: 320, height: 220 }
        })
      ],
      spacing: { after: 100 }
    });
  } catch {
    return null;
  }
}

function buildSectionAParagraphs(mcqList, startNum = 1) {
  const paras = [];
  mcqList.forEach((item, idx) => {
    const num = startNum + idx;
    const { mapped, correctLetter } = letterOptions(item.options, item.correct);
    if (item.imagePath) {
      const imgPara = imageParagraph(item.imagePath);
      if (imgPara) paras.push(imgPara);
    }
    paras.push(
      new Paragraph({
        children: [new TextRun({ text: `${num}. ${item.stem}` })],
        spacing: { after: 80 }
      })
    );
    mapped.forEach((o) => {
      paras.push(
        new Paragraph({
          children: [new TextRun({ text: `   ${o.letter}. ${o.text}` })],
          spacing: { after: 40 }
        })
      );
    });
    item._answer = correctLetter;
  });
  return paras;
}

function buildSectionBParagraphs(sectionBList, startNum = 1) {
  const paras = [];
  sectionBList.forEach((item, idx) => {
    const num = startNum + idx;
    if (item.imagePath) {
      const imgPara = imageParagraph(item.imagePath);
      if (imgPara) paras.push(imgPara);
    }
    paras.push(
      new Paragraph({
        children: [new TextRun({ text: `${num}. ${item.stem}` })],
        spacing: { after: 120 }
      })
    );
    const lines = Math.min(4, Math.max(2, Math.ceil((item.marks || 2) / 1)));
    for (let i = 0; i < lines; i++) {
      paras.push(
        new Paragraph({
          children: [new TextRun({ text: `   ${String.fromCharCode(97 + i)}. ${".".repeat(48)}` })],
          spacing: { after: 60 }
        })
      );
    }
  });
  return paras;
}

function buildAnswerScheme(mcqList, sectionBList, sectionAStart = 1, sectionBStart = 1) {
  const lines = ["SECTION A — ANSWER KEY", ""];
  mcqList.forEach((item, idx) => {
    lines.push(`${sectionAStart + idx}. ${item._answer || item.answer_letter || "A"}`);
  });
  lines.push("", "SECTION B — MARKING SCHEME", "");
  sectionBList.forEach((item, idx) => {
    const ans = item.modelAnswer || item.model_answer || "";
    lines.push(`${sectionBStart + idx}. ${String(ans).replace(/\n/g, " | ")}`);
  });
  return lines.join("\n");
}

async function writeDocx(filePath, children) {
  const doc = new Document({ sections: [{ properties: {}, children }] });
  const buffer = await Packer.toBuffer(doc);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

function attachImagesToQuestions(mcqList, sectionBList, gradeImages) {
  if (!gradeImages.length) return { mcq: mcqList, sectionB: sectionBList };
  const mcq = mcqList.map((q, i) => {
    if (i % 5 !== 0 && !q.imagePath) return q;
    const imagePath = gradeImages[i % gradeImages.length];
    return { ...q, imagePath };
  });
  const sectionB = sectionBList.map((q, i) => {
    if (i % 4 !== 0 && !q.imagePath) return q;
    const imagePath = gradeImages[(i + 3) % gradeImages.length];
    return { ...q, imagePath };
  });
  return { mcq, sectionB };
}

function mergeQuestionSets(existing, generated, grade, subStrand, gradeImages) {
  const { keysA, keysB } = existing;
  let newMcq = filterNewMcq(generated.mcq, keysA);
  let newSectionB = filterNewSectionB(
    generated.sectionB.map((q) => ({ ...q, stem: q.stem, modelAnswer: q.modelAnswer })),
    keysB
  );

  const imgMcq = buildImageMcq(subStrand, gradeImages[0], subStrand);
  newMcq = filterNewMcq([...newMcq, ...imgMcq], keysA);

  const combinedMcq = [...existing.section_a.map(normalizeStoredMcq), ...newMcq];
  const combinedB = [...existing.section_b.map(normalizeStoredB), ...newSectionB];

  const withImages = attachImagesToQuestions(
    combinedMcq.map((q, i) => ({ ...q, number: i + 1 })),
    combinedB.map((q, i) => ({ ...q, number: i + 1 })),
    gradeImages
  );

  return {
    mcq: withImages.mcq,
    sectionB: withImages.sectionB,
    addedMcq: newMcq.length,
    addedB: newSectionB.length
  };
}

function normalizeStoredMcq(q) {
  return {
    stem: q.stem,
    correct: q.correct,
    options: q.options || [],
    imagePath: q.imagePath || q.image_path || null,
    answer_letter: q.answer_letter
  };
}

function normalizeStoredB(q) {
  return {
    stem: q.stem,
    marks: q.marks,
    modelAnswer: q.model_answer || q.modelAnswer,
    imagePath: q.imagePath || q.image_path || null
  };
}

async function generateSubStrandPack({ grade, strand, subStrand }) {
  const gradeDir = path.join(ROOT, safeDirName(grade));
  const strandDir = path.join(gradeDir, safeDirName(strand));
  const subDir = path.join(strandDir, safeDirName(subStrand));
  const wordDir = path.join(subDir, "WordFiles");
  const schemeDir = path.join(subDir, "AnswerSchemes");
  const imagesDir = path.join(subDir, "Images");
  const jsonPath = path.join(subDir, "questions.json");

  const existing = loadExistingBank(jsonPath);
  const seedOffset = IS_APPEND ? Date.now() % 100000 : 0;
  const generated = IS_APPEND
    ? getSupplementQuestionsForSubStrand(grade, subStrand, TARGETS, seedOffset)
    : getQuestionsForSubStrand(grade, subStrand, TARGETS);

  const gradeImages = pickImagesForGrade(grade, ASSETS, 24);
  fs.mkdirSync(imagesDir, { recursive: true });
  gradeImages.slice(0, 6).forEach((src, i) => {
    try {
      const dest = path.join(imagesDir, `textbook-${i + 1}${path.extname(src)}`);
      if (!fs.existsSync(dest)) fs.copyFileSync(src, dest);
    } catch {
      /* ignore */
    }
  });

  let mcq;
  let sectionB;
  let addedMcq = generated.mcq.length;
  let addedB = generated.sectionB.length;

  if (IS_APPEND && existing.section_a.length) {
    const merged = mergeQuestionSets(existing, generated, grade, subStrand, gradeImages);
    mcq = merged.mcq;
    sectionB = merged.sectionB;
    addedMcq = merged.addedMcq;
    addedB = merged.addedB;
  } else {
    const withImages = attachImagesToQuestions(generated.mcq, generated.sectionB, gradeImages);
    mcq = withImages.mcq;
    sectionB = withImages.sectionB;
  }

  const coverChildren = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun({ text: "PRE-TECHNICAL STUDIES", bold: true })]
    }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: grade, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: strand })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: subStrand, bold: true })] }),
    new Paragraph({
      children: [
        new TextRun({
          text: IS_APPEND ? `Supplement (${new Date().toISOString().slice(0, 10)}) — ${PDF_NOTE}` : PDF_NOTE,
          italics: true,
          size: 20
        })
      ]
    }),
    new Paragraph({ children: [new PageBreak()] })
  ];

  const sectionAHeader = [
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: `SECTION A (${mcq.length} items)`, bold: true })]
    }),
    new Paragraph({
      children: [new TextRun({ text: "Answer ALL questions. Choose the best answer A, B, C or D." })]
    })
  ];

  const sectionBHeader = [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: `SECTION B (${sectionB.length} items)`, bold: true })]
    }),
    new Paragraph({ children: [new TextRun({ text: "Answer ALL questions in the spaces provided." })] })
  ];

  const examPath = path.join(wordDir, `${safeDirName(subStrand)} - Section A and B.docx`);
  await writeDocx(examPath, [
    ...coverChildren,
    ...sectionAHeader,
    ...buildSectionAParagraphs(mcq, 1),
    ...sectionBHeader,
    ...buildSectionBParagraphs(sectionB, 1)
  ]);

  fs.mkdirSync(schemeDir, { recursive: true });
  fs.writeFileSync(
    path.join(schemeDir, `${safeDirName(subStrand)} - Marking Scheme.txt`),
    buildAnswerScheme(mcq, sectionB),
    "utf8"
  );

  fs.writeFileSync(
    jsonPath,
    JSON.stringify(
      {
        grade,
        strand,
        sub_strand: subStrand,
        learning_area: "Pre-Technical Studies",
        last_updated: new Date().toISOString(),
        section_a_count: mcq.length,
        section_b_count: sectionB.length,
        section_a: mcq.map((q, i) => ({
          number: i + 1,
          stem: q.stem,
          options: q.options,
          correct: q.correct,
          answer_letter: q._answer || q.answer_letter,
          image_path: q.imagePath ? path.relative(subDir, q.imagePath).replace(/\\/g, "/") : null
        })),
        section_b: sectionB.map((q, i) => ({
          number: i + 1,
          stem: q.stem,
          marks: q.marks,
          model_answer: q.modelAnswer,
          image_path: q.imagePath ? path.relative(subDir, q.imagePath).replace(/\\/g, "/") : null
        }))
      },
      null,
      2
    ),
    "utf8"
  );

  return {
    grade,
    strand,
    subStrand,
    mcq: mcq.length,
    sectionB: sectionB.length,
    addedMcq,
    addedB,
    examPath
  };
}

async function main() {
  console.log(IS_APPEND ? "APPEND mode — keeping existing questions, adding new unique ones\n" : "FULL build\n");
  const summary = [];
  for (const [grade, strandsMap] of Object.entries(PRE_TECHNICAL_JSS_LIBRARY)) {
    for (const [strand, subStrands] of Object.entries(strandsMap)) {
      for (const subStrand of subStrands) {
        // eslint-disable-next-line no-await-in-loop
        const row = await generateSubStrandPack({ grade, strand, subStrand });
        summary.push(row);
        const extra = IS_APPEND ? ` (+${row.addedMcq} A, +${row.addedB} B)` : "";
        process.stdout.write(`OK ${row.grade} | ${row.subStrand} | A:${row.mcq} B:${row.sectionB}${extra}\n`);
      }
    }
  }

  const totals = summary.reduce(
    (acc, r) => {
      acc.mcq += r.mcq;
      acc.sectionB += r.sectionB;
      acc.addedMcq += r.addedMcq || 0;
      acc.addedB += r.addedB || 0;
      return acc;
    },
    { mcq: 0, sectionB: 0, addedMcq: 0, addedB: 0 }
  );

  const manifestPath = path.join(ROOT, "MANIFEST.json");
  let prev = {};
  if (fs.existsSync(manifestPath)) {
    try {
      prev = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    } catch {
      prev = {};
    }
  }

  const manifest = {
    ...prev,
    updated_at: new Date().toISOString(),
    mode: IS_APPEND ? "append" : "full",
    learning_area: "Pre-Technical Studies",
    targets_per_sub_strand: TARGETS,
    sub_strands: summary.length,
    total_section_a: totals.mcq,
    total_section_b: totals.sectionB,
    last_append_added_a: IS_APPEND ? totals.addedMcq : undefined,
    last_append_added_b: IS_APPEND ? totals.addedB : undefined,
    output_root: ROOT,
    install_guide: "docs/INSTALL-PYTHON-TESSERACT-WINDOWS.md",
    items: summary
  };

  fs.mkdirSync(ROOT, { recursive: true });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");

  console.log("\n--- DONE ---");
  console.log(`Output: ${ROOT}`);
  console.log(`Section A total: ${totals.mcq}`);
  console.log(`Section B total: ${totals.sectionB}`);
  if (IS_APPEND) {
    console.log(`New unique added this run — A: ${totals.addedMcq}, B: ${totals.addedB}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
