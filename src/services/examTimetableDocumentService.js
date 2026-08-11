"use strict";

const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  ImageRun,
  VerticalAlign
} = require("docx");
const {
  createMeritDocumentSerial,
  buildQrDataUrlForVerifyUrl
} = require("./meritDocumentSerialService");

const JOEL_OMINO_CODE = "042/CS/001";
const ROOT = path.join(__dirname, "..", "..");
const LOGO_PATH = path.join(ROOT, "public", "images", "joel-omino-logo.png");

const GENERAL_INSTRUCTIONS = [
  "Candidates must report to the examination room at least fifteen (15) minutes before the scheduled start time.",
  "Seating is strictly by stream colour as indicated on the timetable and seating plan.",
  "Mobile phones, smart watches, and all unauthorised materials are prohibited in the examination room.",
  "Any suspected malpractice must be reported immediately to the Grade Supervisor or invigilator.",
  "The Grade Supervisor is responsible for the conduct of the examination and must remain on duty throughout each session."
];

function clean(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function buildInstitutionBlock(row) {
  const isJoel = String(row?.institution_code || "") === JOEL_OMINO_CODE
    || clean(row?.institution_name).toLowerCase().includes("joel omino")
    || Number(row?.id) === 3;
  return {
    name: row?.institution_name || "Institution",
    motto: isJoel ? "Aspire For Excellence" : "Excellence Through Knowledge, Character & Service",
    address: isJoel
      ? "P.O. Box 4286-40100, Kisumu"
      : (row?.postal_address
        ? `P.O. Box ${row.postal_address}, ${row?.village || row?.county || "Kenya"}`
        : `${row?.location || ""}, ${row?.county || "Kenya"}`.replace(/^,\s*/, "")),
    phone: isJoel ? "0748-747-167" : (row?.phone || "—"),
    email: isJoel ? "JOELOMINOJUNIORSCHOOL@GMAIL.COM / joelominopri06@yahoo.com" : (row?.email || "info@school.sc.ke"),
    imis: row?.institution_code || "—",
    logoPath: isJoel && fs.existsSync(LOGO_PATH) ? LOGO_PATH : null,
    isJoel
  };
}

function parseScheduleJson(raw) {
  if (!raw) return { slots: [] };
  if (typeof raw === "string") {
    try { return JSON.parse(raw); } catch (_) { return { slots: [] }; }
  }
  return raw;
}

function resolveExamTitle(scheduleJson, grade) {
  const titles = scheduleJson?.exam_titles || {};
  if (grade && titles[grade]) return clean(titles[grade]);
  if (scheduleJson?.exam_title) return clean(scheduleJson.exam_title);
  if (grade) return `${String(grade).toUpperCase()} EXAMINATION TIMETABLE`;
  return "EXAMINATION TIMETABLE";
}

function resolveGradeSupervisor(scheduleJson, grade) {
  const map = scheduleJson?.grade_supervisors || {};
  if (grade && map[grade]?.name) return clean(map[grade].name);
  if (scheduleJson?.grade_supervisor_name) return clean(scheduleJson.grade_supervisor_name);
  return "";
}

function activeStreamsForSlot(slot) {
  const list = (slot?.streams || []).filter(Boolean);
  if (!list.length || list.includes("All")) return ["All"];
  return list;
}

function formatInvigilatorsCell(slot) {
  const byStream = slot?.invigilators_by_stream || {};
  const streams = activeStreamsForSlot(slot);
  const lines = streams.map((st) => {
    const name = clean(byStream[st] || byStream.All || "");
    if (!name && Array.isArray(slot?.invigilators) && slot.invigilators.length) {
      return { stream: st, name: clean(slot.invigilators[0]) };
    }
    return { stream: st, name: name || "—" };
  });
  return lines;
}

function formatTimeRange(slot) {
  const norm = (t) => {
    const parts = String(t || "").trim().split(":");
    if (parts.length < 2) return String(t || "").trim();
    return `${Number(parts[0])}:${String(parts[1]).padStart(2, "0")}`;
  };
  if (slot?.time_start && slot?.time_end) {
    return `${norm(slot.time_start)} – ${norm(slot.time_end)}`;
  }
  if (slot?.time) return clean(slot.time);
  const h = Number(slot?.duration_hours || 0);
  const m = Number(slot?.duration_minutes || 0);
  if (h || m) return `${h ? `${h}h` : ""}${m ? ` ${m}m` : ""}`.trim();
  return "—";
}

function gradeSortKey(grade) {
  const g = String(grade || "").trim();
  const m = g.match(/(\d+)/);
  if (m) return Number(m[1]);
  if (/pp\s*1|pp1/i.test(g)) return 0;
  if (/pp\s*2|pp2/i.test(g)) return 0.5;
  return 999;
}

function formatDayLabel(dateStr, dayNum) {
  if (!dateStr || dateStr === "—") return `Day ${dayNum}`;
  try {
    const d = new Date(String(dateStr).includes("T") ? dateStr : `${dateStr}T12:00:00`);
    if (!Number.isFinite(d.getTime())) return `Day ${dayNum} — ${dateStr}`;
    const weekday = d.toLocaleDateString("en-GB", { weekday: "long" });
    const longDate = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    return `Day ${dayNum} — ${weekday}, ${longDate}`;
  } catch (_) {
    return `Day ${dayNum} — ${dateStr}`;
  }
}

function normalizeTimetableDateKey(dateStr) {
  const raw = clean(dateStr);
  if (!raw || raw === "—") return "—";
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const d = new Date(raw.includes("T") ? raw : `${raw}T12:00:00`);
  if (Number.isFinite(d.getTime())) return d.toISOString().slice(0, 10);
  return raw;
}

function timetableTimeKey(slot) {
  const tr = slot?.time_start && slot?.time_end
    ? { start: slot.time_start, end: slot.time_end }
    : null;
  const norm = (t) => {
    const parts = String(t || "").trim().split(":");
    if (parts.length < 2) return String(t || "").trim();
    return `${Number(parts[0])}:${String(parts[1]).padStart(2, "0")}`;
  };
  if (tr) return `${norm(tr.start)}|${norm(tr.end)}`;
  const label = formatTimeRange(slot);
  return label;
}

function groupSlotsByGradeAndDay(slots) {
  const byGrade = new Map();
  for (const slot of slots || []) {
    const grade = clean(slot?.grade) || "Unassigned";
    if (!byGrade.has(grade)) byGrade.set(grade, []);
    byGrade.get(grade).push(slot);
  }
  const grades = [...byGrade.keys()].sort((a, b) => gradeSortKey(b) - gradeSortKey(a));
  return grades.map((grade) => {
    const gradeSlots = byGrade.get(grade) || [];
    const byDate = new Map();
    for (const s of gradeSlots) {
      const d = normalizeTimetableDateKey(s.date);
      if (!byDate.has(d)) byDate.set(d, []);
      byDate.get(d).push(s);
    }
    const dates = [...byDate.keys()].sort((a, b) => {
      if (a === "—") return 1;
      if (b === "—") return -1;
      return a.localeCompare(b);
    });
    const days = dates.map((date, idx) => ({
      dayNum: idx + 1,
      date,
      dateLabel: formatDayLabel(date, idx + 1),
      slots: (byDate.get(date) || []).slice().sort((a, b) =>
        String(a.time_start || a.time || "").localeCompare(String(b.time_start || b.time || ""))
      )
    }));
    return { grade, days };
  });
}

function learningAreaLabel(slot) {
  const la = clean(slot?.learning_area || "—");
  const paper = clean(slot?.paper || "");
  if (!paper) return la;
  const paperLabels = {
    PP1: "Paper 1 (PP1)", PP2: "Paper 2 (PP2)",
    A: "Section A", B: "Section B",
    GRM: "Grammar (GRM)", COMP: "Composition (COMP)"
  };
  const paperLabel = paperLabels[String(paper).toUpperCase()] || paper;
  return `${la} — ${paperLabel}`;
}

function collectDayStreams(daySlots) {
  const streamSet = new Set();
  (daySlots || []).forEach((slot) => {
    const byStream = slot?.invigilators_by_stream || {};
    Object.keys(byStream).forEach((st) => { if (st && st !== "All") streamSet.add(st); });
    (slot?.streams || []).filter((st) => st && st !== "All").forEach((st) => streamSet.add(st));
  });
  return [...streamSet].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

function invigilatorNameForStream(slot, stream) {
  const byStream = slot?.invigilators_by_stream || {};
  return clean(byStream[stream] || "");
}

function buildDayInvigilatorMatrix(daySlots) {
  const streams = collectDayStreams(daySlots);
  const streamUniform = {};
  streams.forEach((st) => {
    const names = (daySlots || []).map((s) => invigilatorNameForStream(s, st)).filter(Boolean);
    const uniq = [...new Set(names)];
    streamUniform[st] = uniq.length <= 1 ? (uniq[0] || "") : null;
  });
  const allUniform = streams.length > 0 && streams.every((st) => streamUniform[st] !== null);
  return { streams, streamUniform, allUniform };
}

function formatMergedInvigilatorLines(streams, streamUniform) {
  return (streams || []).map((st) => {
    const name = streamUniform[st];
    if (!name) return null;
    return { stream: st, name };
  }).filter(Boolean);
}

function sessionScheduleLabel(slot) {
  return `${formatTimeRange(slot)}\n${learningAreaLabel(slot)}`;
}

function collectGradeTimeColumns(days) {
  const map = new Map();
  (days || []).forEach(({ slots }) => (slots || []).forEach((s) => {
    const label = formatTimeRange(s);
    const key = String(s.time_start || s.time || "");
    if (!map.has(label)) map.set(label, key);
  }));
  return [...map.entries()]
    .sort((a, b) => String(a[1]).localeCompare(String(b[1])))
    .map((e) => e[0]);
}

function formatDayParts(dateStr) {
  if (!dateStr || dateStr === "—") return { weekday: "", dateText: "—" };
  const iso = String(dateStr).trim();
  const d = new Date(iso.includes("T") ? iso : `${iso}T12:00:00`);
  if (!Number.isFinite(d.getTime())) return { weekday: "", dateText: iso };
  return {
    weekday: d.toLocaleDateString("en-GB", { weekday: "long" }),
    dateText: d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
  };
}

function dayInvigilatorLines(daySlots) {
  const { streams, streamUniform } = buildDayInvigilatorMatrix(daySlots);
  return streams.map((st) => {
    if (streamUniform[st]) return { stream: st, name: streamUniform[st] };
    const names = [...new Set((daySlots || []).map((s) => invigilatorNameForStream(s, st)).filter(Boolean))];
    return { stream: st, name: names.join(" / ") || "—" };
  });
}

function laLabelsForTime(daySlots, timeLabel) {
  return (daySlots || [])
    .filter((s) => formatTimeRange(s) === timeLabel)
    .map((s) => learningAreaLabel(s));
}

function safeFilename(base) {
  return String(base || "Timetable").replace(/[^\w.-]+/g, "_").replace(/_+/g, "_");
}

function filterSlots(slots, gradeFilter) {
  let items = (slots || []).slice();
  if (gradeFilter) items = items.filter((s) => clean(s.grade) === clean(gradeFilter));
  return items;
}

function hashTimetablePayload(scheduleJson, grade) {
  const crypto = require("crypto");
  const payload = {
    exam_title: resolveExamTitle(scheduleJson, grade),
    grade_supervisor: resolveGradeSupervisor(scheduleJson, grade),
    slots: filterSlots(scheduleJson?.slots || [], grade).map((s) => ({
      la: s.learning_area,
      paper: s.paper,
      date: s.date,
      time: formatTimeRange(s),
      inv: formatInvigilatorsCell(s)
    }))
  };
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

async function loadInstitution(query, institutionId) {
  const rows = await query(
    `SELECT id, institution_name, institution_code, county, sub_county, location, postal_address, village, phone, email
     FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  return rows[0] || null;
}

async function loadTimetableRecord(query, institutionId, timetableId) {
  const rows = await query(
    `SELECT t.*, b.batch_number, b.exam_session, b.term, b.academic_year
     FROM exam_timetable_schedules t
     LEFT JOIN exam_batch_numbers b ON b.id = t.batch_id AND b.institution_id = t.institution_id
     WHERE t.id = ? AND t.institution_id = ? AND t.status != 'archived'
     LIMIT 1`,
    [timetableId, institutionId]
  ).catch(() => []);
  return rows[0] || null;
}

async function createTimetableSerial(query, institutionId, timetableRow, scheduleJson, grade, user, ip) {
  const report = {
    institution_id: institutionId,
    batch_id: timetableRow?.batch_id || null,
    meta: { batch: timetableRow?.batch_number || "", reportTitle: "Examination Timetable" },
    exam: {
      batch: timetableRow?.batch_number || "",
      term: timetableRow?.term || "",
      examType: timetableRow?.exam_session || ""
    },
    institution: { name: "" },
    schoolKpi: { meanScore: null, assessed: filterSlots(scheduleJson?.slots || [], grade).length },
    gradeSummary: grade ? [{ grade, mean: null, sat: 0, registeredForExam: 0, nominalRoll: 0 }] : []
  };
  report._timetableHash = hashTimetablePayload(scheduleJson, grade);
  return createMeritDocumentSerial(query, report, {
    institution_id: institutionId,
    batch_id: timetableRow?.batch_id || 0,
    scope: { level: grade ? "grade" : "institution", grade: grade || null, stream: null },
    user: user || {},
    ip,
    system_status: "Active"
  });
}

function docxBorder() {
  return {
    top: { style: BorderStyle.SINGLE, size: 8, color: "0D1B2E" },
    bottom: { style: BorderStyle.SINGLE, size: 8, color: "0D1B2E" },
    left: { style: BorderStyle.SINGLE, size: 8, color: "0D1B2E" },
    right: { style: BorderStyle.SINGLE, size: 8, color: "0D1B2E" }
  };
}

function docxCell(text, opts = {}) {
  return new TableCell({
    verticalAlign: VerticalAlign.CENTER,
    borders: docxBorder(),
    width: opts.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    children: [new Paragraph({
      alignment: opts.align || AlignmentType.LEFT,
      children: [new TextRun({ text: String(text ?? ""), bold: Boolean(opts.bold), size: opts.size || 20 })]
    })]
  });
}

function docxInvigilatorCell(lines) {
  const children = (lines || []).flatMap((ln, idx) => {
    const runs = [
      new TextRun({ text: `${ln.stream}: `, bold: true, size: 20 }),
      new TextRun({ text: ln.name || "—", size: 20 })
    ];
    if (idx < lines.length - 1) runs.push(new TextRun({ break: 1 }));
    return runs;
  });
  if (!children.length) children.push(new TextRun({ text: "—", size: 20 }));
  return new TableCell({
    verticalAlign: VerticalAlign.CENTER,
    borders: docxBorder(),
    children: [new Paragraph({ children })]
  });
}

async function buildDocxBuffer(ctx) {
  const { inst, scheduleJson, slots, serialNo, qrDataUrl } = ctx;
  const grouped = groupSlotsByGradeAndDay(slots);
  const children = [];

  if (inst.logoPath && fs.existsSync(inst.logoPath)) {
    const imgData = fs.readFileSync(inst.logoPath);
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new ImageRun({ data: imgData, transformation: { width: 72, height: 72 } })]
    }));
  }

  children.push(
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: inst.name, bold: true, size: 32 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `"${inst.motto}"`, italics: true, size: 20 })] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: `${inst.address}  |  Tel: ${inst.phone}  |  ${inst.email}  |  IMIS: ${inst.imis}`, size: 18 })]
    }),
    new Paragraph({ text: "" }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "EXAMINATION TIMETABLE", bold: true, size: 28, underline: {} })] }),
    new Paragraph({ text: "" })
  );

  grouped.forEach(({ grade, days }) => {
    const examTitle = resolveExamTitle(scheduleJson, grade);
    const gradeSupervisor = resolveGradeSupervisor(scheduleJson, grade);
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: `${String(grade).toUpperCase()} — ${examTitle}`, bold: true, size: 24, color: "0D5E6E" })]
    }));
    if (gradeSupervisor) {
      children.push(new Paragraph({
        children: [new TextRun({ text: `Grade Supervisor: ${gradeSupervisor}`, bold: true, size: 20 })]
      }));
    }
    children.push(new Paragraph({ text: "" }));

    const times = collectGradeTimeColumns(days);
    const headerCells = [docxCell("Day / Time", { bold: true })];
    times.forEach((t) => headerCells.push(docxCell(t, { bold: true, align: AlignmentType.CENTER })));
    headerCells.push(docxCell("Invigilators (by Stream)", { bold: true }));
    const headerRow = new TableRow({ tableHeader: true, cantSplit: true, children: headerCells });

    const dataRows = (days || []).map(({ dayNum, date, slots: daySlots }) => {
      const { weekday, dateText } = formatDayParts(date);
      const dayCell = new TableCell({
        verticalAlign: VerticalAlign.CENTER,
        borders: docxBorder(),
        children: [
          new Paragraph({ children: [new TextRun({ text: `Day ${dayNum}`, bold: true, size: 16, color: "0D5E6E" })] }),
          new Paragraph({ children: [new TextRun({ text: weekday, bold: true, size: 20 })] }),
          new Paragraph({ children: [new TextRun({ text: dateText, size: 18, color: "475569" })] })
        ]
      });
      const timeCells = times.map((t) => {
        const las = laLabelsForTime(daySlots, t);
        return docxCell(las.length ? las.join(" / ") : "—", { align: AlignmentType.CENTER });
      });
      const invLines = dayInvigilatorLines(daySlots);
      const invCell = new TableCell({
        verticalAlign: VerticalAlign.CENTER,
        borders: docxBorder(),
        children: [new Paragraph({
          children: (invLines.length ? invLines : [{ stream: "", name: "—" }]).flatMap((ln, lineIdx, arr) => {
            const runs = ln.stream
              ? [new TextRun({ text: `${ln.stream}: `, bold: true, size: 18 }), new TextRun({ text: ln.name || "—", size: 18 })]
              : [new TextRun({ text: ln.name || "—", size: 18 })];
            if (lineIdx < arr.length - 1) runs.push(new TextRun({ break: 1 }));
            return runs;
          })
        })]
      });
      return new TableRow({ cantSplit: true, children: [dayCell, ...timeCells, invCell] });
    });

    children.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [headerRow, ...dataRows]
    }));
    children.push(new Paragraph({ text: "" }));
  });

  children.push(new Paragraph({ children: [new TextRun({ text: "General Instructions", bold: true, size: 24 })] }));
  GENERAL_INSTRUCTIONS.forEach((item, idx) => {
    children.push(new Paragraph({
      children: [new TextRun({ text: `${idx + 1}. ${item}`, size: 20 })]
    }));
  });

  children.push(new Paragraph({ text: "" }));
  children.push(new Paragraph({
    children: [
      new TextRun({ text: "Grade Supervisor: _________________________    ", size: 20 }),
      new TextRun({ text: "Director of Studies: _________________________", size: 20, break: 1 }),
      new TextRun({ text: "Head Teacher: _________________________    ", size: 20, break: 1 }),
      new TextRun({ text: "Date: _________________________", size: 20, break: 1 })
    ]
  }));

  if (serialNo) {
    children.push(new Paragraph({ text: "" }));
    children.push(new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [new TextRun({ text: `Verify: ${serialNo}`, size: 16, color: "555555" })]
    }));
  }

  if (qrDataUrl && qrDataUrl.startsWith("data:image")) {
    try {
      const b64 = qrDataUrl.split(",")[1];
      const qrBuf = Buffer.from(b64, "base64");
      children.push(new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [new ImageRun({ data: qrBuf, transformation: { width: 80, height: 80 } })]
      }));
    } catch (_) { /* optional QR in docx */ }
  }

  const doc = new Document({
    sections: [{
      properties: {
        page: {
          margin: { top: 720, right: 720, bottom: 720, left: 720 }
        }
      },
      children
    }]
  });
  return Packer.toBuffer(doc);
}

async function buildPdfBuffer(ctx) {
  const { inst, scheduleJson, slots, serialNo, qrDataUrl } = ctx;
  const grouped = groupSlotsByGradeAndDay(slots);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4" });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    if (inst.logoPath && fs.existsSync(inst.logoPath)) {
      try {
        doc.image(inst.logoPath, doc.page.margins.left + pageWidth / 2 - 30, doc.y, { width: 60 });
        doc.moveDown(4.5);
      } catch (_) { /* optional logo */ }
    }

    doc.fontSize(14).font("Helvetica-Bold").text(inst.name, { align: "center" });
    doc.fontSize(9).font("Helvetica-Oblique").text(`"${inst.motto}"`, { align: "center" });
    doc.fontSize(8).font("Helvetica").text(
      `${inst.address}  |  Tel: ${inst.phone}  |  ${inst.email}  |  IMIS: ${inst.imis}`,
      { align: "center" }
    );
    doc.moveDown(0.8);
    doc.fontSize(12).font("Helvetica-Bold").text("EXAMINATION TIMETABLE", { align: "center", underline: true });
    doc.moveDown(0.8);

    grouped.forEach(({ grade, days }) => {
      const examTitle = resolveExamTitle(scheduleJson, grade);
      const gradeSupervisor = resolveGradeSupervisor(scheduleJson, grade);
      const bottom = doc.page.height - doc.page.margins.bottom;
      if (doc.y > bottom - 160) {
        doc.addPage();
      }
      doc.fontSize(11).font("Helvetica-Bold").fillColor("#0D5E6E").text(`${String(grade).toUpperCase()} — ${examTitle}`, { align: "center" });
      doc.fillColor("#000000");
      if (gradeSupervisor) {
        doc.fontSize(9).font("Helvetica-Bold").text(`Grade Supervisor: ${gradeSupervisor}`, { align: "left" });
      }
      doc.moveDown(0.4);

      const times = collectGradeTimeColumns(days);
      const dayColW = pageWidth * 0.15;
      const invColW = pageWidth * 0.22;
      const timeColW = times.length ? (pageWidth - dayColW - invColW) / times.length : 0;
      const colWidths = [dayColW, ...times.map(() => timeColW), invColW];
      const headers = ["Day / Time", ...times, "Invigilators (by Stream)"];

      const drawMatrixHeader = (startY) => {
        let x = doc.page.margins.left;
        doc.fontSize(7.5).font("Helvetica-Bold");
        headers.forEach((h, i) => {
          doc.rect(x, startY, colWidths[i], 22).stroke();
          doc.text(String(h), x + 3, startY + 4, { width: colWidths[i] - 6, align: i === 0 ? "left" : "center" });
          x += colWidths[i];
        });
        return startY + 22;
      };

      let y = drawMatrixHeader(doc.y);
      doc.font("Helvetica").fontSize(7.5);

      (days || []).forEach(({ dayNum, date, slots: daySlots }) => {
        const { weekday, dateText } = formatDayParts(date);
        const dayText = `Day ${dayNum}\n${weekday}\n${dateText}`;
        const invText = dayInvigilatorLines(daySlots).map((ln) => `${ln.stream}: ${ln.name}`).join("\n") || "—";
        const cellTexts = [
          dayText,
          ...times.map((t) => {
            const las = laLabelsForTime(daySlots, t);
            return las.length ? las.join(" / ") : "—";
          }),
          invText
        ];
        const heights = cellTexts.map((t, i) =>
          Math.max(24, doc.heightOfString(String(t), { width: colWidths[i] - 6 }) + 8)
        );
        const h = Math.max(...heights);
        if (y + h > bottom - 80) {
          doc.addPage();
          y = drawMatrixHeader(doc.page.margins.top);
        }
        let x = doc.page.margins.left;
        cellTexts.forEach((t, i) => {
          doc.rect(x, y, colWidths[i], h).stroke();
          doc.text(String(t), x + 3, y + 4, { width: colWidths[i] - 6, align: i === 0 || i === cellTexts.length - 1 ? "left" : "center" });
          x += colWidths[i];
        });
        y += h;
      });
      doc.y = y + 10;
      doc.moveDown(0.5);
    });

    doc.fontSize(10).font("Helvetica-Bold").text("General Instructions");
    doc.fontSize(8).font("Helvetica");
    GENERAL_INSTRUCTIONS.forEach((item, idx) => {
      doc.text(`${idx + 1}. ${item}`, { lineGap: 2 });
    });
    doc.moveDown(0.5);
    doc.text("Grade Supervisor: _________________________");
    doc.text("Director of Studies: _________________________");
    doc.text("Head Teacher: _________________________");
    doc.text("Date: _________________________");

    if (serialNo) {
      doc.fontSize(7).fillColor("#555555").text(
        `Verify: ${serialNo}`,
        doc.page.width - doc.page.margins.right - 180,
        doc.page.height - doc.page.margins.bottom - 90,
        { width: 180, align: "right" }
      );
    }
    if (qrDataUrl && qrDataUrl.startsWith("data:image")) {
      try {
        const b64 = qrDataUrl.split(",")[1];
        const qrBuf = Buffer.from(b64, "base64");
        doc.image(qrBuf, doc.page.width - doc.page.margins.right - 70, doc.page.height - doc.page.margins.bottom - 85, { width: 60 });
      } catch (_) { /* optional */ }
    }

    doc.end();
  });
}

async function generateTimetableDocuments(query, institutionId, options = {}) {
  const timetableId = Number(options.timetable_id || options.timetableId || 0);
  let timetableRow = null;
  let scheduleJson = options.schedule_json || null;

  if (timetableId) {
    timetableRow = await loadTimetableRecord(query, institutionId, timetableId);
    if (!timetableRow) return { error: "Timetable not found.", status: 404 };
    scheduleJson = parseScheduleJson(timetableRow.schedule_json);
  } else if (!scheduleJson) {
    return { error: "schedule_json or timetable_id required.", status: 400 };
  } else {
    scheduleJson = parseScheduleJson(scheduleJson);
  }

  const gradeFilter = clean(options.grade || "");
  const slots = filterSlots(scheduleJson?.slots || [], gradeFilter || null);
  if (!slots.length) return { error: "No timetable slots for the selected grade.", status: 400 };

  const instRow = await loadInstitution(query, institutionId);
  const inst = buildInstitutionBlock(instRow || {});
  const grade = gradeFilter || clean(slots[0]?.grade) || "";
  const examTitle = resolveExamTitle(scheduleJson, grade);
  const gradeSupervisor = resolveGradeSupervisor(scheduleJson, grade);

  let serialNo = null;
  let qrDataUrl = null;
  let verifyUrl = null;
  try {
    const serial = await createTimetableSerial(
      query,
      institutionId,
      timetableRow || { batch_id: options.batch_id, batch_number: options.batch_number },
      scheduleJson,
      grade,
      options.user,
      options.ip
    );
    serialNo = serial?.serialNo || null;
    verifyUrl = serial?.verifyUrl || null;
    qrDataUrl = serial?.qrDataUrl || (verifyUrl ? await buildQrDataUrlForVerifyUrl(verifyUrl) : null);
  } catch (err) {
    console.warn("[exam_timetable_document] serial:", err?.message || err);
  }

  const ctx = { inst, scheduleJson, slots, serialNo, qrDataUrl, verifyUrl };
  const [docxBuffer, pdfBuffer] = await Promise.all([
    buildDocxBuffer(ctx),
    buildPdfBuffer(ctx)
  ]);

  const assessmentName = examTitle.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_").slice(0, 48) || "Assessment";
  const gradeName = safeFilename(grade || "AllGrades");
  const filename = `${gradeName}_${assessmentName}_Timetable`;

  return {
    filename,
    docx_filename: `${filename}.docx`,
    pdf_filename: `${filename}.pdf`,
    docx_buffer: docxBuffer,
    pdf_buffer: pdfBuffer,
    serial_no: serialNo,
    verify_url: verifyUrl,
    qr_data_url: qrDataUrl,
    exam_title: examTitle,
    grade_supervisor: gradeSupervisor
  };
}

module.exports = {
  buildInstitutionBlock,
  resolveExamTitle,
  resolveGradeSupervisor,
  formatInvigilatorsCell,
  generateTimetableDocuments,
  loadTimetableRecord,
  GENERAL_INSTRUCTIONS
};
