"use strict";

const fs = require("fs");
const path = require("path");
const { bandFromPct, band8FromPct } = require("./institutionMeritReportService");

function esc(t) {
  return String(t ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function bandFromScore(score) {
  return bandFromPct(Number(score));
}

function bandBadge(band, band8) {
  const code = band8 && band8 !== "—" ? band8 : String(band || "ME").toUpperCase();
  const family = code.slice(0, 2);
  return `<span class="grade-badge grade-${esc(family)}">${esc(code)}</span>`;
}

function barHtml(pct, band) {
  const w = Math.min(100, Math.max(0, Number(pct) || 0));
  const cls = { EE: "ee", ME: "me", AE: "ae", BE: "be" }[String(band || "ME").toUpperCase()] || "me";
  return `<div class="bar-wrap"><div class="bar-track"><div class="bar-fill ${cls}" style="width:${w}%"></div></div><span class="bar-pct">${Math.round(w)}%</span></div>`;
}

function rankBadge(rank) {
  const r = Number(String(rank || "").replace(/\D/g, ""));
  if (r === 1) return `<span class="rank-badge rank-1">🥇 1st</span>`;
  if (r === 2) return `<span class="rank-badge rank-2">🥈 2nd</span>`;
  if (r === 3) return `<span class="rank-badge rank-3">🥉 3rd</span>`;
  if (r === 4) return `<span class="rank-badge rank-3">4th</span>`;
  return `<span class="rank-badge rank-n">${esc(rank)}</span>`;
}

const JOEL_JS_COLUMN_GROUPS = [
  { label: "ENG", cols: [{ label: "PP1" }, { label: "PP2" }, { label: "TOT", total: true }] },
  { label: "KSW", cols: [{ label: "PP1" }, { label: "PP2" }, { label: "JUM", total: true }] },
  { label: "MAT", cols: [{ label: "MAT", single: true }] },
  { label: "INTS", cols: [{ label: "INTS", single: true }] },
  { label: "AGRIC", cols: [{ label: "AGRIC", single: true }] },
  { label: "SST", cols: [{ label: "SST", single: true }] },
  { label: "CRE", cols: [{ label: "CRE", single: true }] },
  { label: "CA", cols: [{ label: "CA", single: true }] },
  { label: "PT", cols: [{ label: "PT", single: true }] }
];

function buildJoelLaHeaders(laColumnGroups) {
  if (!laColumnGroups?.length) return { groupHeads: "", subHeads: "", colCount: 0 };
  const groupHeads = laColumnGroups.map((g) => `<th colspan="${g.cols.length}">${esc(g.label)}</th>`).join("");
  const subHeads = laColumnGroups.map((g) => g.cols.map((c) => `<th>${esc(c.label)}</th>`).join("")).join("");
  return { groupHeads, subHeads, colCount: laColumnGroups.reduce((n, g) => n + g.cols.length, 0) };
}

function renderScoreCells(row, laColumnGroups) {
  let cells = row?.scoreCells?.length ? row.scoreCells : null;
  if (!cells?.length && Array.isArray(row?.scores) && row.scores.length && laColumnGroups?.length) {
    const flatCols = laColumnGroups.flatMap((g) => g.cols || []);
    cells = row.scores.map((val, i) => ({
      value: val,
      label: flatCols[i]?.label || "",
      isTotal: Boolean(flatCols[i]?.total)
    }));
  }
  if (cells?.length) {
    return cells.map((c) => {
      const val = c.value != null && c.value !== "" ? c.value : "—";
      let cls = "";
      if (val === "X" || val === "Y") cls = " class=\"joel-la-code\"";
      else if (c.isTotal) cls = " class=\"joel-la-tot\"";
      return `<td${cls}>${esc(val)}</td>`;
    }).join("");
  }
  return (laColumnGroups || []).flatMap((g) => g.cols.map(() => "<td>—</td>")).join("");
}

function resolveJoelColumnGroupsFromReport(d) {
  if (d?.laColumnGroups?.length) return d.laColumnGroups;
  const section = (d?.fullMeritByGrade || [])[0];
  if (section?.laColumnGroups?.length) return section.laColumnGroups;
  if (d?.joelCompositeLayout || d?.reportLayout === "joel-grade9" || d?.institution?.isJoel) return JOEL_JS_COLUMN_GROUPS;
  return null;
}

function renderLaStreamMeanRows(rows, escFn) {
  const esc = escFn || ((t) => String(t ?? ""));
  if (!rows?.length) return "";
  const sorted = [...rows].sort((a, b) => {
    const laCmp = String(a.learning_area || "").localeCompare(String(b.learning_area || ""));
    if (laCmp) return laCmp;
    const ga = String(a.grade || "").match(/(\d+)/);
    const gb = String(b.grade || "").match(/(\d+)/);
    if (ga && gb && ga[1] !== gb[1]) return Number(gb[1]) - Number(ga[1]);
    return String(a.stream || "").localeCompare(String(b.stream || ""));
  });
  const groups = [];
  sorted.forEach((row) => {
    const last = groups[groups.length - 1];
    if (last && last.learning_area === row.learning_area) last.items.push(row);
    else groups.push({ learning_area: row.learning_area, items: [row] });
  });
  return groups.flatMap((g) => g.items.map((row, i) => {
    const laCell = i === 0
      ? `<td rowspan="${g.items.length}" style="text-align:left;padding-left:6px;font-weight:600;vertical-align:middle;">${esc(g.learning_area)}</td>`
      : "";
    const gradeLabel = String(row.grade || "").replace(/^Grade\s/i, "Gr.");
    return `<tr>${laCell}<td>${esc(gradeLabel)}</td><td>${esc(row.stream)}</td><td style="font-weight:700;color:#2563eb;">${row.mean}</td><td>${row.learners || "—"}</td></tr>`;
  })).join("");
}

function renderMeritTableBlock(sections, laShort, sectionTitle, opts = {}) {
  if (!sections?.length) return "";
  const joelComposite = Boolean(opts.joelComposite || opts.institutionIsJoel);
  const defaultGroups = opts.laColumnGroups || sections[0]?.laColumnGroups || resolveJoelColumnGroupsFromReport(opts.reportData) || null;
  const perSectionTables = sections.map((section) => {
    const secGroups = section.laColumnGroups || defaultGroups;
    const secJoel = joelComposite && secGroups?.length;
    let laSubHeads;
    let laMkGd;
    let colCount = 12;
    if (secJoel) {
      const jh = buildJoelLaHeaders(secGroups);
      laSubHeads = jh.groupHeads;
      laMkGd = jh.subHeads;
      colCount = 12 + jh.colCount;
    } else {
      const short = section.laShort || laShort || [];
      laSubHeads = short.map((la) => `<th colspan="2">${esc(la)}</th>`).join("");
      laMkGd = short.map(() => "<th>MK</th><th>GD</th>").join("");
      colCount = 12 + short.length * 2;
    }
    const header = `<tr><td colspan="${colCount}" class="grade-header">▸ ${esc(section.grade)}</td></tr>`;
    const body = (section.rows || []).map((r) => {
      const pctColor = r.band === "EE" ? "#1a7a3a" : "#2563eb";
      const b8 = r.band8 || band8FromPct(r.pct).code;
      return `<tr class="${esc(r.posClass || "")}">
        <td class="pos-cell">${esc(r.instRank)}</td><td>${esc(r.adm)}</td><td class="name-cell">${esc(r.name)}</td>
        <td>${esc(r.gender)}</td><td>${esc(r.grade)}</td><td>${esc(r.stream)}</td>
        ${renderScoreCells(r, secGroups)}
        <td class="total-cell">${r.total}</td><td style="color:${pctColor};font-weight:700;">${r.pct}%</td><td>${r.mean}</td>
        <td>${esc(r.band || "—")}</td><td class="pos-cell">${r.stPos}</td><td class="pos-cell">${r.gdPos}</td>
        <td style="color:${pctColor};font-weight:600;">${bandBadge(r.band, b8)} ${esc(r.remarks || "")}</td>
      </tr>`;
    }).join("");
    const theadRow1 = secJoel
      ? `<tr>
  <th rowspan="2">POS</th><th rowspan="2">ADM NO.</th><th rowspan="2" style="text-align:left;padding-left:6px;">LEARNER NAME</th>
  <th rowspan="2">GDR</th><th rowspan="2">GRADE</th><th rowspan="2">STREAM</th>${laSubHeads}
  <th rowspan="2">TOTAL</th><th rowspan="2">%</th><th rowspan="2">MEAN</th><th rowspan="2">BAND</th>
  <th rowspan="2">ST.POS</th><th rowspan="2">GD.POS</th><th rowspan="2">REMARKS</th>
</tr><tr class="sub-head joel-la-sub">${laMkGd}</tr>`
      : `<tr>
  <th rowspan="2">POS</th><th rowspan="2">ADM NO.</th><th rowspan="2" style="text-align:left;padding-left:6px;">LEARNER NAME</th>
  <th rowspan="2">GDR</th><th rowspan="2">GRADE</th><th rowspan="2">STREAM</th>${laSubHeads}
  <th rowspan="2">TOTAL</th><th rowspan="2">%</th><th rowspan="2">MEAN</th><th rowspan="2">BAND</th>
  <th rowspan="2">ST.POS</th><th rowspan="2">GD.POS</th><th rowspan="2">REMARKS</th>
</tr><tr class="sub-head">${laMkGd}</tr>`;
    return `<div class="table-wrap${secJoel ? " joel-composite-merit" : ""}"><table><thead>${theadRow1}</thead><tbody>${header}${body}</tbody></table></div>`;
  }).join("");
  return `
<div class="section-head">${esc(sectionTitle)}</div>
${perSectionTables}`;
}

function logoHtml(inst) {
  if (inst.logoUrl) {
    return `<div class="lh-logo"><img src="${esc(inst.logoUrl)}" alt="School logo"></div>`;
  }
  return `<div class="lh-logo"><span style="font-size:9px;color:#666;text-align:center;padding:4px;">LOGO</span></div>`;
}

function qrHtml(d) {
  if (d.qrDataUrl) return `<img src="${esc(d.qrDataUrl)}" alt="Official verification QR">`;
  return "";
}

function loadMeritCss() {
  const cssPath = path.join(__dirname, "../../public/css/imis-merit-list-report.css");
  try {
    return fs.readFileSync(cssPath, "utf8");
  } catch (_) {
    return "body{font-family:Segoe UI,Arial,sans-serif;font-size:10px;} table{border-collapse:collapse;width:100%} th,td{border:1px solid #333;padding:3px 4px;text-align:center}";
  }
}

function renderMeritPage(data) {
  const d = data || {};
  const inst = d.institution || {};
  const meta = d.meta || {};
  const exam = d.exam || {};
  const kpi = d.schoolKpi || {};
  const laShort = d.laShort || (d.learningAreas || []).map((_, i) => `LA ${i + 1}`);

  const schoolTotal = (d.gradeSummary || []).reduce((acc, g) => ({
    streams: acc.streams + g.streams,
    nominalRoll: acc.nominalRoll + (g.nominalRoll || g.enrolled || 0),
    registered: acc.registered + (g.registeredForExam || g.registered || g.enrolled || 0),
    enrolled: acc.enrolled + (g.registeredForExam || g.registered || g.enrolled || 0),
    sat: acc.sat + g.sat,
    absent: acc.absent + g.absent,
    ee: acc.ee + g.ee, me: acc.me + g.me, ae: acc.ae + g.ae, be: acc.be + g.be
  }), { streams: 0, nominalRoll: 0, registered: 0, enrolled: 0, sat: 0, absent: 0, ee: 0, me: 0, ae: 0, be: 0 });

  const schoolMean = kpi.meanScore || "0%";
  const schoolMeanNum = parseFloat(String(schoolMean).replace("%", "")) || 0;
  const schoolBand = bandFromScore(schoolMeanNum);
  const totalAssessed = Number(String(kpi.assessed || "").replace(/,/g, "")) || schoolTotal.sat;
  const enrolledNum = parseInt(String(exam.enrolled || "").replace(/[^\d]/g, ""), 10) || schoolTotal.registered || schoolTotal.enrolled;
  const satNum = parseInt(String(exam.sat || "").replace(/[^\d]/g, ""), 10) || schoolTotal.sat;
  const absentNum = parseInt(String(exam.absent || "").replace(/[^\d]/g, ""), 10) || schoolTotal.absent;
  const eeRate = kpi.eeRate || (schoolTotal.sat ? `${Math.round((schoolTotal.ee / schoolTotal.sat) * 1000) / 10}%` : "0%");
  const attendanceCompletion = kpi.attendanceCompletion || kpi.completionRate || (enrolledNum ? `${Math.round((satNum / enrolledNum) * 1000) / 10}%` : "100%");
  const marksEntryCompletion = kpi.marksEntryCompletion || "—";
  const pctAbsentSchool = enrolledNum ? `${Math.round((absentNum / enrolledNum) * 1000) / 10}%` : "0%";
  const teachersTermLabel = `${exam.term || "Term One"} ${exam.academicYear || ""}`.trim();
  const reportTitle = d.reportTitle || "Institution Assessment Merit List and Performance for Grade 1–9";
  const imisCode = inst.imis || inst.nemis || "—";
  const hideSystem = meta.hideSystemMeta !== false;
  const joelComposite = Boolean(d.joelCompositeLayout || d.reportLayout === "joel-grade9" || inst.isJoel);
  const laColumnGroups = resolveJoelColumnGroupsFromReport(d);
  const laShortResolved = laColumnGroups ? laColumnGroups.flatMap((g) => g.cols.map((c) => c.label)) : laShort;
  const meritOpts = { joelComposite, laColumnGroups, institutionIsJoel: inst.isJoel, reportData: d };
  const fullMeritHtml = renderMeritTableBlock(d.fullMeritByGrade || [], laShortResolved, "General Performance Per Grade — All Learners", meritOpts);
  const topMeritHtml = renderMeritTableBlock(d.meritByGrade || [], laShortResolved, "🏆 Top Performers Per Grade", meritOpts);

  const gradeSummaryRows = (d.gradeSummary || []).map((g) => `
    <tr><td style="font-weight:700;color:#ffa500;">${esc(g.grade)}</td><td>${g.streams}</td><td>${g.nominalRoll ?? g.enrolled}</td><td>${g.registeredForExam ?? g.registered ?? g.enrolled}</td><td>${g.sat}</td><td>${g.absent}</td><td>${esc(g.pctAbsent || "0%")}</td><td>${esc(g.attendanceCompletion || "—")}</td>
      <td style="font-weight:700;">${g.mean}%</td><td>${g.highest}%</td><td>${g.lowest}%</td><td>${g.median}%</td><td>${g.stdDev}</td>
      <td>${g.ee}</td><td>${g.me}</td><td>${g.ae}</td><td>${g.be}</td><td>${g.eePct}%</td>
      <td>${bandBadge(g.band)}</td><td>${barHtml(g.barPct, g.band)}</td></tr>`).join("");

  const metaSystemItem = hideSystem ? "" : `<div class="meta-item"><div class="meta-label">System</div><div class="meta-value">${esc(meta.system || "")}</div></div>`;
  const schoolEePct = schoolTotal.sat ? `${Math.round((schoolTotal.ee / schoolTotal.sat) * 1000) / 10}%` : eeRate;
  const bestGradeRow = (d.gradeSummary || []).slice().sort((a, b) => b.mean - a.mean)[0];
  const bestGradeLabel = bestGradeRow ? bestGradeRow.grade.replace("Grade ", "Gr.") : "—";

  const laMeanRows = (d.laMeans || []).map((la) => {
    const gradeCells = (la.grades || []).map((v) => `<td>${v}</td>`).join("");
    const meanVal = la.schoolMean != null && la.schoolMean !== "—" ? Number(la.schoolMean) : null;
    const laBand = meanVal != null ? bandFromScore(meanVal) : "ME";
    return `<tr><td style="text-align:left;font-weight:600;padding-left:6px;">${esc(la.name)}</td>${gradeCells}
      <td style="font-weight:700;">${la.schoolMean != null ? la.schoolMean : "—"}</td><td>${meanVal != null ? `${meanVal}%` : "—"}</td>
      <td style="color:#1a7a3a;">${esc(la.best)}</td><td>${bandBadge(laBand)}</td>
      <td>${esc(la.trend)}</td></tr>`;
  }).join("");

  const laStreamMeanRows = renderLaStreamMeanRows(d.laStreamMeans || [], esc);
  const laStreamMeansHtml = laStreamMeanRows
    ? `<div class="section-head section-head-blue">📊 Mean Score Per Learning Area Per Stream</div>
<div class="table-wrap"><table><thead><tr>
  <th style="text-align:left;padding-left:6px;">LEARNING AREA</th><th>GRADE</th><th>STREAM</th><th>MEAN</th><th>LEARNERS</th>
</tr></thead><tbody>${laStreamMeanRows}</tbody></table></div>`
    : "";

  const gradeOverallRow = (d.gradeOverallMeans || []).length === 9
    ? d.gradeOverallMeans.map((v) => `<td>${typeof v === "number" ? `${v}%` : esc(String(v))}</td>`).join("")
    : Array.from({ length: 9 }, (_, i) => {
      const g = `Grade ${i + 1}`;
      const row = (d.gradeSummary || []).find((x) => x.grade === g);
      return `<td>${row ? `${row.mean}%` : "—"}</td>`;
    }).join("");

  const bandRows = (d.analysis?.bands || []).map((b) => {
    const cls = { EE: "ee", ME: "me", AE: "ae", BE: "be" }[b.band] || "me";
    return `<tr><td>${bandBadge(b.band)}</td><td>${esc(b.range)}</td><td>${b.count}</td><td>${b.pct}%</td>
      <td><div class="bar-wrap"><div class="bar-track"><div class="bar-fill ${cls}" style="width:${b.barPct}%"></div></div><span class="bar-pct">${b.pct}%</span></div></td></tr>`;
  }).join("");

  const genderRows = (d.analysis?.gender || []).map((g) =>
    `<tr><td style="font-weight:700;">${esc(g.gender)}</td><td>${g.count}</td><td>${esc(g.mean)}</td><td>${g.ee}</td><td>${g.me}</td><td>${g.ae}</td><td>${g.be}</td><td>${esc(g.topGrade)}</td></tr>`
  ).join("");

  const progRows = (d.analysis?.progression || []).map((p) => {
    const changeColor = String(p.change).startsWith("-") ? "#dc2626" : p.change === "—" ? "" : "#1a7a3a";
    return `<tr${p.highlight ? ' style="background:#fff9e6;font-weight:700;"' : ""}><td>${esc(p.grade)}</td><td>${esc(p.mean)}</td>
      <td style="color:${changeColor};">${esc(p.change)}</td><td>${p.highlight ? rankBadge(1) : rankBadge(p.rank)}</td>
      <td>${barHtml(p.barPct, p.highlight ? "EE" : "ME")}</td></tr>`;
  }).join("");

  const absentRows = (d.analysis?.absentee || []).map((a) =>
    `<tr><td>${esc(a.grade)}</td><td>${a.nominalRoll ?? a.enrolled ?? "—"}</td><td>${a.registered ?? a.enrolled}</td><td>${a.sat}</td><td>${a.absent}</td><td>${a.pctAbsent}</td><td style="color:#1a7a3a;">${a.completion}</td></tr>`
  ).join("");

  const teacherCards = (d.teachers?.subjects || []).map((card) => {
    if (card.isClass) {
      const rows = (card.rows || []).map((r) =>
        `<tr><td>${esc(r.class)}</td><td style="text-align:left;">${esc(r.name)}</td><td style="color:#2563eb;">${esc(r.mean)}</td><td>${bandBadge(r.band)}</td></tr>`
      ).join("");
      return `<div class="teacher-card"><div class="tc-head">${esc(card.title)}</div><table><thead><tr><th>CLASS</th><th>CLASS TEACHER</th><th>CLASS MEAN%</th><th>BAND</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }
    const rows = (card.rows || []).map((r) =>
      `<tr><td>${esc(r.grades)}</td><td style="text-align:left;font-weight:600;">${esc(r.name)}</td><td>${esc(r.streams)}</td><td style="color:#2563eb;">${esc(r.mean)}</td><td>${bandBadge(r.band)}</td></tr>`
    ).join("");
    return `<div class="teacher-card"><div class="tc-head">${esc(card.title)}</div><table><thead><tr><th>GRADE(S)</th><th>TEACHER NAME</th><th>STREAM(S)</th><th>MEAN%</th><th>BAND</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }).join("");

  const sigBlock = (d.signatures || []).map((s) =>
    `<div class="sig-item"><div class="sig-line"></div><div class="sig-label">${esc(s.label)}</div><div class="sig-name">${esc(s.name)}</div></div>`
  ).join("");

  return `<div class="iml-page"><div class="page">
<div class="letterhead">
  ${logoHtml(inst)}
  <div class="lh-center">
    <div class="lh-school">${esc(inst.name)}</div>
    <div class="lh-motto">"${esc(inst.motto)}"</div>
    <div class="lh-contacts">
      <span>📍 ${esc(inst.address)}</span><span>📞 ${esc(inst.phone)}</span>
      <span>✉ ${esc(inst.email)}</span><span>IMIS: ${esc(imisCode)}</span>
    </div>
    <div class="lh-doc-title"><div class="title-main">${esc(reportTitle)}</div></div>
  </div>
  <div class="lh-qr"><div class="qr-box">${qrHtml(d)}</div><div class="lh-qr-label">Scan to Verify — Original</div></div>
</div>
<div class="meta-bar">
  <div class="meta-item"><div class="meta-label">Serial No.</div><div class="meta-value">${esc(meta.serial)}</div></div>
  <div class="meta-item"><div class="meta-label">Batch No.</div><div class="meta-value">${esc(meta.batch)}</div></div>
  <div class="meta-item"><div class="meta-label">Date Printed</div><div class="meta-value">${esc(meta.datePrinted)}</div></div>
  <div class="meta-item"><div class="meta-label">Time</div><div class="meta-value">${esc(meta.timePrinted)}</div></div>
  <div class="meta-item"><div class="meta-label">Printed By</div><div class="meta-value">${esc(meta.printedBy)}</div></div>
  <div class="meta-item"><div class="meta-label">User Role</div><div class="meta-value">${esc(meta.role)}</div></div>
  <div class="meta-item"><div class="meta-label">IP Address</div><div class="meta-value meta-value--ip">${meta.ip && meta.ip !== "—" ? esc(meta.ip) : "—"}</div></div>
  ${metaSystemItem}
  <div class="meta-item"><div class="meta-label">Status</div><div class="meta-value" style="color:#4ade80;">${esc(meta.status)}</div></div>
</div>
<div class="exam-info">
  <div class="ei-item"><div class="ei-label">Academic Year</div><div class="ei-value">${esc(exam.academicYear)}</div></div>
  <div class="ei-item"><div class="ei-label">Term</div><div class="ei-value">${esc(exam.term)}</div></div>
  <div class="ei-item"><div class="ei-label">Exam Type</div><div class="ei-value">${esc(exam.examType)}</div></div>
  <div class="ei-item"><div class="ei-label">Exam Batch No.</div><div class="ei-value">${esc(exam.batch)}</div></div>
  <div class="ei-item"><div class="ei-label">Grades Covered</div><div class="ei-value">${esc(exam.gradesCovered)}</div></div>
  <div class="ei-item"><div class="ei-label">Total Classes</div><div class="ei-value">${esc(exam.totalClasses)}</div></div>
  <div class="ei-item"><div class="ei-label">Total Enrolled</div><div class="ei-value">${esc(exam.enrolled)}</div></div>
  <div class="ei-item"><div class="ei-label">Total Sat</div><div class="ei-value">${esc(exam.sat)}</div></div>
  <div class="ei-item"><div class="ei-label">Total Absent</div><div class="ei-value">${esc(exam.absent)}</div></div>
  <div class="ei-item"><div class="ei-label">Curriculum</div><div class="ei-value">${esc(exam.curriculum)}</div></div>
</div>
<div class="section-head">🏫 Performance Summary</div>
<div class="school-kpi">
  <div class="skpi-card"><div class="skpi-val white">${esc(kpi.meanScore)}</div><div class="skpi-lbl">School Mean Score</div></div>
  <div class="skpi-card"><div class="skpi-val green">${kpi.totalEe}</div><div class="skpi-lbl">Total EE Learners</div></div>
  <div class="skpi-card"><div class="skpi-val blue">${kpi.totalMe}</div><div class="skpi-lbl">Total ME Learners</div></div>
  <div class="skpi-card"><div class="skpi-val" style="color:#fb923c;">${kpi.totalAe}</div><div class="skpi-lbl">Total AE Learners</div></div>
  <div class="skpi-card"><div class="skpi-val red">${kpi.totalBe}</div><div class="skpi-lbl">Total BE Learners</div></div>
  <div class="skpi-card"><div class="skpi-val green">${esc(kpi.eeRate)}</div><div class="skpi-lbl">School EE Rate</div></div>
  <div class="skpi-card"><div class="skpi-val white">${esc(kpi.topScore)}</div><div class="skpi-lbl">Top Score (Gr9)</div></div>
  <div class="skpi-card"><div class="skpi-val red">${esc(kpi.lowestScore)}</div><div class="skpi-lbl">Lowest Score (Gr1)</div></div>
  <div class="skpi-card"><div class="skpi-val white">${esc(kpi.attendanceCompletion || attendanceCompletion)}</div><div class="skpi-lbl">Attendance Completion %</div></div>
  <div class="skpi-card"><div class="skpi-val white">${esc(kpi.marksEntryCompletion || marksEntryCompletion)}</div><div class="skpi-lbl">Marks-Entry Completion %</div></div>
  <div class="skpi-card"><div class="skpi-val white">${esc(kpi.assessed)}</div><div class="skpi-lbl">Learners Assessed</div></div>
  <div class="skpi-card"><div class="skpi-val white">${kpi.grades}</div><div class="skpi-lbl">Grades</div></div>
  <div class="skpi-card"><div class="skpi-val white">${kpi.streams}</div><div class="skpi-lbl">Streams</div></div>
</div>
${fullMeritHtml}
<div class="section-head section-head-blue">📊 Grade-by-Grade Performance Summary</div>
<div class="table-wrap"><table><thead><tr>
  <th rowspan="2">GRADE</th><th rowspan="2">STREAMS</th><th rowspan="2">NOMINAL ROLL</th><th rowspan="2">REGISTERED</th><th rowspan="2">SAT</th><th rowspan="2">ABSENT</th><th rowspan="2">% ABSENT</th><th rowspan="2">ATTENDANCE COMPLETION %</th>
  <th rowspan="2">GRADE MEAN %</th><th rowspan="2">HIGHEST %</th><th rowspan="2">LOWEST %</th><th rowspan="2">MEDIAN %</th><th rowspan="2">STD DEV</th>
  <th colspan="4">BAND DISTRIBUTION</th><th rowspan="2">EE %</th><th rowspan="2">BAND</th><th rowspan="2">PERFORMANCE BAR</th>
</tr><tr class="sub-head"><th>EE(≥75%)</th><th>ME(50-74%)</th><th>AE(25-49%)</th><th>BE(&lt;25%)</th></tr></thead><tbody>
${gradeSummaryRows}
<tr class="school-total"><td>SCHOOL TOTAL</td><td>${schoolTotal.streams}</td><td>${schoolTotal.nominalRoll.toLocaleString()}</td><td>${schoolTotal.registered.toLocaleString()}</td><td>${schoolTotal.sat.toLocaleString()}</td><td>${schoolTotal.absent}</td><td>${pctAbsentSchool}</td><td>${esc(attendanceCompletion)}</td>
  <td>${schoolMeanNum}%</td><td>${esc(kpi.topScore || "—")}</td><td>${esc(kpi.lowestScore || "—")}</td><td>—</td><td>—</td>
  <td>${schoolTotal.ee}</td><td>${schoolTotal.me}</td><td>${schoolTotal.ae}</td><td>${schoolTotal.be}</td><td>${schoolEePct}</td>
  <td colspan="2" style="color:#ffa500;font-size:9px;">SCHOOL OVERALL BAND: ${esc(schoolBand)} · SCHOOL MEAN: ${esc(schoolMean)}</td></tr>
</tbody></table></div>
${topMeritHtml}
<div class="section-head">📈 Institution Performance Analysis</div>
<div class="analysis-grid">
  <div class="analysis-card"><div class="ac-head">📊 School-Wide Band Distribution</div>
    <table><thead><tr><th>BAND</th><th>RANGE</th><th>COUNT</th><th>%</th><th>VISUAL</th></tr></thead><tbody>${bandRows}
    <tr style="font-weight:700;background:#f0f4ff;"><td colspan="2">SCHOOL TOTAL</td><td>${totalAssessed.toLocaleString()}</td><td>100%</td><td></td></tr></tbody></table></div>
  <div class="analysis-card"><div class="ac-head">⚥ Gender Performance — School Wide</div>
    <table><thead><tr><th>GENDER</th><th>COUNT</th><th>MEAN%</th><th>EE</th><th>ME</th><th>AE</th><th>BE</th><th>TOP GRADE</th></tr></thead><tbody>${genderRows}</tbody></table></div>
  <div class="analysis-card"><div class="ac-head">📅 Grade Progression — Mean Score Trend</div>
    <table><thead><tr><th>GRADE</th><th>MEAN %</th><th>CHANGE</th><th>RANK</th><th>VISUAL</th></tr></thead><tbody>${progRows}</tbody></table></div>
  <div class="analysis-card"><div class="ac-head">📋 School Absentee Summary</div>
    <table><thead><tr><th>GRADE</th><th>NOMINAL ROLL</th><th>REGISTERED</th><th>SAT</th><th>ABSENT</th><th>%ABSENT</th><th>ATTENDANCE COMPLETION %</th></tr></thead><tbody>${absentRows}
    <tr style="font-weight:700;background:#f0f4ff;"><td>SCHOOL</td><td>${schoolTotal.nominalRoll.toLocaleString()}</td><td>${schoolTotal.registered.toLocaleString()}</td><td>${satNum.toLocaleString()}</td><td>${absentNum}</td><td>${pctAbsentSchool}</td><td style="color:#1a7a3a;">${esc(attendanceCompletion)}</td></tr></tbody></table></div>
</div>
${meta.showTeachersRegister === false ? "" : `<div class="section-head section-head-green">👩‍🏫 Learning Area Teachers Register — ${esc(teachersTermLabel)}</div>
<div class="teacher-grid">${teacherCards}</div>`}
${d.formativeAssessment?.message ? `<div class="section-head">ℹ Assessment Scope</div><p class="small-note" style="padding:6px 8px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:4px;">${esc(d.formativeAssessment.message)}</p>` : ""}
${d.narratives?.class_teacher ? `<div class="section-head section-head-blue">📝 Narrative Remarks (Draft)</div>
<div style="padding:8px;font-size:9px;"><strong>Class Teacher:</strong> ${esc(d.narratives.class_teacher)}<br><strong>Head of Institution:</strong> ${esc(d.narratives.head_of_institution || "")}</div>` : ""}
${d.learnerRemedial?.support_recommended ? `<div class="section-head section-head-green">🎯 Individual Support Plan</div>
<p style="padding:6px 8px;font-size:9px;">${esc(d.learnerRemedial.message)}</p>
<table><thead><tr><th>Learning Area</th><th>Mark</th><th>Band</th><th>Remark</th></tr></thead><tbody>
${(d.learnerRemedial.subjects || []).map((s) => `<tr><td>${esc(s.learning_area)}</td><td>${s.mark}%</td><td>${esc(s.band)}</td><td>${esc(s.remark)}</td></tr>`).join("")}
</tbody></table>` : ""}
<div class="sig-block">${sigBlock}</div>
<div class="doc-footer">
  <div class="footer-left">Serial No: ${esc(meta.serial)} · Batch: ${esc(meta.batch)}<br>
    Printed: ${esc(meta.datePrinted)} at ${esc(meta.timePrinted)} by ${esc(meta.printedBy)} (${esc(meta.role)})</div>
  <div class="footer-center">${esc(String(inst.name || "").toUpperCase())}<br>
    <span style="font-size:8px;color:#aac;font-family:Inter,sans-serif;font-weight:400;">
      OFFICIAL ORIGINAL DOCUMENT · ${esc(reportTitle)} · ${totalAssessed.toLocaleString()} Learners · School Mean: ${esc(schoolMean)} · Band: ${esc(schoolBand)}</span></div>
  <div class="footer-right">Barrister Digital Solutions Limited<br>© 2017 THE-IMIS. All Rights Reserved.</div>
</div>
</div></div>`;
}

function renderMeritReportHtml(report) {
  const css = loadMeritCss();
  const page = renderMeritPage(report);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/>
<title>${esc(report?.institution?.name || "Merit Report")}</title>
<style>${css}
@page{size:A4 landscape;margin:8mm}
body{margin:0;padding:0;background:#fff;color:#0f172a}
.iml-page{background:#fff}
.iml-page .page{max-width:none;margin:0;box-shadow:none}
</style></head><body>${page}</body></html>`;
}

module.exports = { renderMeritReportHtml, renderMeritPage };
