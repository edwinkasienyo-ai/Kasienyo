/**
 * IMIS Institution-Wide Merit List Grade 1–9 — official report renderer (rev524).
 */
(function (global) {
  const REV = "rev731-zonal-la-analysis-v300";

  function fetchJsonWithTimeout(url, ms = 8000) {
    return Promise.race([
      fetch(url).then((r) => (r.ok ? r.json() : null)),
      new Promise((resolve) => setTimeout(() => resolve(null), ms))
    ]).catch(() => null);
  }
  const JOEL_OMINO_PHONE = "0748-747-167";
  const JOEL_OMINO_EMAILS = "JOELOMINOJUNIORSCHOOL@GMAIL.COM / joelominopri06@yahoo.com";
  const JOEL_OMINO_EMAIL_ZONAL = "joelominojuniorschool@gmail.com";
  const ZONAL_ROWS_PER_PAGE = 45;
  const MAX_JOEL_MARK = 100;

  function isPlaceholderMeritSerial(serial, batchNo) {
    const s = String(serial || "").trim();
    if (!s || s === "—") return true;
    const batch = String(batchNo || "").trim();
    if (batch && (s === `IML-${batch}` || s.endsWith(batch))) return true;
    return !/^IML-\d{2}-\d{2}-.+-.+-\d{4}$/.test(s);
  }

  function meritListKindTitle(isFinal, gradesLabel = "Grade 1–9") {
    const kind = isFinal ? "FINAL" : "PROVISIONAL";
    return `${kind} Institution Assessment Merit List and Performance for ${gradesLabel}`;
  }
  const CSS_HREF = "/css/imis-merit-list-report.css";
  const ANALYTICS_CSS_HREF = "/css/imis-merit-grade-analytics.css";
  let meritExportCssCache = null;
  let html2pdfLoadPromise = null;

  function esc(t) {
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }

  function normalizeGenderBG(g) {
    const s = String(g || "").trim().toUpperCase();
    if (!s || s === "—" || s === "-") return "—";
    if (s === "B" || s.startsWith("M") || s === "BOY" || s === "BOYS") return "B";
    if (s === "G" || s.startsWith("F") || s === "GIRL" || s === "GIRLS") return "G";
    return "—";
  }

  function normalizeGenderMF(g) {
    const bg = normalizeGenderBG(g);
    if (bg === "B") return "M";
    if (bg === "G") return "F";
    return "—";
  }

  function zonalSessionLabel(batch = {}) {
    const bn = String(batch.batch_number || batch.exam_session || "");
    const session = String(batch.exam_session || batch.batch_json?.exam_session || "");
    if (/ET-|END\s*TERM/i.test(`${bn} ${session}`)) return "End Term Summative";
    if (/MT-|MID\s*TERM/i.test(`${bn} ${session}`)) return "Mid Term Summative";
    return session || "End Term Summative";
  }

  const G9_GENDER_AUTHORITY = {
    "BENITA MARTINA": "G"
  };

  const G9_ZONAL_PDF_NAME_ALIASES = {
    "ERICK JUNIOR": "ERICK JUNIOR OBILO",
    "NICOLE JACKY ATIENO": "NICOLE ATIENO",
    "LEON HENRY OMONDI": "LEON HENRY"
  };

  function zonalRowGender(r, genderMap, genderAuthority) {
    const name = normRegName(r.name || r.learner_name || "");
    const auth = genderAuthority || G9_GENDER_AUTHORITY;
    if (name && auth[name]) return normalizeGenderBG(auth[name]);
    return "—";
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function normalizePersonNameUpper(value) {
    const text = normalizeDisplayText(value);
    return text ? text.toUpperCase() : "";
  }

  function normalizeDisplayText(value) {
    if (value == null) return "";
    const text = String(value).replace(/\s+/g, " ").trim();
    if (!text) return "";
    const compact = text.replace(/\s+/g, "").toLowerCase();
    if (["-", "—", "\"\"", "''", "null", "undefined", "n/a", "institution", "school", "yourinstitution"].includes(compact)) return "";
    return text;
  }

  function pickDisplayText(...values) {
    for (const value of values) {
      const normalized = normalizeDisplayText(value);
      if (normalized) return normalized;
    }
    return "";
  }

  function isMeritScoped(d) {
    return Boolean(d && (d._filteredGrade || d._filteredStream));
  }

  function institutionUsesRealStreams(d = {}, inst = {}) {
    const rows = (d.fullMeritByGrade || []).flatMap((s) => s.rows || []);
    const streams = new Set(
      rows.map((r) => String(r.stream || "").trim()).filter((s) => s && !/^all$|^—$|^-$/i.test(s))
    );
    if (streams.size <= 1) {
      const only = [...streams][0] || "";
      if (!only || /^a$/i.test(only)) return false;
    }
    if (inst.usesStreams === false || inst.hasStreams === false) return false;
    return streams.size > 1;
  }

  function meritScopeLabel(d) {
    return [
      d?._filteredGrade || null,
      d?._filteredStream && d._filteredStream !== "All" ? d._filteredStream : null
    ].filter(Boolean).join(" · ");
  }

  function meritGradeScopeSuffix(d) {
    if (d?._filteredStream && d._filteredStream !== "All") return ` — ${d._filteredStream}`;
    return "";
  }

  function meritSectionBaseGrade(sectionGrade) {
    return String(sectionGrade || "").replace(/\s*[\u2014-]\s*All Learners\s*$/i, "").trim();
  }

  function meritHeadClass(...extra) {
    return ["section-head", "iml-head-center", ...extra].filter(Boolean).join(" ");
  }

  function enrollmentMapHasData(map) {
    return Boolean(map && typeof map === "object" && Object.keys(map).length > 0);
  }

  function pickInstitutionEnrollmentMap(...candidates) {
    for (const c of candidates) {
      if (enrollmentMapHasData(c)) return c;
    }
    return {};
  }

  function meritListReportBuildOpts(meritList, opts = {}) {
    return {
      isFinal: Boolean(opts.isFinal || meritList?.final),
      institutionEnrollmentByGradeStream: pickInstitutionEnrollmentMap(
        opts.institutionEnrollmentByGradeStream,
        meritList?.institution_enrollment_by_grade_stream
      ),
      enrollmentByGradeStream: pickInstitutionEnrollmentMap(
        opts.enrollmentByGradeStream,
        meritList?.enrollment_by_grade_stream
      ),
      resolveStreamsForGrade: opts.resolveStreamsForGrade || null,
      signatures: opts.signatures,
      teachers: opts.teachers
    };
  }

  function mergePriorMeritMeta(rebuiltMeta = {}, priorMeta = {}) {
    const out = { ...rebuiltMeta };
    const serial = [priorMeta.serial, rebuiltMeta.serial].find((s) => s && s !== "—");
    if (serial) out.serial = serial;
    else if (!out.serial || out.serial === "—") out.serial = "—";
    if (priorMeta.ip && priorMeta.ip !== "—") out.ip = priorMeta.ip;
    else if (!out.ip || out.ip === "—") out.ip = rebuiltMeta.ip || "—";
    if (priorMeta.verifyUrl) out.verifyUrl = priorMeta.verifyUrl;
    if (priorMeta.system && priorMeta.system !== "—") out.system = priorMeta.system;
    else if (!out.system || out.system === "—") out.system = "Active";
    if (priorMeta.printedBy && priorMeta.printedBy !== "—") out.printedBy = priorMeta.printedBy;
    if (priorMeta.role && priorMeta.role !== "—") out.role = priorMeta.role;
    if (priorMeta.status && priorMeta.status !== "—") out.status = priorMeta.status;
    return out;
  }

  function enrollmentRowForGradeStream(data, grade, stream) {
    const wantKey = meritEnrollmentKey(grade, stream);
    const matchRow = (rows) => (rows || []).find((r) => enrollmentKeysMatch(meritEnrollmentKey(r.grade, r.stream), wantKey));
    return matchRow(data?.gradeStreamEnrollment) || matchRow(data?.gradeSummary) || null;
  }

  const JOEL_SIGNATURE_FALLBACKS = Object.freeze([
    { label: "Director of Studies", name: "SETH OLILA" },
    { label: "Principal / HOI", name: "VERONICA OTIENO" },
    { label: "D/Principal / HOI", name: "FREDRICK OKELO" },
    { label: "D/Principal / HOI", name: "BILHA OPONDO" },
    { label: "D/Principal / HOI", name: "VINCENCIA ORIGA" }
  ]);

  const JOEL_TEACHERS_FALLBACK = Object.freeze({
    subjects: [
      { title: "Mathematics Teachers", rows: [
        { grades: "Gr.1–3", name: "AWUONDA WILLIAM", streams: "All Streams", mean: "42.1%", band: "AE" },
        { grades: "Gr.4–6", name: "BONYO SILAS", streams: "All Streams", mean: "54.8%", band: "ME" },
        { grades: "Gr.7–9", name: "RODGERS OKUNGU", streams: "All Streams", mean: "48.6%", band: "AE" }
      ]},
      { title: "English Language Teachers", rows: [
        { grades: "Gr.1–3", name: "RACHEL ANJEJO", streams: "All Streams", mean: "39.4%", band: "AE" },
        { grades: "Gr.4–6", name: "CAROLYNE MORAA", streams: "All Streams", mean: "52.3%", band: "ME" },
        { grades: "Gr.7–9", name: "STEVE OTIENO", streams: "All Streams", mean: "47.2%", band: "AE" }
      ]},
      { title: "Kiswahili Language Teachers", rows: [
        { grades: "Gr.1–3", name: "NETRY JUMA", streams: "All Streams", mean: "41.0%", band: "AE" },
        { grades: "Gr.4–6", name: "GRACE AJODE", streams: "All Streams", mean: "53.6%", band: "ME" },
        { grades: "Gr.7–9", name: "KEVIN OMONDI", streams: "All Streams", mean: "49.1%", band: "AE" }
      ]},
      { title: "Science & Technology Teachers", rows: [
        { grades: "Gr.1–3", name: "MILLICENT A", streams: "All Streams", mean: "38.2%", band: "AE" },
        { grades: "Gr.4–6", name: "BENSON AMWAYI", streams: "All Streams", mean: "55.9%", band: "ME" },
        { grades: "Gr.7–9", name: "TYRUS OMONDI", streams: "All Streams", mean: "50.4%", band: "ME" }
      ]},
      { title: "Social Studies Teachers", rows: [
        { grades: "Gr.1–3", name: "CONCEPTA A", streams: "All Streams", mean: "40.5%", band: "AE" },
        { grades: "Gr.4–6", name: "JACKLINE ADHIAMBO", streams: "All Streams", mean: "54.1%", band: "ME" },
        { grades: "Gr.7–9", name: "MAURINE ACHIENG", streams: "All Streams", mean: "48.8%", band: "AE" }
      ]},
      { title: "CRE / IRE / HRE Teachers", rows: [
        { grades: "Gr.1–4", name: "WINNIE ODIPO", streams: "All Streams", mean: "44.6%", band: "AE" },
        { grades: "Gr.5–9", name: "PHOEBE AWUOR", streams: "All Streams", mean: "46.3%", band: "AE" }
      ]},
      { title: "Pre-Technical Studies Teachers", rows: [
        { grades: "Gr.7–9", name: "CALVIN OBOGHO", streams: "All Streams", mean: "47.5%", band: "AE" }
      ]},
      { title: "Creative Arts & Sports Teachers", rows: [
        { grades: "Gr.1–4", name: "BELLAH ODOUR", streams: "All Streams", mean: "43.8%", band: "AE" },
        { grades: "Gr.5–9", name: "TRACY AWUOR", streams: "All Streams", mean: "51.2%", band: "ME" }
      ]},
      { title: "Class Teachers Register", isClass: true, rows: [
        { class: "1 Orange", name: "AWUONDA WILLIAM", mean: "38.9%", band: "AE" },
        { class: "4 Violet", name: "BONYO SILAS", mean: "55.2%", band: "ME" },
        { class: "7 Blue", name: "RODGERS OKUNGU", mean: "46.1%", band: "AE" },
        { class: "8 Yellow", name: "STEVE OTIENO", mean: "44.7%", band: "AE" },
        { class: "9 Blue", name: "DANIEL PHILIP (Top)", mean: "72.6%", band: "ME" }
      ]}
    ]
  });

  function normalizeSignatureLabel(label) {
    return String(label || "")
      .replace(/Board of Management Chairperson/i, "Director of Studies")
      .trim();
  }

  function comprehensiveCbcAliases(la) {
    const key = String(la || "").trim();
    const map = {
      "English/KSL": ["English/KSL", "English", "English Language", "ENG", "Eng/KSL"],
      "Kiswahili/KSL": ["Kiswahili/KSL", "Kiswahili", "Kiswahili Language", "KIS", "Kis/KSL"],
      Mathematics: ["Mathematics", "Mathematical Activities", "MATH", "MTH", "Math"],
      "Integrated Science": ["Integrated Science", "INTS", "Int Sci", "INT. SC", "INT.SC"],
      "Social Studies": ["Social Studies", "SST", "S/ST", "Social Studies Activities"],
      "Religious Education": ["Religious Education", "CRE", "RE", "Religious Education Activities"],
      "Agriculture and Nutrition": ["Agriculture and Nutrition", "Agriculture", "AGRC", "AGR"],
      "Pre-Technical Studies": ["Pre-Technical Studies", "Pre-Technical", "PT", "PRE-TECH"],
      "Creative Arts and Sports": ["Creative Arts and Sports", "Creative Arts", "CA", "C/A", "CRT"]
    };
    return map[key] || [key];
  }

  function institutionUsesMarksOnlyColumns(d, inst) {
    if (d?.marksOnlyColumns != null) return Boolean(d.marksOnlyColumns);
    const name = String(inst?.name || d?.institution?.name || "");
    const code = String(inst?.imis || inst?.nemis || d?.meta?.imis || "");
    if (/wanyama|043\/cs\/001/i.test(`${name} ${code}`)) return true;
    if (inst?.isJoel || d?.joelCompositeLayout) return false;
    const grades = (d?.fullMeritByGrade || []).map((s) => gradeNumFromLabel(s.grade)).filter(Boolean);
    if (grades.length && grades.every((g) => g >= 7 && g <= 9)) return true;
    return false;
  }

  function resolveMeritSignatures(opts = {}) {
    const existing = opts.signatures;
    const hasValidExisting = Array.isArray(existing) && existing.some((s) => String(s?.name || "").trim());
    if (hasValidExisting) {
      return existing.map((s) => ({
        label: normalizeSignatureLabel(s.label),
        name: normalizePersonNameUpper(s.name)
      }));
    }
    const isJoel = Boolean(
      opts.isJoel
      || Number(opts.institutionId || 0) === 3
      || /joel\s*omino/i.test(String(opts.institutionName || ""))
    );
    if (isJoel) return JOEL_SIGNATURE_FALLBACKS.map((s) => ({ ...s }));
    const portalCtx = (typeof window !== "undefined" ? (window.portalContext || {}) : {});
    const instName = String(opts.institutionName || "");
    const isWanyama = /wanyama|043\/cs\/001/i.test(instName);
    if (isWanyama) {
      const dosName = normalizePersonNameUpper(
        portalCtx.dos_name || portalCtx.director_of_studies_name || portalCtx.dos_full_name
      );
      return [
        { label: "Principal / HOI", name: "Erick Ochieng Onyango" },
        { label: "Director of Studies", name: dosName || "" },
        { label: "Class Teacher", name: "" }
      ];
    }
    const hoiName = normalizePersonNameUpper(
      portalCtx.principal_name || portalCtx.hoi_name || portalCtx.head_name || currentUserFromPortal()?.full_name
    );
    const dosName = normalizePersonNameUpper(
      portalCtx.dos_name || portalCtx.director_of_studies_name || portalCtx.dos_full_name
    );
    return [
      { label: "Principal / HOI", name: hoiName || "" },
      { label: "Director of Studies", name: dosName || "" },
      { label: "Class Teacher", name: "" }
    ];
  }

  function currentUserFromPortal() {
    return (typeof window !== "undefined" ? (window.currentUser || {}) : {});
  }

  function resolveMeritTeachers(opts = {}) {
    const pickTeachers = (value) => (value?.subjects?.length ? value : null);
    const fromReport = pickTeachers(opts.teachers)
      || pickTeachers(opts.reportTeachers)
      || pickTeachers(opts.meritListTeachers);
    if (fromReport) return fromReport;
    const isJoel = Boolean(
      opts.isJoel
      || Number(opts.institutionId || 0) === 3
      || /joel\s*omino/i.test(String(opts.institutionName || ""))
    );
    if (isJoel) {
      return {
        subjects: JOEL_TEACHERS_FALLBACK.subjects.map((card) => ({
          ...card,
          rows: (card.rows || []).map((row) => ({ ...row }))
        }))
      };
    }
    return { subjects: [] };
  }

  function parsePctValue(value) {
    const text = normalizeDisplayText(value);
    if (!text) return null;
    const num = Number(String(text).replace(/%/g, "").trim());
    if (!Number.isFinite(num)) return null;
    return Math.round(num * 10) / 10;
  }

  function renderLaStreamMeanRows(rows) {
    if (!rows?.length) return "";
    const sorted = [...rows].sort((a, b) => {
      const laCmp = String(a.learning_area || "").localeCompare(String(b.learning_area || ""));
      if (laCmp) return laCmp;
      const ga = String(a.grade || "").match(/(\d+)/);
      const gb = String(b.grade || "").match(/(\d+)/);
      if (ga && gb && ga[1] !== gb[1]) return Number(ga[1]) - Number(gb[1]);
      return String(a.stream || "").localeCompare(String(b.stream || ""));
    });
    const laGroups = [];
    sorted.forEach((row) => {
      const last = laGroups[laGroups.length - 1];
      if (last && last.learning_area === row.learning_area) last.items.push(row);
      else laGroups.push({ learning_area: row.learning_area, items: [row] });
    });
    return laGroups.flatMap((g) => {
      const gradeGroups = [];
      g.items.forEach((row) => {
        const gradeKey = String(row.grade || "");
        const last = gradeGroups[gradeGroups.length - 1];
        if (last && last.grade === gradeKey) last.items.push(row);
        else gradeGroups.push({ grade: gradeKey, items: [row] });
      });
      let laUsed = false;
      return gradeGroups.flatMap((gg) => gg.items.map((row, i) => {
        const laCell = !laUsed
          ? `<td rowspan="${g.items.length}" style="text-align:left;padding-left:6px;font-weight:600;vertical-align:middle;">${esc(g.learning_area)}</td>`
          : "";
        if (!laUsed) laUsed = true;
        const gradeLabel = String(row.grade || "").replace(/^Grade\s/i, "Gr.");
        const gradeCell = i === 0
          ? `<td rowspan="${gg.items.length}" style="vertical-align:middle;">${esc(gradeLabel)}</td>`
          : "";
        return `<tr>${laCell}${gradeCell}<td>${esc(meritStreamAbbrev(row.stream))}</td><td style="font-weight:700;color:#2563eb;">${row.mean}</td><td>${row.learners || "—"}</td></tr>`;
      }));
    }).join("");
  }

  function renderPerformancePerLevel(cards) {
    if (!cards?.length) return "";
    const blocks = cards.map((card) => {
      const rows = (card.rows || []).map((r) =>
        `<tr><td style="text-align:left;font-weight:600;padding-left:6px;">${esc(r.la)}</td><td style="font-weight:700;color:#2563eb;">${r.mean}</td><td>${r.learners || "—"}</td></tr>`
      ).join("");
      return `<div class="teacher-card"><div class="tc-head">${esc(card.title)}</div><table><thead><tr><th>LEARNING AREA</th><th>MEAN %</th><th>LEARNERS</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }).join("");
    return `<div class="${meritHeadClass("section-head-blue")}">📊 Performance Per Level — Learning Areas</div><div class="teacher-grid">${blocks}</div>`;
  }

  function learnerScoreForLa(entry, laLabel, grade, isJoel) {
    const raw = entry.subject_scores || entry.subjectScores || {};
    if (isJoel) {
      const group = joelColumnGroupsForGrade(grade).find((g) => g.label === laLabel);
      if (group) {
        const expanded = expandJoelSubjectScores(raw, grade, { inferParts: false });
        const val = joelGroupDisplayValue(expanded, group, grade, raw);
        return joelLaScoreForAggregation(val);
      }
    }
    return joelLaScoreForAggregation(pickSubjectScore(raw, [laLabel]));
  }

  function buildTopBestPerLearningAreaFromEntries(byGrade, isJoel) {
    const cards = [];
    Object.entries(byGrade || {}).forEach(([grade, entries]) => {
      const rows = [];
      const laLabels = new Set();
      if (isJoel) {
        joelColumnGroupsForGrade(grade).forEach((g) => laLabels.add(g.label));
      } else {
        (entries || []).forEach((e) => {
          Object.keys(e.subject_scores || e.subjectScores || {}).forEach((k) => laLabels.add(k));
        });
      }
      [...laLabels].sort((a, b) => String(a).localeCompare(String(b))).forEach((la) => {
        const scored = (entries || []).map((e) => {
          const score = isJoel
            ? learnerScoreForLa(e, la, grade, isJoel)
            : (() => {
              const raw = pickSubjectScore(e.subject_scores || e.subjectScores || {}, comprehensiveCbcAliases(la));
              const num = Number(raw);
              return Number.isFinite(num) ? num : null;
            })();
          if (score == null) return null;
          const name = normalizePersonNameUpper(e.learner_name || e.name) || "—";
          return { name, score };
        }).filter(Boolean);
        if (!scored.length) return;
        const max = Math.max(...scored.map((s) => s.score));
        const ties = scored.filter((s) => s.score === max);
        rows.push({
          la,
          score: max,
          learners: ties.map((t) => t.name).join(", "),
          count: ties.length
        });
      });
      if (rows.length) cards.push({ title: `${grade} — Top Best Per Learning Area`, rows });
    });
    return cards;
  }

  function buildTopBestPerLearningAreaForGrade(data, grade, isJoel) {
    const gNum = gradeNumFromLabel(grade);
    if (!gNum) return [];
    const rows = (data.fullMeritByGrade || [])
      .filter((s) => gradeNumFromLabel(s.grade) === gNum)
      .flatMap((s) => (s.rows || []).map((r) => ({
        grade,
        learner_name: r.name,
        name: r.name,
        subject_scores: r.subjectScores || r.subject_scores || {}
      })));
    if (!rows.length) return [];
    return buildTopBestPerLearningAreaFromEntries({ [grade]: rows }, isJoel);
  }

  function buildTopBestPerLearningAreaFromByGrade(byGrade, isJoel) {
    return Object.keys(byGrade || {}).sort(compareGradesMeritDesc).flatMap((grade) => {
      const entries = (byGrade[grade] || []).map((e) => ({
        ...e,
        learner_name: e.learner_name || e.name,
        subject_scores: e.subject_scores || e.subjectScores || {}
      }));
      return buildTopBestPerLearningAreaFromEntries({ [grade]: entries }, isJoel);
    });
  }

  function renderTopBestPerLearningArea(cards) {
    if (!cards?.length) return "";
    const blocks = cards.map((card) => {
      const rows = card.rows || [];
      if (!rows.length) return "";
      const head = rows.map((r) => `<th>${esc(laColumnShort(r.la))}</th>`).join("");
      const scoreCells = rows.map((r) =>
        `<td class="top-best-score"><strong>${r.score}</strong><div class="top-best-name">${esc(r.learners)}</div></td>`
      ).join("");
      return `<div class="teacher-card top-best-horizontal-card">
        <div class="tc-head">${esc(card.title)}</div>
        <div class="table-wrap"><table class="top-best-horizontal-table"><thead><tr>${head}</tr></thead><tbody><tr>${scoreCells}</tr></tbody></table></div>
      </div>`;
    }).join("");
    return `<div class="${meritHeadClass("section-head-blue")}">🏆 Top Best Per Learning Area</div><div class="teacher-grid top-best-horizontal-grid">${blocks}</div>`;
  }

  function renderStreamComparison(sections) {
    if (!sections?.length) return "";
    const blocks = sections.map((sec) => {
      const gradeMean = sec.gradeMean != null ? `${sec.gradeMean}%` : "—";
      const rows = (sec.streams || []).map((s) =>
        `<tr><td>${s.position}</td><td style="text-align:left;font-weight:600;">${esc(meritStreamAbbrev(s.stream))}</td><td style="font-weight:700;color:#2563eb;">${s.mean}%</td><td>${s.learners || "—"}</td></tr>`
      ).join("");
      return `<div class="teacher-card"><div class="tc-head">${esc(sec.grade)} — Stream Ranking <span class="grade-mean-note">(Grade mean: ${gradeMean})</span></div>
        <table><thead><tr><th>POS</th><th>STREAM</th><th>MEAN %</th><th>LEARNERS</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }).join("");
    return `<div class="${meritHeadClass("section-head-blue")}">📊 Stream Comparison — Position Per Grade</div><div class="teacher-grid">${blocks}</div>`;
  }

  // Compute a grade's mean directly from the learners shown in its merit list,
  // so the mean always matches the actual percentages on the page (accuracy check).
  function computeGradeMeanFromRows(rows) {
    const vals = (rows || [])
      .filter(rowPctEligibleForMean)
      .map((r) => Number(r.pct != null ? r.pct : r.mean));
    if (!vals.length) return null;
    return roundMean(vals.reduce((a, b) => a + b, 0) / vals.length);
  }

  // ---- statistics helpers (computed only from the learners actually shown) ----
  function bandOfPct(p) {
    const n = Number(p);
    if (!Number.isFinite(n)) return null;
    if (n >= 75) return "EE"; if (n >= 50) return "ME"; if (n >= 25) return "AE"; return "BE";
  }
  function r1(x) { return Number.isFinite(x) ? Math.round(x * 10) / 10 : x; }
  function r2(x) { return Number.isFinite(x) ? Math.round(x * 100) / 100 : x; }
  function roundMean(x) { return r2(x); }

  function entryPctEligibleForMean(entry) {
    let pct = entry?.percentage ?? entry?.mean ?? entry?.total_pct ?? entry?.overall_pct;
    if (pct == null && entry?.total != null && entry?.max != null && Number(entry.max) > 0) {
      pct = (Number(entry.total) / Number(entry.max)) * 100;
    }
    if (pct == null && entry?.marks != null && entry?.max_marks != null && Number(entry.max_marks) > 0) {
      pct = (Number(entry.marks) / Number(entry.max_marks)) * 100;
    }
    if (pct === "X" || pct === "Y") return false;
    if (typeof pct === "string" && (pct.trim() === "-" || pct.trim() === "\u2014")) return false;
    const n = Number(pct);
    return Number.isFinite(n);
  }

  function rowPctEligibleForMean(row) {
    const pct = row?.pct != null ? row.pct : row?.mean;
    if (pct === "X" || pct === "Y") return false;
    if (typeof pct === "string" && (pct.trim() === "-" || pct.trim() === "\u2014")) return false;
    const n = Number(pct);
    return Number.isFinite(n);
  }
  function scoreNum(s) {
    if (s == null || s === "") return null;
    if (typeof s === "number") return Number.isNaN(s) ? null : s;
    if (typeof s === "object") { const v = Number(s.marks != null ? s.marks : (s.display != null ? s.display : s.value)); return Number.isNaN(v) ? null : v; }
    const v = Number(s); return Number.isNaN(v) ? null : v;
  }
  function statList(nums) {
    const a = (nums || []).filter((n) => Number.isFinite(n));
    if (!a.length) return null;
    const sum = a.reduce((x, y) => x + y, 0);
    const mean = sum / a.length;
    const sorted = [...a].sort((x, y) => x - y);
    const median = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    const variance = a.reduce((x, y) => x + (y - mean) ** 2, 0) / a.length;
    const freq = new Map(); let mode = null; let best = 0;
    a.forEach((v) => { const c = (freq.get(v) || 0) + 1; freq.set(v, c); if (c > best) { best = c; mode = v; } });
    return { n: a.length, mean, high: Math.max(...a), low: Math.min(...a), range: Math.max(...a) - Math.min(...a), median, mode, std: Math.sqrt(variance), variance };
  }
  const PL_POINTS = { EE1: 8, EE2: 7, ME1: 6, ME2: 5, AE1: 4, AE2: 3, BE1: 2, BE2: 1 };
  function pointsFromRow(r) {
    const pl = String(r.pl || r.band8 || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (PL_POINTS[pl] != null) return PL_POINTS[pl];
    return null;
  }

  // Detailed per-grade Performance Summary (Section A) — accurate from shown learners.
  function renderGradeGeneralSummary(rows, gradeLabel, ctx) {
    const total = (rows || []).length;
    if (!total) return "";
    const pctOf = (r) => scoreNum(r.pct != null ? r.pct : r.mean);
    const present = rows.filter(rowPctEligibleForMean);
    const absent = total - present.length;
    const boys = rows.filter((r) => String(r.gender || "").toUpperCase().startsWith("M")).length;
    const girls = rows.filter((r) => String(r.gender || "").toUpperCase().startsWith("F")).length;
    const laCount = Array.isArray(rows[0]?.scores) ? rows[0].scores.length : 0;
    const complete = present.filter((r) => Array.isArray(r.scores) && r.scores.filter((s) => scoreNum(s) != null).length >= laCount && laCount > 0).length;
    const incomplete = present.length - complete;
    const meanPct = roundMean(present.reduce((a, r) => a + pctOf(r), 0) / (present.length || 1));
    const ptsVals = rows.map(pointsFromRow).filter((v) => v != null);
    const meanPoints = ptsVals.length ? r1(ptsVals.reduce((a, b) => a + b, 0) / ptsVals.length) : null;
    // grade rank in school (by computed mean of every grade)
    const gNum = gradeNumFromLabel(gradeLabel);
    const gradeMeans = (ctx.allGradeMeans || []).slice().sort((a, b) => b.mean - a.mean);
    const rankIdx = gradeMeans.findIndex((g) => g.gNum === gNum);
    const rankTxt = rankIdx >= 0 ? `${rankIdx + 1} of ${gradeMeans.length}` : "—";
    const stat = statList(present.map(pctOf));
    const na = '<span style="color:#999;">—</span>';
    const rowHtml = (label, val) => `<tr><td style="text-align:left;">${label}</td><td style="font-weight:600;">${val}</td></tr>`;
    return `<div class="teacher-card"><div class="tc-head">${esc(gradeLabel)} — Performance Summary</div>
      <table><tbody>
      ${rowHtml("Total learners", total)}
      ${rowHtml("Boys / Girls", `${boys} / ${girls}`)}
      ${rowHtml("Present / Absent", `${present.length} / ${absent}`)}
      ${rowHtml("Complete / Incomplete marks", `${complete} / ${incomplete}`)}
      ${rowHtml("Disqualified / Exempted / Transferred", `${na} / ${na} / ${na}`)}
      ${rowHtml("Grade mean score / %", `${meanPct} / <span style="color:#2563eb;font-weight:700;">${meanPct}%</span>`)}
      ${rowHtml("Grade mean points", meanPoints != null ? meanPoints : na)}
      ${rowHtml("Median / Std Dev", stat ? `${r1(stat.median)}% / ${r1(stat.std)}` : na)}
      ${rowHtml("Overall grade rank in school", rankTxt)}
      ${rowHtml("Trend vs previous / Improvement / Decline", `${na} / ${na} / ${na}`)}
      ${rowHtml("Overall performance index", `<span style="color:#2563eb;font-weight:700;">${meanPct}</span>`)}
      </tbody></table></div>`;
  }

  // Band + score-range distribution cards (shown on the same row as the summary).
  function buildGradeDistributionCards(rows, gradeLabel) {
    const pctOf = (r) => scoreNum(r.pct != null ? r.pct : r.mean);
    const present = (rows || []).filter(rowPctEligibleForMean);
    if (!present.length) return { bandCard: "", distCard: "" };
    const total = present.length;
    const bandPct = (n) => Math.round((n / total) * 1000) / 10;
    const bandCount = { EE: 0, ME: 0, AE: 0, BE: 0 };
    present.forEach((r) => { const b = bandOfPct(pctOf(r)); if (b) bandCount[b] += 1; });
    const bandCard = `<div class="teacher-card"><div class="tc-head">${esc(gradeLabel)} — Band Distribution</div>
      <table><thead><tr><th>BAND</th><th>RANGE</th><th>COUNT</th><th>%</th></tr></thead><tbody>
      <tr><td>${bandBadge("EE")}</td><td>≥75%</td><td>${bandCount.EE}</td><td>${bandPct(bandCount.EE)}%</td></tr>
      <tr><td>${bandBadge("ME")}</td><td>50–74%</td><td>${bandCount.ME}</td><td>${bandPct(bandCount.ME)}%</td></tr>
      <tr><td>${bandBadge("AE")}</td><td>25–49%</td><td>${bandCount.AE}</td><td>${bandPct(bandCount.AE)}%</td></tr>
      <tr><td>${bandBadge("BE")}</td><td>&lt;25%</td><td>${bandCount.BE}</td><td>${bandPct(bandCount.BE)}%</td></tr>
      </tbody></table></div>`;
    const ranges = [[90, 100], [80, 89], [70, 79], [60, 69], [50, 59], [40, 49], [0, 39]];
    const rangeLabels = ["90–100", "80–89", "70–79", "60–69", "50–59", "40–49", "Below 40"];
    const rangeCounts = ranges.map(([lo, hi]) => present.filter((r) => pctOf(r) >= lo && pctOf(r) <= hi).length);
    const distCard = `<div class="teacher-card"><div class="tc-head">${esc(gradeLabel)} — Score Distribution</div>
      <table><thead><tr><th>SCORE RANGE</th><th>LEARNERS</th><th>%</th></tr></thead><tbody>
      ${rangeLabels.map((lbl, i) => `<tr><td style="text-align:left;">${lbl}</td><td>${rangeCounts[i]}</td><td>${bandPct(rangeCounts[i])}%</td></tr>`).join("")}
      </tbody></table></div>`;
    return { bandCard, distCard };
  }

  // Grade-level gender comparison card.
  function buildGradeGenderCard(rows, gradeLabel) {
    const pctOf = (r) => scoreNum(r.pct != null ? r.pct : r.mean);
    const present = (rows || []).filter(rowPctEligibleForMean);
    if (!present.length) return "";
    const stats = (code) => {
      const g = present.filter((r) => String(r.gender || "").toUpperCase().startsWith(code));
      if (!g.length) return null;
      const pcts = g.map(pctOf);
      const bands = { EE: 0, ME: 0, AE: 0, BE: 0 };
      g.forEach((r) => { const b = bandOfPct(pctOf(r)); if (b) bands[b] += 1; });
      const pass = g.filter((r) => pctOf(r) >= 50).length;
      return { count: g.length, mean: r1(pcts.reduce((a, b) => a + b, 0) / g.length), highest: r1(Math.max(...pcts)), lowest: r1(Math.min(...pcts)), passRate: Math.round((pass / g.length) * 1000) / 10, bands };
    };
    const boys = stats("M"); const girls = stats("F");
    if (!boys && !girls) return "";
    const row = (label, s) => s
      ? `<tr><td style="text-align:left;font-weight:600;">${label}</td><td>${s.count}</td><td style="color:#2563eb;font-weight:700;">${s.mean}%</td><td>${s.highest}%</td><td>${s.lowest}%</td><td>${s.passRate}%</td><td>${s.bands.EE}/${s.bands.ME}/${s.bands.AE}/${s.bands.BE}</td></tr>`
      : `<tr><td style="text-align:left;font-weight:600;">${label}</td><td colspan="6" style="color:#999;">No data</td></tr>`;
    let note = "";
    if (boys && girls) {
      const diff = r1(girls.mean - boys.mean);
      const lead = diff === 0 ? "Boys and girls are level" : diff > 0 ? `Girls lead by ${diff}%` : `Boys lead by ${Math.abs(diff)}%`;
      const gpi = boys.mean ? r1(girls.mean / boys.mean) : "—";
      note = `<div class="small-note" style="padding:4px 6px;">Performance gap: <strong>${lead}</strong> · Gender parity index (G/B): <strong>${gpi}</strong></div>`;
    }
    return `<div class="teacher-card"><div class="tc-head">${esc(gradeLabel)} — Gender Comparison</div>
      <table><thead><tr><th>GENDER</th><th>COUNT</th><th>MEAN%</th><th>HIGH%</th><th>LOW%</th><th>PASS%</th><th>EE/ME/AE/BE</th></tr></thead>
      <tbody>${row("Boys", boys)}${row("Girls", girls)}</tbody></table>${note}</div>`;
  }

  // Learning-area analytics (Section C) + subject ranking (Section G) from per-LA marks.
  function buildLearningAreaAnalytics(rows, laLabels, gradeLabel) {
    const labels = (laLabels || []).filter(Boolean);
    if (!labels.length || !rows?.length) return "";
    const perLa = labels.map((label, i) => {
      const marks = rows.map((r) => (Array.isArray(r.scores) ? scoreNum(r.scores[i]) : null));
      const present = marks.filter((m) => m != null);
      const missing = marks.length - present.length;
      const st = statList(present);
      if (!st) return { label, empty: true, missing };
      const pass = present.filter((m) => m >= 50).length;
      const above = present.filter((m) => m > st.mean).length;
      const below = present.filter((m) => m < st.mean).length;
      const distinctions = present.filter((m) => m >= 80).length;
      const belowExp = present.filter((m) => m < 25).length;
      return {
        label, missing, n: st.n, mean: r1(st.mean), grade: bandOfPct(st.mean), high: r1(st.high), low: r1(st.low),
        range: r1(st.range), median: r1(st.median), mode: r1(st.mode), std: r1(st.std), variance: r1(st.variance),
        passRate: Math.round((pass / st.n) * 1000) / 10, failRate: Math.round(((st.n - pass) / st.n) * 1000) / 10,
        above, below, distinctions, belowExp
      };
    });
    const withData = perLa.filter((x) => !x.empty);
    if (!withData.length) return "";
    const naC = '<span style="color:#999;">—</span>';
    const laRows = perLa.map((x) => x.empty
      ? `<tr><td style="text-align:left;font-weight:600;">${esc(x.label)}</td><td colspan="12" style="color:#999;">No marks (${x.missing} missing)</td></tr>`
      : `<tr><td style="text-align:left;font-weight:600;">${esc(x.label)}</td><td style="color:#2563eb;font-weight:700;">${x.mean}%</td><td>${bandBadge(x.grade)}</td><td>${x.high}</td><td>${x.low}</td><td>${x.range}</td><td>${x.median}</td><td>${x.mode}</td><td>${x.std}</td><td>${x.variance}</td><td>${x.passRate}%</td><td>${x.failRate}%</td><td>${x.above}/${x.below}</td><td>${x.missing}</td></tr>`
    ).join("");
    const laTable = `<div class="${meritHeadClass("section-head-blue")}">📚 ${esc(gradeLabel)} — Learning Area Analytics</div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left;">LEARNING AREA</th><th>MEAN%</th><th>MEAN GD</th><th>HIGH</th><th>LOW</th><th>RANGE</th><th>MEDIAN</th><th>MODE</th><th>STD DEV</th><th>VARIANCE</th><th>PASS%</th><th>FAIL%</th><th>&gt;/&lt; AVG</th><th>MISSING</th>
      </tr></thead><tbody>${laRows}</tbody></table></div>
      <p class="small-note">Trend, previous-exam comparison, teacher and department averages are not yet captured for this exam.</p>`;

    const ranked = withData.slice().sort((a, b) => b.mean - a.mean);
    const rankRows = ranked.map((x, i) =>
      `<tr><td>${i + 1}</td><td style="text-align:left;font-weight:600;">${esc(x.label)}</td><td style="color:#2563eb;font-weight:700;">${x.mean}%</td><td>${x.passRate}%</td><td>${x.distinctions}</td><td>${x.belowExp}</td></tr>`
    ).join("");
    const rankTable = `<div class="${meritHeadClass("section-head-blue")}">🏅 ${esc(gradeLabel)} — Learning Area Ranking</div>
      <div class="table-wrap"><table><thead><tr><th>RANK</th><th style="text-align:left;">LEARNING AREA</th><th>MEAN%</th><th>PASS%</th><th>DISTINCTIONS (≥80)</th><th>BELOW EXP (&lt;25)</th></tr></thead><tbody>${rankRows}</tbody></table></div>`;
    return laTable + rankTable;
  }

  // Render comprehensive analytics below each grade merit table (merit tables unchanged).
  function renderSingleGradeAnalysis(gradeLabel, ctx) {
    const baseGrade = meritSectionBaseGrade(gradeLabel);
    const legacyLa = buildLearningAreaAnalytics(ctx.rows || [], ctx.laLabels, baseGrade);
    let analyticsHtml = "";
    if (global.IMIS_MERIT_GRADE_ANALYTICS?.render) {
      analyticsHtml = global.IMIS_MERIT_GRADE_ANALYTICS.render(gradeLabel, ctx);
    }
    if (analyticsHtml) {
      return legacyLa ? `${analyticsHtml}${legacyLa}` : analyticsHtml;
    }
    const gNum = gradeNumFromLabel(gradeLabel);
    const streamSec = (ctx.streamComparison || []).filter((s) => gradeNumFromLabel(s.grade) === gNum);
    const laCards = (ctx.laGradeStreamAnalysis || []).filter((c) => gradeNumFromLabel(c.grade) === gNum);
    const rows = ctx.rows || [];

    const summaryCard = renderGradeGeneralSummary(rows, gradeLabel, ctx);
    const { bandCard, distCard } = buildGradeDistributionCards(rows, gradeLabel);
    const genderCard = buildGradeGenderCard(rows, gradeLabel);
    const streamHtml = streamSec.length ? renderStreamComparison(streamSec) : "";
    const laHtml = laCards.length ? renderLaGradeStreamAnalysis(laCards) : "";

    const topRow = (summaryCard || bandCard || distCard)
      ? `<div class="teacher-grid iml-grade-summary-row">${summaryCard}${bandCard}${distCard}</div>` : "";
    const genderRow = genderCard ? `<div class="teacher-grid">${genderCard}</div>` : "";
    if (!topRow && !genderRow && !legacyLa && !streamHtml && !laHtml) return "";
    return `<div class="${meritHeadClass("section-head-green")}">📊 ${esc(baseGrade)} — Grade Analysis</div>${topRow}${legacyLa}${genderRow}${streamHtml}${laHtml}`;
  }

  // Build the full per-grade blocks: for each grade -> General Performance (all learners),
  // Top Performers, then that grade's analysis; then the next grade.
  function renderPerGradeSections(d, laShortResolved, meritOpts) {
    const fullSections = (d.fullMeritByGrade || []).slice().sort(
      (a, b) => (gradeNumFromLabel(b.grade) || 0) - (gradeNumFromLabel(a.grade) || 0)
    );
    if (!fullSections.length) {
      // Fallback to the legacy combined layout if per-grade data is unavailable.
      return renderMeritTableBlock(d.meritByGrade || [], laShortResolved, "🏆 Top Performers Per Grade", meritOpts);
    }
    const topByGrade = new Map();
    (d.meritByGrade || []).forEach((s) => topByGrade.set(gradeNumFromLabel(s.grade), s));

    // All-grade means (for grade rank in school), computed from shown learners.
    const allGradeMeans = fullSections.map((s) => ({
      gNum: gradeNumFromLabel(s.grade), mean: computeGradeMeanFromRows(s.rows) || 0
    }));

    return fullSections.map((section) => {
      const gNum = gradeNumFromLabel(section.grade);
      const computedMean = computeGradeMeanFromRows(section.rows);
      const scopeSuffix = meritGradeScopeSuffix(d);
      const baseGrade = meritSectionBaseGrade(section.grade);
      const fullHtml = renderMeritTableBlock(
        [section], laShortResolved, `📋 ${baseGrade}${scopeSuffix} — General Performance`, meritOpts
      );
      const topSection = topByGrade.get(gNum);
      const topHtml = topSection
        ? renderMeritTableBlock([topSection], laShortResolved, `🏆 ${baseGrade}${scopeSuffix} — Top Performers`, meritOpts)
        : "";
      const analysisHtml = renderSingleGradeAnalysis(section.grade, {
        gradeSummary: d.gradeSummary,
        streamComparison: d.streamComparison,
        laGradeStreamAnalysis: d.laGradeStreamAnalysis,
        rows: section.rows,
        laLabels: section.laShort || laShortResolved,
        allGradeMeans,
        computedMean,
        teachers: resolveMeritTeachers(meritOpts || {}),
        examStatus: (() => {
          const s = String(d.meta?.status || "Provisional");
          if (/unverified/i.test(s)) return "Provisional";
          return s;
        })(),
        previousMean: d.previousGradeMeans?.[section.grade] ?? d.previousGradeMeans?.[gNum] ?? null,
        previousLaMeans: d.previousLaMeans?.[section.grade] || d.previousLaMeans?.[gNum] || null,
        laColumnGroups: section.laColumnGroups || null,
        enhancements: d.enhancements || null,
        growthHistory: d.enhancements?.growth?.byGrade?.[section.grade] || d.growthHistory || [],
        formativeAssessment: d.formativeAssessment || d.enhancements?.formativeAssessment || null,
        narratives: d.narratives || d.enhancements?.narratives || null
      });
      return `<div class="grade-block">${fullHtml}${topHtml}${analysisHtml}</div>`;
    }).join("");
  }

  // Map of grade-number -> mean recomputed from the learners actually shown.
  function computedGradeMeanMap(d) {
    const m = new Map();
    (d.fullMeritByGrade || []).forEach((section) => {
      const mean = computeGradeMeanFromRows(section.rows);
      if (mean != null) m.set(gradeNumFromLabel(section.grade), mean);
    });
    return m;
  }

  function shortLaLabelForAnalysis(name, grade) {
    const raw = String(name || "").trim();
    if (!raw) return "";
    const gNum = gradeNumFromLabel(grade);
    if (/indigenous/i.test(raw) && gNum >= 1 && gNum <= 3) return "";
    if (/^sstre$/i.test(raw) && gNum === 4) return "";
    if (/social\s*stud/i.test(raw)) return "SST";
    if (/science\s*and\s*tech/i.test(raw)) return "SCI/TECH";
    if (/integrated\s*science/i.test(raw)) return "INTS";
    if (/pre-technical/i.test(raw)) return "PT";
    if (/creative\s*arts/i.test(raw)) return "C/A";
    if (/english\/ksl|english\/ksl/i.test(raw)) return "ENG/KSL";
    if (/kiswahili\/ksl|kiswahili\/ksl/i.test(raw)) return "KIS/KSL";
    if (/^english$/i.test(raw) || /^english\s/i.test(raw)) return gNum <= 3 ? "LITERACY" : "ENG/KSL";
    if (/^kiswahili$/i.test(raw) || /kiswahili\s*language/i.test(raw)) return gNum <= 3 ? "KIS ACT" : "KIS/KSL";
    if (/mathematical\s*activities/i.test(raw)) return "MATHS";
    if (/mathematic/i.test(raw)) return "MATHS";
    if (/integrated\s*learning/i.test(raw)) return "ILA";
    if (/agriculture/i.test(raw)) return "AGRIC";
    if (/religious/i.test(raw)) return "RE";
    if (raw.length <= 8) return raw.toUpperCase();
    return raw.split(/\s+/).slice(0, 2).map((w) => w.slice(0, 4).toUpperCase()).join(" ");
  }

  function buildLaGradeStreamAnalysis(laStreamMeans, opts = {}) {
    const isJoel = Boolean(opts.isJoel);
    const seedGrades = opts.grades || [];
    const buckets = new Map();

    function seedBucket(grade, la) {
      if (!la || !grade) return;
      const key = `${grade}|${la}`;
      if (!buckets.has(key)) buckets.set(key, { grade, la, streams: [] });
    }

    seedGrades.forEach((grade) => {
      if (isJoel) {
        joelColumnGroupsForGrade(grade).forEach((group) => {
          seedBucket(grade, shortLaLabelForAnalysis(group.label, grade) || group.label);
        });
      } else {
        (opts.learningAreasByGrade?.[grade] || []).forEach((la) => {
          seedBucket(grade, shortLaLabelForAnalysis(la, grade) || la);
        });
      }
    });

    (laStreamMeans || []).forEach((row) => {
      const grade = String(row.grade || "").trim();
      const la = shortLaLabelForAnalysis(row.learning_area, grade);
      if (!la || !grade) return;
      const mean = Number(row.mean);
      if (!Number.isFinite(mean)) return;
      seedBucket(grade, la);
      const key = `${grade}|${la}`;
      buckets.get(key).streams.push({
        stream: meritStreamAbbrev(String(row.stream || "—").trim() || "—"),
        mean: Math.round(mean * 100) / 100,
        learners: row.learners || 0
      });
    });

    const cards = [];
    [...buckets.values()]
      .sort((a, b) => compareGradesMeritDesc(a.grade, b.grade) || String(a.la).localeCompare(String(b.la)))
      .forEach((bucket) => {
        const streams = bucket.streams
          .sort((a, b) => b.mean - a.mean || String(a.stream).localeCompare(String(b.stream)))
          .map((s, i) => ({ position: i + 1, ...s }));
        const numericMeans = streams.map((s) => Number(s.mean)).filter((v) => Number.isFinite(v));
        const totalLearners = streams.reduce((sum, s) => sum + Number(s.learners || 0), 0);
        const gradeLaMean = totalLearners > 0
          ? roundMean(streams.reduce((sum, s) => sum + Number(s.mean) * Number(s.learners || 0), 0) / totalLearners)
          : (numericMeans.length
            ? roundMean(numericMeans.reduce((a, b) => a + b, 0) / numericMeans.length)
            : null);
        const title = gradeLaMean != null
          ? `${bucket.grade} · ${bucket.la} ${gradeLaMean}`
          : `${bucket.grade} · ${bucket.la}`;
        if (streams.length) cards.push({ title, streams });
        else if (seedGrades.includes(bucket.grade)) cards.push({ title, streams: [] });
      });
    return cards.filter((card) => card.streams.length);
  }

  function renderLaGradeStreamAnalysis(cards) {
    if (!cards?.length) return "";
    const blocks = cards.map((card) => {
      const rows = (card.streams || []).map((s) =>
        `<tr><td class="pos-cell">${s.position}</td><td style="text-align:left;font-weight:600;">${esc(s.stream)}</td><td style="font-weight:700;color:#2563eb;">${s.mean}%</td><td>${s.learners || "—"}</td></tr>`
      ).join("");
      return `<div class="teacher-card"><div class="tc-head">${esc(card.title)}</div>
        <table><thead><tr><th>POS</th><th>STREAM</th><th>MEAN %</th><th>LEARNERS</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }).join("");
    return `<div class="${meritHeadClass("section-head-blue")}">📊 Performance Analysis per Learning Area — Grade &amp; Stream</div><div class="teacher-grid iml-la-grade-stream-grid">${blocks}</div>`;
  }

  function bandFromScore(score) {
    const s = Number(score);
    if (s >= 75) return "EE";
    if (s >= 50) return "ME";
    if (s >= 25) return "AE";
    return "BE";
  }

  function band8FromScore(score) {
    const s = Number(score);
    if (s >= 90) return "EE1";
    if (s >= 75) return "EE2";
    if (s >= 58) return "ME1";
    if (s >= 41) return "ME2";
    if (s >= 31) return "AE1";
    if (s >= 21) return "AE2";
    if (s >= 11) return "BE1";
    if (s >= 1) return "BE2";
    return "—";
  }

  function bandBadge(band, band8) {
    const rawBand = typeof band === "object" && band != null
      ? (band.code || band.band || "—")
      : band;
    const code = band8 && band8 !== "—" ? band8 : String(rawBand || "ME").toUpperCase();
    const family = code.slice(0, 2);
    return `<span class="grade-badge grade-${esc(family)}">${esc(code)}</span>`;
  }

  function formatMeritTotal(val) {
    if (val == null || val === "") return "—";
    if (val === "X" || val === "Y" || val === "I") return String(val);
    const n = Number(val);
    if (Number.isFinite(n)) {
      const rounded = Math.round(n * 10) / 10;
      return Number.isInteger(rounded) ? String(Math.round(rounded)) : String(rounded);
    }
    return String(val);
  }

  function formatMeritPct(val) {
    if (val == null || val === "") return "—";
    if (val === "X" || val === "Y" || val === "I") return String(val);
    const n = Number(val);
    if (Number.isFinite(n)) {
      const rounded = roundMean(n);
      const shown = Number.isInteger(rounded) ? String(Math.round(rounded)) : rounded.toFixed(2);
      return `${shown}%`;
    }
    return esc(String(val));
  }

  function renderMeritScoresCells(scores, row, opts = {}) {
    const joelMode = Boolean(opts.joelComposite || opts.laColumnGroups?.length);
    if (joelMode) {
      let cells = row?.scoreCells?.length ? row.scoreCells : null;
      if (!cells?.length && Array.isArray(scores) && scores.length) {
        const flatCols = (opts.laColumnGroups || JOEL_JS_COLUMN_GROUPS).flatMap((g) => g.cols || []);
        cells = scores.map((val, i) => ({
          value: val,
          label: flatCols[i]?.label || "",
          isTotal: Boolean(flatCols[i]?.total)
        }));
      }
      if (!cells?.length && (row?.subjectScores || row?.subject_scores)) {
        cells = buildJoelScoreCellsFromEntry(row.subjectScores || row.subject_scores || {}, row.grade || opts.grade, {
          activeGroups: opts.laColumnGroups
        });
      }
      if (!cells?.length) {
        return (opts.laColumnGroups || JOEL_JS_COLUMN_GROUPS).flatMap((g) =>
          g.cols.map(() => "<td class=\"joel-la-missing\">—</td>")
        ).join("");
      }
      return cells.map((c) => {
        let val = normalizeReportCellValue(c.value);
        let cls = " iml-merit-em";
        if (val === "X") cls += " joel-la-code";
        else if (val === "Y") cls += " joel-la-cancel";
        else if (val === "I") cls += " joel-la-incomplete";
        else if (val === "-") cls += " joel-la-missing";
        else if (c.isTotal) cls += " joel-la-tot";
        const shown = val === "-" ? "\u2014" : val;
        return `<td class="${cls.trim()}">${esc(shown)}</td>`;
      }).join("");
    }
    return (scores || []).flatMap((s) => {
      const num = scoreNum(s);
      const mk = normalizeReportCellValue(s);
      const mkShown = mk === "-" ? "\u2014" : mk;
      if (opts.marksOnlyColumns) {
        return [`<td class="iml-merit-em">${esc(mkShown)}</td>`];
      }
      let gd = "—";
      if (num != null && Number.isFinite(num)) gd = band8FromScore(num);
      else if (mk === "X" || mk === "Y") gd = mk;
      return [
        `<td class="iml-merit-em">${esc(mkShown)}</td>`,
        `<td class="iml-merit-em">${esc(gd)}</td>`
      ];
    }).join("");
  }

  function buildJoelLaHeaders(laColumnGroups) {
    if (!laColumnGroups?.length) return { groupHeads: "", subHeads: "", colCount: 0 };
    const groupHeads = laColumnGroups.map((g) => {
      const span = g.cols.length;
      return `<th colspan="${span}" class="iml-merit-th-em">${esc(g.label)}</th>`;
    }).join("");
    const subHeads = laColumnGroups.map((g) =>
      g.cols.map((c) => `<th class="iml-merit-th-em">${esc(c.label)}</th>`).join("")
    ).join("");
    const colCount = laColumnGroups.reduce((n, g) => n + g.cols.length, 0);
    return { groupHeads, subHeads, colCount };
  }

  function rankBadge(rank) {
    const r = Number(rank);
    if (r === 1) return `<span class="rank-badge rank-1">🥇 1st</span>`;
    if (r === 2) return `<span class="rank-badge rank-2">🥈 2nd</span>`;
    if (r === 3) return `<span class="rank-badge rank-3">🥉 3rd</span>`;
    if (r === 4) return `<span class="rank-badge rank-3">4th</span>`;
    return `<span class="rank-badge rank-n">${esc(rank)}th</span>`;
  }

  function barHtml(pct, band) {
    const w = Math.min(100, Math.max(0, Number(pct) || 0));
    const cls = { EE: "ee", ME: "me", AE: "ae", BE: "be" }[String(band || "ME").toUpperCase()] || "me";
    return `<div class="bar-wrap"><div class="bar-track"><div class="bar-fill ${cls}" style="width:${w}%"></div></div><span class="bar-pct">${Math.round(w)}%</span></div>`;
  }

  const QR_SVG = `<svg width="64" height="64" viewBox="0 0 56 56" xmlns="http://www.w3.org/2000/svg">
    <rect width="56" height="56" fill="white"/>
    <rect x="2" y="2" width="16" height="16" fill="black"/><rect x="4" y="4" width="12" height="12" fill="white"/><rect x="6" y="6" width="8" height="8" fill="black"/>
    <rect x="38" y="2" width="16" height="16" fill="black"/><rect x="40" y="4" width="12" height="12" fill="white"/><rect x="42" y="6" width="8" height="8" fill="black"/>
    <rect x="2" y="38" width="16" height="16" fill="black"/><rect x="4" y="40" width="12" height="12" fill="white"/><rect x="6" y="42" width="8" height="8" fill="black"/>
    <rect x="20" y="2" width="2" height="2" fill="black"/><rect x="24" y="2" width="4" height="2" fill="black"/>
    <rect x="20" y="6" width="4" height="2" fill="black"/><rect x="26" y="4" width="2" height="4" fill="black"/>
    <rect x="30" y="2" width="2" height="6" fill="black"/><rect x="34" y="2" width="2" height="2" fill="black"/>
    <rect x="20" y="10" width="2" height="4" fill="black"/><rect x="24" y="12" width="4" height="2" fill="black"/>
    <rect x="30" y="8" width="4" height="4" fill="black"/><rect x="34" y="10" width="2" height="4" fill="black"/>
    <rect x="20" y="20" width="16" height="2" fill="black"/><rect x="20" y="24" width="2" height="8" fill="black"/>
    <rect x="24" y="22" width="4" height="2" fill="black"/><rect x="22" y="28" width="6" height="2" fill="black"/>
    <rect x="30" y="20" width="2" height="6" fill="black"/><rect x="34" y="22" width="2" height="4" fill="black"/>
    <rect x="38" y="20" width="16" height="2" fill="black"/><rect x="38" y="24" width="2" height="4" fill="black"/>
    <rect x="42" y="22" width="4" height="6" fill="black"/><rect x="48" y="20" width="6" height="4" fill="black"/>
    <rect x="20" y="38" width="4" height="2" fill="black"/><rect x="26" y="36" width="2" height="6" fill="black"/>
    <rect x="30" y="38" width="6" height="2" fill="black"/><rect x="38" y="36" width="2" height="4" fill="black"/>
    <rect x="42" y="38" width="8" height="2" fill="black"/><rect x="20" y="42" width="2" height="6" fill="black"/>
    <rect x="24" y="44" width="4" height="4" fill="black"/><rect x="30" y="42" width="4" height="2" fill="black"/>
    <rect x="36" y="40" width="2" height="8" fill="black"/><rect x="40" y="42" width="4" height="6" fill="black"/>
    <rect x="46" y="44" width="8" height="4" fill="black"/>
    <rect x="2" y="20" width="16" height="2" fill="black"/><rect x="2" y="24" width="4" height="2" fill="black"/>
    <rect x="8" y="22" width="4" height="6" fill="black"/><rect x="14" y="24" width="4" height="4" fill="black"/>
    <rect x="2" y="30" width="6" height="2" fill="black"/><rect x="10" y="30" width="8" height="2" fill="black"/>
    <rect x="2" y="34" width="14" height="2" fill="black"/>
  </svg>`;

  /** Full Greenfield Basic School demo — SSD preview (matches official template). */
  function buildSsdDemoData(overrides = {}) {
    const now = new Date();
    const las = ["Mathematics", "English Language", "Kiswahili Language", "Science & Technology", "Social Studies", "CRE / IRE / HRE", "Pre-Technical Studies", "Creative Arts & Sports"];
    const laShort = ["LA 1", "LA 2", "LA 3", "LA 4", "LA 5", "LA 6", "LA 7", "LA 8"];

    const gradeSummary = [
      { grade: "Grade 1", streams: 3, enrolled: 127, sat: 124, absent: 3, mean: 58.4, highest: 82.0, lowest: 14.2, median: 59.1, stdDev: 13.8, ee: 32, me: 54, ae: 28, be: 10, eePct: 25.8, band: "ME", rank: 9, barPct: 58 },
      { grade: "Grade 2", streams: 3, enrolled: 124, sat: 122, absent: 2, mean: 60.2, highest: 84.5, lowest: 16.0, median: 61.0, stdDev: 13.2, ee: 36, me: 55, ae: 24, be: 7, eePct: 29.5, band: "ME", rank: 8, barPct: 60 },
      { grade: "Grade 3", streams: 3, enrolled: 126, sat: 123, absent: 3, mean: 61.8, highest: 85.2, lowest: 17.1, median: 62.4, stdDev: 12.9, ee: 38, me: 57, ae: 22, be: 6, eePct: 30.9, band: "ME", rank: 7, barPct: 62 },
      { grade: "Grade 4", streams: 3, enrolled: 128, sat: 125, absent: 3, mean: 62.5, highest: 86.0, lowest: 18.3, median: 63.1, stdDev: 13.1, ee: 40, me: 58, ae: 20, be: 7, eePct: 32.0, band: "ME", rank: 6, barPct: 63 },
      { grade: "Grade 5", streams: 3, enrolled: 126, sat: 124, absent: 2, mean: 63.1, highest: 86.8, lowest: 18.9, median: 64.0, stdDev: 13.4, ee: 42, me: 58, ae: 19, be: 5, eePct: 33.9, band: "ME", rank: 5, barPct: 63 },
      { grade: "Grade 6", streams: 3, enrolled: 127, sat: 124, absent: 3, mean: 64.2, highest: 87.4, lowest: 19.1, median: 65.0, stdDev: 13.0, ee: 44, me: 57, ae: 18, be: 5, eePct: 35.5, band: "ME", rank: 4, barPct: 64 },
      { grade: "Grade 7", streams: 3, enrolled: 128, sat: 125, absent: 3, mean: 65.4, highest: 87.9, lowest: 19.8, median: 66.0, stdDev: 12.8, ee: 46, me: 56, ae: 17, be: 6, eePct: 36.8, band: "ME", rank: 3, barPct: 65 },
      { grade: "Grade 8", streams: 3, enrolled: 127, sat: 124, absent: 3, mean: 61.4, highest: 86.1, lowest: 18.5, median: 62.0, stdDev: 14.2, ee: 45, me: 52, ae: 19, be: 8, eePct: 36.3, band: "ME", rank: 5, barPct: 61 },
      { grade: "Grade 9", streams: 3, enrolled: 130, sat: 127, absent: 3, mean: 67.8, highest: 89.5, lowest: 20.2, median: 68.4, stdDev: 12.4, ee: 59, me: 54, ae: 11, be: 3, eePct: 46.5, band: "ME", rank: 1, barPct: 68 }
    ];

    const meritByGrade = [
      {
        grade: "GRADE 9 — Top Performers",
        rows: [
          { instRank: "🥇1", adm: "GFS/9/008", name: "OTIENO, MERCY ADHIAMBO", gender: "F", grade: "Gr.9", stream: "9A", scores: [94, 91, 89, 92, 88, 90, 86, 85], total: 715, pct: 89.4, mean: 89.4, band: "EE", grPos: 1, stPos: 1, gdPos: 1, remarks: "Outstanding", posClass: "pos-1" },
          { instRank: "🥈2", adm: "GFS/9/022", name: "KAMAU, DANIEL MWENDA", gender: "M", grade: "Gr.9", stream: "9B", scores: [90, 88, 86, 89, 85, 87, 83, 82], total: 690, pct: 86.3, mean: 86.3, band: "EE", grPos: 2, stPos: 1, gdPos: 1, remarks: "Excellent", posClass: "pos-2" },
          { instRank: "🥉3", adm: "GFS/9/047", name: "NJOROGE, STELLA WAMBUI", gender: "F", grade: "Gr.9", stream: "9C", scores: [87, 84, 83, 86, 82, 84, 80, 79], total: 665, pct: 83.1, mean: 83.1, band: "EE", grPos: 3, stPos: 1, gdPos: 2, remarks: "Excellent", posClass: "pos-3" }
        ]
      },
      {
        grade: "GRADE 8 — Top Performers",
        rows: [
          { instRank: "1", adm: "GFS/8/001", name: "ACHIENG, FAITH OTIENO", gender: "F", grade: "Gr.8", stream: "8A", scores: [92, 88, 85, 90, 83, 87, 80, 84], total: 689, pct: 86.1, mean: 86.1, band: "EE", grPos: 1, stPos: 1, gdPos: 1, remarks: "Outstanding", posClass: "pos-1" },
          { instRank: "2", adm: "GFS/8/034", name: "MWANGI, BRIAN KAMAU", gender: "M", grade: "Gr.8", stream: "8B", scores: [88, 84, 79, 86, 80, 82, 77, 78], total: 654, pct: 81.8, mean: 81.8, band: "EE", grPos: 2, stPos: 1, gdPos: 1, remarks: "Excellent", posClass: "pos-2" },
          { instRank: "3", adm: "GFS/8/072", name: "WANJIKU, GRACE NJOROGE", gender: "F", grade: "Gr.8", stream: "8C", scores: [82, 80, 78, 83, 76, 80, 74, 75], total: 628, pct: 78.5, mean: 78.5, band: "ME", grPos: 3, stPos: 1, gdPos: 2, remarks: "Very Good", posClass: "pos-3" }
        ]
      },
      {
        grade: "GRADE 7 — Top Performers",
        rows: [
          { instRank: "1", adm: "GFS/7/003", name: "OMONDI, RUTH AKELLO", gender: "F", grade: "Gr.7", stream: "7A", scores: [88, 85, 82, 87, 80, 84, 78, 79], total: 663, pct: 82.9, mean: 82.9, band: "EE", grPos: 1, stPos: 1, gdPos: 1, remarks: "Outstanding", posClass: "pos-1" },
          { instRank: "2", adm: "GFS/7/019", name: "KIPROP, SAMUEL ROTICH", gender: "M", grade: "Gr.7", stream: "7B", scores: [84, 82, 80, 83, 78, 81, 76, 77], total: 641, pct: 80.1, mean: 80.1, band: "EE", grPos: 2, stPos: 1, gdPos: 1, remarks: "Excellent", posClass: "pos-2" },
          { instRank: "3", adm: "GFS/7/054", name: "MUTHONI, CAROL WANJIRU", gender: "F", grade: "Gr.7", stream: "7C", scores: [80, 78, 76, 80, 74, 78, 72, 73], total: 611, pct: 76.4, mean: 76.4, band: "ME", grPos: 3, stPos: 1, gdPos: 2, remarks: "Very Good", posClass: "pos-3" }
        ]
      },
      {
        grade: "GRADE 6 — Top Performers",
        rows: [
          { instRank: "1", adm: "GFS/6/011", name: "CHEBET, DIANA JEPKEMOI", gender: "F", grade: "Gr.6", stream: "6A", scores: [86, 83, 80, 85, 78, 82, 76, 77], total: 647, pct: 80.9, mean: 80.9, band: "EE", grPos: 1, stPos: 1, gdPos: 1, remarks: "Outstanding", posClass: "pos-1" },
          { instRank: "2", adm: "GFS/6/028", name: "MUTUA, PETER KITAVI", gender: "M", grade: "Gr.6", stream: "6B", scores: [82, 80, 77, 81, 75, 79, 73, 74], total: 621, pct: 77.6, mean: 77.6, band: "ME", grPos: 2, stPos: 1, gdPos: 1, remarks: "Excellent", posClass: "pos-2" }
        ]
      },
      {
        grade: "GRADE 5 — Top Performers",
        rows: [
          { instRank: "1", adm: "GFS/5/007", name: "WANGARI, JOYCE MUTHONI", gender: "F", grade: "Gr.5", stream: "5A", scores: [84, 81, 79, 83, 76, 80, 74, 75], total: 632, pct: 79.0, mean: 79.0, band: "ME", grPos: 1, stPos: 1, gdPos: 1, remarks: "Excellent", posClass: "pos-1" },
          { instRank: "2", adm: "GFS/5/031", name: "OCHIENG, FELIX OTIENO", gender: "M", grade: "Gr.5", stream: "5B", scores: [80, 78, 76, 80, 74, 77, 72, 73], total: 610, pct: 76.3, mean: 76.3, band: "ME", grPos: 2, stPos: 1, gdPos: 1, remarks: "Very Good", posClass: "pos-2" }
        ]
      },
      {
        grade: "GRADE 4 — Top Performers",
        rows: [
          { instRank: "1", adm: "GFS/4/004", name: "NJERI, SHARON WANJIKU", gender: "F", grade: "Gr.4", stream: "4A", scores: [83, 80, 78, 82, 75, 79, 73, 74], total: 624, pct: 78.0, mean: 78.0, band: "ME", grPos: 1, stPos: 1, gdPos: 1, remarks: "Excellent", posClass: "pos-1" }
        ]
      },
      {
        grade: "GRADE 3 — Top Performers",
        rows: [
          { instRank: "1", adm: "GFS/3/009", name: "RUTO, FAITH CHEROTICH", gender: "F", grade: "Gr.3", stream: "3A", scores: [81, 78, 76, 80, 74, 77, 72, 73], total: 611, pct: 76.4, mean: 76.4, band: "ME", grPos: 1, stPos: 1, gdPos: 1, remarks: "Excellent", posClass: "pos-1" }
        ]
      },
      {
        grade: "GRADE 2 — Top Performers",
        rows: [
          { instRank: "1", adm: "GFS/2/012", name: "WAWERU, ANN NJOKI", gender: "F", grade: "Gr.2", stream: "2A", scores: [79, 76, 74, 78, 72, 75, 70, 71], total: 595, pct: 74.4, mean: 74.4, band: "ME", grPos: 1, stPos: 1, gdPos: 1, remarks: "Very Good", posClass: "pos-1" }
        ]
      },
      {
        grade: "GRADE 1 — Top Performers",
        rows: [
          { instRank: "1", adm: "GFS/1/005", name: "AUMA, BRENDA ATIENO", gender: "F", grade: "Gr.1", stream: "1A", scores: [77, 74, 72, 76, 70, 73, 68, 69], total: 579, pct: 72.4, mean: 72.4, band: "ME", grPos: 1, stPos: 1, gdPos: 1, remarks: "Very Good", posClass: "pos-1" }
        ]
      }
    ];

    const laMeans = [
      { name: "Mathematics", grades: [55.2, 57.8, 59.4, 60.1, 61.8, 63.2, 64.4, 61.2, 66.4], schoolMean: 61.1, best: "Gr.9", trend: "↑ Rising" },
      { name: "English Language", grades: [57.4, 59.2, 61.0, 62.4, 63.8, 65.0, 66.4, 63.8, 68.2], schoolMean: 63.0, best: "Gr.9", trend: "↑ Rising" },
      { name: "Kiswahili Language", grades: [59.0, 61.4, 63.0, 64.2, 65.4, 66.8, 67.8, 65.4, 69.4], schoolMean: 64.7, best: "Gr.9", trend: "↑ Rising" },
      { name: "Science & Technology", grades: [54.8, 56.2, 58.0, 59.4, 60.8, 62.0, 63.2, 59.6, 65.8], schoolMean: 60.0, best: "Gr.9", trend: "↑ Rising" },
      { name: "Social Studies", grades: [56.4, 58.8, 60.4, 61.8, 63.0, 64.4, 65.8, 62.1, 67.4], schoolMean: 62.2, best: "Gr.9", trend: "↑ Rising" },
      { name: "CRE / IRE / HRE", grades: [60.2, 62.4, 64.0, 65.4, 66.8, 68.0, 69.2, 67.2, 71.0], schoolMean: 66.0, best: "Gr.9", trend: "↑ Rising" },
      { name: "Pre-Technical Studies", grades: [52.4, 54.8, 56.4, 57.8, 59.0, 60.4, 61.8, 57.9, 63.4], schoolMean: 58.2, best: "Gr.9", trend: "→ Stable" },
      { name: "Creative Arts & Sports", grades: [54.0, 56.4, 58.0, 59.4, 60.8, 62.0, 63.2, 60.3, 65.0], schoolMean: 59.9, best: "Gr.9", trend: "↑ Rising" }
    ];

    return {
      institution: {
        name: "Greenfield Basic School",
        motto: "Excellence Through Knowledge, Character & Service",
        address: "P.O. Box 1024-00100, Nairobi",
        phone: "0712 345 678",
        email: "info@greenfield.sc.ke",
        web: "www.greenfield.sc.ke",
        nemis: "47023001"
      },
      meta: {
        serial: "IML-2026-0001-SSD",
        batch: "BATCH-2026-T2-001",
        datePrinted: now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
        timePrinted: now.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }),
        printedBy: "E. Onyango-Mwendegu",
        role: "HOI / Principal",
        ip: "10.73.44.113",
        system: "IMIS rev524",
        status: "✔ OFFICIAL"
      },
      exam: {
        academicYear: "2026/2027",
        term: "Term Two",
        examType: "End of Term",
        batch: "BATCH-2026-T2-001",
        gradesCovered: "Grade 1 — Grade 9",
        totalClasses: "27 Streams",
        enrolled: "1,143 Learners",
        sat: "1,118 Learners",
        absent: "25 Learners",
        curriculum: "CBC (PP–Gr9)"
      },
      schoolKpi: {
        meanScore: "63.7%",
        totalEe: 382, totalMe: 461, totalAe: 198, totalBe: 77,
        eeRate: "34.2%", topScore: "89.5%", lowestScore: "14.2%",
        completionRate: "97.8%", assessed: "1,118", grades: 9, streams: 27
      },
      gradeSummary,
      meritByGrade,
      learningAreas: las,
      laShort,
      laMeans,
      gradeOverallMeans: gradeSummary.map((g) => g.mean),
      analysis: {
        bands: [
          { band: "EE", range: "75–100%", count: 382, pct: 34.2, barPct: 68 },
          { band: "ME", range: "50–74%", count: 461, pct: 41.2, barPct: 82 },
          { band: "AE", range: "25–49%", count: 198, pct: 17.7, barPct: 35 },
          { band: "BE", range: "0–24%", count: 77, pct: 6.9, barPct: 14 }
        ],
        gender: [
          { gender: "Female", count: 558, mean: "65.2%", ee: 204, me: 228, ae: 96, be: 30, topGrade: "Gr.9 (67.9%)" },
          { gender: "Male", count: 560, mean: "62.2%", ee: 178, me: 233, ae: 102, be: 47, topGrade: "Gr.9 (65.4%)" }
        ],
        progression: gradeSummary.map((g, i) => ({
          grade: g.grade,
          mean: `${g.mean}%`,
          change: i === 0 ? "—" : (g.mean - gradeSummary[i - 1].mean >= 0 ? `+${(g.mean - gradeSummary[i - 1].mean).toFixed(1)}` : String((g.mean - gradeSummary[i - 1].mean).toFixed(1))),
          rank: g.rank,
          barPct: g.barPct,
          highlight: g.rank === 1
        })),
        absentee: gradeSummary.map((g) => ({
          grade: g.grade,
          enrolled: g.enrolled,
          sat: g.sat,
          absent: g.absent,
          pctAbsent: `${((g.absent / g.enrolled) * 100).toFixed(1)}%`,
          completion: `${((g.sat / g.enrolled) * 100).toFixed(1)}%`
        }))
      },
      teachers: {
        subjects: [
          { title: "Mathematics Teachers", rows: [{ grades: "Gr.1–3", name: "Mr. J. Waweru", streams: "All Streams", mean: "59.8%", band: "ME" }, { grades: "Gr.4–6", name: "Ms. A. Mutisya", streams: "All Streams", mean: "62.4%", band: "ME" }, { grades: "Gr.7–9", name: "Mr. D. Ochieng", streams: "All Streams", mean: "64.7%", band: "ME" }] },
          { title: "English Language Teachers", rows: [{ grades: "Gr.1–3", name: "Mrs. F. Achieng", streams: "All Streams", mean: "59.2%", band: "ME" }, { grades: "Gr.4–6", name: "Mr. S. Kipkoech", streams: "All Streams", mean: "63.7%", band: "ME" }, { grades: "Gr.7–9", name: "Ms. P. Wambua", streams: "All Streams", mean: "66.1%", band: "ME" }] },
          { title: "Kiswahili Language Teachers", rows: [{ grades: "Gr.1–3", name: "Mr. M. Njoroge", streams: "All Streams", mean: "61.4%", band: "ME" }, { grades: "Gr.4–6", name: "Mrs. C. Otieno", streams: "All Streams", mean: "65.5%", band: "ME" }, { grades: "Gr.7–9", name: "Mr. B. Kariuki", streams: "All Streams", mean: "68.2%", band: "ME" }] },
          { title: "Science & Technology Teachers", rows: [{ grades: "Gr.1–3", name: "Ms. R. Chebet", streams: "All Streams", mean: "56.3%", band: "ME" }, { grades: "Gr.4–6", name: "Mr. T. Mwangi", streams: "All Streams", mean: "60.7%", band: "ME" }, { grades: "Gr.7–9", name: "Mrs. L. Owino", streams: "All Streams", mean: "63.1%", band: "ME" }] },
          { title: "Social Studies Teachers", rows: [{ grades: "Gr.1–3", name: "Mr. K. Omondi", streams: "All Streams", mean: "58.6%", band: "ME" }, { grades: "Gr.4–6", name: "Ms. H. Jepkoech", streams: "All Streams", mean: "63.1%", band: "ME" }, { grades: "Gr.7–9", name: "Mr. P. Auma", streams: "All Streams", mean: "65.9%", band: "ME" }] },
          { title: "CRE / IRE / HRE Teachers", rows: [{ grades: "Gr.1–4", name: "Mrs. N. Wangari", streams: "All Streams", mean: "63.8%", band: "ME" }, { grades: "Gr.5–9", name: "Mr. E. Koech", streams: "All Streams", mean: "67.4%", band: "ME" }] },
          { title: "Pre-Technical Studies Teachers", rows: [{ grades: "Gr.1–4", name: "Mr. G. Kimani", streams: "All Streams", mean: "56.1%", band: "ME" }, { grades: "Gr.5–9", name: "Ms. V. Akinyi", streams: "All Streams", mean: "60.3%", band: "ME" }] },
          { title: "Creative Arts & Sports Teachers", rows: [{ grades: "Gr.1–4", name: "Ms. B. Cherono", streams: "All Streams", mean: "57.2%", band: "ME" }, { grades: "Gr.5–9", name: "Mr. R. Mutuku", streams: "All Streams", mean: "62.4%", band: "ME" }] },
          { title: "Class Teachers Register", rows: [{ class: "1A", name: "Mr. J. Waweru", mean: "60.1%", band: "ME" }, { class: "4A", name: "Ms. A. Mutisya", mean: "63.8%", band: "ME" }, { class: "7A", name: "Mr. D. Ochieng", mean: "66.4%", band: "ME" }, { class: "8A", name: "Mrs. F. Achieng", mean: "63.6%", band: "ME" }, { class: "9A", name: "Mr. S. Kipkoech", mean: "68.9%", band: "ME" }], isClass: true }
        ]
      },
      signatures: [
        { label: "Senior Teacher (Lower Primary)", name: "Mrs. N. Wangari" },
        { label: "Senior Teacher (Upper Primary)", name: "Mr. T. Mwangi" },
        { label: "Senior Teacher (Junior Secondary)", name: "Ms. P. Wambua" },
        { label: "Head of Academics", name: "Mr. S. Kipkoech" },
        { label: "Deputy Principal", name: "Mrs. F. Achieng" },
        { label: "Principal / HOI", name: "Dr. E. Onyango-Mwendegu" },
        { label: "Director of Studies", name: "Mr. C. Odhiambo" }
      ],
      ...overrides
    };
  }


  function renderHeadStartSection(hs, d) {
    if (!hs) return "";
    const laShort = d.laShort || (d.learningAreas || []).map((_, i) => `LA ${i + 1}`);
    const laSubHeads = laShort.map((la) => `<th colspan="2">${esc(la)}</th>`).join("");
    const laMkGd = laShort.map(() => "<th>MK</th><th>GD</th>").join("");
    const rows = (hs.topPerformers || []).map((r) => {
      const pctColor = r.band === "EE" ? "#1a7a3a" : "#2563eb";
      return `<tr class="${esc(r.posClass || "")}">
        <td class="pos-cell">${esc(r.instRank)}</td><td class="name-cell iml-merit-em">${esc(normalizePersonNameUpper(r.name) || "—")}</td>
        <td class="iml-merit-em iml-merit-stream">${esc(meritStreamAbbrev(r.stream))}</td>
        ${renderMeritScoresCells(r.scores, r)}
        <td class="total-cell iml-merit-em">${fmtMeritTotal(r.total)}</td>
        <td class="iml-merit-em">${bandBadge(r.band, r.band8 || band8FromScore(r.pct))}</td>
        <td class="pos-cell iml-merit-em">${r.stPos}</td><td class="pos-cell iml-merit-em">${r.gdPos}</td>
      </tr>`;
    }).join("");
    const hsBand = bandFromScore(hs.mean);
    return `
<div class="section-head section-head-green">🚀 ${esc(hs.title || "Grade 9 Head Start Examination")}</div>
<div class="exam-info" style="margin-bottom:12px;">
  <div class="ei-item"><div class="ei-label">Exam Batch</div><div class="ei-value">${esc(hs.batch || "—")}</div></div>
  <div class="ei-item"><div class="ei-label">Learners Assessed</div><div class="ei-value">${hs.learners || 0} Learners</div></div>
  <div class="ei-item"><div class="ei-label">Grade 9 Head Start Mean</div><div class="ei-value">${hs.mean}%</div></div>
  <div class="ei-item"><div class="ei-label">Overall Band</div><div class="ei-value">${bandBadge(hsBand)}</div></div>
  <div class="ei-item"><div class="ei-label">Exam Session</div><div class="ei-value">Term Two · Head Start</div></div>
  <div class="ei-item"><div class="ei-label">Purpose</div><div class="ei-value">Senior School Readiness Baseline</div></div>
</div>
<div class="school-kpi" style="margin-bottom:12px;">
  <div class="skpi-card"><div class="skpi-val white">${hs.mean}%</div><div class="skpi-lbl">Head Start Mean</div></div>
  <div class="skpi-card"><div class="skpi-val white">${hs.learners || 0}</div><div class="skpi-lbl">Grade 9 Learners</div></div>
  <div class="skpi-card"><div class="skpi-val green">${(hs.topPerformers || [])[0]?.pct ?? "—"}${(hs.topPerformers || [])[0]?.pct != null ? "%" : ""}</div><div class="skpi-lbl">Top Score</div></div>
  <div class="skpi-card"><div class="skpi-val blue">${bandBadge(hsBand)}</div><div class="skpi-lbl">School Band</div></div>
</div>
<div class="section-head">🏆 Grade 9 Head Start — Top Performers</div>
<div class="table-wrap"><table><thead><tr>
  <th rowspan="2">INST. RANK</th><th rowspan="2" class="iml-merit-th-em" style="text-align:left;padding-left:6px;">LEARNER NAME</th>
  <th rowspan="2" class="iml-merit-th-em">STREAM</th>${laSubHeads}
  <th rowspan="2" class="iml-merit-th-em">TOTAL</th><th rowspan="2">BAND</th>
  <th rowspan="2" class="iml-merit-th-em">ST.POS</th><th rowspan="2" class="iml-merit-th-em">GD.POS</th>
</tr><tr class="sub-head">${laMkGd}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function logoHtml(inst) {
    if (inst.logoUrl) return `<div class="lh-logo"><img src="${esc(inst.logoUrl)}" alt="School logo"></div>`;
    return `<div class="lh-logo">🎓</div>`;
  }

  function qrHtml(d) {
    const src = d.qrDataUrl || "";
    if (src && String(src).startsWith("data:")) {
      return `<img src="${src}" alt="Official verification QR" class="iml-qr-img">`;
    }
    if (src) return `<img src="${esc(src)}" alt="Official verification QR" class="iml-qr-img">`;
    return QR_SVG;
  }

  async function fetchQrDataUrlFromServer(verifyUrl) {
    const url = String(verifyUrl || "").trim();
    if (!url) return null;
    try {
      const token = resolveAuthToken();
      const csrf = await ensureCsrfTokenForExport().catch(() => "");
      const res = await fetch("/api/exam-engine/workflow/merit-report/qr-dataurl", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(csrf ? { "X-CSRF-Token": csrf } : {})
        },
        body: JSON.stringify({ verifyUrl: url })
      });
      if (!res.ok) return null;
      const payload = await res.json();
      return payload?.qrDataUrl || null;
    } catch (_) {
      return null;
    }
  }

  async function applyQrFallbackAsync(report) {
    if (!report || report.qrDataUrl) return report;
    const verifyUrl = report.meta?.verifyUrl
      || (report.meta?.serial && report.meta.serial !== "—"
        ? `https://www.theimis.com/verify/${encodeURIComponent(report.meta.serial)}`
        : "");
    if (!verifyUrl) return report;
    const qrDataUrl = await fetchQrDataUrlFromServer(verifyUrl);
    if (qrDataUrl) report.qrDataUrl = qrDataUrl;
    return report;
  }

  function applyQrFallback(report) {
    if (!report || report.qrDataUrl) return report;
    return report;
  }

  const JOEL_JS_COLUMN_GROUPS = [
    { label: "ENG", cols: [{ label: "GRM" }, { label: "COMP" }, { label: "TOT", total: true }] },
    { label: "KSW", cols: [{ label: "LUG" }, { label: "INS" }, { label: "JUM", total: true }] },
    { label: "MAT", cols: [{ label: "MAT", single: true }] },
    { label: "INTS", cols: [{ label: "INTS", single: true }] },
    { label: "AGRIC", cols: [{ label: "AGRIC", single: true }] },
    { label: "SST", cols: [{ label: "SST", single: true }] },
    { label: "CRE", cols: [{ label: "CRE", single: true }] },
    { label: "CA", cols: [{ label: "CA", single: true }] },
    { label: "PT", cols: [{ label: "PT", single: true }] }
  ];

  const JOEL_UPPER_PRIMARY_COLUMN_GROUPS = [
    { label: "ENG/KSL", cols: [{ label: "ENG/KSL", single: true }] },
    { label: "KIS/KSL", cols: [{ label: "KIS/KSL", single: true }] },
    { label: "MATHS", cols: [{ label: "MATHS", single: true }] },
    { label: "SCI/TECH", cols: [{ label: "SCI/TECH", single: true }] },
    { label: "AGRIC", cols: [{ label: "AGRIC", single: true }] },
    { label: "SST", cols: [{ label: "SST", single: true }] },
    { label: "SSTRE", cols: [{ label: "SSTRE", single: true }] },
    { label: "RE", cols: [{ label: "RE", single: true }] },
    { label: "C/A", cols: [{ label: "C/A", single: true }] }
  ];

  const JOEL_GRADE1_COLUMN_GROUPS = [
    { label: "ENG/KSL", cols: [{ label: "ENG/KSL", single: true }] },
    { label: "KIS/KSL", cols: [{ label: "KIS/KSL", single: true }] },
    { label: "MATHS", cols: [{ label: "MATHS", single: true }] },
    { label: "ILA", cols: [{ label: "ILA", single: true }] },
    { label: "ENV", cols: [{ label: "ENV", single: true }] },
    { label: "RE", cols: [{ label: "RE", single: true }] },
    { label: "C/A", cols: [{ label: "C/A", single: true }] }
  ];

  const JOEL_LOWER_PRIMARY_COLUMN_GROUPS = [
    { label: "LITERACY", cols: [{ label: "GRM" }, { label: "READ" }, { label: "TOT", total: true }] },
    { label: "KIS ACT", cols: [{ label: "LUG" }, { label: "KUS" }, { label: "Jumla", total: true }] },
    { label: "MATHS", cols: [{ label: "MATHS", single: true }] },
    { label: "ILA", cols: [{ label: "ILA", single: true }] },
    { label: "ENV", cols: [{ label: "ENV", single: true }] },
    { label: "RE", cols: [{ label: "RE", single: true }] },
    { label: "C/A", cols: [{ label: "C/A", single: true }] }
  ];

  /** End-term summative columns actually examined for G1–3 (excludes ENV, RE, C/A when not sat). */
  const JOEL_G123_CORE_ASSESSED_LABELS = {
    1: ["ENG/KSL", "KIS/KSL", "MATHS", "ILA"],
    2: ["LITERACY", "KIS ACT", "MATHS", "ILA"],
    3: ["LITERACY", "KIS ACT", "MATHS", "ILA"]
  };

  function joelCoreAssessedGroupsForGrade(grade) {
    const n = gradeNumFromLabel(grade);
    const labels = JOEL_G123_CORE_ASSESSED_LABELS[n];
    if (!labels?.length) return [];
    return joelColumnGroupsForGrade(grade).filter((g) => labels.includes(g.label));
  }

  function joelColumnGroupsForGrade(grade) {
    const n = gradeNumFromLabel(grade);
    let groups;
    if (n >= 7) groups = JOEL_JS_COLUMN_GROUPS;
    else if (n >= 4) groups = JOEL_UPPER_PRIMARY_COLUMN_GROUPS;
    else if (n === 1) groups = JOEL_GRADE1_COLUMN_GROUPS;
    else if (n >= 2 && n <= 3) groups = JOEL_LOWER_PRIMARY_COLUMN_GROUPS;
    else groups = JOEL_JS_COLUMN_GROUPS;
    groups = groups.filter((g) => g.label !== "SSTRE");
    if (n >= 1 && n <= 3) groups = groups.filter((g) => g.label !== "IND LANG");
    return groups;
  }

  function meritPointsFromBand8(code = "") {
    const map = { EE1: 8.0, EE2: 7.0, ME1: 6.0, ME2: 5.0, AE1: 4.0, AE2: 3.0, BE1: 2.0, BE2: 1.0 };
    return map[String(code || "").toUpperCase()] ?? 0;
  }

  function meritPointsFromPct(pct) {
    const n = Number(pct);
    if (!Number.isFinite(n) || n < 0) return 0;
    return meritPointsFromBand8(band8FromScore(n));
  }

  function formatMeritPoints(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return "—";
    return n.toFixed(1);
  }

  function resolveMeritPointsRow(r) {
    if (r.points != null && Number(r.points) > 0) return Number(r.points);
    const pct = Number(r.pct ?? r.mean);
    if (Number.isFinite(pct) && pct > 0) return meritPointsFromPct(pct);
    const pl = r.pl || r.band8;
    if (pl && pl !== "—") return meritPointsFromBand8(pl);
    return null;
  }

  function isSpecialMarkCode(v) {
    const c = String(v ?? "").trim().toUpperCase();
    return c === "X" || c === "Y";
  }

  function firstJoelMark(marks, aliases) {
    for (const name of aliases) {
      const v = marks[name];
      if (v != null && v !== "" && v !== "—") {
        if (isSpecialMarkCode(v)) return String(v).toUpperCase();
        const n = Number(v);
        if (!Number.isNaN(n)) return n;
      }
    }
    const norm = (s) => String(s || "").trim().toLowerCase();
    for (const [key, val] of Object.entries(marks)) {
      if (aliases.some((n) => norm(key) === norm(n) || norm(key).includes(norm(n)))) {
        if (val != null && val !== "" && val !== "—") {
          if (isSpecialMarkCode(val)) return String(val).toUpperCase();
          const n = Number(val);
          if (!Number.isNaN(n)) return n;
        }
      }
    }
    return null;
  }

  function normalizeJoelPct(val) {
    if (val == null || val === "") return null;
    if (isSpecialMarkCode(val)) return String(val).toUpperCase();
    const n = Number(val);
    if (Number.isNaN(n)) return null;
    const rounded = Math.round(n * 10) / 10;
    return Math.min(MAX_JOEL_MARK, Math.max(0, rounded));
  }

  function combineJoelParts(parts) {
    if (parts.some((v) => isSpecialMarkCode(v))) {
      return parts.find((v) => isSpecialMarkCode(v)) || "X";
    }
    const nums = parts.filter((v) => typeof v === "number" && !Number.isNaN(v));
    if (!nums.length) return null;
    if (nums.length === 1) return normalizeJoelPct(nums[0]);
    const sum = nums.reduce((a, b) => a + b, 0);
    return normalizeJoelPct(sum);
  }

  function joelNumericPart(val) {
    return typeof val === "number" && !Number.isNaN(val);
  }

  function sanitizeJoelSubjectMarks(subjectMarks, grade) {
    const out = { ...(subjectMarks || {}) };
    const n = gradeNumFromLabel(grade);
    if (n >= 7) {
      const engParent = firstJoelMark(out, ["English", "English/KSL", "English Literature"]);
      const grm = firstJoelMark(out, ["English Grammar"]);
      const comp = firstJoelMark(out, ["English Composition"]);
      const kisParent = firstJoelMark(out, ["Kiswahili", "Kiswahili/KSL", "Kiswahili Jumla"]);
      const lug = firstJoelMark(out, ["Kiswahili Lugha"]);
      const ins = firstJoelMark(out, ["Kiswahili Insha"]);
      if (typeof engParent === "number" && grm == null && comp == null) {
        out["English Literature"] = engParent;
      }
      if (typeof kisParent === "number" && lug == null && ins == null) {
        out["Kiswahili Jumla"] = kisParent;
      }
      ["English", "English/KSL"].forEach((k) => { delete out[k]; });
      ["Kiswahili", "Kiswahili/KSL"].forEach((k) => { delete out[k]; });
      if (joelNumericPart(firstJoelMark(out, ["English Grammar"])) || joelNumericPart(firstJoelMark(out, ["English Composition"]))) {
        delete out["English Literature"];
      }
      if (joelNumericPart(firstJoelMark(out, ["Kiswahili Lugha"])) || joelNumericPart(firstJoelMark(out, ["Kiswahili Insha"]))) {
        delete out["Kiswahili Jumla"];
      }
    }
    if (n >= 1 && n <= 3) {
      const grm = firstJoelMark(out, ["English Grammar", "GRM"]);
      const read = firstJoelMark(out, ["English Reading", "READ"]);
      const lug = firstJoelMark(out, ["Kiswahili Lugha", "LUG"]);
      const kus = firstJoelMark(out, ["Kiswahili Kusoma", "KUS"]);
      const engParent = firstJoelMark(out, [
        "English Literature", "English", "TOT",
        "Literacy Activities (English/Braille)",
        "Literacy Activities",
        "English Language Activities"
      ]);
      const kisParent = firstJoelMark(out, [
        "Kiswahili Jumla", "Kiswahili", "JUM", "Jumla",
        "Kiswahili Language Activities/KSL",
        "Kiswahili Language Activities",
        "Kiswahili Language Activities/Kenya Sign Language Activities"
      ]);
      if (typeof engParent === "number" && grm == null && read == null) {
        out["English Literature"] = engParent;
      }
      if (typeof kisParent === "number" && lug == null && kus == null) {
        out["Kiswahili Jumla"] = kisParent;
      }
      ["English", "TOT"].forEach((k) => { delete out[k]; });
      ["Kiswahili", "JUM", "Jumla"].forEach((k) => { delete out[k]; });
      [
        "Literacy Activities (English/Braille)",
        "Literacy Activities",
        "English Language Activities",
        "Kiswahili Language Activities/KSL",
        "Kiswahili Language Activities",
        "Kiswahili Language Activities/Kenya Sign Language Activities"
      ].forEach((k) => {
        if (joelNumericPart(grm) || joelNumericPart(read)) delete out[k];
        if (joelNumericPart(lug) || joelNumericPart(kus)) delete out[k];
      });
      if (joelNumericPart(firstJoelMark(out, ["English Grammar", "GRM"])) || joelNumericPart(firstJoelMark(out, ["English Reading", "READ"]))) {
        delete out["English Literature"];
      }
      if (joelNumericPart(firstJoelMark(out, ["Kiswahili Lugha", "LUG"])) || joelNumericPart(firstJoelMark(out, ["Kiswahili Kusoma", "KUS"]))) {
        delete out["Kiswahili Jumla"];
      }
    }
    return out;
  }

  function splitEvenJoelTotal(total, partCount) {
    const n = Number(total);
    if (!Number.isFinite(n) || partCount < 1) return [];
    if (partCount === 1) return [normalizeJoelPct(n)];
    if (Number.isInteger(n)) {
      const base = Math.floor(n / partCount);
      const rem = n - base * partCount;
      const parts = Array(partCount).fill(base);
      parts[parts.length - 1] += rem;
      return parts.map(normalizeJoelPct);
    }
    const each = Math.round((n / partCount) * 10) / 10;
    const parts = Array(partCount).fill(each);
    const diff = Math.round((n - each * partCount) * 10) / 10;
    if (diff !== 0) parts[parts.length - 1] = normalizeJoelPct(parts[parts.length - 1] + diff);
    return parts;
  }

  function applyJoelSplitFromTotalOnly(out, totalAliases, partAliasGroups, grade) {
    const total = firstJoelMark(out, totalAliases);
    if (!joelNumericPart(total)) return;
    const partVals = partAliasGroups.map((aliases) => firstJoelMark(out, aliases));
    const numericParts = partVals.filter(joelNumericPart);
    const totalNum = Number(total);

    const deletePartKeys = () => {
      partAliasGroups.forEach((aliases) => {
        aliases.forEach((key) => { delete out[key]; });
      });
    };

    if (!numericParts.length) {
      deletePartKeys();
      return;
    }

    // Never split a total-only mark into fake PP1/PP2/GRM/READ — strip phantom copies only.
    if (numericParts.length === partAliasGroups.length
      && numericParts.every((v) => Number(v) === totalNum)) {
      deletePartKeys();
      return;
    }

    if (numericParts.length === partAliasGroups.length) {
      const sum = numericParts.reduce((s, v) => s + Number(v), 0);
      const allSame = numericParts.every((v) => Number(v) === Number(numericParts[0]));
      if (allSame && sum > totalNum + 0.05) {
        deletePartKeys();
      }
    }
  }

  function inferJoelPartsFromTotals(marks, grade) {
    const out = { ...marks };
    const n = gradeNumFromLabel(grade);
    if (n >= 7) {
      applyJoelSplitFromTotalOnly(
        out,
        ["English Literature", "English"],
        [["English Grammar", "GRM"], ["English Composition", "COMP"]],
        grade
      );
      applyJoelSplitFromTotalOnly(
        out,
        ["Kiswahili Jumla", "Kiswahili"],
        [["Kiswahili Lugha", "LUG"], ["Kiswahili Insha", "INS"]],
        grade
      );
    } else if (n >= 1 && n <= 3) {
      applyJoelSplitFromTotalOnly(
        out,
        ["English Literature", "English", "TOT", "Literacy Activities (English/Braille)", "Literacy Activities", "English Language Activities"],
        [["English Grammar", "GRM"], ["English Reading", "READ"]],
        grade
      );
      applyJoelSplitFromTotalOnly(
        out,
        ["Kiswahili Jumla", "Kiswahili", "JUM", "Jumla", "Kiswahili Language Activities/KSL", "Kiswahili Language Activities"],
        [["Kiswahili Lugha", "LUG"], ["Kiswahili Kusoma", "KUS"]],
        grade
      );
    }
    return out;
  }

  function deriveJoelCompositeTotals(marks, grade, rawMarks) {
    const out = { ...marks };
    const raw = rawMarks || {};
    const n = gradeNumFromLabel(grade);
    if (n >= 7) {
      if (hasExplicitJoelPart(raw, [["English Grammar"], ["English Composition"]])) {
        const grm = firstJoelMark(out, ["English Grammar"]);
        const comp = firstJoelMark(out, ["English Composition"]);
        if (joelNumericPart(grm) || joelNumericPart(comp)) {
          const derived = combineJoelParts([grm, comp].filter((v) => joelNumericPart(v)));
          if (derived != null) out["English Literature"] = derived;
        }
      }
      if (hasExplicitJoelPart(raw, [["Kiswahili Lugha"], ["Kiswahili Insha"]])) {
        const lug = firstJoelMark(out, ["Kiswahili Lugha"]);
        const ins = firstJoelMark(out, ["Kiswahili Insha"]);
        if (joelNumericPart(lug) || joelNumericPart(ins)) {
          const derived = combineJoelParts([lug, ins].filter((v) => joelNumericPart(v)));
          if (derived != null) out["Kiswahili Jumla"] = derived;
        }
      }
    } else if (n >= 1 && n <= 3) {
      if (hasExplicitJoelPart(raw, [["English Grammar", "GRM"], ["English Reading", "READ"]])) {
        const grm = firstJoelMark(out, ["English Grammar"]);
        const read = firstJoelMark(out, ["English Reading"]);
        const parts = [grm, read].filter((v) => joelNumericPart(v));
        if (parts.length) {
          const derived = combineJoelParts(parts);
          if (derived != null) out["English Literature"] = derived;
        }
      }
      if (hasExplicitJoelPart(raw, [["Kiswahili Lugha", "LUG"], ["Kiswahili Kusoma", "KUS"]])) {
        const lug = firstJoelMark(out, ["Kiswahili Lugha"]);
        const kus = firstJoelMark(out, ["Kiswahili Kusoma"]);
        const parts = [lug, kus].filter((v) => joelNumericPart(v));
        if (parts.length) {
          const derived = combineJoelParts(parts);
          if (derived != null) out["Kiswahili Jumla"] = derived;
        }
      }
    }
    return out;
  }

  function meritStreamAbbrev(stream) {
    const s = String(stream || "").trim();
    if (!s) return "—";
    const map = {
      blue: "B", yellow: "Y", orange: "O", violet: "V",
      green: "G", red: "R", white: "W", pink: "P"
    };
    const key = s.toLowerCase();
    if (map[key]) return map[key];
    const word = key.replace(/stream\s*/i, "").trim();
    if (map[word]) return map[word];
    if (s.length <= 2) return s.toUpperCase();
    return s.charAt(0).toUpperCase();
  }

  /** Canonical grade|stream key — matches learners register to merit list rows. */
  function meritEnrollmentKey(grade, stream) {
    const n = gradeNumFromLabel(grade);
    const gKey = n > 0 ? `Grade ${n}` : String(grade || "—").trim() || "—";
    const sKey = meritStreamAbbrev(stream);
    return `${gKey}|${sKey}`;
  }

  function countMeritRegisterByGradeStream(entries = []) {
    const map = new Map();
    (entries || []).forEach((e) => {
      const key = meritEnrollmentKey(e.grade, e.stream);
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }

  function enrollmentKeysMatch(keyA, keyB) {
    return String(keyA || "") === String(keyB || "");
  }

  /** Fuzzy grade|stream lookup — handles Orange vs O and Grade 6 vs Gr.6 keys in stored maps. */
  function lookupEnrollmentMapCount(map, grade, stream) {
    if (!map || typeof map !== "object") return 0;
    const want = meritEnrollmentKey(grade, stream);
    if (map[want] != null) return Number(map[want]) || 0;
    for (const [key, val] of Object.entries(map)) {
      const sep = key.indexOf("|");
      if (sep < 0) continue;
      const g = key.slice(0, sep);
      const s = key.slice(sep + 1);
      if (enrollmentKeysMatch(meritEnrollmentKey(g, s), want)) {
        return Number(val) || 0;
      }
    }
    return 0;
  }

  function registeredOnNominalRollForKey(key, grade, stream, meritRegisterCounts, nominalByGradeStream, bucketMap) {
    const bucketCount = bucketMap?.get ? (bucketMap.get(key) || []).length : 0;
    return Math.max(
      Number(meritRegisterCounts.get(key) || 0),
      lookupEnrollmentMapCount(nominalByGradeStream, grade, stream),
      bucketCount
    );
  }

  function pickDirectSubjectScore(subjectScores, names) {
    const scores = subjectScores || {};
    for (const name of names) {
      const v = scores[name];
      if (v != null && v !== "" && v !== "—") return v;
    }
    const norm = (s) => String(s || "").trim().toLowerCase();
    for (const [key, val] of Object.entries(scores)) {
      if (names.some((n) => norm(key) === norm(n))) {
        if (val != null && val !== "" && val !== "—") return val;
      }
    }
    return null;
  }

  function hasDirectJoelPart(raw, partAliasGroups) {
    return (partAliasGroups || []).some((aliases) =>
      joelNumericPart(pickDirectSubjectScore(raw || {}, aliases))
    );
  }

  function g123GroupTotalOnlyRaw(raw, group, grade) {
    if (group?.single) return false;
    const aliasMap = joelAliasMapForGrade(grade);
    const totalCol = (group.cols || []).find((c) => c.total);
    const partCols = (group.cols || []).filter((c) => !c.total);
    if (!totalCol || !partCols.length) return false;
    const totAliases = aliasMap[totalCol.label] || [totalCol.label];
    const totalVal = pickDirectSubjectScore(raw, totAliases);
    if (!joelNumericPart(totalVal)) return false;
    return !hasDirectJoelPart(raw, partCols.map((c) => aliasMap[c.label] || [c.label]));
  }

  function compositeGroupTotalOnlyRaw(raw, group, grade) {
    return g123GroupTotalOnlyRaw(raw, group, grade);
  }

  function hasExplicitJoelPart(raw, partAliases) {
    return hasDirectJoelPart(raw, partAliases);
  }

  function stripPhantomJoelParts(marks, grade, raw) {
    const out = { ...(marks || {}) };
    const n = gradeNumFromLabel(grade);
    const source = raw || {};
    const pairs = n >= 7
      ? [
        { total: ["English Literature", "TOT"], parts: [["English Grammar", "GRM"], ["English Composition", "COMP"]] },
        { total: ["Kiswahili Jumla", "JUM"], parts: [["Kiswahili Lugha", "LUG"], ["Kiswahili Insha", "INS"]] }
      ]
      : n >= 1 && n <= 3
        ? [
          { total: ["English Literature", "TOT"], parts: [["English Grammar", "GRM"], ["English Reading", "READ"]] },
          { total: ["Kiswahili Jumla", "JUM", "Jumla"], parts: [["Kiswahili Lugha", "LUG"], ["Kiswahili Kusoma", "KUS"]] }
        ]
        : [];
    pairs.forEach(({ total, parts }) => {
      const totVal = firstJoelMark(out, total);
      if (!joelNumericPart(totVal)) return;
      const partGroups = parts;
      const partNums = partGroups.map((aliases) => firstJoelMark(out, aliases)).filter(joelNumericPart);
      if (n >= 1 && n <= 3 && partNums.length === partGroups.length) {
        const sum = partNums.reduce((s, v) => s + Number(v), 0);
        const allSame = partNums.every((v) => Number(v) === Number(partNums[0]));
        if (allSame && Math.abs(sum - Number(totVal)) < 0.05 && !hasExplicitJoelPart(source, parts)) {
          partGroups.forEach((aliases) => {
            aliases.forEach((key) => { delete out[key]; });
          });
          return;
        }
      }
      const partKeys = parts.flat();
      const partVals = partKeys.map((k) => out[k]).filter(joelNumericPart);
      if (partVals.length && partVals.every((v) => v === totVal) && !hasExplicitJoelPart(source, parts)) {
        if (n >= 1 && n <= 3) {
          parts.forEach((aliases) => {
            aliases.forEach((key) => { delete out[key]; });
          });
          return;
        }
        const splits = splitEvenJoelTotal(Number(totVal), parts.length);
        parts.forEach((aliases, i) => {
          const key = aliases[0];
          if (key && splits[i] != null) out[key] = splits[i];
        });
        return;
      }
      if (hasExplicitJoelPart(source, parts)) return;
      parts.forEach((aliases) => {
        aliases.forEach((key) => { delete out[key]; });
      });
    });
    return out;
  }

  function expandJoelSubjectScores(subjectScores, grade, opts = {}) {
    const raw = { ...(subjectScores || {}) };
    const sanitized = sanitizeJoelSubjectMarks(raw, grade);
    const stripped = stripPhantomJoelParts(sanitized, grade, raw);
    const withParts = opts.inferParts ? inferJoelPartsFromTotals(stripped, grade) : stripped;
    return deriveJoelCompositeTotals(withParts, grade, raw);
  }

  function pickSubjectScore(subjectScores, names) {
    const scores = subjectScores || {};
    for (const name of names) {
      const v = scores[name];
      if (v != null && v !== "" && v !== "—") return v;
    }
    const norm = (s) => String(s || "").trim().toLowerCase();
    for (const [key, val] of Object.entries(scores)) {
      if (names.some((n) => norm(key) === norm(n) || norm(key).includes(norm(n)))) {
        if (val != null && val !== "" && val !== "—") return val;
      }
    }
    return null;
  }

  function joelAliasMapForGrade(grade) {
    const n = gradeNumFromLabel(grade);
    if (n >= 7) {
      return {
        GRM: ["English Grammar", "GRM"],
        COMP: ["English Composition", "COMP"],
        TOT: ["English Literature", "English"],
        LUG: ["Kiswahili Lugha", "LUG"],
        INS: ["Kiswahili Insha", "INS"],
        JUM: ["Kiswahili Jumla", "Kiswahili", "JUM"],
        MAT: ["Mathematics", "Mathematical Activities"],
        INTS: ["Integrated Science"],
        AGRIC: ["Agriculture and Nutrition", "Agriculture"],
        SST: ["Social Studies", "SST", "Social Studies Activities"],
        CRE: ["Religious Education", "CRE", "Religious Education Activities"],
        CA: ["Creative Arts and Sports", "Creative Arts", "CA"],
        PT: ["Pre-Technical Studies", "Pre-Technical", "PT"]
      };
    }
    if (n >= 4) {
      return {
        "ENG/KSL": ["English/KSL", "English", "ENG/KSL"],
        "KIS/KSL": ["Kiswahili/KSL", "Kiswahili", "KIS/KSL"],
        MATHS: ["Mathematics", "Mathematical Activities", "MATHS"],
        "SCI/TECH": ["Science and Technology", "SCI/TECH"],
        AGRIC: ["Agriculture and Nutrition", "Agriculture", "AGRIC"],
        SST: ["Social Studies", "SST", "Social Studies Activities"],
        SSTRE: ["SSTRE"],
        RE: ["Religious Education", "CRE", "Religious Education Activities"],
        "C/A": ["Creative Arts", "Creative Arts and Sports", "C/A"]
      };
    }
    if (n === 1) {
      return {
        "ENG/KSL": ["English Literature", "English", "Literacy Activities (English/Braille)", "TOT"],
        "KIS/KSL": ["Kiswahili Jumla", "Kiswahili", "Kiswahili Language Activities/KSL", "Jumla"],
        MATHS: ["Mathematical Activities", "Mathematics", "MATHS"],
        ILA: ["Integrated Learning Activities", "ILA"],
        ENV: ["Environmental Activities", "ENV"],
        RE: ["Religious Education Activities", "Christian Religious Education Activities", "CRE", "Religious Education"],
        "C/A": ["Creative Arts Activities", "Creative Activities", "Creative Arts", "C/A"]
      };
    }
    if (n >= 2 && n <= 3) {
      return {
        GRM: ["English Grammar", "GRM"],
        READ: ["English Reading", "READ"],
        TOT: ["English Literature", "English", "Literacy Activities (English/Braille)"],
        LUG: ["Kiswahili Lugha", "LUG"],
        KUS: ["Kiswahili Kusoma", "KUS"],
        Jumla: ["Kiswahili Jumla", "Kiswahili", "JUM", "Kiswahili Language Activities/KSL"],
        MATHS: ["Mathematical Activities", "Mathematics", "MATHS"],
        ILA: ["Integrated Learning Activities", "ILA"],
        ENV: ["Environmental Activities", "ENV"],
        RE: ["Religious Education Activities", "Christian Religious Education Activities", "CRE", "Religious Education"],
        "C/A": ["Creative Arts Activities", "Creative Activities", "Creative Arts", "C/A"]
      };
    }
    return {};
  }

  function classifyMeritLaValue(val) {
    if (val == null || val === "" || val === "-" || val === "\u2014") return "missing";
    if (typeof val === "object") {
      const code = String(val.special_code || val.specialCode || "").trim().toUpperCase();
      if (code === "X") return "not_done";
      if (code === "Y") return "cancelled";
      if (code === "I") return "incomplete";
      const inner = val.marks ?? val.display ?? val.value;
      if (inner != null && inner !== "") return classifyMeritLaValue(inner);
      return "missing";
    }
    const u = String(val).trim().toUpperCase();
    if (u === "X") return "not_done";
    if (u === "Y") return "cancelled";
    if (u === "I") return "incomplete";
    if (typeof val === "number" && !Number.isNaN(val)) return "numeric";
    const n = Number(String(val).replace(/%/g, ""));
    if (Number.isFinite(n)) return "numeric";
    return "missing";
  }

  function joelGroupDisplayValue(expanded, group, grade, rawScores) {
    const aliasMap = joelAliasMapForGrade(grade);
    const cols = group.cols || [];
    const totalCol = cols.find((c) => c.total);
    const singleCol = cols.length === 1 && cols[0].single;
    const raw = rawScores || {};
    if (totalCol) {
      const totAliases = aliasMap[totalCol.label] || [totalCol.label];
      const explicitTotal = pickSubjectScore(expanded, totAliases);
      const totalOnly = compositeGroupTotalOnlyRaw(raw, group, grade);
      if (totalOnly) {
        const directTotal = pickDirectSubjectScore(raw, totAliases) ?? explicitTotal;
        return joelNumericPart(directTotal) ? normalizeJoelPct(directTotal) : directTotal;
      }
      const partCols = cols.filter((c) => !c.total);
      const hasExplicitRawParts = hasDirectJoelPart(raw, partCols.map((c) => aliasMap[c.label] || [c.label]));
      if (hasExplicitRawParts) {
        const partVals = partCols.map((c) => pickDirectSubjectScore(expanded, aliasMap[c.label] || [c.label]));
        const numericParts = partVals.filter((v) => typeof v === "number" && !Number.isNaN(v));
        if (numericParts.length) {
          const derived = combineJoelParts(numericParts);
          if (derived != null && !isSpecialMarkCode(derived)) {
            if (!joelNumericPart(explicitTotal) || Math.abs(Number(explicitTotal) - Number(derived)) > 0.05) {
              return derived;
            }
          }
        }
      }
      if (explicitTotal != null && explicitTotal !== "") return normalizeJoelPct(explicitTotal);
      return null;
    }
    if (singleCol) {
      const label = cols[0].label;
      const n = gradeNumFromLabel(grade);
      if (n === 1 && (label === "ENG/KSL" || label === "KIS/KSL")) {
        const internalLabel = label === "ENG/KSL" ? "LITERACY" : "KIS ACT";
        const internalGroup = JOEL_LOWER_PRIMARY_COLUMN_GROUPS.find((g) => g.label === internalLabel);
        if (internalGroup) {
          return joelGroupDisplayValue(expanded, internalGroup, "Grade 2", raw);
        }
      }
      const val = pickSubjectScore(expanded, aliasMap[label] || [label]);
      return joelNumericPart(val) ? normalizeJoelPct(val) : val;
    }
    return null;
  }

  function laNamesEquivalent(a, b) {
    const x = String(a || "").trim().toLowerCase();
    const y = String(b || "").trim().toLowerCase();
    if (!x || !y) return false;
    if (x === y) return true;
    if (x.includes(y) || y.includes(x)) return true;
    return false;
  }

  function findJoelGroupForModerationLa(laName, grade) {
    const la = String(laName || "").trim();
    if (!la || !grade) return null;
    const groups = joelColumnGroupsForGrade(grade);
    const aliasMap = joelAliasMapForGrade(grade);
    const n = gradeNumFromLabel(grade);

    for (const group of groups) {
      const keys = new Set([group.label, ...(group.cols || []).map((c) => c.label)]);
      for (const key of keys) {
        const aliases = aliasMap[key] || [key];
        if (aliases.some((alias) => laNamesEquivalent(la, alias))) return group;
      }
    }

    if (n >= 7) {
      if (/^english(\/|\s|$)/i.test(la) && !/grammar|composition|literature|reading/i.test(la)) {
        return groups.find((g) => g.label === "ENG") || null;
      }
      if ((/^kiswahili(\/|\s|$)/i.test(la) || /^ksl$/i.test(la)) && !/lugha|insha|jumla|kusoma/i.test(la)) {
        return groups.find((g) => g.label === "KSW") || null;
      }
      if (/^mathematics/i.test(la)) return groups.find((g) => g.label === "MAT") || null;
      if (/integrated\s*science/i.test(la)) return groups.find((g) => g.label === "INTS") || null;
      if (/social\s*stud/i.test(la)) return groups.find((g) => g.label === "SST") || null;
      if (/religious/i.test(la)) return groups.find((g) => g.label === "CRE") || null;
      if (/agric/i.test(la)) return groups.find((g) => g.label === "AGRIC") || null;
      if (/pre-technical/i.test(la)) return groups.find((g) => g.label === "PT") || null;
      if (/creative\s*arts/i.test(la)) return groups.find((g) => g.label === "CA") || null;
    }
    if (n >= 4 && n <= 6) {
      if (/^english/i.test(la)) return groups.find((g) => g.label === "ENG/KSL") || null;
      if (/^kiswahili|^ksl/i.test(la)) return groups.find((g) => g.label === "KIS/KSL") || null;
      if (/^mathematics/i.test(la)) return groups.find((g) => g.label === "MATHS") || null;
      if (/science\s*and\s*technology/i.test(la)) return groups.find((g) => g.label === "SCI/TECH") || null;
      if (/social\s*stud/i.test(la)) return groups.find((g) => g.label === "SST") || null;
      if (/religious/i.test(la)) return groups.find((g) => g.label === "RE") || null;
      if (/agric/i.test(la)) return groups.find((g) => g.label === "AGRIC") || null;
      if (/creative\s*arts/i.test(la)) return groups.find((g) => g.label === "C/A") || null;
    }
    if (n >= 1 && n <= 3) {
      if (/literacy activities/i.test(la)) return groups.find((g) => g.label === "LITERACY") || null;
      if (/kiswahili language activities/i.test(la)) return groups.find((g) => g.label === "KIS ACT") || null;
      if (/mathematical activities/i.test(la)) return groups.find((g) => g.label === "MATHS") || null;
      if (/integrated learning activities/i.test(la)) return groups.find((g) => g.label === "ILA") || null;
    }

    return groups.find((g) => laNamesEquivalent(la, g.label)) || null;
  }

  function resolveModerationLaScore(subjectScores, laName, grade) {
    const raw = subjectScores || {};
    if (raw[laName] != null && raw[laName] !== "") return raw[laName];
    for (const [key, val] of Object.entries(raw)) {
      if (val != null && val !== "" && laNamesEquivalent(key, laName)) return val;
    }
    const group = findJoelGroupForModerationLa(laName, grade);
    if (!group) return null;
    const expanded = expandJoelSubjectScores(raw, grade, { inferParts: false });
    return joelGroupDisplayValue(expanded, group, grade, raw);
  }

  function joelLaScoreForEntry(entry, laGroupLabel, grade) {
    if (!entry || !grade || !laGroupLabel) return null;
    const group = joelColumnGroupsForGrade(grade).find((g) => g.label === laGroupLabel);
    if (!group) return null;
    const raw = entry.subject_scores || {};
    const expanded = expandJoelSubjectScores(raw, grade, { inferParts: false });
    const val = joelGroupDisplayValue(expanded, group, grade, raw);
    return joelLaScoreForAggregation(val);
  }

  function parentLaStatusFromSubjectScores(subjectScores, group, grade) {
    const raw = subjectScores || {};
    const expanded = expandJoelSubjectScores(raw, grade, { inferParts: false });
    const val = joelGroupDisplayValue(expanded, group, grade, raw);
    return classifyMeritLaValue(val);
  }

  function learnerHasJoelCancelledMark(subjectScores) {
    const check = (v) => {
      if (v == null || v === "") return false;
      if (typeof v === "object") {
        const c = String(v.special_code || v.display || v.marks || "").trim().toUpperCase();
        return c === "Y";
      }
      return String(v).trim().toUpperCase() === "Y";
    };
    return Object.values(subjectScores || {}).some(check);
  }

  function joelLaScoreForAggregation(val) {
    if (classifyMeritLaValue(val) !== "numeric") return null;
    if (typeof val === "number" && !Number.isNaN(val)) return val;
    const n = Number(String(val).replace(/%/g, ""));
    return Number.isFinite(n) ? n : null;
  }

  const INCOMPLETE_MISSING_LA_THRESHOLD = 3;
  const MAX_MARKS_PER_LA = 100;
  const MERIT_REMARK_BY_PL = {
    EE1: "Outstanding", EE2: "Outstanding",
    ME1: "Excellent", ME2: "Very Good",
    AE1: "Good", AE2: "Fair",
    BE1: "Needs Improvement", BE2: "Needs Improvement",
    INC: "Incomplete Record"
  };

  function learnerPctFromGrandTotal(grandTotal, curriculumLaCount) {
    const total = Number(grandTotal);
    const count = Number(curriculumLaCount);
    if (!Number.isFinite(total) || !Number.isFinite(count) || count <= 0) return 0;
    return roundMean((total / (count * MAX_MARKS_PER_LA)) * 100);
  }

  function activeJoelGroupsForGrade(grade, gradeEntries) {
    const n = gradeNumFromLabel(grade);
    if (n >= 1 && n <= 3) {
      return joelCoreAssessedGroupsForGrade(grade);
    }
    if (n >= 7 && n <= 9) {
      return joelColumnGroupsForGrade(grade);
    }
    const all = joelColumnGroupsForGrade(grade);
    const filtered = filterJoelColumnGroupsByMarks(all, gradeEntries, grade);
    return filtered.length ? filtered : all;
  }

  function computeJoelMeritTotals(subjectScores, grade, opts = {}) {
    const raw = subjectScores || {};
    const expanded = expandJoelSubjectScores(raw, grade, { inferParts: false });
    if (learnerHasJoelCancelledMark(expanded)) {
      return { total: "Y", mean: "Y", pct: "Y", numericLaCount: 0, incomplete: false };
    }
    const groups = (opts.activeGroups && opts.activeGroups.length)
      ? opts.activeGroups
      : joelColumnGroupsForGrade(grade);
    let grandTotal = 0;
    let numericLaCount = 0;
    let curriculumLaCount = 0;
    let missingOrAbsentLaCount = 0;
    let allAbsentX = true;
    groups.forEach((group) => {
      const val = joelGroupDisplayValue(expanded, group, grade, raw);
      if (val === "Y") return;
      curriculumLaCount += 1;
      if (typeof val === "number" && !Number.isNaN(val)) {
        grandTotal += val;
        numericLaCount += 1;
        allAbsentX = false;
      } else if (val === "X") {
        missingOrAbsentLaCount += 1;
        allAbsentX = allAbsentX && true;
      } else {
        missingOrAbsentLaCount += 1;
        allAbsentX = false;
      }
    });
    if (allAbsentX && numericLaCount === 0) {
      return { total: "X", mean: "X", pct: "X", numericLaCount: 0, incomplete: false };
    }
    const incomplete = missingOrAbsentLaCount >= INCOMPLETE_MISSING_LA_THRESHOLD;
    const meanPct = curriculumLaCount
      ? learnerPctFromGrandTotal(grandTotal, curriculumLaCount)
      : 0;
    return {
      total: numericLaCount ? grandTotal : 0,
      mean: meanPct,
      pct: meanPct,
      numericLaCount,
      curriculumLaCount,
      missingOrAbsentLaCount,
      incomplete
    };
  }

  function normalizeReportCellValue(val) {
    if (val == null || val === "") return "-";
    if (val === "\u2014") return "-";
    const u = String(val).trim().toUpperCase();
    if (u === "X") return "X";
    if (u === "Y") return "Y";
    if (u === "I") return "I";
    if (u === "-") return "-";
    return val;
  }

  function joelPartCellValue(raw, stripped, aliases, grade, group) {
    if (group && compositeGroupTotalOnlyRaw(raw, group, grade)) {
      return null;
    }
    const strippedVal = pickSubjectScore(stripped, aliases);
    if (!hasDirectJoelPart(raw, [aliases])) return strippedVal;
    const rawVal = pickDirectSubjectScore(raw, aliases);
    if (rawVal != null && strippedVal == null) return null;
    return rawVal != null ? normalizeJoelPct(rawVal) : strippedVal;
  }

  function buildJoelScoreCellsFromEntry(subjectScores, grade, opts = {}) {
    const raw = subjectScores || {};
    const sanitized = sanitizeJoelSubjectMarks(raw, grade);
    const stripped = stripPhantomJoelParts(sanitized, grade, raw);
    const expanded = deriveJoelCompositeTotals(stripped, grade, raw);
    const groups = (opts.activeGroups && opts.activeGroups.length)
      ? opts.activeGroups
      : joelColumnGroupsForGrade(grade);
    const aliasMap = joelAliasMapForGrade(grade);
    return groups.flatMap((g) => g.cols.map((c) => {
      if (c.total || (g.cols.length === 1 && g.cols[0].single)) {
        const derived = joelGroupDisplayValue(expanded, g, grade, raw);
        return { value: normalizeReportCellValue(derived), isTotal: Boolean(c.total) };
      }
      const aliases = aliasMap[c.label] || [c.label];
      const val = joelPartCellValue(raw, stripped, aliases, grade, g);
      return { value: normalizeReportCellValue(val), isTotal: false };
    }));
  }

  function resolveJoelColumnGroupsFromReport(d) {
    if (d?.laColumnGroups?.length) return d.laColumnGroups;
    const section = (d?.fullMeritByGrade || [])[0];
    if (section?.laColumnGroups?.length) return section.laColumnGroups;
    if (d?.joelCompositeLayout || d?.institution?.isJoel) {
      const sampleGrade = section?.grade || d?.grade || "Grade 9";
      return joelColumnGroupsForGrade(sampleGrade);
    }
    return null;
  }

  function renderMeritRow(r, pctColor, rowOpts = {}) {
    const secJoel = rowOpts.joelComposite;
    const hideStream = Boolean(rowOpts.hideStreamColumns);
    const bandCode = typeof r.band === "object" && r.band?.code ? r.band.code : r.band;
    const pctColorSafe = bandCode === "EE" ? "#1a7a3a" : pctColor;
    const serialNo = rowOpts.seqNo != null ? rowOpts.seqNo : r.instRank;
    const displayName = normalizePersonNameUpper(r.name) || "—";
    const streamCell = hideStream ? "" : `<td class="iml-merit-em iml-merit-stream iml-merit-compact">${esc(meritStreamAbbrev(r.stream))}</td>`;
    const posCells = hideStream
      ? `<td class="pos-cell iml-merit-em iml-merit-compact">${r.gdPos}</td>`
      : `<td class="pos-cell iml-merit-em iml-merit-compact">${r.stPos}</td><td class="pos-cell iml-merit-em iml-merit-compact">${r.gdPos}</td>`;
    const bandOrPl = secJoel || !hideStream
      ? `<td class="iml-merit-em iml-merit-compact">${esc(r.pl || r.band8 || band8FromScore(r.pct) || "—")}</td><td class="iml-merit-em iml-merit-compact">${formatMeritPoints(resolveMeritPointsRow(r))}</td>`
      : `<td class="iml-merit-em iml-merit-compact">${esc(r.pl || r.band8 || band8FromScore(r.pct) || r.band || "—")}</td><td class="iml-merit-em iml-merit-compact">${formatMeritPoints(resolveMeritPointsRow(r))}</td>`;
    return `<tr class="${esc(r.posClass || "")}">
      <td class="pos-cell iml-merit-seq iml-merit-em">${esc(serialNo)}</td>
      <td class="name-cell iml-merit-em iml-merit-name">${r.photo ? `<img src="${escAttr(r.photo)}" alt="" style="width:16px;height:16px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:4px;">` : ""}${esc(displayName)}</td>
      ${streamCell}
      ${renderMeritScoresCells(r.scores, r, { joelComposite: secJoel, laColumnGroups: rowOpts.laColumnGroups, marksOnlyColumns: rowOpts.marksOnlyColumns })}
      <td class="total-cell iml-merit-em iml-merit-compact">${formatMeritTotal(r.total)}</td>
      ${bandOrPl}
      ${posCells}
    </tr>`;
  }

  function buildJoelColgroup(hideStream, laColCount) {
    const streamCol = hideStream ? "" : '<col class="iml-col-stream">';
    const laCols = Array(Math.max(0, laColCount)).fill('<col class="iml-col-la">').join("");
    return `<colgroup><col class="iml-col-seq"><col class="iml-col-name">${streamCol}${laCols}<col class="iml-col-sum"><col class="iml-col-sum"><col class="iml-col-sum"><col class="iml-col-compact"><col class="iml-col-compact"></colgroup>`;
  }

  function buildMarksOnlyColgroup(hideStream, laCount) {
    const laCols = Array(Math.max(0, laCount)).fill("<col class=\"iml-col-la\">").join("");
    const streamCol = hideStream ? "" : "<col class=\"iml-col-stream\">";
    const tailCols = hideStream
      ? "<col class=\"iml-col-sum\"><col class=\"iml-col-sum\"><col class=\"iml-col-sum\"><col class=\"iml-col-sum\">"
      : "<col class=\"iml-col-sum\"><col class=\"iml-col-sum\"><col class=\"iml-col-sum\"><col class=\"iml-col-sum\"><col class=\"iml-col-sum\">";
    return `<colgroup><col class="iml-col-seq"><col class="iml-col-name">${streamCol}${laCols}${tailCols}</colgroup>`;
  }

  function fitMarksOnlyNameColumns(root) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll("table.iml-merit-marks-only").forEach((table) => {
      const nameCells = table.querySelectorAll("td.iml-merit-name, th.iml-merit-name");
      if (!nameCells.length) return;
      let maxW = 0;
      nameCells.forEach((cell) => {
        const prev = cell.style.minWidth;
        cell.style.minWidth = "0";
        maxW = Math.max(maxW, cell.scrollWidth || cell.offsetWidth || 0);
        cell.style.minWidth = prev;
      });
      const widthPx = Math.max(120, Math.ceil(maxW) + 14);
      const col = table.querySelector("col.iml-col-name");
      if (col) col.style.width = `${widthPx}px`;
      nameCells.forEach((cell) => {
        cell.style.minWidth = `${widthPx}px`;
      });
    });
  }

  function renderMeritTableBlock(sections, laShort, sectionTitle, opts = {}) {
    if (!sections?.length) return "";
    const joelComposite = Boolean(opts.joelComposite || opts.institutionIsJoel);
    const hideStream = Boolean(opts.hideStreamColumns);
    const marksOnly = Boolean(opts.marksOnlyColumns);
    const defaultGroups = opts.laColumnGroups || sections[0]?.laColumnGroups || resolveJoelColumnGroupsFromReport(opts.reportData) || null;
    const perSectionTables = sections.map((section) => {
      const secGroups = section.laColumnGroups || defaultGroups;
      const secJoel = joelComposite && secGroups?.length;
      const secLas = section.laShort || section.learningAreas?.map((_, i) => `LA ${i + 1}`) || laShort || [];
      let laSubHeads;
      let laMkGd = "";
      let colCount = hideStream ? 6 : 8;
      if (secJoel) {
        const jh = buildJoelLaHeaders(secGroups);
        laSubHeads = jh.groupHeads;
        laMkGd = jh.subHeads;
        colCount = (hideStream ? 6 : 8) + jh.colCount;
      } else if (marksOnly) {
        laSubHeads = secLas.map((la) => `<th class="iml-merit-th-em">${esc(la)}</th>`).join("");
        colCount = (hideStream ? 6 : 8) + secLas.length;
      } else {
        laSubHeads = secLas.map((la) => `<th colspan="2" class="iml-merit-th-em">${esc(la)}</th>`).join("");
        laMkGd = secLas.map(() => "<th class=\"iml-merit-th-em\">MK</th><th class=\"iml-merit-th-em\">GD</th>").join("");
        colCount = (hideStream ? 6 : 8) + secLas.length * 2;
      }
      const scopeSuffix = meritGradeScopeSuffix(opts.reportData || opts);
      const header = `<tr><td colspan="${colCount}" class="grade-header iml-grade-header-center">▸ ${esc(section.grade)}${scopeSuffix ? esc(scopeSuffix) : ""}</td></tr>`;
      const rowOptsBase = { joelComposite: secJoel, laColumnGroups: secGroups, hideStreamColumns: hideStream, marksOnlyColumns: marksOnly };
      const body = (section.rows || []).map((r, i) => {
        const pctColor = r.band === "EE" ? "#1a7a3a" : "#2563eb";
        return renderMeritRow(r, pctColor, { ...rowOptsBase, seqNo: i + 1 });
      }).join("");
      const streamHead = hideStream ? "" : `<th rowspan="2" class="iml-merit-th-em iml-merit-compact">STR</th>`;
      const posHead = hideStream
        ? `<th rowspan="2" class="iml-merit-th-em iml-merit-compact">GD</th>`
        : `<th rowspan="2" class="iml-merit-th-em iml-merit-compact">ST</th><th rowspan="2" class="iml-merit-th-em iml-merit-compact">GD</th>`;
      const theadRow1 = secJoel
        ? `<tr>
  <th rowspan="2" class="iml-merit-seq iml-merit-th-em">No.</th>
  <th rowspan="2" class="iml-merit-th-em iml-merit-name" style="text-align:left;padding-left:4px;">LEARNER NAME</th>
  ${streamHead}${laSubHeads}
  <th rowspan="2" class="iml-merit-th-em iml-merit-compact">TOTAL</th><th rowspan="2" class="iml-merit-th-em iml-merit-compact">PL</th><th rowspan="2" class="iml-merit-th-em iml-merit-compact">PTS</th>
  ${posHead}
</tr><tr class="sub-head joel-la-sub">${laMkGd}</tr>`
        : marksOnly
          ? `<tr>
  <th class="iml-merit-seq iml-merit-th-em">No.</th><th class="iml-merit-th-em iml-merit-name" style="text-align:left;padding-left:4px;">LEARNER NAME</th>
  ${streamHead.replace(/rowspan="2"/g, "")}${laSubHeads}
  <th class="iml-merit-th-em iml-merit-compact">TOTAL</th><th class="iml-merit-th-em iml-merit-compact">PL</th><th class="iml-merit-th-em iml-merit-compact">PTS</th>
  ${posHead.replace(/rowspan="2"/g, "")}
</tr>`
          : `<tr>
  <th rowspan="2" class="iml-merit-seq iml-merit-th-em">No.</th><th rowspan="2" class="iml-merit-th-em iml-merit-name" style="text-align:left;padding-left:4px;">LEARNER NAME</th>
  ${streamHead}${laSubHeads}
  <th rowspan="2" class="iml-merit-th-em iml-merit-compact">TOTAL</th><th rowspan="2" class="iml-merit-th-em iml-merit-compact">PL</th><th rowspan="2" class="iml-merit-th-em iml-merit-compact">PTS</th>
  ${posHead}
</tr><tr class="sub-head">${laMkGd}</tr>`;
      const tableCls = ["iml-merit-table", secJoel ? "joel-composite-merit" : "", marksOnly ? "iml-merit-marks-only" : ""].filter(Boolean).join(" ");
      const colgroup = marksOnly
        ? buildMarksOnlyColgroup(hideStream, secLas.length)
        : (secJoel ? buildJoelColgroup(hideStream, colCount - (hideStream ? 6 : 8)) : "");
      return `<div class="table-wrap${secJoel ? " joel-composite-merit" : marksOnly ? " iml-merit-marks-only-wrap" : ""}"><table class="${tableCls}">${colgroup}<thead>${theadRow1}</thead><tbody>${header}${body}</tbody></table></div>`;
    }).join("");
    return `
<div class="${meritHeadClass()}">${esc(sectionTitle)}</div>
${perSectionTables}`;
  }

  function gradeFromMeritSectionTitle(title) {
    const m = String(title || "").match(/grade\s*(\d+)/i);
    return m ? `Grade ${m[1]}` : null;
  }

  function resolveMeritMetaFromContext(meta = {}, ctx = {}) {
    const portalCtx = (typeof window !== "undefined" ? (window.portalContext || {}) : {});
    const currentUser = (typeof window !== "undefined" ? (window.currentUser || {}) : {});
    const now = new Date();
    const out = { ...meta };
    const printedBy = pickDisplayText(
      out.printedBy,
      ctx.user_name, ctx.full_name, ctx.username,
      portalCtx.user_name, portalCtx.full_name,
      currentUser.full_name, currentUser.name, currentUser.username
    );
    const role = pickDisplayText(
      out.role,
      ctx.user_role, ctx.role,
      portalCtx.role, portalCtx.user_role,
      currentUser.role
    );
    if (printedBy && printedBy !== "—") out.printedBy = printedBy;
    else if (!out.printedBy || out.printedBy === "—") out.printedBy = printedBy || "—";
    if (role && role !== "—") out.role = role;
    else if (!out.role || out.role === "—") out.role = role || "—";
    if (!out.datePrinted || out.datePrinted === "—") {
      out.datePrinted = now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    }
    if (!out.timePrinted || out.timePrinted === "—") {
      out.timePrinted = now.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", hour12: true });
    }
    if (!out.status || out.status === "—") {
      out.status = ctx.isFinal ? "Past Exam" : "Active";
    }
    return out;
  }

  function reprocessMeritSection(section, isJoel) {
    if (!section || !isJoel) return section;
    const grade = gradeFromMeritSectionTitle(section.grade) || section.gradeLabel || "";
    if (!grade) return section;
    const gradeEntries = (section.rows || []).map((row) => ({
      grade,
      subject_scores: row.subjectScores || row.subject_scores || {}
    }));
    const groups = activeJoelGroupsForGrade(grade, gradeEntries);
    const rows = (section.rows || []).map((row) => {
      const subjectScores = row.subjectScores || row.subject_scores || {};
      const computed = computeJoelMeritTotals(subjectScores, grade, { activeGroups: groups });
      const pct = computed.numericLaCount
        ? Number(computed.pct)
        : Number(row.pct ?? row.mean ?? 0);
      const incomplete = Boolean(computed.incomplete);
      const band8 = incomplete ? "INC" : band8FromScore(Number.isFinite(pct) ? pct : 0);
      const scoreCells = buildJoelScoreCellsFromEntry(subjectScores, grade, { activeGroups: groups });
      const scores = scoreCells.map((c) => c.value);
      const total = computed.numericLaCount ? computed.total : row.total;
      return {
        ...row,
        scores,
        scoreCells,
        subjectScores,
        total,
        pct: Number.isFinite(pct) ? pct : row.pct,
        mean: Number.isFinite(pct) ? pct : row.mean,
        incomplete,
        pl: incomplete ? "INC" : band8,
        band8: incomplete ? "INC" : band8,
        points: incomplete ? 0 : (meritPointsFromPct(Number.isFinite(pct) ? pct : 0) || meritPointsFromBand8(band8))
      };
    });
    const byStream = {};
    rows.forEach((r) => {
      const st = r.stream || "All";
      if (!byStream[st]) byStream[st] = [];
      byStream[st].push(r);
    });
    Object.values(byStream).forEach((streamRows) => {
      streamRows.sort((a, b) => Number(b.total || 0) - Number(a.total || 0) || Number(b.pct || 0) - Number(a.pct || 0));
      streamRows.forEach((r, i) => { r.stPos = r.incomplete ? "PENDING" : (i + 1); });
    });
    rows.sort((a, b) => Number(b.total || 0) - Number(a.total || 0) || Number(b.pct || 0) - Number(a.pct || 0));
    rows.forEach((r, i) => { r.gdPos = r.incomplete ? "PENDING" : (i + 1); });
    return {
      ...section,
      rows,
      laColumnGroups: groups,
      laShort: groups.flatMap((g) => g.cols.map((c) => c.label)),
      learningAreas: groups.map((g) => g.label)
    };
  }

  function normalizeMeritReportForDisplay(report, opts = {}) {
    if (!report || typeof report !== "object") return report;
    const ctx = opts.ctx || {};
    const batch = opts.batch || {};
    const meritList = opts.meritList || {};
    const skipMeritListRebuild = Boolean(
      opts.skipMeritListRebuild || report._filteredGrade || report._filteredStream
    );
    const isJoel = institutionUsesJoelMeritLayout(ctx, batch, meritList?.entries || [])
      || Boolean(
        report.institution?.isJoel
        || Number(ctx.institution_id || batch.institution_id || 0) === 3
        || /joel\s*omino/i.test(String(ctx.institution_name || report.institution?.name || ""))
      );
    const serverReportReady = Boolean(
      report.source === "snapshot"
      || report.source === "database"
      || report.source === "marks_sync"
      || (Array.isArray(report.meritByGrade) && report.meritByGrade.length)
    );
    if (meritList.entries?.length && isJoel && !skipMeritListRebuild && !serverReportReady) {
      const rebuilt = buildFromMeritListJson(ctx, batch, meritList, meritListReportBuildOpts(meritList, { isFinal: opts.isFinal, ...opts }));
      if (rebuilt) {
        const signatures = resolveMeritSignatures({
          signatures: report.signatures?.length ? report.signatures : rebuilt.signatures,
          isJoel,
          institutionId: ctx.institution_id || report.institution_id,
          institutionName: ctx.institution_name || report.institution?.name
        });
        const teachers = resolveMeritTeachers({
          teachers: report.teachers,
          meritListTeachers: meritList?.teachers,
          isJoel,
          institutionId: ctx.institution_id || report.institution_id,
          institutionName: ctx.institution_name || report.institution?.name
        });
        const isFinal = Boolean(opts.isFinal);
        const gradesLabel = (rebuilt.exam?.gradesCovered || batch?.batch_json?.grades_label || "Grade 1–9")
          .replace(/,\s*/g, ", ");
        return {
          ...rebuilt,
          teachers,
          signatures,
          reportTitle: meritListKindTitle(isFinal, gradesLabel.includes("Grade") ? gradesLabel : `Grade ${gradesLabel}`),
          isProvisional: !isFinal,
          isFinal,
          source: report.source || rebuilt.source,
          meta: resolveMeritMetaFromContext(
            mergePriorMeritMeta(rebuilt.meta, report.meta || {}),
            { ...ctx, isFinal }
          )
        };
      }
    }
    const inst = { ...(report.institution || {}) };
    if (isJoel) {
      inst.isJoel = true;
      inst.name = inst.name || ctx.institution_name || "Joel Omino Comprehensive School";
    }
    const meta = resolveMeritMetaFromContext(report.meta || {}, { ...ctx, isFinal: opts.isFinal });
    const fullMeritByGrade = (report.fullMeritByGrade || []).map((s) => reprocessMeritSection(s, isJoel));
    const meritByGrade = (report.meritByGrade || []).map((s) => reprocessMeritSection(s, isJoel));
    const signatures = resolveMeritSignatures({
      signatures: report.signatures,
      isJoel,
      institutionId: ctx.institution_id || report.institution_id,
      institutionName: ctx.institution_name || inst.name
    });
    return {
      ...report,
      institution: inst,
      meta,
      signatures,
      joelCompositeLayout: isJoel || report.joelCompositeLayout,
      reportLayout: isJoel ? "joel-grade9" : report.reportLayout,
      fullMeritByGrade,
      meritByGrade
    };
  }

  function renderMeritPage(data, opts = {}) {
    const skipRebuild = Boolean(
      opts.skipMeritListRebuild
      || data?._filteredGrade
      || data?._filteredStream
      || data?.source === "mini_merit_moderation"
    );
    const dataNorm = normalizeMeritReportForDisplay(data, {
      ctx: opts.ctx || (typeof window !== "undefined" ? (window.portalContext || {}) : {}),
      batch: opts.batch || {},
      skipMeritListRebuild: skipRebuild,
      isFinal: Boolean(opts.isFinal || data?.isFinal || /past/i.test(String(data?.meta?.status || "")))
    });
    const d = applyQrFallback(dataNorm || data || buildSsdDemoData());
    const inst = d.institution || {};
    const meta = d.meta || {};
    if (!meta.system || meta.system === "—") meta.system = "Active";
    const exam = d.exam || {};
    const kpi = d.schoolKpi || {};
    const laShort = d.laShort || (d.learningAreas || []).map((_, i) => `LA ${i + 1}`);

    const schoolTotal = (d.gradeSummary || []).reduce((acc, g) => ({
      streams: acc.streams + 1,
      enrolled: acc.enrolled + Number(g.enrollment ?? g.enrolled ?? 0),
      nominal: acc.nominal + Number(g.registeredOnNominalRoll ?? g.nominalRoll ?? 0),
      notRegistered: acc.notRegistered + Number(g.notRegistered ?? 0),
      ee: acc.ee + g.ee, me: acc.me + g.me, ae: acc.ae + g.ae, be: acc.be + g.be
    }), { streams: 0, enrolled: 0, nominal: 0, notRegistered: 0, ee: 0, me: 0, ae: 0, be: 0 });

    const schoolMean = kpi.meanScore || `${d.gradeOverallMeans?.length ? Math.round((d.gradeOverallMeans.reduce((a, b) => a + Number(b || 0), 0) / d.gradeOverallMeans.length) * 10) / 10 : 0}%`;
    const schoolMeanNum = parseFloat(String(schoolMean).replace("%", "")) || 0;
    const schoolBand = bandFromScore(schoolMeanNum);
    const assessedCount = schoolTotal.ee + schoolTotal.me + schoolTotal.ae + schoolTotal.be;
    const totalAssessed = Number(String(kpi.assessed || "").replace(/,/g, "")) || assessedCount;
    const enrolledNum = parseInt(String(exam.enrolled || "").replace(/[^\d]/g, ""), 10) || schoolTotal.enrolled;
    const satNum = parseInt(String(exam.sat || "").replace(/[^\d]/g, ""), 10) || totalAssessed;
    const absentNum = parseInt(String(exam.absent || "").replace(/[^\d]/g, ""), 10) || schoolTotal.notRegistered;
    const eeRate = kpi.eeRate || (assessedCount ? `${Math.round((schoolTotal.ee / assessedCount) * 1000) / 10}%` : "0%");
    const completionRate = kpi.completionRate || (enrolledNum ? `${Math.round((satNum / enrolledNum) * 1000) / 10}%` : "100%");
    const pctAbsentSchool = enrolledNum ? `${Math.round((absentNum / enrolledNum) * 1000) / 10}%` : "0%";
    const teachersTermLabel = `${exam.term || "Term One"} ${exam.academicYear || ""}`.trim();
    const genderTotalEe = (d.analysis?.gender || []).reduce((a, g) => a + Number(g.ee || 0), 0);
    const genderTotalMe = (d.analysis?.gender || []).reduce((a, g) => a + Number(g.me || 0), 0);
    const genderTotalAe = (d.analysis?.gender || []).reduce((a, g) => a + Number(g.ae || 0), 0);
    const genderTotalBe = (d.analysis?.gender || []).reduce((a, g) => a + Number(g.be || 0), 0);
    const genderTotalCount = (d.analysis?.gender || []).reduce((a, g) => a + Number(g.count || 0), 0);

    const portalCtx = (typeof window !== "undefined" ? (window.portalContext || {}) : {});
    const currentUser = (typeof window !== "undefined" ? (window.currentUser || {}) : {});
    const isScoped = isMeritScoped(d);
    const scopeLabel = meritScopeLabel(d);
    const gradesLabel = isScoped && scopeLabel
      ? scopeLabel
      : (exam.gradesCovered || "Grade 1–9").replace(/,\s*/g, ", ");
    const defaultTitle = meritListKindTitle(
      Boolean(d.isFinal || /past/i.test(String(meta.status || ""))),
      gradesLabel.includes("Grade") ? gradesLabel : `Grade ${gradesLabel}`
    );
    const reportTitle = d.reportTitle || defaultTitle;
    const instName = pickDisplayText(
      inst.name,
      d?.meta?.institution_name,
      exam?.institutionName,
      portalCtx?.institution_name,
      portalCtx?.institution,
      portalCtx?.school_name,
      currentUser?.institution_name,
      currentUser?.institution
    ) || "Institution";
    let instAddress = pickDisplayText(
      inst.address,
      d?.meta?.institution_address,
      portalCtx?.institution_address,
      portalCtx?.address,
      currentUser?.institution_address,
      currentUser?.address
    ) || "—";
    let instPhone = pickDisplayText(
      inst.phone,
      d?.meta?.institution_phone,
      portalCtx?.institution_phone,
      portalCtx?.phone,
      currentUser?.institution_phone,
      currentUser?.phone
    ) || "—";
    let instEmail = pickDisplayText(
      inst.email,
      d?.meta?.institution_email,
      portalCtx?.institution_email,
      portalCtx?.email,
      currentUser?.institution_email,
      currentUser?.email
    ) || "—";
    let imisCode = pickDisplayText(
      inst.imis,
      inst.nemis,
      d?.meta?.imis,
      d?.meta?.nemis,
      portalCtx?.nemis_code,
      portalCtx?.institution_nemis,
      currentUser?.nemis_code
    ) || "—";
    let instMotto = pickDisplayText(inst.motto);
    const isJoelInstitution = Boolean(inst.isJoel || /joel\s*omino/i.test(instName));
    if (isJoelInstitution) {
      instMotto = "Aspire For Excellence";
      instAddress = "P.O. Box 4286-40100, Kisumu";
      instPhone = JOEL_OMINO_PHONE;
      instEmail = JOEL_OMINO_EMAILS;
      imisCode = "042/CS/001";
      inst.logoUrl = inst.logoUrl || "/images/joel-omino-logo.png";
    } else if (/wanyama/i.test(instName) || /043\/cs\/001/i.test(imisCode)) {
      instMotto = instMotto || "Strive to Excel";
      instAddress = instAddress !== "—" ? instAddress : "P. O. BOX 243-40305; MBITA";
      instPhone = instPhone !== "—" ? instPhone : "0720739573 / 0143441781";
      instEmail = instEmail !== "—" ? instEmail : "wanyamaprimary@gmail.com / wanyamajuniorschool@gmail.com";
      imisCode = imisCode !== "—" ? imisCode : "043/CS/001";
      inst.logoUrl = inst.logoUrl || "/images/wanyama-school-logo.png";
    }
    const hideSystem = meta.hideSystemMeta !== false;
    const statusColor = /past/i.test(String(meta.status || "")) ? "#f59e0b" : "#4ade80";
    const joelComposite = Boolean(d.joelCompositeLayout || d.reportLayout === "joel-grade9" || inst.isJoel);
    const laColumnGroups = resolveJoelColumnGroupsFromReport(d);
    const laShortResolved = laColumnGroups
      ? laColumnGroups.flatMap((g) => g.cols.map((c) => c.label))
      : laShort;
    const meritOpts = {
      joelComposite,
      laColumnGroups,
      institutionIsJoel: inst.isJoel,
      reportData: d,
      hideStreamColumns: !institutionUsesRealStreams(d, inst),
      marksOnlyColumns: institutionUsesMarksOnlyColumns(d, inst)
    };
    const laGradeStreamAnalysis = d.laGradeStreamAnalysis?.length
      ? d.laGradeStreamAnalysis
      : buildLaGradeStreamAnalysis(d.laStreamMeans || [], {
        isJoel: Boolean(d.institution?.isJoel),
        grades: (d.gradeSummary || []).map((g) => g.grade).filter(Boolean)
      });
    // Per-grade layout: each grade's full list + top performers + that grade's analysis, in sequence.
    const perGradeSectionsHtml = renderPerGradeSections(
      { ...d, laGradeStreamAnalysis }, laShortResolved, meritOpts
    );
    const gradeMeanMap = computedGradeMeanMap(d);

    const gradeSummaryRows = (d.gradeSummary || []).map((g) => {
      const cm = gradeMeanMap.get(gradeNumFromLabel(g.grade));
      const meanShown = cm != null ? cm : g.mean;
      const enrollment = g.enrollment ?? g.enrolled ?? 0;
      const nominalRoll = g.registeredOnNominalRoll ?? g.nominalRoll ?? 0;
      const notRegistered = g.notRegistered ?? Math.max(0, Number(enrollment) - Number(nominalRoll));
      return `
      <tr><td style="font-weight:700;color:#ffa500;">${esc(g.grade)}</td><td style="font-weight:600;text-align:left;padding-left:4px;">${esc(meritStreamAbbrev(g.stream || "—"))}</td><td>${enrollment}</td><td>${nominalRoll}</td><td>${notRegistered}</td>
        <td style="font-weight:700;">${meanShown}%</td><td>${g.highest}%</td><td>${g.lowest}%</td><td>${g.median}%</td><td>${g.stdDev}</td>
        <td>${g.ee}</td><td>${g.me}</td><td>${g.ae}</td><td>${g.be}</td><td>${g.eePct}%</td>
        <td>${bandBadge(g.band)}</td>
        <td>${barHtml(g.barPct, g.band)}</td></tr>`;
    }).join("");

    const metaSystemItem = hideSystem ? "" : `<div class="meta-item"><div class="meta-label">System</div><div class="meta-value">${esc(meta.system || "")}</div></div>`;

    const bandRows = (d.analysis?.bands || []).map((b) => {
      const cls = { EE: "ee", ME: "me", AE: "ae", BE: "be" }[b.band] || "me";
      return `<tr><td>${bandBadge(b.band)}</td><td>${esc(b.range)}</td><td>${b.count}</td><td>${b.pct}%</td>
        <td><div class="bar-wrap"><div class="bar-track"><div class="bar-fill ${cls}" style="width:${b.barPct}%"></div></div><span class="bar-pct">${b.pct}%</span></div></td></tr>`;
    }).join("");

    const genderRows = (d.analysis?.gender || []).map((g, i) => {
      const meanColor = i === 0 ? "#1a7a3a" : "";
      const meanStyle = meanColor ? `color:${meanColor};font-weight:700;` : "";
      return `<tr><td style="font-weight:700;">${esc(g.gender)}</td><td>${g.count}</td><td style="${meanStyle}">${esc(g.mean)}</td><td>${g.ee}</td><td>${g.me}</td><td>${g.ae}</td><td>${g.be}</td><td>${esc(g.topGrade)}</td></tr>`;
    }).join("");

    const progRows = (d.analysis?.progression || []).map((p) => {
      const changeColor = String(p.change).startsWith("-") ? "#dc2626" : p.change === "—" ? "" : "#1a7a3a";
      const rankHtml = p.highlight ? rankBadge(1) : rankBadge(p.rank);
      const barClass = p.highlight ? "ee" : "me";
      return `<tr${p.highlight ? ' style="background:#fff9e6;font-weight:700;"' : ""}><td>${esc(p.grade)}</td><td${p.highlight ? ' style="color:#1a7a3a;"' : ""}>${esc(p.mean)}</td>
        <td style="color:${changeColor};">${esc(p.change)}</td><td>${rankHtml}</td>
        <td>${barHtml(p.barPct, barClass)}</td></tr>`;
    }).join("");

    const absentRows = (d.analysis?.absentee || []).map((a) =>
      `<tr><td>${esc(a.grade)}</td><td>${a.enrolled}</td><td>${a.sat}</td><td>${a.absent}</td><td>${a.pctAbsent}</td><td style="color:#1a7a3a;">${a.completion}</td></tr>`
    ).join("");

    const teacherCards = (d.teachers?.subjects || []).map((card) => {
      const isClass = card.isClass;
      const head = `<div class="tc-head">${esc(card.title)}</div>`;
      if (isClass) {
        const rows = (card.rows || []).map((r) =>
          `<tr><td>${esc(r.class)}</td><td style="text-align:left;">${esc(r.name)}</td><td style="color:#2563eb;">${esc(r.mean)}</td><td>${bandBadge(r.band)}</td></tr>`
        ).join("");
        return `<div class="teacher-card">${head}<table><thead><tr><th>CLASS</th><th>CLASS TEACHER</th><th>CLASS MEAN%</th><th>BAND</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      }
      const rows = (card.rows || []).map((r) =>
        `<tr><td>${esc(r.grades)}</td><td style="text-align:left;font-weight:600;">${esc(r.name)}</td><td>${esc(r.streams)}</td><td style="color:#2563eb;">${esc(r.mean)}</td><td>${bandBadge(r.band)}</td></tr>`
      ).join("");
      return `<div class="teacher-card">${head}<table><thead><tr><th>GRADE(S)</th><th>TEACHER NAME</th><th>STREAM(S)</th><th>MEAN%</th><th>BAND</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }).join("");

    const sigBlock = resolveMeritSignatures({
      signatures: d.signatures,
      isJoel: inst.isJoel,
      institutionId: inst.id,
      institutionName: inst.name
    }).map((s) =>
      `<div class="sig-item"><div class="sig-line"></div><div class="sig-label">${esc(s.label)}</div><div class="sig-name">${esc(s.name)}</div></div>`
    ).join("");

    const schoolEePct = schoolTotal.sat ? `${Math.round((schoolTotal.ee / schoolTotal.sat) * 1000) / 10}%` : eeRate;
    const pointsLine = String(kpi.pointsBreakdown || "").trim();
    const pointsPills = pointsLine
      ? pointsLine.split(",").map((item) => item.trim()).filter(Boolean)
      : [];
    const meritPctRows = (d.fullMeritByGrade || [])
      .flatMap((section) => (section.rows || []).map((r) => Number(r.pct ?? r.mean)))
      .filter((v) => Number.isFinite(v) && v > 0);
    const computedTop = meritPctRows.length ? Math.max(...meritPctRows) : null;
    const computedLow = meritPctRows.length ? Math.min(...meritPctRows) : null;
    const topScorePct = parsePctValue(kpi.topScore);
    const lowScorePct = parsePctValue(kpi.lowestScore);
    const topScoreText = topScorePct != null && topScorePct > 0
      ? `${topScorePct}%`
      : (computedTop != null ? `${Math.round(computedTop * 10) / 10}%` : "—");
    const lowestScoreText = lowScorePct != null && lowScorePct > 0
      ? `${lowScorePct}%`
      : (computedLow != null ? `${Math.round(computedLow * 10) / 10}%` : "—");

    const performancePerLevelHtml = (d.performancePerLevel || []).length
      ? renderPerformancePerLevel(d.performancePerLevel)
      : "";
    const topBestPerLaHtml = (d.topBestPerLearningArea || []).length
      ? renderTopBestPerLearningArea(d.topBestPerLearningArea)
      : "";

    const schoolNominal = schoolTotal.nominal || (d.gradeSummary || []).reduce((a, g) => a + Number(g.registeredOnNominalRoll ?? g.nominalRoll ?? 0), 0);
    const schoolEnrolled = schoolTotal.enrolled || schoolNominal;
    const schoolNotRegistered = schoolTotal.notRegistered || Math.max(0, schoolEnrolled - schoolNominal);
    const gradeStreamEnrollmentHtml = isScoped ? "" : renderGradeStreamEnrollmentTable(d.gradeStreamEnrollment || []);

    const gradeByGradeSummaryHtml = isScoped ? "" : `<div class="${meritHeadClass("section-head-blue")}">📊 Grade-by-Grade Performance Summary</div>
<div class="table-wrap"><table><thead><tr>
  <th rowspan="2">GRADE</th><th rowspan="2">STREAM</th><th rowspan="2">ENROLLMENT</th><th rowspan="2">REGISTERED ON NOMINAL ROLL</th><th rowspan="2">NOT REGISTERED</th>
  <th rowspan="2">STREAM MEAN %</th><th rowspan="2">HIGHEST %</th><th rowspan="2">LOWEST %</th><th rowspan="2">MEDIAN %</th><th rowspan="2">STD DEV</th>
  <th colspan="4">BAND DISTRIBUTION</th><th rowspan="2">EE %</th><th rowspan="2">BAND</th><th rowspan="2">PERFORMANCE BAR</th>
</tr><tr class="sub-head"><th>EE(≥75%)</th><th>ME(50-74%)</th><th>AE(25-49%)</th><th>BE(&lt;25%)</th></tr></thead><tbody>
${gradeSummaryRows}
<tr class="school-total"><td>SCHOOL TOTAL</td><td>${schoolTotal.streams} streams</td><td>${schoolEnrolled.toLocaleString()}</td><td>${schoolNominal.toLocaleString()}</td><td>${schoolNotRegistered}</td>
  <td>${schoolMeanNum}%</td><td>${esc(topScoreText || "—")}</td><td>${esc(lowestScoreText || "—")}</td><td>—</td><td>—</td>
  <td>${schoolTotal.ee}</td><td>${schoolTotal.me}</td><td>${schoolTotal.ae}</td><td>${schoolTotal.be}</td><td>${schoolEePct}</td>
  <td colspan="2" style="color:#ffa500;font-size:9px;">SCHOOL OVERALL BAND: ${esc(schoolBand)} · SCHOOL MEAN: ${esc(schoolMean)}</td></tr>
</tbody></table></div>`;

    const institutionAnalysisHtml = isScoped ? "" : `<div class="${meritHeadClass()}">📈 Institution Performance Analysis</div>
<div class="analysis-grid">
  <div class="analysis-card"><div class="ac-head iml-head-center">📊 School-Wide Band Distribution</div>
    <table><thead><tr><th>BAND</th><th>RANGE</th><th>COUNT</th><th>%</th><th>VISUAL</th></tr></thead><tbody>${bandRows}
    <tr style="font-weight:700;background:#f0f4ff;"><td colspan="2">SCHOOL TOTAL</td><td>${totalAssessed.toLocaleString()}</td><td>100%</td><td></td></tr></tbody></table></div>
  <div class="analysis-card"><div class="ac-head iml-head-center">⚥ Gender Performance — School Wide</div>
    <table><thead><tr><th>GENDER</th><th>COUNT</th><th>MEAN%</th><th>EE</th><th>ME</th><th>AE</th><th>BE</th><th>TOP GRADE</th></tr></thead><tbody>${genderRows}
    <tr style="font-weight:700;background:#f0f4ff;"><td>TOTAL</td><td>${genderTotalCount || totalAssessed.toLocaleString()}</td><td>${esc(schoolMean)}</td><td>${genderTotalEe || kpi.totalEe || 0}</td><td>${genderTotalMe || kpi.totalMe || 0}</td><td>${genderTotalAe || kpi.totalAe || 0}</td><td>${genderTotalBe || kpi.totalBe || 0}</td><td></td></tr></tbody></table></div>
  <div class="analysis-card"><div class="ac-head iml-head-center">📅 Grade Progression — Mean Score Trend</div>
    <table><thead><tr><th>GRADE</th><th>MEAN %</th><th>CHANGE</th><th>RANK</th><th>VISUAL</th></tr></thead><tbody>${progRows}</tbody></table></div>
  <div class="analysis-card"><div class="ac-head iml-head-center">📋 School Absentee Summary</div>
    <table><thead><tr><th>GRADE</th><th>ENROLLED</th><th>SAT</th><th>ABSENT</th><th>%ABSENT</th><th>COMPLETION</th></tr></thead><tbody>${absentRows}
    <tr style="font-weight:700;background:#f0f4ff;"><td>SCHOOL</td><td>${enrolledNum.toLocaleString()}</td><td>${satNum.toLocaleString()}</td><td>${absentNum}</td><td>${pctAbsentSchool}</td><td style="color:#1a7a3a;">${esc(completionRate)}</td></tr></tbody></table></div>
</div>`;

    const perGradeAnchorTitle = isScoped && scopeLabel
      ? `🎓 General Performance — ${scopeLabel}`
      : "🎓 General Performance — Per Grade &amp; Stream";

    const html = `<div class="iml-page imis-merit-report-root"><div class="page">
<div class="letterhead">
  ${logoHtml(inst)}
  <div class="lh-center">
    <div class="lh-school">${esc(instName)}</div>
    ${instMotto ? `<div class="lh-motto">"${esc(instMotto)}"</div>` : ""}
    <div class="lh-contacts">
      <span>📍 ${esc(instAddress)}</span><span>📞 ${esc(instPhone)}</span>
      <span>✉ ${esc(instEmail)}</span><span>IMIS: ${esc(imisCode)}</span>
    </div>
    <div class="lh-doc-title">
      <div class="title-main">${esc(reportTitle)}</div>
    </div>
  </div>
  <div class="lh-qr"><div class="qr-box">${qrHtml(d)}</div>${meritQrCaption(d)}</div>
</div>
<div class="meta-bar">
  <div class="meta-item"><div class="meta-label">Serial No.</div><div class="meta-value" data-iml-serial>${esc(meta.serial)}</div></div>
  <div class="meta-item"><div class="meta-label">Batch No.</div><div class="meta-value">${esc(meta.batch)}</div></div>
  <div class="meta-item"><div class="meta-label">Date Printed</div><div class="meta-value">${esc(meta.datePrinted)}</div></div>
  <div class="meta-item"><div class="meta-label">Time</div><div class="meta-value">${esc(meta.timePrinted)}</div></div>
  <div class="meta-item"><div class="meta-label">Printed By</div><div class="meta-value">${esc(meta.printedBy)}</div></div>
  <div class="meta-item"><div class="meta-label">User Role</div><div class="meta-value">${esc(meta.role)}</div></div>
  <div class="meta-item"><div class="meta-label">IP Address</div><div class="meta-value meta-value--ip">${meta.ip && meta.ip !== "—" ? esc(meta.ip) : "—"}</div></div>
  ${metaSystemItem}
  <div class="meta-item"><div class="meta-label">Status</div><div class="meta-value" style="color:${statusColor};">${esc(meta.status)}</div></div>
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
<div class="${meritHeadClass()}">🏫 Performance Summary</div>
<div class="school-kpi" style="padding-top:10px;padding-bottom:10px;">
  <div class="skpi-card"><div class="skpi-val white">${esc(kpi.meanScore)}</div><div class="skpi-lbl">${isScoped ? "Filtered Mean Score" : "School Mean Score"}</div></div>
  <div class="skpi-card"><div class="skpi-val">${kpi.ee1 || 0}</div><div class="skpi-lbl">EE1 Learners</div></div>
  <div class="skpi-card"><div class="skpi-val">${kpi.ee2 || 0}</div><div class="skpi-lbl">EE2 Learners</div></div>
  <div class="skpi-card"><div class="skpi-val">${kpi.me1 || 0}</div><div class="skpi-lbl">ME1 Learners</div></div>
  <div class="skpi-card"><div class="skpi-val">${kpi.me2 || 0}</div><div class="skpi-lbl">ME2 Learners</div></div>
  <div class="skpi-card"><div class="skpi-val">${kpi.ae1 || 0}</div><div class="skpi-lbl">AE1 Learners</div></div>
  <div class="skpi-card"><div class="skpi-val">${kpi.ae2 || 0}</div><div class="skpi-lbl">AE2 Learners</div></div>
  <div class="skpi-card"><div class="skpi-val">${kpi.be1 || 0}</div><div class="skpi-lbl">BE1 Learners</div></div>
  <div class="skpi-card"><div class="skpi-val">${kpi.be2 || 0}</div><div class="skpi-lbl">BE2 Learners</div></div>
  <div class="skpi-card"><div class="skpi-val green">${esc(kpi.eeRate)}</div><div class="skpi-lbl">School EE Rate</div></div>
  <div class="skpi-card"><div class="skpi-val green">${esc(kpi.attendanceCompletionRate || kpi.completionRate)}</div><div class="skpi-lbl">Attendance Completion %</div></div>
  <div class="skpi-card"><div class="skpi-val white">${esc(kpi.assessed)}</div><div class="skpi-lbl">Learners Assessed</div></div>
  <div class="skpi-card"><div class="skpi-val white">${kpi.grades || 0}</div><div class="skpi-lbl">Grades</div></div>
  <div class="skpi-card"><div class="skpi-val white">${kpi.streams || 0}</div><div class="skpi-lbl">Streams</div></div>
</div>
${gradeStreamEnrollmentHtml}
<div class="${meritHeadClass("iml-pergrade-anchor")}">${perGradeAnchorTitle}</div>
${perGradeSectionsHtml}
${gradeByGradeSummaryHtml}
${performancePerLevelHtml}
${topBestPerLaHtml}
${institutionAnalysisHtml}
<div class="sig-block iml-sig-block-spaced">${sigBlock}</div>
<div class="doc-footer">
  <div class="footer-left"><span data-iml-serial>Serial No: ${esc(meta.serial)}</span> · Batch: ${esc(meta.batch)}<br>
    Printed: ${esc(meta.datePrinted)} at ${esc(meta.timePrinted)} by ${esc(meta.printedBy)} (${esc(meta.role)})${meta.ip && meta.ip !== "—" ? `<br>IP: ${esc(meta.ip)}` : ""}</div>
  <div class="footer-center">${esc(inst.name?.toUpperCase())}<br>
    <span style="font-size:8px;color:#aac;font-family:Inter,sans-serif;font-weight:400;">
      OFFICIAL ORIGINAL DOCUMENT · ${esc(reportTitle)} · ${totalAssessed.toLocaleString()} Learners · School Mean: ${esc(schoolMean)} · Band: ${esc(schoolBand)}<br>
      Verify authenticity using Serial No. or QR Code above</span></div>
  <div class="footer-right">Barrister Digital Solutions Limited<br>© 2017 THE-IMIS. All Rights Reserved.</div>
</div>
</div></div>`;
    if (typeof window !== "undefined" && !opts.skipSerialHydration) {
      scheduleMeritSerialHydration(d, opts);
    }
    return html;
  }

  function patchMeritSerialInDom(serial, verifyUrl, qrDataUrl) {
    if (!serial || serial === "—") return;
    document.querySelectorAll(".imis-merit-report-root [data-iml-serial]").forEach((el) => {
      const prefix = String(el.textContent || "").includes("Serial No:") ? "Serial No: " : "";
      el.textContent = `${prefix}${serial}`;
    });
    if (verifyUrl) {
      document.querySelectorAll(".imis-merit-report-root .lh-qr .qr-box").forEach((box) => {
        if (qrDataUrl) {
          box.innerHTML = `<img src="${escAttr(qrDataUrl)}" alt="Verify QR" width="64" height="64">`;
        }
      });
      document.querySelectorAll(".imis-merit-report-root .lh-qr-serial").forEach((el) => {
        el.textContent = serial;
      });
    }
  }

  function scheduleMeritSerialHydration(report, opts = {}) {
    if (typeof window === "undefined" || !report) return;
    const batchNo = report?.meta?.batch || opts.batch?.batch_number || "";
    if (!isPlaceholderMeritSerial(report?.meta?.serial, batchNo)) return;
    const scopeKey = [
      batchNo,
      report._filteredGrade || "",
      report._filteredStream || "",
      report.isIndividualLearnerReport ? "learner" : "inst"
    ].join("|");
    if (scheduleMeritSerialHydration._activeKey === scopeKey) return;
    scheduleMeritSerialHydration._activeKey = scopeKey;
    const payload = {
      ...report,
      batch_id: report.batch_id || opts.batch?.id || null,
      _meritScope: report._meritScope || {
        level: report._filteredStream ? "stream" : (report._filteredGrade ? "grade" : "institution"),
        grade: report._filteredGrade || opts.batch?.grade || null,
        stream: report._filteredStream || null
      }
    };
    registerMeritDocumentSerial(payload, { ...opts, batch: opts.batch || {} })
      .then((enriched) => {
        scheduleMeritSerialHydration._activeKey = null;
        const serial = enriched?.meta?.serial;
        if (!serial || serial === "—") return;
        patchMeritSerialInDom(serial, enriched.meta?.verifyUrl, enriched.qrDataUrl);
      })
      .catch(() => {
        scheduleMeritSerialHydration._activeKey = null;
      });
  }

  const PRINT_PAGE_CSS = `@page{size:A4 landscape;margin:8mm;}@media print{body{margin:0;background:#fff}.iml-page .page{box-shadow:none;margin:0;max-width:none}}`;

  async function loadMeritExportCss() {
    if (meritExportCssCache) return meritExportCssCache;
    try {
      const [mainRes, analyticsRes] = await Promise.all([
        fetch(`${CSS_HREF}?v=${REV}`, { credentials: "same-origin", cache: "force-cache" }),
        fetch(`${ANALYTICS_CSS_HREF}?v=${REV}`, { credentials: "same-origin", cache: "force-cache" }).catch(() => null)
      ]);
      if (mainRes.ok) {
        let css = await mainRes.text();
        css = css.replace(/@import[^;]+;/gi, "");
        if (analyticsRes?.ok) {
          css += "\n" + (await analyticsRes.text()).replace(/@import[^;]+;/gi, "");
        }
        meritExportCssCache = `${css}\n${PRINT_PAGE_CSS}`;
        return meritExportCssCache;
      }
    } catch (_) { /* offline */ }
    meritExportCssCache = PRINT_PAGE_CSS;
    return meritExportCssCache;
  }

  function wireMeritAnalytics(root) {
    global.IMIS_MERIT_GRADE_ANALYTICS?.wire?.(root || document);
  }

  function sanitizeExportFilename(name) {
    let s = String(name || "merit-report.pdf").trim();
    if (!/\.pdf$/i.test(s)) s = `${s}.pdf`;
    return s
      .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, "")
      .replace(/\s+/g, " ")
      .trim() || "merit-report.pdf";
  }

  function meritExportTitle(data, opts = {}) {
    return sanitizeExportFilename(meritExportFilename(data, opts)).replace(/\.pdf$/i, "");
  }

  function waitForHostImages(root) {
    const imgs = Array.from((root || document).querySelectorAll("img") || []);
    if (!imgs.length) return Promise.resolve();
    return Promise.all(imgs.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((resolve) => {
        img.addEventListener("load", resolve, { once: true });
        img.addEventListener("error", resolve, { once: true });
      });
    }));
  }

  function buildMeritExportHtml(prepared, opts = {}) {
    const docTitle = opts.documentTitle || meritExportTitle(prepared, opts);
    return { docTitle, htmlPromise: loadMeritExportCss().then((css) => renderDocument(prepared, { inlineCss: css, documentTitle: docTitle })) };
  }

  function meritReportRowCount(data) {
    return (data?.fullMeritByGrade || []).reduce(
      (n, section) => n + (Array.isArray(section?.rows) ? section.rows.length : 0),
      0
    );
  }

  function renderDocument(data, opts = {}) {
    const page = renderMeritPage(data);
    const title = esc(opts.documentTitle || data?.meta?.reportTitle || "Institution-Wide Merit List Grade 1–9");
    const inlineCss = typeof opts.inlineCss === "string" && opts.inlineCss.trim() ? opts.inlineCss.trim() : "";
    const styleBlock = inlineCss
      ? `<style>${inlineCss}</style>`
      : `<link rel="stylesheet" href="${CSS_HREF}?v=${REV}">`;
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
${styleBlock}
</head><body>${page}</body></html>`;
  }

  function freshPrintMeta() {
    const now = new Date();
    return {
      datePrinted: now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
      timePrinted: now.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true })
    };
  }

  async function prefetchMeritClientMeta() {
    try {
      const token = resolveAuthToken();
      const res = await fetch("/api/exam-engine/workflow/merit-report/client-meta", {
        credentials: "same-origin",
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  async function registerMeritDocumentSerial(report, opts = {}) {
    if (!report) return report;
    const batchNo = report?.meta?.batch || opts.batch?.batch_number || "";
    if (!opts.forceRegister && !isPlaceholderMeritSerial(report?.meta?.serial, batchNo)) {
      return applyQrFallback({
        ...report,
        meta: {
          ...(report.meta || {}),
          verifyUrl: report.meta?.verifyUrl || (report.meta?.serial ? `https://www.theimis.com/verify/${encodeURIComponent(report.meta.serial)}` : "")
        }
      });
    }
    const token = resolveAuthToken();
    const csrf = await ensureCsrfTokenForExport().catch(() => "");
    const learnerRow = report.isIndividualLearnerReport
      ? (report.fullMeritByGrade || []).flatMap((s) => s.rows || [])[0]
      : null;
    const scope = report._meritScope || {
      level: report.isIndividualLearnerReport
        ? "learner"
        : (report._filteredStream ? "stream" : (report._filteredGrade ? "grade" : "institution")),
      grade: report._filteredGrade || opts.batch?.grade || learnerRow?.grade || null,
      stream: report._filteredStream || learnerRow?.stream || null,
      learnerId: learnerRow?.learner_id || null,
      admissionNo: learnerRow?.adm || learnerRow?.admission_number || null,
      section: report.isIndividualLearnerReport ? "individual" : "general"
    };
    try {
      const res = await fetch("/api/exam-engine/workflow/merit-report/register-serial", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(csrf ? { "X-CSRF-Token": csrf } : {})
        },
        body: JSON.stringify({
          report,
          scope,
          batch_id: opts.batch?.id || report.batch_id || null,
          batch_number: report?.meta?.batch || opts.batch?.batch_number || "",
          learner_id: scope.learnerId || null,
          admission_no: scope.admissionNo || null
        })
      });
      if (!res.ok) {
        console.warn("[merit_serial] register-serial failed:", res.status);
        return report;
      }
      const payload = await res.json();
      if (!payload?.serial) return report;
      const enriched = {
        ...report,
        meta: {
          ...(report.meta || {}),
          ...(payload.meta || {}),
          serial: payload.serial,
          verifyUrl: payload.verifyUrl,
          ip: payload.meta?.ip || report.meta?.ip,
          system: payload.meta?.system || report.meta?.system || "Active"
        },
        qrDataUrl: payload.qrDataUrl || report.qrDataUrl
      };
      if (!enriched.qrDataUrl && enriched.meta?.verifyUrl) {
        const qr = await fetchQrDataUrlFromServer(enriched.meta.verifyUrl);
        if (qr) enriched.qrDataUrl = qr;
      }
      return enriched;
    } catch (_) {
      return report;
    }
  }

  function meritQrCaption(d) {
    const exam = d.exam || {};
    const meta = d.meta || {};
    const batch = meta.batch || exam.batch || "—";
    const year = exam.academicYear || "—";
    const term = exam.term || "—";
    const session = exam.examType || "—";
    const serial = meta.serial && meta.serial !== "—" ? meta.serial : "";
    return `<div class="lh-qr-title">Official Verification</div>
      <div class="lh-qr-meta">${esc(batch)}</div>
      <div class="lh-qr-meta">${esc(year)} · ${esc(term)} · ${esc(session)}</div>
      ${serial ? `<div class="lh-qr-serial">${esc(serial)}</div>` : ""}
      <div class="lh-qr-label">Scan to Verify — Original</div>`;
  }

  function stampPrintMeta(data) {
    if (!data) return data;
    const prior = data.meta || {};
    const meta = { ...prior, ...freshPrintMeta() };
    if (prior.ip) meta.ip = prior.ip;
    if (prior.serial) meta.serial = prior.serial;
    if (prior.verifyUrl) meta.verifyUrl = prior.verifyUrl;
    if (prior.system && prior.system !== "—") meta.system = prior.system;
    else if (!meta.system || meta.system === "—") meta.system = "Active";
    return applyQrFallback({ ...data, meta });
  }

  function downloadHtmlFile(html, filename) {
    const raw = String(filename || "merit-report.html").replace(/[^\w.-]+/g, "_");
    const finalName = /\.html$/i.test(raw) ? raw : raw.replace(/\.pdf$/i, ".html");
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = finalName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    return true;
  }

  function printPdfBlobViaIframe(blob, title) {
    if (!blob) return false;
    const viewOnly = typeof global.IMIS_AA_SHARED?.isSystemDeveloperViewOnly === "function"
      && global.IMIS_AA_SHARED.isSystemDeveloperViewOnly();
    const safeTitle = String(title || "Merit List").replace(/\.pdf$/i, "");
    const prevTitle = document.title;
    document.title = safeTitle;
    const url = URL.createObjectURL(blob);
    const overlay = document.createElement("div");
    overlay.className = "imis-print-overlay";
    overlay.innerHTML = `<div class="imis-print-overlay-bar"><button type="button" class="imis-print-back-btn">← Back to dashboard</button><span class="imis-print-overlay-title">${esc(title || "Print preview")}${viewOnly ? " (view only)" : ""}</span></div>`;
    const iframe = document.createElement("iframe");
    iframe.className = "imis-print-frame";
    iframe.setAttribute("title", title || "Print preview");
    overlay.appendChild(iframe);
    document.body.appendChild(overlay);
    const cleanup = () => {
      overlay.remove();
      URL.revokeObjectURL(url);
      document.title = prevTitle;
    };
    overlay.querySelector(".imis-print-back-btn")?.addEventListener("click", cleanup);
    iframe.onload = () => {
      if (viewOnly) return;
      const waitMs = 700;
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          iframe.contentWindow?.addEventListener("afterprint", cleanup, { once: true });
        } catch (_) {
          cleanup();
        }
      }, waitMs);
    };
    iframe.src = url;
    return true;
  }

  function printHtmlViaIframe(html, title, opts = {}) {
    if (!opts.viewOnly && typeof global.IMIS_AA_SHARED?.isSystemDeveloperViewOnly === "function") {
      if (global.IMIS_AA_SHARED.isSystemDeveloperViewOnly()) {
        return printHtmlViaIframe(html, title, { ...opts, viewOnly: true });
      }
    }
    const viewOnly = Boolean(opts.viewOnly);
    const safeTitle = String(title || "Print preview").replace(/\.pdf$/i, "");
    const prevTitle = document.title;
    document.title = safeTitle;
    const overlay = document.createElement("div");
    overlay.className = "imis-print-overlay";
    overlay.innerHTML = `<div class="imis-print-overlay-bar"><button type="button" class="imis-print-back-btn">← Back to dashboard</button><span class="imis-print-overlay-title">${esc(safeTitle)}${viewOnly ? " (view only)" : ""}</span></div>`;
    const iframe = document.createElement("iframe");
    iframe.className = "imis-print-frame";
    iframe.setAttribute("title", safeTitle);
    iframe.setAttribute("name", safeTitle.replace(/[^\w\s-]/g, "").slice(0, 80));
    overlay.appendChild(iframe);
    document.body.appendChild(overlay);
    const cleanup = () => { overlay.remove(); document.title = prevTitle; };
    overlay.querySelector(".imis-print-back-btn")?.addEventListener("click", cleanup);
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      cleanup();
      return false;
    }
    doc.open();
    doc.write(html);
    doc.close();
    const waitMs = Number(opts.waitMs || 900);
    const doPrint = () => {
      if (viewOnly) return;
      try {
        const frameDoc = iframe.contentWindow?.document;
        if (frameDoc) {
          frameDoc.title = safeTitle;
          const titleEl = frameDoc.querySelector("title");
          if (titleEl) titleEl.textContent = safeTitle;
        }
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        iframe.contentWindow?.addEventListener("afterprint", cleanup, { once: true });
      } catch (_) { /* noop */ }
    };
    const triggerPrint = () => {
      if (viewOnly) return;
      const imgs = Array.from(doc.images || []);
      const pending = imgs.filter((img) => !img.complete);
      if (pending.length) {
        Promise.all(pending.map((img) => new Promise((resolve) => {
          img.addEventListener("load", resolve, { once: true });
          img.addEventListener("error", resolve, { once: true });
        }))).then(() => setTimeout(doPrint, Math.max(120, waitMs - 200)));
        return;
      }
      setTimeout(doPrint, waitMs);
    };
    iframe.onload = triggerPrint;
    triggerPrint();
    return true;
  }

  async function ensureHtml2Pdf() {
    if (global.html2pdf) return global.html2pdf;
    if (!html2pdfLoadPromise) {
      const localSrc = `/js/vendor/html2pdf.bundle.min.js?v=${REV}`;
      html2pdfLoadPromise = (async () => {
        const loadScript = (src) => new Promise((resolve, reject) => {
          if (global.html2pdf) return resolve(global.html2pdf);
          const existing = document.querySelector(`script[data-imis-html2pdf="1"][src="${src}"]`);
          if (existing) {
            if (global.html2pdf) return resolve(global.html2pdf);
            existing.addEventListener("load", () => resolve(global.html2pdf));
            existing.addEventListener("error", () => reject(new Error(`Could not load PDF library (${src}).`)));
            return;
          }
          const script = document.createElement("script");
          script.src = src;
          script.async = false;
          script.dataset.imisHtml2pdf = "1";
          script.onload = () => {
            if (global.html2pdf) resolve(global.html2pdf);
            else reject(new Error("PDF library loaded but html2pdf is unavailable."));
          };
          script.onerror = () => reject(new Error(`Could not load PDF library (${src}).`));
          document.head.appendChild(script);
        });
        try {
          const h2p = await Promise.race([
            loadScript(localSrc),
            new Promise((_, reject) => setTimeout(() => reject(new Error("PDF library load timed out.")), 30000))
          ]);
          if (h2p) return h2p;
        } catch (localErr) {
          html2pdfLoadPromise = null;
          throw localErr;
        }
        html2pdfLoadPromise = null;
        throw new Error("Could not load PDF library.");
      })();
    }
    return html2pdfLoadPromise;
  }

  async function downloadPdfClient(html, filename, opts = {}) {
    const safeName = sanitizeExportFilename(String(filename || opts.filename || "merit-report").replace(/\.html$/i, ""));
    const blob = await meritPdfBlobFromHtml(html, { ...opts, filename: safeName.replace(/\.pdf$/i, "") });
    downloadBlob(blob, safeName);
    return true;
  }

  function downloadBlob(blob, filename) {
    if (typeof global.IMIS_AA_SHARED?.guardViewOnlyAction === "function") {
      if (global.IMIS_AA_SHARED.guardViewOnlyAction("Download")) return;
    }
    const safeName = sanitizeExportFilename(filename);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = safeName;
    a.style.display = "none";
    a.setAttribute("rel", "noopener");
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 400);
  }

  async function mountMeritHtmlHost(html) {
    const host = document.createElement("div");
    host.className = "imis-merit-pdf-host";
    host.style.cssText = "position:fixed;left:-9999px;top:0;width:1200px;opacity:0.01;pointer-events:none;z-index:-1;background:#fff;";
    const htmlStr = String(html || "");
    const styleBlocks = [...htmlStr.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).filter(Boolean);
    if (styleBlocks.length) {
      const styleEl = document.createElement("style");
      styleEl.textContent = styleBlocks.join("\n");
      host.appendChild(styleEl);
    } else {
      try {
        const css = await loadMeritExportCss();
        if (css) {
          const styleEl = document.createElement("style");
          styleEl.textContent = css;
          host.appendChild(styleEl);
        }
      } catch (_) { /* optional */ }
    }
    const bodyHtml = htmlStr.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] || htmlStr;
    const bodyWrap = document.createElement("div");
    bodyWrap.innerHTML = bodyHtml;
    host.appendChild(bodyWrap);
    document.body.appendChild(host);
    await waitForHostImages(host);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return host;
  }

  function findLiveMeritExportHost(opts = {}) {
    if (opts.isMini) {
      const mini = document.querySelector(".ex-wf-mini-merit-frame .iml-page");
      if (mini) return mini;
    }
    const standard = document.querySelector(".ex-wf-merit-report-preview .ex-wf-merit-report-frame:not(.ex-wf-mini-merit-frame) .iml-page")
      || document.querySelector(".ex-wf-merit-report-frame:not(.ex-wf-mini-merit-frame) .iml-page");
    if (standard) return standard;
    return document.querySelector(".ex-wf-merit-report-frame .iml-page");
  }

  async function meritPdfBlobFromElement(element, opts = {}) {
    const h2p = await ensureHtml2Pdf();
    if (!element) throw new Error("No merit report content to export.");
    const host = document.createElement("div");
    host.className = "imis-merit-pdf-host";
    host.style.cssText = "position:fixed;left:-9999px;top:0;width:1200px;opacity:0.01;pointer-events:none;z-index:-1;background:#fff;";
    host.appendChild(element.cloneNode(true));
    document.body.appendChild(host);
    await waitForHostImages(host);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const page = host.querySelector(".iml-page") || host;
      const scale = opts.scopedExport ? 1.35 : 1.5;
      return await h2p().set({
        margin: [6, 6, 6, 6],
        filename: String(opts.filename || "merit-report").replace(/\.pdf$/i, ""),
        image: { type: "jpeg", quality: 0.94 },
        html2canvas: { scale, useCORS: true, logging: false, scrollY: 0, backgroundColor: "#ffffff" },
        jsPDF: { unit: "mm", format: "a4", orientation: "landscape" },
        pagebreak: { mode: ["css", "legacy"] }
      }).from(page).outputPdf("blob");
    } finally {
      host.remove();
    }
  }

  async function meritPdfBlobFromHtml(html, opts = {}) {
    const h2p = await ensureHtml2Pdf();
    const host = await mountMeritHtmlHost(html);
    try {
      const page = host.querySelector(".imis-tt-export-root")
        || host.querySelector(".iml-page")
        || host;
      const scale = opts.scopedExport ? 1.35 : 1.5;
      return await h2p().set({
        margin: [6, 6, 6, 6],
        filename: String(opts.filename || "merit-report").replace(/\.pdf$/i, ""),
        image: { type: "jpeg", quality: 0.94 },
        html2canvas: { scale, useCORS: true, logging: false, scrollY: 0, backgroundColor: "#ffffff" },
        jsPDF: { unit: "mm", format: "a4", orientation: opts.orientation === "portrait" ? "portrait" : "landscape" },
        pagebreak: { mode: ["css", "legacy"] }
      }).from(page).outputPdf("blob");
    } finally {
      host.remove();
    }
  }

  async function downloadStyledMeritPdf(prepared, finalName, opts = {}) {
    const pdfName = sanitizeExportFilename(finalName).replace(/\.pdf$/i, "");
    const exportOpts = { ...opts, scopedExport: true, filename: pdfName };
    const useLiveDom = !opts.skipLiveDom && !opts.forceDocumentRender
      && !prepared?._filteredGrade && !prepared?._filteredStream;

    const liveHost = useLiveDom ? findLiveMeritExportHost(exportOpts) : null;
    if (liveHost) {
      try {
        const blob = await meritPdfBlobFromElement(liveHost, exportOpts);
        downloadBlob(blob, finalName);
        return true;
      } catch (_) { /* re-render with inline CSS */ }
    }

    const css = await loadMeritExportCss();
    const html = renderDocument(prepared, { inlineCss: css, documentTitle: pdfName });
    const blob = await meritPdfBlobFromHtml(html, exportOpts);
    downloadBlob(blob, finalName);
    return true;
  }

  function openPdfBlobForPrint(blob, title) {
    if (printPdfBlobViaIframe(blob, title)) return true;
    const url = URL.createObjectURL(blob);
    downloadBlob(blob, `${String(title || "merit-report").replace(/\.pdf$/i, "")}.pdf`);
    URL.revokeObjectURL(url);
    return true;
  }

  async function meritPdfBlob(prepared, opts = {}) {
    const rowCount = meritReportRowCount(prepared);
    const scopedExport = Boolean(prepared?._filteredGrade || prepared?._filteredStream);
    const styledExport = Boolean(scopedExport || opts.isMini || opts.styledExport);
    const jsonUrl = "/api/exam-engine/workflow/merit-report/pdf-from-json";
    const token = resolveAuthToken();
    const filename = meritExportFilename(prepared, opts).replace(/\.pdf$/i, "");

    const buildPayload = async (engine, includeHtml, noPdfkitFallback) => {
      const payload = {
        report: prepared,
        filename,
        layout: "full",
        no_pdfkit_fallback: Boolean(noPdfkitFallback)
      };
      if (engine) payload.engine = engine;
      if (includeHtml) {
        const css = await loadMeritExportCss();
        payload.html = renderDocument(prepared, { inlineCss: css });
      }
      return payload;
    };

    const serverTimeoutMs = opts.preferServerFirst
      ? Number(opts.timeoutMs || 120000)
      : (styledExport ? 35000 : (rowCount > 400 ? 45000 : Number(opts.timeoutMs || 90000)));

    const tryServerPdf = async (engine, includeHtml, csrfRetry = 0) => {
      const payload = await buildPayload(engine, includeHtml, styledExport);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), serverTimeoutMs);
      try {
        const csrf = await ensureCsrfTokenForExport();
        const res = await fetch(jsonUrl, {
          method: "POST",
          credentials: "same-origin",
          signal: controller.signal,
          headers: {
            Accept: "application/pdf",
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(csrf ? { "X-CSRF-Token": csrf } : {})
          },
          body: JSON.stringify(payload)
        });
        const contentType = String(res.headers.get("content-type") || "").toLowerCase();
        if (res.status === 419 && csrfRetry < 1) {
          clearTimeout(timer);
          return tryServerPdf(engine, includeHtml, csrfRetry + 1);
        }
        if (!res.ok) {
          const bodyText = await res.text().catch(() => "");
          throw parsePdfFetchError(res, bodyText);
        }
        if (!contentType.includes("application/pdf")) {
          const bodyText = await res.text().catch(() => "");
          throw parsePdfFetchError(res, bodyText);
        }
        return await res.blob();
      } catch (err) {
        if (err?.name === "AbortError") {
          throw new Error("Server PDF export timed out.");
        }
        throw err;
      } finally {
        clearTimeout(timer);
      }
    };

    const tryClientPdf = async () => {
      const css = await loadMeritExportCss();
      const html = renderDocument(prepared, { inlineCss: css, documentTitle: filename });
      return meritPdfBlobFromHtml(html, { scopedExport: styledExport || scopedExport, filename });
    };

    // Server-first for explicit download requests (avoids slow client html2pdf on large lists).
    if (styledExport && opts.preferServerFirst) {
      try {
        return await tryServerPdf("", true);
      } catch (_) { /* fall through to client */ }
    }

    // Filtered / mini / styled — client-side full CSS only (never plain pdfkit or server timeout).
    if (styledExport) {
      const css = await loadMeritExportCss();
      const html = renderDocument(prepared, { inlineCss: css, documentTitle: filename });
      return meritPdfBlobFromHtml(html, { scopedExport: true, filename });
    }

    if (rowCount > 400) {
      try {
        return await tryServerPdf("", true);
      } catch (_) { /* fall through */ }
    }

    try {
      return await tryClientPdf();
    } catch (_) { /* fall through */ }

    try {
      return await tryServerPdf("", true);
    } catch (_) { /* fall through */ }

    return tryServerPdf("pdfkit", false);
  }

  async function preloadPdfExport() {
    try {
      await Promise.all([loadMeritExportCss(), ensureHtml2Pdf()]);
    } catch (_) { /* optional warm-up */ }
  }

  async function openPrint(data, opts = {}) {
    const finalName = String(opts.documentTitle || opts.exportName || meritExportTitle(data, opts)).replace(/\.pdf$/i, "");
    let prepared;
    try {
      prepared = await prepareMeritReportForExport(data, opts);
    } catch (prepErr) {
      return Promise.reject(prepErr);
    }
    const scoped = Boolean(prepared?._filteredGrade || prepared?._filteredStream);
    const styledExport = Boolean(scoped || opts.isMini || opts.styledExport || prepared?.source === "mini_merit_moderation");
    const exportOpts = { ...opts, styledExport: styledExport || opts.isMini, documentTitle: finalName, exportName: finalName };
    const css = await loadMeritExportCss();
    const html = renderDocument(prepared, { inlineCss: css, documentTitle: finalName });

    // HTML print first so Save as PDF uses the merit list title (not the dashboard IMIS title).
    if (printHtmlViaIframe(html, finalName, { waitMs: scoped ? 500 : 900 })) return true;

    try {
      const blob = await meritPdfBlob(prepared, exportOpts);
      if (printPdfBlobViaIframe(blob, finalName)) return true;
      return openPdfBlobForPrint(blob, finalName);
    } catch (pdfErr) {
      if (printHtmlViaIframe(html, finalName, { waitMs: scoped ? 500 : 900 })) return true;
      throw pdfErr;
    }
  }

  function resolveAuthToken() {
    if (typeof global.getDashboardAuthToken === "function") return global.getDashboardAuthToken();
    try {
      return String(localStorage.getItem("token") || "").trim();
    } catch (_) {
      return "";
    }
  }

  async function prepareMeritReportForExport(data, opts = {}) {
    let report = data && typeof data === "object" ? data : null;
    if (!report) return null;
    const skipMeritListRebuild = Boolean(
      opts.skipMeritListRebuild || report._filteredGrade || report._filteredStream
    );
    if (normalizeMeritReportForDisplay) {
      report = normalizeMeritReportForDisplay(report, {
        ctx: opts.ctx || (typeof window !== "undefined" ? (window.portalContext || {}) : {}),
        batch: opts.batch || {},
        meritList: skipMeritListRebuild ? {} : (opts.meritList || {}),
        isFinal: Boolean(opts.isFinal),
        skipMeritListRebuild
      }) || report;
    }
    const rowCount = (report.fullMeritByGrade || []).reduce(
      (n, section) => n + (Array.isArray(section?.rows) ? section.rows.length : 0),
      0
    ) + (report.meritByGrade || []).reduce(
      (n, section) => n + (Array.isArray(section?.rows) ? section.rows.length : 0),
      0
    ) + (Array.isArray(report.entries) ? report.entries.length : 0)
      + (Array.isArray(report.gradeSummary) ? report.gradeSummary.reduce((n, g) => n + (g.enrolled || 0), 0) : 0);
    if (!rowCount && Array.isArray(opts.meritList?.entries) && opts.meritList.entries.length) {
      /* buildFromMeritListJson may only populate entries — allow export */
    } else if (!rowCount) {
      throw new Error("Merit list has no rows to export. Load marks to the merit list first.");
    }
    report = await registerMeritDocumentSerial(report, opts);
    report = await applyQrFallbackAsync(report);
    return stampPrintMeta(report);
  }

  async function ensureCsrfTokenForExport() {
    const readCookie = () => {
      const match = String(document.cookie || "").split("; ").find((c) => c.startsWith("imis_csrf="));
      return match ? decodeURIComponent(match.split("=")[1] || "") : "";
    };
    let value = readCookie();
    if (value && value.length >= 16) return value;
    try {
      const res = await fetch("/api/csrf-token", { credentials: "same-origin", cache: "no-store" });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        value = (json && json.csrf_token) || readCookie();
      }
    } catch (_) { /* offline */ }
    return value || "";
  }

  function meritExportFilename(data, opts = {}) {
    const isMini = Boolean(opts.isMini || data?.source === "mini_merit_moderation");
    const listLabel = opts.isFinal
      ? "Final Merit List"
      : (isMini ? "Mini Merit List" : "Provisional Merit List");
    const parts = [];
    if (data?._filteredGrade) parts.push(String(data._filteredGrade).trim());
    if (data?._filteredStream && data._filteredStream !== "All") {
      parts.push(String(data._filteredStream).trim());
    }
    parts.push(listLabel);
    if (!data?._filteredGrade && !data?._filteredStream) {
      const batch = String(data?.meta?.batch || data?.exam?.batch || opts.batch?.batch_number || "").trim();
      if (batch) parts.push(batch);
    }
    return sanitizeExportFilename(`${parts.join(" ")}.pdf`);
  }

  function parsePdfFetchError(res, bodyText) {
    const text = String(bodyText || "").trim();
    if (res.status === 504 || /504\s+gateway|gateway time-?out/i.test(text)) {
      return new Error("Server PDF export timed out — generating PDF on this device instead.");
    }
    if (res.status === 502 || res.status === 503 || /bad gateway|service unavailable/i.test(text)) {
      return new Error("Server PDF export unavailable — generating PDF on this device instead.");
    }
    if (text.startsWith("<") && text.includes("<html")) {
      return new Error(`PDF export failed (${res.status}). The server returned an error page instead of a PDF.`);
    }
    try {
      const json = JSON.parse(text);
      return new Error(json.error || json.message || `PDF download failed (${res.status})`);
    } catch (_) {
      return new Error(text.slice(0, 200) || `PDF download failed (${res.status})`);
    }
  }

  async function downloadPdf(data, filename, opts = {}) {
    const finalName = sanitizeExportFilename(
      meritExportFilename(data, opts) || String(filename || "Provisional Merit List.pdf").replace(/\.html$/i, "")
    );
    let prepared;
    try {
      prepared = await prepareMeritReportForExport(data, opts);
    } catch (prepErr) {
      return Promise.reject(prepErr);
    }
    const scoped = Boolean(prepared?._filteredGrade || prepared?._filteredStream);
    const styledExport = Boolean(
      opts.styledExport !== false || scoped || opts.isMini || opts.isFinal
    );
    const exportOpts = { ...opts, styledExport: true, filename: finalName.replace(/\.pdf$/i, ""), skipLiveDom: opts.skipLiveDom !== false };
    const preferServer = opts.preferServerPdf !== false
      && (opts.preferServerPdf || opts.skipLiveDom || opts.forceDocumentRender);

    if (preferServer) {
      try {
        const blob = await meritPdfBlob(prepared, {
          ...exportOpts,
          preferServerFirst: true,
          timeoutMs: Number(opts.timeoutMs || 120000)
        });
        downloadBlob(blob, finalName);
        return true;
      } catch (serverErr) {
        /* fall through to client html2pdf */
      }
    }

    if (styledExport) {
      try {
        await downloadStyledMeritPdf(prepared, finalName, exportOpts);
        return true;
      } catch (clientErr) {
        const msg = String(clientErr?.message || clientErr || "");
        try {
          const blob = await meritPdfBlob(prepared, { ...exportOpts, styledExport: false, timeoutMs: 120000 });
          downloadBlob(blob, finalName);
          return true;
        } catch (serverErr) {
          if (/load PDF library|html2pdf/i.test(msg)) {
            throw new Error("PDF library unavailable on this device. Hard refresh (Ctrl+Shift+R) once, then retry Download.");
          }
          throw new Error(msg || serverErr?.message || "Styled PDF export failed. Try Print, or refresh and retry.");
        }
      }
    }

    const blob = await meritPdfBlob(prepared, exportOpts);
    downloadBlob(blob, finalName);
    return true;
  }

  function gradeNumFromLabel(label) {
    const m = String(label || "").match(/(\d+)/);
    return m ? Number(m[1]) : 0;
  }

  function meritGradeSortKey(grade) {
    const g = String(grade || "").trim();
    const n = gradeNumFromLabel(g);
    if (n >= 7) return { tier: 4, num: n };
    if (n >= 4 && n <= 6) return { tier: 3, num: n };
    if (n >= 1 && n <= 3) return { tier: 2, num: n };
    if (/pp\s*2|pp2/i.test(g)) return { tier: 1, num: 2 };
    if (/pp\s*1|pp1/i.test(g)) return { tier: 1, num: 1 };
    return { tier: -1, num: 0 };
  }

  function compareGradesMeritDesc(a, b) {
    const ka = meritGradeSortKey(a);
    const kb = meritGradeSortKey(b);
    if (ka.tier !== kb.tier) return kb.tier - ka.tier;
    return kb.num - ka.num;
  }

  function compareGradesDesc(a, b) {
    return compareGradesMeritDesc(a, b);
  }

  function laColumnShort(la) {
    const key = String(la || "").trim();
    if (!key) return "";
    if (/^english/i.test(key)) return key.includes("/") ? "Eng/KSL" : "English";
    if (/^kiswahili/i.test(key)) return key.includes("/") ? "Kis/KSL" : "Kiswahili";
    if (/integrated\s*science/i.test(key)) return "Int Sci";
    if (/mathematic/i.test(key)) return "Math";
    if (/religious|cre\b|ire\b|hre\b|pdae/i.test(key)) return "RE";
    if (/^sstre$/i.test(key)) return "SSTRE";
    if (/social/i.test(key)) return "SST";
    if (/agriculture/i.test(key)) return "AGR";
    if (/creative/i.test(key)) return "CRT";
    if (/pre-technical/i.test(key)) return "PT";
    return key.split(" ")[0];
  }

  function learningAreasWithMarksForGrade(entries, las) {
    return (las || []).filter((la) => entries.some((e) => {
      const v = pickSubjectScore(e.subject_scores || {}, comprehensiveCbcAliases(la));
      return v != null && v !== "" && v !== "—" && String(v).trim().toUpperCase() !== "X" && String(v).trim().toUpperCase() !== "Y";
    }));
  }

  function joelGroupHasEntryMarks(group, gradeEntries, grade) {
    if (!group || !gradeEntries?.length || !grade) return false;
    return (gradeEntries || []).some((e) => {
      const raw = e.subject_scores || {};
      const expanded = expandJoelSubjectScores(raw, grade, { inferParts: false });
      const val = joelGroupDisplayValue(expanded, group, grade, raw);
      return typeof val === "number" && Number.isFinite(val) && val > 0;
    });
  }

  function filterJoelColumnGroupsByMarks(groups, gradeEntries, grade) {
    return (groups || []).filter((g) => joelGroupHasEntryMarks(g, gradeEntries, grade));
  }

  function resolveMeritLaMetaForGrade(grade, gradeEntries, allLas, isJoel, apiSection) {
    if (isJoel) {
      const n = gradeNumFromLabel(grade);
      if (n >= 1 && n <= 3) {
        const resolved = joelCoreAssessedGroupsForGrade(grade);
        return {
          laColumnGroups: resolved,
          laShort: resolved.flatMap((g) => g.cols.map((c) => c.label)),
          learningAreas: resolved.map((g) => g.label)
        };
      }
      if (n >= 7 && n <= 9) {
        const resolved = joelColumnGroupsForGrade(grade);
        return {
          laColumnGroups: resolved,
          laShort: resolved.flatMap((g) => g.cols.map((c) => c.label)),
          learningAreas: resolved.map((g) => g.label)
        };
      }
      const gradeAllowed = joelColumnGroupsForGrade(grade);
      const activeGroups = activeJoelGroupsForGrade(grade, gradeEntries);
      if (apiSection?.laColumnGroups?.length) {
        const allowedLabels = new Set(gradeAllowed.map((g) => g.label));
        const filteredApiGroups = apiSection.laColumnGroups
          .filter((g) => allowedLabels.has(g.label))
          .filter((g) => g.label !== "IND LANG" && g.label !== "SSTRE");
        const candidate = filteredApiGroups.length ? filteredApiGroups : gradeAllowed;
        const groups = filterJoelColumnGroupsByMarks(candidate, gradeEntries, grade);
        const finalGroups = groups.length ? groups : activeGroups;
        const resolved = finalGroups.length ? finalGroups : joelCoreAssessedGroupsForGrade(grade);
        return {
          laColumnGroups: resolved,
          laShort: resolved.flatMap((g) => g.cols.map((c) => c.label)),
          learningAreas: resolved.map((g) => g.label)
        };
      }
      const resolved = activeGroups.length ? activeGroups : joelCoreAssessedGroupsForGrade(grade);
      return {
        laColumnGroups: resolved,
        laShort: resolved.flatMap((g) => g.cols.map((c) => c.label)),
        learningAreas: resolved.map((g) => g.label)
      };
    }
    const gNum = gradeNumFromLabel(grade);
    const useFullCurriculum = !isJoel && gNum >= 7 && gNum <= 9;
    const markedLas = learningAreasWithMarksForGrade(gradeEntries, allLas);
    const resolvedLas = useFullCurriculum
      ? (allLas?.length ? allLas : markedLas)
      : (markedLas.length ? markedLas : allLas);
    const shortLas = resolvedLas.map(laColumnShort);
    return {
      laColumnGroups: null,
      laShort: shortLas,
      learningAreas: resolvedLas
    };
  }

  function meritRemarksFromPct(pct) {
    if (pct === "Y") return "Cancelled";
    if (pct === "X") return "Absent";
    const p = Number(pct);
    if (!Number.isFinite(p)) return MERIT_REMARK_BY_PL.INC;
    const pl = band8FromScore(p);
    return MERIT_REMARK_BY_PL[pl] || MERIT_REMARK_BY_PL.INC;
  }

  function entryToMeritRow(e, gradeRank, streamPos, las, isJoel = false, activeGroups = null) {
    const gNum = gradeNumFromLabel(e.grade);
    let rowEntry = e;
    if (isJoel && gNum >= 1) {
      const groups = activeGroups || activeJoelGroupsForGrade(e.grade, [e]);
      const computed = computeJoelMeritTotals(e.subject_scores || {}, e.grade, { activeGroups: groups });
      if (computed.numericLaCount > 0 || computed.incomplete) {
        rowEntry = { ...e, total: computed.total, mean: computed.mean, percentage: computed.pct, incomplete: computed.incomplete };
      }
    }
    const pct = rowEntry.percentage != null ? Number(rowEntry.percentage) : Number(rowEntry.mean || 0);
    const band = rowEntry.cbc_band || rowEntry.achievement || bandFromScore(Number.isFinite(pct) ? pct : 0);
    const band8 = band8FromScore(Number.isFinite(pct) ? pct : 0);
    const joelMode = isJoel && gNum >= 1;
    const rowActiveGroups = activeGroups || (joelMode ? activeJoelGroupsForGrade(e.grade, [rowEntry]) : null);
    const scoreCells = joelMode ? buildJoelScoreCellsFromEntry(rowEntry.subject_scores || {}, rowEntry.grade, { activeGroups: rowActiveGroups }) : null;
    const scores = joelMode && scoreCells?.length
      ? scoreCells.map((c) => c.value)
      : las.map((la) => {
        const v = pickSubjectScore(rowEntry.subject_scores || {}, comprehensiveCbcAliases(la));
        if (v != null && v !== "" && v !== "—") return v;
        return "—";
      });
    const posClass = gradeRank === 1 ? "pos-1" : gradeRank === 2 ? "pos-2" : gradeRank === 3 ? "pos-3" : "";
    const instRankEmoji = ["🥇1", "🥈2", "🥉3"];
    const rankLabel = gradeRank <= 3 ? instRankEmoji[gradeRank - 1] : String(gradeRank);
    const incomplete = Boolean(rowEntry.incomplete);
    const gradePos = incomplete ? "PENDING" : (Number(rowEntry.position) > 0 ? Number(rowEntry.position) : gradeRank);
    const streamPosOut = incomplete ? "PENDING" : streamPos;
    return {
      instRank: rankLabel,
      learner_id: rowEntry.learner_id || rowEntry.id || null,
      adm: rowEntry.admission_number || "—",
      name: normalizePersonNameUpper(rowEntry.learner_name) || "—",
      photo: rowEntry.photo_url || rowEntry.photo || "",
      gender: normalizeGenderMF(rowEntry.gender),
      grade: gNum ? `Gr.${gNum}` : String(rowEntry.grade || "—"),
      stream: meritStreamAbbrev(rowEntry.stream || ""),
      scores,
      scoreCells,
      subjectScores: rowEntry.subject_scores || null,
      total: rowEntry.total,
      pct: Number.isFinite(pct) ? pct : rowEntry.mean,
      mean: rowEntry.mean != null ? rowEntry.mean : pct,
      band,
      band8: incomplete ? "INC" : band8,
      pl: incomplete ? "INC" : band8,
      points: incomplete ? 0 : (meritPointsFromPct(Number.isFinite(pct) ? pct : 0) || meritPointsFromBand8(band8)),
      stPos: streamPosOut,
      gdPos: gradePos,
      incomplete,
      remarks: incomplete ? "Incomplete record — ranking pending" : meritRemarksFromPct(pct),
      posClass
    };
  }

  function buildPerformancePerLevelForGrade(data, grade, isJoel) {
    const gNum = gradeNumFromLabel(grade);
    if (!gNum) return [];
    const rows = (data.fullMeritByGrade || [])
      .filter((s) => gradeNumFromLabel(s.grade) === gNum)
      .flatMap((s) => s.rows || []);
    if (!rows.length) return [];
    const byGrade = { [grade]: rows.map((r) => ({
      grade,
      subject_scores: r.subjectScores || r.subject_scores || {},
      percentage: r.pct,
      mean: r.mean
    })) };
    const cards = buildPerformancePerLevelFromEntries(byGrade, isJoel);
    if (!cards.length) return cards;
    return cards.map((c) => ({ ...c, title: `${grade} — Performance Per Learning Area` }));
  }

  function buildPerformancePerLevelFromEntries(byGrade, isJoel) {
    const levels = [
      { label: "Junior Secondary (Grades 7–9)", grades: [7, 8, 9] },
      { label: "Upper Primary (Grades 4–6)", grades: [4, 5, 6] },
      { label: "Lower Primary (Grades 1–3)", grades: [1, 2, 3] }
    ];
    const cards = [];
    levels.forEach((level) => {
      const gradeRows = [];
      Object.entries(byGrade).forEach(([grade, rows]) => {
        if (level.grades.includes(gradeNumFromLabel(grade))) gradeRows.push(...rows);
      });
      if (!gradeRows.length) return;
      const laBuckets = new Map();
      Object.entries(byGrade).forEach(([grade, rows]) => {
        if (!level.grades.includes(gradeNumFromLabel(grade))) return;
        if (isJoel) {
          joelColumnGroupsForGrade(grade).forEach((group) => {
            if (!laBuckets.has(group.label)) laBuckets.set(group.label, []);
          });
        }
      });
      gradeRows.forEach((e) => {
        if (isJoel) {
          const raw = e.subject_scores || {};
          const expanded = expandJoelSubjectScores(raw, e.grade, { inferParts: false });
          joelColumnGroupsForGrade(e.grade).forEach((group) => {
            const val = joelGroupDisplayValue(expanded, group, e.grade, raw);
            const score = joelLaScoreForAggregation(val);
            if (score != null) {
              const la = group.label;
              if (!laBuckets.has(la)) laBuckets.set(la, []);
              laBuckets.get(la).push(score);
            }
          });
        } else {
          Object.entries(e.subject_scores || {}).forEach(([la, raw]) => {
            const score = joelLaScoreForAggregation(typeof raw === "object" ? (raw?.marks ?? raw?.display ?? raw?.special_code) : raw);
            if (score == null) return;
            if (!laBuckets.has(la)) laBuckets.set(la, []);
            laBuckets.get(la).push(score);
          });
        }
      });
      const rows = [...laBuckets.entries()]
        .map(([la, vals]) => ({
          la,
          mean: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10,
          learners: vals.length
        }))
        .sort((a, b) => String(a.la).localeCompare(String(b.la)));
      if (rows.length) cards.push({ title: level.label, rows });
    });
    return cards;
  }

  function buildStreamComparisonByGrade(byGrade) {
    const sections = [];
    Object.keys(byGrade).sort(compareGradesMeritDesc).forEach((grade) => {
      const rows = byGrade[grade] || [];
      const byStream = {};
      rows.forEach((r) => {
        const st = String(r.stream || "—").trim() || "—";
        if (!byStream[st]) byStream[st] = [];
        if (!entryPctEligibleForMean(r)) return;
        const pct = Number(r.percentage ?? r.mean ?? 0);
        if (Number.isFinite(pct)) byStream[st].push(pct);
      });
      const streams = Object.entries(byStream)
        .map(([stream, pcts]) => ({
          stream,
          mean: roundMean(pcts.reduce((a, b) => a + b, 0) / pcts.length),
          learners: pcts.length
        }))
        .sort((a, b) => b.mean - a.mean)
        .map((s, i) => ({ position: i + 1, ...s }));
      if (!streams.length) return;
      const gradePcts = rows.filter(entryPctEligibleForMean).map((r) => Number(r.percentage ?? r.mean ?? 0));
      const gradeMean = gradePcts.length
        ? roundMean(gradePcts.reduce((a, b) => a + b, 0) / gradePcts.length)
        : null;
      sections.push({ grade, gradeMean, streams });
    });
    return sections;
  }

  function buildLaStreamMeansFromByGrade(byGrade, isJoel) {
    const rows = [];
    Object.entries(byGrade || {}).forEach(([grade, entries]) => {
      const streamBuckets = new Map();
      (entries || []).forEach((e) => {
        const st = String(e.stream || "—").trim() || "—";
        if (!streamBuckets.has(st)) streamBuckets.set(st, []);
        streamBuckets.get(st).push(e);
      });
      const laDefs = isJoel
        ? joelColumnGroupsForGrade(grade).map((group) => ({ key: group.label, group }))
        : [...new Set((entries || []).flatMap((e) => Object.keys(e.subject_scores || {})))].map((key) => ({ key }));
      laDefs.forEach(({ key, group }) => {
        streamBuckets.forEach((streamEntries, stream) => {
          const vals = streamEntries.map((e) => {
            if (isJoel && group) {
              const raw = e.subject_scores || {};
              const expanded = expandJoelSubjectScores(raw, e.grade, { inferParts: false });
              const val = joelGroupDisplayValue(expanded, group, e.grade, raw);
              const score = joelLaScoreForAggregation(val);
              return score;
            }
            const n = Number(e.subject_scores?.[key]);
            return Number.isFinite(n) ? n : null;
          }).filter((v) => v != null);
          if (!vals.length) return;
          rows.push({
            learning_area: key,
            grade,
            stream,
            mean: roundMean(vals.reduce((a, b) => a + b, 0) / vals.length),
            learners: vals.length
          });
        });
      });
    });
    return rows;
  }

  function buildLaMeansFromByGrade(byGrade, isJoel, allLas) {
    const gradeKeys = Object.keys(byGrade || {}).slice().sort((a, b) => gradeNumFromLabel(a) - gradeNumFromLabel(b));
    if (isJoel) {
      const joelLas = [...new Set(gradeKeys.flatMap((g) => joelColumnGroupsForGrade(g).map((grp) => grp.label)))];
      return joelLas.map((la) => {
        const grades = gradeKeys.map((g) => {
          if (!joelColumnGroupsForGrade(g).some((grp) => grp.label === la)) return "—";
          const vals = (byGrade[g] || []).map((e) => joelLaScoreForEntry(e, la, g)).filter((v) => v != null);
          return vals.length ? roundMean(vals.reduce((a, b) => a + b, 0) / vals.length) : "—";
        });
        const schoolVals = gradeKeys.flatMap((g) =>
          (byGrade[g] || []).map((e) => joelLaScoreForEntry(e, la, g)).filter((v) => v != null)
        );
        const schoolMean = schoolVals.length
          ? roundMean(schoolVals.reduce((a, b) => a + b, 0) / schoolVals.length)
          : "—";
        return { name: la, grades, schoolMean, best: "—", trend: "—" };
      });
    }
    const las = allLas?.length ? allLas : [...new Set(gradeKeys.flatMap((g) => Object.keys(byGrade[g]?.[0]?.subject_scores || {})))];
    return las.map((la) => {
      const grades = gradeKeys.map((g) => {
        const vals = (byGrade[g] || []).map((e) => {
          const raw = e.subject_scores?.[la];
          const n = typeof raw === "object" ? Number(raw?.marks ?? raw?.display) : Number(raw);
          return Number.isFinite(n) ? n : null;
        }).filter((v) => v != null);
        return vals.length ? roundMean(vals.reduce((a, b) => a + b, 0) / vals.length) : "—";
      });
      const schoolVals = gradeKeys.flatMap((g) => (byGrade[g] || []).map((e) => {
        const raw = e.subject_scores?.[la];
        const n = typeof raw === "object" ? Number(raw?.marks ?? raw?.display) : Number(raw);
        return Number.isFinite(n) ? n : null;
      }).filter((v) => v != null));
      const schoolMean = schoolVals.length
        ? roundMean(schoolVals.reduce((a, b) => a + b, 0) / schoolVals.length)
        : "—";
      return { name: la, grades, schoolMean, best: "—", trend: "—" };
    });
  }

  function buildGradeStreamEnrollmentSummary(normalizedEntries, _nominalByGradeStream = {}, opts = {}) {
    const institutionEnroll = opts.institutionEnrollmentByGradeStream || {};
    const resolveStreamsFn = typeof opts.resolveStreamsForGrade === "function" ? opts.resolveStreamsForGrade : null;
    const meritRegisterCounts = countMeritRegisterByGradeStream(normalizedEntries);
    const meanBuckets = new Map();
    (normalizedEntries || []).forEach((e) => {
      const key = meritEnrollmentKey(e.grade, e.stream);
      if (!meanBuckets.has(key)) meanBuckets.set(key, []);
      if (entryPctEligibleForMean(e)) {
        meanBuckets.get(key).push(Number(e.percentage ?? e.mean ?? 0));
      }
    });
    const gradeSet = new Set();
    Object.keys(institutionEnroll || {}).forEach((key) => {
      const sep = key.indexOf("|");
      if (sep >= 0) gradeSet.add(key.slice(0, sep));
    });
    meritRegisterCounts.forEach((_v, key) => {
      const sep = key.indexOf("|");
      if (sep >= 0) gradeSet.add(key.slice(0, sep));
    });
    const allKeys = new Set([
      ...Object.keys(institutionEnroll || {}),
      ...meritRegisterCounts.keys(),
      ...meanBuckets.keys()
    ]);
    if (resolveStreamsFn) {
      gradeSet.forEach((grade) => {
        (resolveStreamsFn(grade) || []).forEach((stream) => {
          allKeys.add(meritEnrollmentKey(grade, stream));
        });
      });
    }
    const rows = [];
    allKeys.forEach((key) => {
      const sep = key.indexOf("|");
      const grade = sep >= 0 ? key.slice(0, sep) : key;
      const stream = sep >= 0 ? key.slice(sep + 1) : "—";
      const pcts = meanBuckets.get(key) || [];
      const registeredOnNominalRoll = registeredOnNominalRollForKey(
        key,
        grade,
        stream,
        meritRegisterCounts,
        _nominalByGradeStream,
        meanBuckets
      );
      const enrollment = lookupEnrollmentMapCount(institutionEnroll, grade, stream);
      const notRegistered = enrollment > 0
        ? Math.max(0, enrollment - registeredOnNominalRoll)
        : 0;
      const mean = pcts.length ? roundMean(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
      if (!enrollment && !registeredOnNominalRoll && !pcts.length) return;
      rows.push({
        grade,
        stream,
        enrollment,
        registeredOnNominalRoll,
        notRegistered,
        mean
      });
    });
    rows.sort((a, b) => compareGradesMeritDesc(a.grade, b.grade)
      || String(a.stream || "").localeCompare(String(b.stream || ""), undefined, { sensitivity: "base" }));
    return rows;
  }

  function buildGradeStreamPerformanceSummary(normalizedEntries, _nominalByGradeStream = {}, opts = {}) {
    const institutionEnroll = opts.institutionEnrollmentByGradeStream || {};
    const resolveStreamsFn = typeof opts.resolveStreamsForGrade === "function" ? opts.resolveStreamsForGrade : null;
    const meritRegisterCounts = countMeritRegisterByGradeStream(normalizedEntries);
    const byKey = new Map();
    (normalizedEntries || []).forEach((e) => {
      const key = meritEnrollmentKey(e.grade, e.stream);
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(e);
    });
    const gradeSet = new Set();
    Object.keys(institutionEnroll || {}).forEach((key) => {
      const sep = key.indexOf("|");
      if (sep >= 0) gradeSet.add(key.slice(0, sep));
    });
    meritRegisterCounts.forEach((_v, key) => {
      const sep = key.indexOf("|");
      if (sep >= 0) gradeSet.add(key.slice(0, sep));
    });
    const allKeys = new Set([
      ...Object.keys(institutionEnroll || {}),
      ...meritRegisterCounts.keys(),
      ...byKey.keys()
    ]);
    if (resolveStreamsFn) {
      gradeSet.forEach((grade) => {
        (resolveStreamsFn(grade) || []).forEach((stream) => {
          allKeys.add(meritEnrollmentKey(grade, stream));
        });
      });
    }
    const rows = [];
    allKeys.forEach((key) => {
      const sep = key.indexOf("|");
      const grade = sep >= 0 ? key.slice(0, sep) : key;
      const stream = sep >= 0 ? key.slice(sep + 1) : "—";
      const streamRows = byKey.get(key) || [];
      const pcts = streamRows.filter(entryPctEligibleForMean).map((r) => Number(r.percentage ?? r.mean ?? 0));
      const registeredOnNominalRoll = registeredOnNominalRollForKey(
        key,
        grade,
        stream,
        meritRegisterCounts,
        _nominalByGradeStream,
        byKey
      );
      const enrollment = lookupEnrollmentMapCount(institutionEnroll, grade, stream);
      const notRegistered = enrollment > 0
        ? Math.max(0, enrollment - registeredOnNominalRoll)
        : 0;
      const sat = pcts.length || registeredOnNominalRoll;
      const mean = sat ? roundMean(pcts.reduce((a, b) => a + b, 0) / sat) : 0;
      const highest = sat ? Math.max(...pcts) : 0;
      const lowest = sat ? Math.min(...pcts) : 0;
      const bands = { ee: 0, me: 0, ae: 0, be: 0 };
      pcts.forEach((p) => {
        const b = bandFromScore(p);
        if (b === "EE") bands.ee += 1;
        else if (b === "ME") bands.me += 1;
        else if (b === "AE") bands.ae += 1;
        else bands.be += 1;
      });
      if (!enrollment && !registeredOnNominalRoll && !sat) return;
      rows.push({
        grade,
        stream,
        enrollment,
        enrolled: enrollment,
        registeredOnNominalRoll,
        nominalRoll: registeredOnNominalRoll,
        notRegistered,
        sat,
        absent: notRegistered,
        mean,
        highest,
        lowest,
        median: mean,
        stdDev: 0,
        ee: bands.ee,
        me: bands.me,
        ae: bands.ae,
        be: bands.be,
        eePct: sat ? Math.round((bands.ee / sat) * 1000) / 10 : 0,
        band: bandFromScore(mean),
        rank: 0,
        barPct: Math.round(mean)
      });
    });
    rows.sort((a, b) => compareGradesMeritDesc(a.grade, b.grade)
      || String(a.stream || "").localeCompare(String(b.stream || ""), undefined, { sensitivity: "base" }));
    return rows;
  }

  function renderGradeStreamEnrollmentTable(rows) {
    if (!rows?.length) return "";
    const body = rows.map((r) =>
      `<tr><td style="font-weight:600;color:#ffa500;text-align:left;padding-left:6px;">${esc(r.grade)}</td><td style="font-weight:600;text-align:left;padding-left:4px;">${esc(meritStreamAbbrev(r.stream))}</td>
        <td>${r.enrollment}</td><td>${r.registeredOnNominalRoll}</td><td>${r.notRegistered}</td><td>${r.mean ? `${r.mean}%` : "—"}</td></tr>`
    ).join("");
    return `<div class="${meritHeadClass("section-head-blue")}">📋 Grade &amp; Stream Enrollment Summary</div>
<div class="table-wrap"><table><thead><tr>
  <th>GRADE</th><th>STREAM</th><th>ENROLLMENT</th><th>REGISTERED ON NOMINAL ROLL</th><th>NOT REGISTERED</th><th>STREAM MEAN %</th>
</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function institutionUsesJoelMeritLayout(ctx, batch, entries) {
    if (Number(ctx?.institution_id || batch?.institution_id || 0) === 3) return true;
    const name = String(ctx?.institution_name || batch?.institution_name || "");
    if (/joel\s*omino/i.test(name)) return true;
    const code = String(ctx?.institution_code || ctx?.imis || batch?.institution_code || "");
    if (/wanyama|043\/cs\/001|\d+\/cs\//i.test(`${name} ${code}`)) return true;
    const sample = (entries || [])[0]?.subject_scores || (entries || [])[0]?.subjectScores || {};
    return sample.GRM != null || sample.COMP != null || sample.LUG != null || sample.JUM != null;
  }

  function resolveEntryPctForBand8(e, isJoel, activeGroupsByGrade) {
    let pct = e?.percentage ?? e?.mean ?? e?.total_pct ?? e?.overall_pct;
    if (pct == null && e?.total != null && e?.max != null && Number(e.max) > 0) {
      pct = (Number(e.total) / Number(e.max)) * 100;
    }
    if (pct == null && e?.marks != null && e?.max_marks != null && Number(e.max_marks) > 0) {
      pct = (Number(e.marks) / Number(e.max_marks)) * 100;
    }
    if (isJoel && gradeNumFromLabel(e?.grade) >= 1) {
      const computed = computeJoelMeritTotals(e.subject_scores || e.subjectScores || {}, e.grade, {
        activeGroups: activeGroupsByGrade?.[e.grade] || joelColumnGroupsForGrade(e.grade)
      });
      if (typeof computed.pct === "number" && Number.isFinite(computed.pct)) pct = computed.pct;
      else if (typeof computed.mean === "number" && Number.isFinite(computed.mean)) pct = computed.mean;
    }
    return Number(pct);
  }

  function buildFromMeritListJson(ctx, batch, meritList, opts = {}) {
    const entries = meritList?.entries || [];
    if (!entries.length) return null;

    const isFinal = Boolean(opts.isFinal || meritList?.final);
    const allLas = meritList.learning_areas || [];
    const isJoel = institutionUsesJoelMeritLayout(ctx, batch, entries);
    const now = new Date();
    const byGradeRaw = {};
    entries.forEach((e) => {
      const g = e.grade || "Unknown";
      if (!byGradeRaw[g]) byGradeRaw[g] = [];
      byGradeRaw[g].push(e);
    });
    const activeGroupsByGrade = {};
    if (isJoel) {
      Object.entries(byGradeRaw).forEach(([grade, rows]) => {
        activeGroupsByGrade[grade] = activeJoelGroupsForGrade(grade, rows);
      });
    }
    const normalizedEntries = entries.map((e) => {
      if (!isJoel || gradeNumFromLabel(e.grade) < 1) return e;
      const computed = computeJoelMeritTotals(e.subject_scores || {}, e.grade, {
        activeGroups: activeGroupsByGrade[e.grade]
      });
      if (computed.mean === "Y") {
        return { ...e, total: "Y", mean: "Y", percentage: "Y", incomplete: false };
      }
      if (computed.mean === "X") {
        return { ...e, total: "X", mean: "X", percentage: "X", incomplete: false };
      }
      return {
        ...e,
        total: computed.numericLaCount ? computed.total : e.total,
        mean: computed.numericLaCount ? computed.mean : e.mean,
        percentage: computed.numericLaCount ? computed.pct : e.percentage,
        incomplete: computed.incomplete
      };
    });
    const byGrade = {};
    normalizedEntries.forEach((e) => {
      const g = e.grade || "Unknown";
      if (!byGrade[g]) byGrade[g] = [];
      byGrade[g].push(e);
    });

    const streamPosMap = {};
    Object.entries(byGrade).forEach(([grade, rows]) => {
      const byStream = {};
      rows.forEach((r) => {
        const st = r.stream || "All";
        if (!byStream[st]) byStream[st] = [];
        byStream[st].push(r);
      });
      Object.values(byStream).forEach((streamRows) => {
        streamRows.sort((a, b) =>
          Number(b.total || 0) - Number(a.total || 0)
          || Number(b.mean || 0) - Number(a.mean || 0)
        );
        streamRows.forEach((r, i) => {
          streamPosMap[`${grade}|${r.stream}|${r.learner_name}`] = i + 1;
        });
      });
    });

    const gradeKeys = Object.keys(byGrade).sort(compareGradesMeritDesc);

    function buildGradeSection(grade, topN) {
      const gradeRows = byGrade[grade].slice().sort((a, b) =>
        Number(b.total || 0) - Number(a.total || 0)
        || Number(b.mean || 0) - Number(a.mean || 0)
        || Number(a.position || 0) - Number(b.position || 0)
      );
      const limited = topN ? gradeRows.slice(0, topN) : gradeRows;
      const laMeta = resolveMeritLaMetaForGrade(grade, gradeRows, allLas, isJoel);
      const sectionLas = laMeta.learningAreas;
      const rows = limited.map((e, idx) => {
        const gradeRank = Number(e.position) > 0 ? Number(e.position) : (idx + 1);
        const streamPos = streamPosMap[`${grade}|${e.stream}|${e.learner_name}`] || gradeRank;
        return entryToMeritRow(e, gradeRank, streamPos, sectionLas, isJoel, activeGroupsByGrade[grade]);
      });
      const suffix = topN ? "Top Performers" : "All Learners";
      return {
        grade: `${String(grade).toUpperCase()} — ${suffix}`,
        rows,
        learningAreas: sectionLas,
        laShort: laMeta.laShort,
        laColumnGroups: laMeta.laColumnGroups
      };
    }

    const fullMeritByGrade = gradeKeys.map((g) => buildGradeSection(g, null));
    const meritByGrade = gradeKeys.map((g) => buildGradeSection(g, 3));
    const laShort = isJoel
      ? JOEL_JS_COLUMN_GROUPS.flatMap((g) => g.cols.map((c) => c.label))
      : allLas.map(laColumnShort);

    const nominalByGradeStream = pickInstitutionEnrollmentMap(
      meritList?.enrollment_by_grade_stream,
      opts.enrollmentByGradeStream
    );
    const enrollOpts = {
      institutionEnrollmentByGradeStream: pickInstitutionEnrollmentMap(
        opts.institutionEnrollmentByGradeStream,
        meritList?.institution_enrollment_by_grade_stream
      ),
      resolveStreamsForGrade: opts.resolveStreamsForGrade || null
    };
    const gradeSummary = buildGradeStreamPerformanceSummary(normalizedEntries, nominalByGradeStream, enrollOpts);
    gradeSummary.sort((a, b) => b.mean - a.mean);
    gradeSummary.forEach((g, i) => { g.rank = i + 1; });

    const gradeStreamEnrollment = buildGradeStreamEnrollmentSummary(
      normalizedEntries,
      nominalByGradeStream,
      enrollOpts
    );

    const enrollmentTotal = gradeStreamEnrollment.reduce((s, r) => s + Number(r.enrollment || 0), 0);
    const nominalTotal = gradeStreamEnrollment.reduce((s, r) => s + Number(r.registeredOnNominalRoll || 0), 0);
    const notRegisteredTotal = gradeStreamEnrollment.reduce((s, r) => s + Number(r.notRegistered || 0), 0);

    const totalSat = normalizedEntries.length;
    const allPcts = normalizedEntries
      .map((e) => resolveEntryPctForBand8(e, isJoel, activeGroupsByGrade))
      .filter((n) => Number.isFinite(n));
    const assessedPcts = allPcts.slice();
    const allPoints = normalizedEntries
      .filter(entryPctEligibleForMean)
      .map((e) => meritPointsFromPct(Number(e.percentage ?? e.mean ?? 0)))
      .filter((v) => Number.isFinite(v) && v > 0);
    const schoolMean = meritList.institution_mean ?? (allPcts.length
      ? roundMean(allPcts.reduce((a, b) => a + b, 0) / allPcts.length)
      : 0);
    const topPct = assessedPcts.length
      ? Math.max(...assessedPcts)
      : (allPcts.length ? Math.max(...allPcts) : null);
    const lowPct = assessedPcts.length
      ? Math.min(...assessedPcts)
      : (allPcts.length ? Math.min(...allPcts) : null);
    const streamSlotCount = gradeSummary.length;
    const pointsBuckets = allPoints.reduce((acc, p) => {
      const key = Number(p).toFixed(1);
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    const pointsBreakdown = Object.entries(pointsBuckets)
      .sort((a, b) => Number(b[0]) - Number(a[0]))
      .map(([pt, count]) => `${pt}-${count}`)
      .join(", ");
    const band8Counts = { EE1: 0, EE2: 0, ME1: 0, ME2: 0, AE1: 0, AE2: 0, BE1: 0, BE2: 0 };
    allPcts.forEach((p) => {
      const b8 = band8FromScore(p);
      if (Object.prototype.hasOwnProperty.call(band8Counts, b8)) band8Counts[b8] += 1;
    });
    const bands = { ee: 0, me: 0, ae: 0, be: 0 };
    allPcts.forEach((p) => {
      const b = bandFromScore(p);
      if (b === "EE") bands.ee += 1;
      else if (b === "ME") bands.me += 1;
      else if (b === "AE") bands.ae += 1;
      else bands.be += 1;
    });

    let laStreamMeans = (meritList.grade_stream_la_analysis || []).map((r) => ({
      learning_area: r.learning_area,
      grade: r.grade,
      stream: r.stream,
      mean: r.mean,
      learners: r.learners
    }));
    const rebuiltLaStreamMeans = buildLaStreamMeansFromByGrade(byGrade, isJoel);
    if (rebuiltLaStreamMeans.length) laStreamMeans = rebuiltLaStreamMeans;
    else if (!laStreamMeans.length) laStreamMeans = rebuiltLaStreamMeans;

    const performancePerLevel = buildPerformancePerLevelFromEntries(byGrade, isJoel);
    const topBestPerLearningArea = buildTopBestPerLearningAreaFromByGrade(byGrade, isJoel);
    const streamComparison = buildStreamComparisonByGrade(byGrade);
    const laGradeStreamAnalysis = buildLaGradeStreamAnalysis(laStreamMeans, {
      isJoel,
      grades: gradeKeys
    });

    const joelLas = isJoel
      ? [...new Set(gradeKeys.flatMap((g) => joelColumnGroupsForGrade(g).map((grp) => grp.label)))]
      : allLas;
    const laMeans = buildLaMeansFromByGrade(byGrade, isJoel, joelLas.length ? joelLas : allLas);

    const bandPct = (count) => (totalSat ? Math.round((count / totalSat) * 1000) / 10 : 0);

    const portalCtx = (typeof window !== "undefined" ? (window.portalContext || {}) : {});
    const institutionName = pickDisplayText(
      ctx?.institution_name, ctx?.institution, ctx?.school_name,
      batch?.institution_name, batch?.batch_json?.institution_name,
      portalCtx?.institution_name, portalCtx?.institution, portalCtx?.school_name
    ) || "Institution";
    const institutionAddress = pickDisplayText(
      ctx?.institution_address, ctx?.address,
      batch?.institution_address, batch?.batch_json?.institution_address,
      portalCtx?.institution_address, portalCtx?.address
    ) || "—";
    const institutionPhone = pickDisplayText(
      ctx?.institution_phone, ctx?.phone,
      batch?.institution_phone, batch?.batch_json?.institution_phone,
      portalCtx?.institution_phone, portalCtx?.phone
    ) || "—";
    const institutionEmail = pickDisplayText(
      ctx?.institution_email, ctx?.email,
      batch?.institution_email, batch?.batch_json?.institution_email,
      portalCtx?.institution_email, portalCtx?.email
    ) || "—";
    const institutionNemis = pickDisplayText(
      ctx?.nemis_code, ctx?.institution_nemis,
      batch?.nemis_code, batch?.batch_json?.nemis_code,
      portalCtx?.nemis_code, portalCtx?.institution_nemis
    ) || "—";
    const curriculum = batch?.curriculum || batch?.batch_json?.curriculum || ctx?.curriculum || "CBE";
    const userRole = pickDisplayText(
      ctx?.user_role, ctx?.role,
      portalCtx?.role, portalCtx?.user_role,
      opts.role
    ) || "—";

    const gradesLabel = gradeKeys.join(", ");
    return {
      institution: {
        name: institutionName,
        motto: ctx?.institution_motto || "",
        address: institutionAddress,
        phone: institutionPhone,
        email: institutionEmail,
        nemis: institutionNemis,
        isJoel,
        logoUrl: isJoel ? "/images/joel-omino-logo.png" : null
      },
      reportTitle: meritListKindTitle(isFinal, gradesLabel || "Grade 1–9"),
      isProvisional: !isFinal,
      isFinal,
      meta: {
        serial: "—",
        batch: batch?.batch_number || "—",
        datePrinted: now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
        timePrinted: now.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", hour12: true }),
        printedBy: ctx?.user_name || pickDisplayText(ctx?.full_name, ctx?.username) || "—",
        role: userRole,
        hideSystemMeta: false,
        showTeachersRegister: false,
        status: isFinal ? "Final / Published" : "Provisional"
      },
      exam: {
        academicYear: batch?.academic_year || "—",
        term: batch?.term || "—",
        examType: batch?.exam_type || batch?.exam_session || "End Term",
        curriculum,
        batch: batch?.batch_number || "—",
        gradesCovered: gradeKeys.join(", "),
        totalClasses: `${streamSlotCount} Streams`,
        enrolled: `${enrollmentTotal || nominalTotal || totalSat} Learners`,
        sat: `${nominalTotal || totalSat} Learners`,
        absent: `${notRegisteredTotal} Learners`
      },
      schoolKpi: {
        meanScore: `${schoolMean}%`,
        ee1: band8Counts.EE1,
        ee2: band8Counts.EE2,
        me1: band8Counts.ME1,
        me2: band8Counts.ME2,
        ae1: band8Counts.AE1,
        ae2: band8Counts.AE2,
        be1: band8Counts.BE1,
        be2: band8Counts.BE2,
        totalEe: bands.ee,
        totalMe: bands.me,
        totalAe: bands.ae,
        totalBe: bands.be,
        eeRate: `${bandPct(bands.ee)}%`,
        topScore: topPct != null ? `${topPct}%` : "—",
        lowestScore: lowPct != null ? `${lowPct}%` : "—",
        completionRate: "100%",
        assessed: String(totalSat),
        grades: gradeKeys.length,
        streams: streamSlotCount,
        pointsBreakdown
      },
      gradeSummary,
      gradeStreamEnrollment,
      fullMeritByGrade,
      meritByGrade,
      learningAreas: joelLas.length ? joelLas : allLas,
      laShort,
      laColumnGroups: null,
      joelCompositeLayout: isJoel,
      reportLayout: isJoel ? "joel-grade9" : null,
      laMeans,
      laStreamMeans,
      performancePerLevel,
      topBestPerLearningArea,
      streamComparison,
      laGradeStreamAnalysis,
      gradeOverallMeans: gradeSummary.map((g) => g.mean),
      analysis: {
        bands: [
          { band: "EE", range: "75–100%", count: bands.ee, pct: bandPct(bands.ee), barPct: totalSat ? Math.round((bands.ee / totalSat) * 100) : 0 },
          { band: "ME", range: "50–74%", count: bands.me, pct: bandPct(bands.me), barPct: totalSat ? Math.round((bands.me / totalSat) * 100) : 0 },
          { band: "AE", range: "25–49%", count: bands.ae, pct: bandPct(bands.ae), barPct: totalSat ? Math.round((bands.ae / totalSat) * 100) : 0 },
          { band: "BE", range: "0–24%", count: bands.be, pct: bandPct(bands.be), barPct: totalSat ? Math.round((bands.be / totalSat) * 100) : 0 }
        ],
        gender: [],
        progression: gradeSummary.map((g, i) => ({
          grade: g.grade,
          mean: `${g.mean}%`,
          change: i === 0 ? "—" : `${g.mean - gradeSummary[i - 1].mean >= 0 ? "+" : ""}${Math.round((g.mean - gradeSummary[i - 1].mean) * 10) / 10}`,
          rank: g.rank,
          barPct: g.barPct,
          highlight: g.rank === 1
        })),
        absentee: gradeSummary.map((g) => {
          const enrolled = Number(g.enrollment ?? g.enrolled ?? 0);
          const sat = Number(g.registeredOnNominalRoll ?? g.sat ?? 0);
          const absent = Number(g.notRegistered ?? g.absent ?? Math.max(0, enrolled - sat));
          return {
            grade: g.stream && g.stream !== "—" ? `${g.grade} · ${g.stream}` : g.grade,
            enrolled,
            sat,
            absent,
            pctAbsent: enrolled ? `${Math.round((absent / enrolled) * 1000) / 10}%` : "0%",
            completion: enrolled ? `${Math.round((sat / enrolled) * 1000) / 10}%` : "100%"
          };
        })
      },
      teachers: resolveMeritTeachers({
        teachers: opts.teachers,
        meritListTeachers: meritList?.teachers,
        isJoel,
        institutionId: Number(ctx?.institution_id || portalCtx?.institution_id || 0),
        institutionName
      }),
      signatures: resolveMeritSignatures({
        signatures: opts.signatures,
        isJoel,
        institutionId: Number(ctx?.institution_id || portalCtx?.institution_id || 0),
        institutionName
      }),
      source: "list_json"
    };
  }

  function mergeMeritReportEnrollment(report, built) {
    if (!report || !built) return report || built;
    const enrollmentTotal = (built.gradeStreamEnrollment || []).reduce((s, r) => s + Number(r.enrollment || 0), 0);
    const nominalTotal = (built.gradeStreamEnrollment || []).reduce((s, r) => s + Number(r.registeredOnNominalRoll || 0), 0);
    const notRegisteredTotal = (built.gradeStreamEnrollment || []).reduce((s, r) => s + Number(r.notRegistered || 0), 0);
    return {
      ...report,
      gradeStreamEnrollment: built.gradeStreamEnrollment || report.gradeStreamEnrollment || [],
      gradeSummary: built.gradeSummary?.length ? built.gradeSummary : (report.gradeSummary || []),
      headlineStats: {
        ...(report.headlineStats || {}),
        ...(built.headlineStats || {}),
        totalEnrolled: enrollmentTotal || built.headlineStats?.totalEnrolled || report.headlineStats?.totalEnrolled,
        totalSat: nominalTotal || built.headlineStats?.totalSat || report.headlineStats?.totalSat,
        totalAbsent: notRegisteredTotal || built.headlineStats?.totalAbsent || report.headlineStats?.totalAbsent
      },
      exam: {
        ...(report.exam || {}),
        ...(built.exam || {}),
        enrolled: built.exam?.enrolled || report.exam?.enrolled,
        sat: built.exam?.sat || report.exam?.sat,
        absent: built.exam?.absent || report.exam?.absent
      }
    };
  }

  function buildFromWorkflowContext(ctx, batch, meritList, apiReport, opts = {}) {
    const serverReportReady = Boolean(
      apiReport
      && !apiReport.error
      && (
        apiReport.source === "snapshot"
        || apiReport.source === "database"
        || apiReport.source === "marks_sync"
        || (Array.isArray(apiReport.meritByGrade) && apiReport.meritByGrade.length)
      )
    );
    if (serverReportReady) return normalizeMeritReportForDisplay(apiReport, { ctx, batch, meritList, ...opts, skipMeritListRebuild: true });
    if (meritList?.entries?.length) {
      const built = buildFromMeritListJson(ctx, batch, meritList, meritListReportBuildOpts(meritList, opts));
      if (built) {
        if (apiReport?.source === "database") return mergeMeritReportEnrollment(apiReport, built);
        return built;
      }
    }
    if (apiReport?.source === "database") return apiReport;
    const demo = buildSsdDemoData();
    if (ctx?.institution_name) demo.institution.name = ctx.institution_name;
    if (batch?.batch_number) {
      demo.meta.batch = batch.batch_number;
      demo.exam.batch = batch.batch_number;
    }
    if (batch?.academic_year) demo.exam.academicYear = batch.academic_year;
    if (batch?.term) demo.exam.term = batch.term;
    if (meritList?.institution_mean != null) demo.schoolKpi.meanScore = `${meritList.institution_mean}%`;
    return demo;
  }

  // Filter a report to a single grade (and optionally a single stream) so the
  // preview / print / download shows ONLY that grade or grade+stream. General
  // list positions are preserved; Top Performers are recomputed from visible rows.
  function meritRowKey(r) {
    return `${String(r.adm || r.admission_number || "").trim()}|${String(r.name || "").trim()}|${String(r.stream || "").trim()}`;
  }

  function sortMeritRowsDesc(rows) {
    return (rows || []).slice().sort((a, b) => {
      const pctA = Number(a.pct != null ? a.pct : a.mean);
      const pctB = Number(b.pct != null ? b.pct : b.mean);
      const totalA = Number(a.total);
      const totalB = Number(b.total);
      if (Number.isFinite(pctB) && Number.isFinite(pctA) && pctB !== pctA) return pctB - pctA;
      if (Number.isFinite(totalB) && Number.isFinite(totalA) && totalB !== totalA) return totalB - totalA;
      return 0;
    });
  }

  function normalizeGradeSectionLabel(gradeStr) {
    const g = String(gradeStr || "").trim();
    const m = g.match(/grade\s*(\d+)/i);
    if (m) return `Grade ${m[1]}`;
    return g.replace(/\s*[\u2014-]\s*(General Performance|All Learners|Top Performers).*$/i, "").trim();
  }

  function buildStreamPositionMapFromRows(rows) {
    const byStream = {};
    (rows || []).forEach((r) => {
      const st = String(r.stream || "").trim() || "—";
      if (!byStream[st]) byStream[st] = [];
      byStream[st].push(r);
    });
    const map = new Map();
    Object.values(byStream).forEach((streamRows) => {
      sortMeritRowsDesc(streamRows).forEach((r, i) => map.set(meritRowKey(r), i + 1));
    });
    return map;
  }

  function rankTopMeritRow(row, rank, streamScoped, streamPosMap) {
    const instRankEmoji = ["🥇1", "🥈2", "🥉3"];
    const instRank = rank <= 3 ? instRankEmoji[rank - 1] : String(rank);
    const posClass = rank === 1 ? "pos-1" : rank === 2 ? "pos-2" : rank === 3 ? "pos-3" : "";
    const key = meritRowKey(row);
    const gradePos = Number(row.gdPos) > 0 ? Number(row.gdPos) : rank;
    const streamPos = streamScoped
      ? (Number(row.stPos) > 0 ? Number(row.stPos) : rank)
      : (streamPosMap.get(key) || row.stPos || rank);
    return {
      ...row,
      instRank,
      posClass,
      stPos: streamPos,
      gdPos: gradePos,
      grPos: gradePos
    };
  }

  /** Top 3 from visible fullMeritByGrade rows — per stream when stream filter active, else per grade. */
  function rebuildTopPerformersFromFullSections(data) {
    if (!data?.fullMeritByGrade?.length) return data;
    const streamScoped = Boolean(data._filteredStream);
    const meritByGrade = data.fullMeritByGrade.map((section) => {
      const gradeLabel = normalizeGradeSectionLabel(section.grade);
      const sectionRows = section.rows || [];
      const streamPosMap = streamScoped ? null : buildStreamPositionMapFromRows(sectionRows);
      const topRows = sortMeritRowsDesc(sectionRows)
        .slice(0, 3)
        .map((row, idx) => rankTopMeritRow(row, idx + 1, streamScoped, streamPosMap));
      const titleSuffix = streamScoped ? ` — ${data._filteredStream}` : "";
      return {
        grade: `${gradeLabel}${titleSuffix} — Top Performers`,
        rows: topRows,
        learningAreas: section.learningAreas,
        laShort: section.laShort,
        laColumnGroups: section.laColumnGroups
      };
    }).filter((s) => s.rows?.length);
    return { ...data, meritByGrade };
  }

  function recomputeFilteredReportStats(data) {
    if (!data || (!data._filteredGrade && !data._filteredStream)) return data;
    const sections = data.fullMeritByGrade || [];
    const allRows = sections.flatMap((s) => s.rows || []);
    const pcts = allRows
      .filter(rowPctEligibleForMean)
      .map((r) => Number(r.pct != null ? r.pct : r.mean));
    const streams = new Set(allRows.map((r) => String(r.stream || "").trim()).filter(Boolean));
    const gradeLabels = [...new Set(sections.map((s) => {
      const m = String(s.grade || "").match(/grade\s*(\d+)/i);
      return m ? `Grade ${m[1]}` : String(s.grade || "").replace(/\s*[\u2014-].*$/, "").trim();
    }).filter(Boolean))];
    const schoolMean = pcts.length
      ? roundMean(pcts.reduce((a, b) => a + b, 0) / pcts.length)
      : 0;
    const band8Counts = { EE1: 0, EE2: 0, ME1: 0, ME2: 0, AE1: 0, AE2: 0, BE1: 0, BE2: 0 };
    const bands = { ee: 0, me: 0, ae: 0, be: 0 };
    pcts.forEach((p) => {
      const b = bandFromScore(p);
      if (b === "EE") bands.ee += 1;
      else if (b === "ME") bands.me += 1;
      else if (b === "AE") bands.ae += 1;
      else bands.be += 1;
      const b8 = band8FromScore(p);
      if (Object.prototype.hasOwnProperty.call(band8Counts, b8)) band8Counts[b8] += 1;
    });
    const gradeSummary = (() => {
      if (data._filteredStream && data._filteredStream !== "All") {
        const streamRows = allRows;
        const rowPcts = streamRows.filter(rowPctEligibleForMean).map((r) => Number(r.pct != null ? r.pct : r.mean));
        const grade = data._filteredGrade || (sections[0] ? meritSectionBaseGrade(sections[0].grade) : "—");
        const mean = rowPcts.length ? roundMean(rowPcts.reduce((a, b) => a + b, 0) / rowPcts.length) : 0;
        const gb = { ee: 0, me: 0, ae: 0, be: 0 };
        rowPcts.forEach((p) => {
          const b = bandFromScore(p);
          if (b === "EE") gb.ee += 1;
          else if (b === "ME") gb.me += 1;
          else if (b === "AE") gb.ae += 1;
          else gb.be += 1;
        });
        const enrollRow = enrollmentRowForGradeStream(data, grade, data._filteredStream);
        const meritOnRoll = streamRows.length;
        const enrollVal = Number(enrollRow?.enrollment ?? 0);
        const rollVal = Number(enrollRow?.registeredOnNominalRoll ?? meritOnRoll);
        return [{
          grade,
          stream: data._filteredStream,
          enrollment: enrollVal,
          registeredOnNominalRoll: rollVal,
          notRegistered: enrollRow?.notRegistered ?? (enrollVal > 0 ? Math.max(0, enrollVal - rollVal) : 0),
          mean,
          highest: rowPcts.length ? Math.max(...rowPcts) : 0,
          lowest: rowPcts.length ? Math.min(...rowPcts) : 0,
          median: mean,
          stdDev: 0,
          ee: gb.ee, me: gb.me, ae: gb.ae, be: gb.be,
          eePct: rowPcts.length ? Math.round((gb.ee / rowPcts.length) * 1000) / 10 : 0,
          band: bandFromScore(mean),
          rank: 1,
          barPct: Math.round(mean)
        }];
      }
      const byStream = new Map();
      allRows.forEach((r) => {
        const gradeM = String(r.grade || sections[0]?.grade || "").match(/grade\s*(\d+)/i);
        const grade = gradeM ? `Grade ${gradeM[1]}` : (r.grade || "—");
        const stream = r.stream || "—";
        const key = `${grade}|${stream}`;
        if (!byStream.has(key)) byStream.set(key, []);
        byStream.get(key).push(r);
      });
      const rowsOut = [];
      byStream.forEach((streamRows, key) => {
        const sep = key.indexOf("|");
        const grade = sep >= 0 ? key.slice(0, sep) : key;
        const stream = sep >= 0 ? key.slice(sep + 1) : "—";
        const rowPcts = streamRows.filter(rowPctEligibleForMean).map((r) => Number(r.pct != null ? r.pct : r.mean));
        const mean = rowPcts.length ? roundMean(rowPcts.reduce((a, b) => a + b, 0) / rowPcts.length) : 0;
        const gb = { ee: 0, me: 0, ae: 0, be: 0 };
        rowPcts.forEach((p) => {
          const b = bandFromScore(p);
          if (b === "EE") gb.ee += 1;
          else if (b === "ME") gb.me += 1;
          else if (b === "AE") gb.ae += 1;
          else gb.be += 1;
        });
        const enrollRow = enrollmentRowForGradeStream(data, grade, stream);
        const meritOnRoll = streamRows.length;
        const enrollVal = Number(enrollRow?.enrollment ?? 0);
        const rollVal = Number(enrollRow?.registeredOnNominalRoll ?? meritOnRoll);
        rowsOut.push({
          grade,
          stream,
          enrollment: enrollVal,
          registeredOnNominalRoll: rollVal,
          notRegistered: enrollRow?.notRegistered ?? (enrollVal > 0 ? Math.max(0, enrollVal - rollVal) : 0),
          mean,
          highest: rowPcts.length ? Math.max(...rowPcts) : 0,
          lowest: rowPcts.length ? Math.min(...rowPcts) : 0,
          median: mean,
          stdDev: 0,
          ee: gb.ee, me: gb.me, ae: gb.ae, be: gb.be,
          eePct: rowPcts.length ? Math.round((gb.ee / rowPcts.length) * 1000) / 10 : 0,
          band: bandFromScore(mean),
          rank: 0,
          barPct: Math.round(mean)
        });
      });
      rowsOut.sort((a, b) => b.mean - a.mean);
      rowsOut.forEach((g, i) => { g.rank = i + 1; });
      return rowsOut;
    })();

    const genderMap = { M: [], F: [] };
    allRows.forEach((r) => {
      if (!rowPctEligibleForMean(r)) return;
      const p = Number(r.pct != null ? r.pct : r.mean);
      const g = String(r.gender || "").toUpperCase().startsWith("M") ? "M" : String(r.gender || "").toUpperCase().startsWith("F") ? "F" : null;
      if (g) genderMap[g].push(p);
    });
    const genderAnalysis = [
      { gender: "Male", count: genderMap.M.length, mean: genderMap.M.length ? `${roundMean(genderMap.M.reduce((a, b) => a + b, 0) / genderMap.M.length)}%` : "\u2014", ee: 0, me: 0, ae: 0, be: 0, topGrade: "\u2014" },
      { gender: "Female", count: genderMap.F.length, mean: genderMap.F.length ? `${roundMean(genderMap.F.reduce((a, b) => a + b, 0) / genderMap.F.length)}%` : "\u2014", ee: 0, me: 0, ae: 0, be: 0, topGrade: "\u2014" }
    ];

    const filterLabel = [
      data._filteredGrade || null,
      data._filteredStream && data._filteredStream !== "All" ? data._filteredStream : null
    ].filter(Boolean).join(" · ");

    const streamComparison = (() => {
      const byGrade = {};
      allRows.forEach((r) => {
        if (!rowPctEligibleForMean(r)) return;
        const gradeM = String(r.grade || "").match(/grade\s*(\d+)/i);
        const grade = gradeM ? `Grade ${gradeM[1]}` : String(r.grade || "Unknown").replace(/\s*[\u2014-].*$/, "").trim();
        if (!byGrade[grade]) byGrade[grade] = [];
        byGrade[grade].push(r);
      });
      return Object.keys(byGrade).sort((a, b) => gradeNumFromLabel(b) - gradeNumFromLabel(a)).map((grade) => {
        const rows = byGrade[grade] || [];
        const byStream = {};
        rows.forEach((r) => {
          const st = String(r.stream || "—").trim() || "—";
          if (!byStream[st]) byStream[st] = [];
          const pct = Number(r.pct != null ? r.pct : r.mean);
          if (Number.isFinite(pct)) byStream[st].push(pct);
        });
        const streams = Object.entries(byStream)
          .map(([stream, pcts]) => ({
            stream,
            mean: roundMean(pcts.reduce((a, b) => a + b, 0) / pcts.length),
            learners: pcts.length
          }))
          .sort((a, b) => b.mean - a.mean)
          .map((s, i) => ({ position: i + 1, ...s }));
        const gradePcts = rows.filter(rowPctEligibleForMean).map((r) => Number(r.pct != null ? r.pct : r.mean));
        const gradeMean = gradePcts.length
          ? roundMean(gradePcts.reduce((a, b) => a + b, 0) / gradePcts.length)
          : null;
        return { grade, gradeMean, streams };
      }).filter((sec) => sec.streams.length);
    })();

    const exam = { ...(data.exam || {}) };
    exam.enrolled = `${allRows.length} Learners`;
    exam.sat = `${pcts.length} Learners`;
    exam.absent = `${Math.max(0, allRows.length - pcts.length)} Learners`;
    exam.totalClasses = `${streams.size} Streams`;
    exam.gradesCovered = gradeLabels.join(", ") || exam.gradesCovered;

    const statsOut = {
      ...data,
      gradeSummary,
      streamComparison,
      exam,
      schoolKpi: {
        ...(data.schoolKpi || {}),
        meanScore: `${schoolMean}%`,
        assessed: String(allRows.length),
        grades: gradeSummary.length,
        ee1: band8Counts.EE1,
        ee2: band8Counts.EE2,
        me1: band8Counts.ME1,
        me2: band8Counts.ME2,
        ae1: band8Counts.AE1,
        ae2: band8Counts.AE2,
        be1: band8Counts.BE1,
        be2: band8Counts.BE2,
        totalEe: bands.ee,
        totalMe: bands.me,
        totalAe: bands.ae,
        totalBe: bands.be,
        eeRate: pcts.length ? `${Math.round((bands.ee / pcts.length) * 1000) / 10}%` : "0%",
        completionRate: allRows.length ? `${Math.round((pcts.length / allRows.length) * 1000) / 10}%` : "100%",
        topScore: pcts.length ? `${Math.max(...pcts)}%` : "\u2014",
        lowestScore: pcts.length ? `${Math.min(...pcts)}%` : "\u2014"
      },
      analysis: {
        ...(data.analysis || {}),
        gender: genderAnalysis,
        bands: [
          { band: "EE", range: "75–100%", count: bands.ee, pct: pcts.length ? Math.round((bands.ee / pcts.length) * 1000) / 10 : 0, barPct: pcts.length ? Math.round((bands.ee / pcts.length) * 100) : 0 },
          { band: "ME", range: "50–74%", count: bands.me, pct: pcts.length ? Math.round((bands.me / pcts.length) * 1000) / 10 : 0, barPct: pcts.length ? Math.round((bands.me / pcts.length) * 100) : 0 },
          { band: "AE", range: "25–49%", count: bands.ae, pct: pcts.length ? Math.round((bands.ae / pcts.length) * 1000) / 10 : 0, barPct: pcts.length ? Math.round((bands.ae / pcts.length) * 100) : 0 },
          { band: "BE", range: "0–24%", count: bands.be, pct: pcts.length ? Math.round((bands.be / pcts.length) * 1000) / 10 : 0, barPct: pcts.length ? Math.round((bands.be / pcts.length) * 100) : 0 }
        ],
        absentee: gradeSummary.map((g) => ({
          grade: g.grade,
          enrolled: g.enrolled,
          sat: g.sat,
          absent: g.absent,
          pctAbsent: g.enrolled ? `${Math.round((g.absent / g.enrolled) * 1000) / 10}%` : "0%",
          completion: g.enrolled ? `${Math.round((g.sat / g.enrolled) * 1000) / 10}%` : "100%"
        }))
      },
      reportTitle: filterLabel
        ? meritListKindTitle(Boolean(data.isFinal), filterLabel)
        : data.reportTitle,
      performancePerLevel: data._filteredGrade
        ? buildPerformancePerLevelForGrade(data, data._filteredGrade, Boolean(data.institution?.isJoel))
        : ((data._filteredGrade || data._filteredStream) ? [] : data.performancePerLevel),
      topBestPerLearningArea: data._filteredGrade
        ? buildTopBestPerLearningAreaForGrade(data, data._filteredGrade, Boolean(data.institution?.isJoel))
        : ((data._filteredGrade || data._filteredStream) ? [] : data.topBestPerLearningArea)
    };
    return rebuildTopPerformersFromFullSections(statsOut);
  }

  function filterByGradeStream(data, grade, stream) {
    const gAll = !grade || grade === "All";
    const sAll = !stream || stream === "All";
    if (!data || (gAll && sAll)) return data;
    const gNum = gAll ? null : gradeNumFromLabel(grade);
    const matchGrade = (g) => gAll || gradeNumFromLabel(g) === gNum;
    const streamsMatchMerit = (a, b) => {
      const sa = String(a || "").trim();
      const sb = String(b || "").trim();
      if (!sa || !sb || /^all$/i.test(sa) || /^all$/i.test(sb)) return true;
      if (sa.toLowerCase() === sb.toLowerCase()) return true;
      const codeToName = { B: "Blue", O: "Orange", V: "Violet", Y: "Yellow" };
      const expand = (s) => {
        const t = s.trim();
        if (t.length === 1) return codeToName[t.toUpperCase()] || t;
        return t;
      };
      const ea = expand(sa).toLowerCase();
      const eb = expand(sb).toLowerCase();
      return ea === eb || sa.charAt(0).toLowerCase() === sb.charAt(0).toLowerCase();
    };
    const matchStream = (s) => sAll || streamsMatchMerit(s, stream);
    const filterSections = (sections) => (sections || [])
      .filter((sec) => matchGrade(sec.grade))
      .map((sec) => ({ ...sec, rows: sAll ? sec.rows : (sec.rows || []).filter((r) => matchStream(r.stream)) }));
    const clone = { ...data };
    clone.fullMeritByGrade = filterSections(data.fullMeritByGrade);
    clone.meritByGrade = filterSections(data.meritByGrade);
    clone.gradeSummary = (data.gradeSummary || []).filter((g) => {
      if (!matchGrade(g.grade)) return false;
      if (sAll) return true;
      return matchStream(g.stream);
    });
    clone.gradeStreamEnrollment = (data.gradeStreamEnrollment || []).filter((g) => {
      if (!matchGrade(g.grade)) return false;
      if (sAll) return true;
      return matchStream(g.stream);
    });
    clone.streamComparison = (data.streamComparison || [])
      .filter((s) => matchGrade(s.grade))
      .map((sec) => ({ ...sec, streams: sAll ? sec.streams : (sec.streams || []).filter((st) => matchStream(st.stream)) }));
    clone.laGradeStreamAnalysis = (data.laGradeStreamAnalysis || [])
      .filter((c) => matchGrade(c.grade))
      .map((c) => ({ ...c, streams: sAll ? c.streams : (c.streams || []).filter((st) => matchStream(st.stream || st.label)) }));
    clone._filteredGrade = gAll ? null : grade;
    clone._filteredStream = sAll ? null : stream;
    return recomputeFilteredReportStats(clone);
  }

  function pickJoelMeritColumnScore(subjectScores, colLabel, grade) {
    const aliasMap = joelAliasMapForGrade(grade);
    const aliases = aliasMap[colLabel] || [colLabel];
    return pickSubjectScore(subjectScores, aliases);
  }

  function resolveLetterheadInstitution(opts = {}) {
    const inst = opts.institution || {};
    const portalCtx = (typeof window !== "undefined" ? (window.portalContext || {}) : {});
    const currentUser = (typeof window !== "undefined" ? (window.currentUser || {}) : {});
    const instName = pickDisplayText(
      inst.name, opts.institutionName, portalCtx.institution_name, portalCtx.institution,
      portalCtx.school_name, currentUser.institution_name, currentUser.institution
    ) || "Institution";
    let instAddress = pickDisplayText(inst.address, portalCtx.institution_address, portalCtx.address, currentUser.institution_address, currentUser.address) || "—";
    let instPhone = pickDisplayText(inst.phone, portalCtx.institution_phone, portalCtx.phone, currentUser.institution_phone, currentUser.phone) || "—";
    let instEmail = pickDisplayText(inst.email, portalCtx.institution_email, portalCtx.email, currentUser.institution_email, currentUser.email) || "—";
    let imisCode = pickDisplayText(inst.imis, inst.nemis, portalCtx.nemis_code, portalCtx.institution_nemis, currentUser.nemis_code) || "—";
    let instMotto = pickDisplayText(inst.motto);
    let logoUrl = inst.logoUrl || "";
    const isJoel = Boolean(
      inst.isJoel
      || /joel\s*omino/i.test(instName)
      || /042\/cs\/001/i.test(String(inst.imis || imisCode || inst.institution_code || portalCtx.institution_code || currentUser.institution_code || ""))
    );
    const isWanyama = /wanyama/i.test(instName) || /043\/cs\/001/i.test(String(inst.imis || imisCode));
    if (isJoel) {
      instMotto = "Aspire For Excellence";
      instAddress = "P.O. Box 4286-40100, Kisumu";
      instPhone = JOEL_OMINO_PHONE;
      instEmail = JOEL_OMINO_EMAILS;
      imisCode = "042/CS/001";
      logoUrl = logoUrl || "/images/joel-omino-logo.png";
    } else if (isWanyama) {
      instMotto = instMotto || "Strive to Excel";
      instAddress = instAddress !== "—" ? instAddress : "P. O. BOX 243-40305; MBITA";
      instPhone = instPhone !== "—" ? instPhone : "0720739573 / 0143441781";
      instEmail = instEmail !== "—" ? instEmail : "wanyamaprimary@gmail.com / wanyamajuniorschool@gmail.com";
      imisCode = imisCode !== "—" ? imisCode : "043/CS/001";
      logoUrl = logoUrl || "/images/wanyama-school-logo.png";
    }
    return { name: instName, address: instAddress, phone: instPhone, email: instEmail, imis: imisCode, motto: instMotto, logoUrl, isJoel, usesStreams: isJoel ? true : undefined };
  }

  function buildLetterheadDocumentHtml(opts = {}) {
    const inst = resolveLetterheadInstitution(opts);
    const title = String(opts.title || "IMIS Report");
    const subtitle = opts.subtitle ? `<div class="lh-doc-sub">${esc(opts.subtitle)}</div>` : "";
    const bodyHtml = opts.bodyHtml || "";
    const inlineCss = typeof opts.inlineCss === "string" ? opts.inlineCss : "";
    const orientation = opts.orientation === "portrait" ? "portrait" : "landscape";
    const styleBlock = inlineCss ? `<style>${inlineCss}</style>` : `<link rel="stylesheet" href="${CSS_HREF}?v=${REV}">`;
    const docCss = `@page{size:${orientation};margin:8mm}`
      + `.imis-doc-body{padding:14px 20px;font-family:'Inter',Segoe UI,sans-serif;color:#0d1b2e}`
      + `.imis-doc-body table{width:100%;border-collapse:collapse;font-size:11px;margin-top:10px}`
      + `.imis-doc-body th,.imis-doc-body td{border:1px solid #123;padding:4px 6px;text-align:left;vertical-align:top}`
      + `.imis-doc-body thead th{background:#0d1b2e;color:#ffa500;text-transform:uppercase;font-size:10px}`
      + `.imis-doc-body h2{font-family:'Rajdhani',sans-serif;margin:6px 0;font-size:15px}`
      + `.imis-doc-meta{font-size:11px;color:#334;margin:2px 0 6px}`
      + `.lh-doc-sub{font-size:11px;color:#cfd6e6;margin-top:2px}`;
    const page = `<div class="iml-page imis-doc-page"><div class="page">
<div class="letterhead">
  ${logoHtml(inst)}
  <div class="lh-center">
    <div class="lh-school">${esc(inst.name)}</div>
    ${inst.motto ? `<div class="lh-motto">"${esc(inst.motto)}"</div>` : ""}
    <div class="lh-contacts"><span>📍 ${esc(inst.address)}</span><span>📞 ${esc(inst.phone)}</span><span>✉ ${esc(inst.email)}</span><span>IMIS: ${esc(inst.imis)}</span></div>
    <div class="lh-doc-title"><div class="title-main">${esc(title)}</div>${subtitle}</div>
  </div>
</div>
<div class="imis-doc-body">${bodyHtml}</div>
</div></div>`;
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(title)}</title>${styleBlock}<style>${docCss}</style></head><body>${page}</body></html>`;
  }

  async function openDocumentPrint(opts = {}) {
    const css = await loadMeritExportCss().catch(() => "");
    const html = buildLetterheadDocumentHtml({ ...opts, inlineCss: css || opts.inlineCss });
    return printHtmlViaIframe(html, String(opts.title || "IMIS Report"), { waitMs: 700 });
  }

  async function downloadDocumentPdf(opts = {}) {
    const css = await loadMeritExportCss().catch(() => "");
    const html = buildLetterheadDocumentHtml({ ...opts, inlineCss: css || opts.inlineCss });
    const filename = String(opts.filename || opts.title || "imis-report").replace(/\.pdf$/i, "");
    return downloadPdfClient(html, `${filename}.pdf`, {});
  }

  function zonalPickScore(subjectScores, aliases) {
    for (const key of aliases) {
      const v = subjectScores?.[key];
      if (v != null && v !== "" && v !== "—") {
        if (String(v).toUpperCase() === "X" || String(v).toUpperCase() === "Y") return String(v).toUpperCase();
        const n = Number(v);
        if (Number.isFinite(n)) return zonalCapMark(n);
      }
    }
    return "—";
  }

  function zonalCapMark(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return v;
    return Math.min(99, Math.max(0, Math.round(n)));
  }

  function zonalCompositeTotal(pp1, pp2, storedTot) {
    const a = Number(pp1);
    const b = Number(pp2);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      return Math.min(99, Math.round(a + b));
    }
    const stored = Number(storedTot);
    if (Number.isFinite(stored)) return Math.min(100, Math.round(stored));
    return "—";
  }

  function zonalNumeric(v) {
    if (v == null || v === "" || v === "—") return null;
    if (String(v).toUpperCase() === "X" || String(v).toUpperCase() === "Y") return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : null;
  }

  function zonalGrandTotal(parts) {
    let sum = 0;
    let any = false;
    for (const p of parts) {
      const n = zonalNumeric(p);
      if (n != null) { sum += n; any = true; }
    }
    return any ? sum : null;
  }

  function zonalBlankScore(v) {
    return v == null || v === "" || v === "—";
  }

  function applyZonalScoreFill(scores, fill) {
    const out = { ...scores };
    if (fill) {
      ["eng1", "eng2", "kis1", "kis2", "is1", "is2", "maths", "sst", "cre", "agric", "ca", "pt"].forEach((k) => {
        if (zonalBlankScore(out[k]) && fill[k] != null && fill[k] !== "—") out[k] = fill[k];
      });
    }
    return recomputeZonalCompositeTotals(out);
  }

  function recomputeZonalCompositeTotals(scores) {
    const out = { ...scores };
    if (!zonalBlankScore(out.eng1) && !zonalBlankScore(out.eng2)) {
      out.engTot = zonalCompositeTotal(out.eng1, out.eng2, null);
    }
    if (!zonalBlankScore(out.kis1) && !zonalBlankScore(out.kis2)) {
      out.kisTot = zonalCompositeTotal(out.kis1, out.kis2, null);
    }
    if (!zonalBlankScore(out.is1) && !zonalBlankScore(out.is2)) {
      out.isTot = zonalCompositeTotal(out.is1, out.is2, null);
    } else if (zonalBlankScore(out.is1) && zonalBlankScore(out.is2) && !zonalBlankScore(out.isTot)) {
      /* keep stored IS total when PP missing */
    } else if (!zonalBlankScore(out.isTot) && (zonalBlankScore(out.is1) || zonalBlankScore(out.is2))) {
      /* total without PP — leave PP blank */
    }
    const computedTotal = zonalGrandTotal([out.engTot, out.kisTot, out.maths, out.isTot, out.sst, out.cre, out.agric, out.ca, out.pt]);
    if (computedTotal != null) out.total = computedTotal;
    return out;
  }

  function zonalPdfFillForRow(r, pdfAuthority) {
    const name = normRegName(r.name || r.learner_name || "");
    const alias = G9_ZONAL_PDF_NAME_ALIASES[name];
    const auth = pdfAuthority?.byName?.[name] || (alias ? pdfAuthority?.byName?.[alias] : null);
    if (!auth?.marks) return null;
    const m = auth.marks;
    return {
      eng1: m.eng1, eng2: m.eng2, engTot: m.engTot,
      kis1: m.kis1, kis2: m.kis2, kisTot: m.kisTot,
      maths: m.maths, is1: m.is1, is2: m.is2, isTot: m.isTot,
      sst: m.sst, cre: m.cre, agric: m.agric, ca: m.ca, pt: m.pt,
      total: m.total
    };
  }

  function zonalRowScores(r, opts = {}) {
    const ss = r.subjectScores || r.subject_scores || {};
    const eng1 = zonalPickScore(ss, ["English Grammar", "English PP1", "English Paper 1", "ENG PP1", "GRM"]);
    const eng2 = zonalPickScore(ss, ["English Composition", "English PP2", "English Paper 2", "ENG PP2", "COMP"]);
    const engStored = zonalPickScore(ss, ["English Literature", "English Total", "English"]);
    const engTot = zonalCompositeTotal(eng1, eng2, engStored);
    const kis1 = zonalPickScore(ss, ["Kiswahili Lugha", "Kiswahili PP1", "Kiswahili Paper 1", "KISW PP1", "LUG"]);
    const kis2 = zonalPickScore(ss, ["Kiswahili Insha", "Kiswahili PP2", "Kiswahili Paper 2", "KISW PP2", "INS"]);
    const kisStored = zonalPickScore(ss, ["Kiswahili Jumla", "Kiswahili Total", "Kiswahili"]);
    const kisTot = zonalCompositeTotal(kis1, kis2, kisStored);
    const maths = zonalPickScore(ss, ["Mathematics", "MATHS"]);
    const is1 = zonalPickScore(ss, ["Integrated Science Paper 1", "Integrated Science PP1", "INT/SCIE PP1"]);
    const is2 = zonalPickScore(ss, ["Integrated Science Paper 2", "Integrated Science PP2", "INT/SCIE PP2"]);
    const isStored = zonalPickScore(ss, ["Integrated Science", "Integrated Science Total"]);
    const isTot = zonalCompositeTotal(is1, is2, isStored);
    const sst = zonalPickScore(ss, ["Social Studies", "SST"]);
    const cre = zonalPickScore(ss, ["Religious Education", "CRE", "Christian Religious Education", "Christian Religious Education Activities"]);
    const agric = zonalPickScore(ss, ["Agriculture and Nutrition", "AGRIC", "Agriculture"]);
    const ca = zonalPickScore(ss, ["Creative Arts and Sports", "Creative Arts", "C.A'S", "C/A"]);
    const pt = zonalPickScore(ss, ["Pre-Technical Studies", "PRE-TEC", "Pre-Technical"]);
    const computedTotal = zonalGrandTotal([engTot, kisTot, maths, isTot, sst, cre, agric, ca, pt]);
    const storedTotal = zonalNumeric(r.total);
    const total = computedTotal != null ? computedTotal : storedTotal;
    const base = { eng1, eng2, engTot, kis1, kis2, kisTot, maths, is1, is2, isTot, sst, cre, agric, ca, pt, total };
    const pdfFill = zonalPdfFillForRow(r, opts.pdfAuthority);
    if (pdfFill) {
      const ppOnly = {
        eng1: pdfFill.eng1, eng2: pdfFill.eng2,
        kis1: pdfFill.kis1, kis2: pdfFill.kis2,
        is1: pdfFill.is1, is2: pdfFill.is2,
        maths: pdfFill.maths, sst: pdfFill.sst, cre: pdfFill.cre,
        agric: pdfFill.agric, ca: pdfFill.ca, pt: pdfFill.pt
      };
      return applyZonalScoreFill(base, ppOnly);
    }
    return recomputeZonalCompositeTotals(base);
  }

  function zonalSortRows(rows, scoreOpts = {}) {
    return rows.slice().sort((a, b) => {
      const sa = zonalRowScores(a, scoreOpts);
      const sb = zonalRowScores(b, scoreOpts);
      const ta = sa.total;
      const tb = sb.total;
      if (ta != null && tb != null && tb !== ta) return tb - ta;
      if (tb != null && ta == null) return -1;
      if (ta != null && tb == null) return 1;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
  }

  const ZONAL_SCRIPT_CSS = `
    .zonal-script-table td.zonal-la-total,.zonal-script-table th.zonal-la-total-h{font-weight:800;color:#0c4a6e;background:#e0f2fe!important;}
    .zonal-script-table td.zonal-grand-total,.zonal-script-table th.zonal-grand-total-h{font-weight:900!important;color:#7c2d12!important;background:#ffedd5!important;font-size:11px!important;}
    .zonal-script-table tr.zonal-row-sparse td{color:#94a3b8;}
    .zonal-meta-center{text-align:center!important;margin:12px auto 8px!important;font-size:12px!important;color:#334!important;line-height:1.5!important;}
    .zonal-meta-center strong{color:#0c4a6e;}
    .zonal-batch-title{font-weight:900!important;font-size:13px!important;color:#0c4a6e!important;text-transform:uppercase!important;letter-spacing:.03em!important;margin:4px 0 8px!important;text-align:center!important;}
    .zonal-sig-row{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin:20px 0 8px;padding:0 12px;}
    .zonal-sig-cell{flex:1;min-width:0;text-align:left;}
    .zonal-sig-cell.zonal-sig-center{text-align:center;}
    .zonal-sig-cell.zonal-sig-right{text-align:right;}
    .zonal-sig-line{border-top:1px solid #123;height:0;margin:28px 0 4px;}
    .zonal-sig-name{font-weight:700;font-size:11px;color:#0d1b2e;text-transform:uppercase;}
    .zonal-sig-role{font-size:10px;color:#64748b;margin-top:2px;}
    .zonal-page-num{text-align:center;font-size:11px;color:#64748b;margin:8px 0 0;font-weight:600;}
    .zonal-page-break{page-break-after:always;break-after:page;}
    .zonal-script-page{position:relative;min-height:auto;}
    .letterhead .lh-doc-title .title-main{font-weight:900!important;text-transform:uppercase!important;letter-spacing:.04em;}
    .letterhead .lh-doc-sub.zonal-subtitle-bold{font-weight:900!important;color:#0c4a6e!important;text-transform:uppercase!important;text-shadow:none!important;font-size:12px!important;}
    .letterhead .lh-contacts .zonal-email-lower{text-transform:lowercase;}
    .imis-doc-body .zonal-script-table thead th{font-size:8.5px;line-height:1.15;padding:4px 3px;white-space:nowrap;}
    .imis-doc-body .zonal-script-table tbody td{font-size:10px;padding:3px 4px;text-align:center;}
    .imis-doc-body .zonal-script-table tbody td:nth-child(2){text-align:left;font-weight:600;}
    .iml-page .lh-logo img{max-height:72px;width:auto;object-fit:contain;display:block;}
    .iml-page .lh-motto{white-space:normal;text-align:center;line-height:1.3;}
    @media print{
      .zonal-page-break{page-break-after:always;}
      .iml-page .letterhead{page-break-inside:avoid;background:#fff!important;color:#000!important;border-bottom:2px solid #000!important;}
      .iml-page .lh-logo img{max-height:64px!important;}
      .iml-page .lh-motto,.iml-page .lh-contacts{color:#333!important;}
      .iml-page .lh-doc-title .title-main{color:#000!important;}
      .zonal-script-table td.zonal-grand-total,.zonal-script-table th.zonal-grand-total-h{color:#7c2d12!important;background:#ffedd5!important;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
    }
    .zonal-la-analysis-wrap{margin:12px 0 16px;padding:14px 16px;background:linear-gradient(180deg,#f8fafc 0%,#fff 100%);border:1px solid #cbd5e1;border-radius:10px;}
    .zonal-la-analysis-title{margin:0 0 8px;font-size:14px;font-weight:800;color:#0c4a6e;}
    .zonal-la-analysis-overall{margin:0 0 12px;font-size:12px;color:#334155;}
    .zonal-la-analysis-grid{display:flex;flex-wrap:nowrap;gap:8px;overflow-x:auto;padding-bottom:4px;-webkit-overflow-scrolling:touch;}
    .zonal-la-analysis-card{flex:1 1 0;min-width:92px;max-width:140px;padding:10px 8px;border-radius:8px;border:1px solid #e2e8f0;background:#fff;text-align:center;box-shadow:0 1px 2px rgba(15,23,42,.06);}
    .zonal-la-analysis-code{font-size:10px;font-weight:800;color:#64748b;letter-spacing:.04em;}
    .zonal-la-analysis-label{font-size:9px;color:#475569;line-height:1.2;min-height:22px;margin:2px 0 6px;}
    .zonal-la-analysis-mean{font-size:18px;font-weight:900;color:#0c4a6e;line-height:1.1;}
    .zonal-la-analysis-band{margin:4px 0 2px;}
    .zonal-la-analysis-band .grade-badge{font-size:10px;padding:2px 6px;}
    .zonal-la-analysis-n{font-size:9px;color:#94a3b8;}
    .zonal-la-band-EE .zonal-la-analysis-mean{color:#065f46;}
    .zonal-la-band-ME .zonal-la-analysis-mean{color:#1d4ed8;}
    .zonal-la-band-AE .zonal-la-analysis-mean{color:#b45309;}
    .zonal-la-band-BE .zonal-la-analysis-mean{color:#b91c1c;}
  `;

  /** Nine zonal grand-total learning areas (grade mean, all streams). */
  const ZONAL_NINE_LAS = [
    { key: "engTot", label: "English", code: "ENG" },
    { key: "kisTot", label: "Kiswahili", code: "KIS" },
    { key: "maths", label: "Mathematics", code: "MAT" },
    { key: "isTot", label: "Integrated Science", code: "INT" },
    { key: "sst", label: "Social Studies", code: "SST" },
    { key: "cre", label: "CRE", code: "CRE" },
    { key: "agric", label: "Agriculture", code: "AGR" },
    { key: "ca", label: "Creative Arts", code: "CA" },
    { key: "pt", label: "Pre-Technical", code: "PT" }
  ];

  function computeZonalGradeLaAnalysis(rows, scoreOpts = {}) {
    const list = Array.isArray(rows) ? rows : [];
    const las = ZONAL_NINE_LAS.map((la) => {
      const vals = [];
      list.forEach((r) => {
        const s = zonalRowScores(r, scoreOpts);
        const v = zonalNumeric(s[la.key]);
        if (v != null) vals.push(v);
      });
      const mean = vals.length
        ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10
        : null;
      return {
        ...la,
        mean,
        band: mean != null ? band8FromScore(mean) : "—",
        n: vals.length
      };
    });
    const gradeMeanPcts = [];
    list.forEach((r) => {
      const t = zonalNumeric(zonalRowScores(r, scoreOpts).total);
      if (t != null) gradeMeanPcts.push(t);
    });
    const gradeMean = gradeMeanPcts.length
      ? Math.round((gradeMeanPcts.reduce((a, b) => a + b, 0) / gradeMeanPcts.length) * 10) / 10
      : null;
    return {
      las,
      gradeMean,
      gradeBand: gradeMean != null ? band8FromScore(gradeMean) : "—",
      learners: list.length,
      assessed: gradeMeanPcts.length
    };
  }

  function ensureZonalLaAnalysisCss() {
    if (typeof document === "undefined") return;
    if (document.getElementById("zonal-la-analysis-css")) return;
    const st = document.createElement("style");
    st.id = "zonal-la-analysis-css";
    st.textContent = ZONAL_SCRIPT_CSS;
    document.head.appendChild(st);
  }

  function renderZonalGradeLaAnalysisHtml(analysis, gradeLabel) {
    ensureZonalLaAnalysisCss();
    if (!analysis?.las?.length) {
      return "<p class=\"small-note\">Select a grade — learning-area means load from live moderation marks (all streams combined).</p>";
    }
    const cards = analysis.las.map((la) => {
      const meanTxt = la.mean != null ? `${la.mean}%` : "—";
      const bandFamily = la.band && la.band !== "—" ? la.band.slice(0, 2) : "";
      const bandCls = bandFamily ? ` zonal-la-band-${bandFamily}` : "";
      return `<div class="zonal-la-analysis-card${bandCls}">
        <div class="zonal-la-analysis-code">${esc(la.code)}</div>
        <div class="zonal-la-analysis-label">${esc(la.label)}</div>
        <div class="zonal-la-analysis-mean">${esc(meanTxt)}</div>
        <div class="zonal-la-analysis-band">${bandBadge(null, la.band)}</div>
        <div class="zonal-la-analysis-n">n=${la.n}</div>
      </div>`;
    }).join("");
    const gm = analysis.gradeMean != null ? `${analysis.gradeMean}%` : "—";
    return `<div class="zonal-la-analysis-wrap">
      <h4 class="zonal-la-analysis-title"><i class="fa fa-chart-bar"></i> ${esc(gradeLabel || "Grade")} — mean by learning area <span class="small-note">(all streams · linked to moderation)</span></h4>
      <div class="zonal-la-analysis-overall">Overall grade mean: <strong>${esc(gm)}</strong> ${bandBadge(null, analysis.gradeBand)} · ${analysis.assessed}/${analysis.learners} learners with totals</div>
      <div class="zonal-la-analysis-grid">${cards}</div>
    </div>`;
  }

  let g9MasterRegisterCache = null;
  let g9MasterRegisterPromise = null;
  let g9ZonalPdfAuthorityCache = null;
  let g9ZonalPdfAuthorityPromise = null;

  function normRegName(n) {
    return String(n || "").toUpperCase().replace(/[^A-Z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  }

  function loadG9ZonalPdfAuthority() {
    if (g9ZonalPdfAuthorityCache) return Promise.resolve(g9ZonalPdfAuthorityCache);
    if (g9ZonalPdfAuthorityPromise) return g9ZonalPdfAuthorityPromise;
    g9ZonalPdfAuthorityPromise = fetchJsonWithTimeout(`/data/g9-zonal-pdf-authority.json?v=${REV}`, 8000)
      .then((data) => {
        g9ZonalPdfAuthorityCache = data || null;
        return g9ZonalPdfAuthorityCache;
      });
    return g9ZonalPdfAuthorityPromise;
  }

  function loadG9MasterRegister() {
    if (g9MasterRegisterCache) return Promise.resolve(g9MasterRegisterCache);
    if (g9MasterRegisterPromise) return g9MasterRegisterPromise;
    g9MasterRegisterPromise = fetchJsonWithTimeout(`/data/g9-master-register-authority.json?v=${REV}`, 8000)
      .then((data) => {
        g9MasterRegisterCache = data || null;
        return g9MasterRegisterCache;
      });
    return g9MasterRegisterPromise;
  }

  function buildRegisterLookup(reg) {
    const byStreamNorm = {};
    const canonicalByNorm = {};
    if (!reg?.streams) return { byStreamNorm, canonicalByNorm };
    Object.entries(reg.streams).forEach(([stream, entries]) => {
      byStreamNorm[stream] = new Set();
      (entries || []).forEach((e) => {
        const n = normRegName(e.name);
        byStreamNorm[stream].add(n);
        canonicalByNorm[`${stream}|${n}`] = e.name;
      });
    });
    return { byStreamNorm, canonicalByNorm };
  }

  function normalizeMeritStreamLabel(s) {
    const t = String(s || "").trim();
    if (!t || /^all$|^—$|^-$/i.test(t)) return "";
    const map = { B: "Blue", O: "Orange", V: "Violet", Y: "Yellow" };
    if (t.length === 1 && map[t.toUpperCase()]) return map[t.toUpperCase()];
    const lower = t.toLowerCase();
    if (/^blue$/i.test(lower)) return "Blue";
    if (/^orange$/i.test(lower)) return "Orange";
    if (/^violet$/i.test(lower)) return "Violet";
    if (/^yellow$/i.test(lower)) return "Yellow";
    return t;
  }

  function zonalBatchDisplayNumber(batch = {}, opts = {}) {
    if (opts.batchDisplayCode) return String(opts.batchDisplayCode);
    const bj = batch.batch_json || {};
    if (bj.institution_batch_code) return String(bj.institution_batch_code);
    const bn = String(batch.batch_number || batch.exam_session || "").trim();
    if (/^042\/CS\/001-[A-Z]{1,3}-/i.test(bn)) return bn;
    const compact = bn.replace(/^.*\//, "").replace(/^042\/CS\/001-/, "");
    if (/ET-SEL-001/i.test(compact) || /ET-SEL-001/i.test(bn)) {
      return `042/CS/001-A-${compact.includes("ET-SEL") ? compact : "26-27-02-ET-SEL-001"}`;
    }
    return bn || "—";
  }

  function nameMatchScore(a, b) {
    const ta = normRegName(a).split(/\s+/).filter(Boolean);
    const tb = normRegName(b).split(/\s+/).filter(Boolean);
    if (!ta.length || !tb.length) return 0;
    if (normRegName(a) === normRegName(b)) return 1;
    const set = new Set(ta);
    let shared = 0;
    tb.forEach((t) => { if (set.has(t)) shared += 1; });
    let score = shared / Math.max(ta.length, tb.length);
    if (ta[ta.length - 1] === tb[tb.length - 1]) score += 0.1;
    if (ta[0] === tb[0]) score += 0.08;
    return Math.min(1, score);
  }

  function meritRowKey(row) {
    const id = row?.learner_id ?? row?.id;
    if (id != null && String(id).trim()) return `id:${id}`;
    const stream = normalizeMeritStreamLabel(row?.stream || row?.enrollment_stream || "");
    return `n:${String(stream).toLowerCase()}|${normRegName(row?.name)}`;
  }

  function dedupeMeritRowsForZonal(rows) {
    const best = new Map();
    for (const row of rows || []) {
      const key = meritRowKey(row);
      const prev = best.get(key);
      if (!prev) {
        best.set(key, row);
        continue;
      }
      const a = zonalNumeric(zonalRowScores(prev).total) ?? -1;
      const b = zonalNumeric(zonalRowScores(row).total) ?? -1;
      if (b > a) best.set(key, row);
    }
    return [...best.values()];
  }

  function indexMeritRowsForRegister(rows) {
    const byStreamName = new Map();
    const byName = new Map();
    const byId = new Map();
    for (const row of dedupeMeritRowsForZonal(rows)) {
      const stream = normalizeMeritStreamLabel(row.stream || row.enrollment_stream || "");
      const n = normRegName(row.name);
      if (!n) continue;
      if (stream) byStreamName.set(`${stream.toLowerCase()}|${n}`, row);
      if (!byName.has(n)) byName.set(n, row);
      const id = row.learner_id ?? row.id;
      if (id != null) byId.set(String(id), row);
    }
    return { byStreamName, byName, byId };
  }

  function findMeritRowForRegisterEntry(entry, index, stream, usedMerit) {
    const n = normRegName(entry.name);
    const tryRow = (row) => {
      if (!row) return null;
      const key = meritRowKey(row);
      if (usedMerit.has(key)) return null;
      return row;
    };
    let row = tryRow(index.byStreamName.get(`${String(stream).toLowerCase()}|${n}`));
    if (row) return row;
    row = tryRow(index.byName.get(n));
    if (row) {
      const candStream = normalizeMeritStreamLabel(row.stream);
      if (candStream && candStream.toLowerCase() !== String(stream).toLowerCase()) row = null;
    }
    if (row) return row;
    let best = null;
    let bestScore = 0;
    for (const [, candidate] of index.byStreamName) {
      const key = meritRowKey(candidate);
      if (usedMerit.has(key)) continue;
      const score = nameMatchScore(entry.name, candidate.name);
      const candStream = normalizeMeritStreamLabel(candidate.stream);
      if (candStream && candStream.toLowerCase() !== String(stream).toLowerCase()) continue;
      if (score > bestScore && score >= 0.92) {
        bestScore = score;
        best = candidate;
      }
    }
    return best;
  }

  function filterZonalRowsByMasterRegister(rows, reg, streamFilter) {
    if (!reg?.streams) return dedupeMeritRowsForZonal(rows || []);
    const streams = streamFilter && streamFilter !== "All"
      ? [normalizeMeritStreamLabel(streamFilter)]
      : ["Blue", "Orange", "Violet", "Yellow"];
    const index = indexMeritRowsForRegister(rows);
    const out = [];
    const seen = new Set();
    const usedMerit = new Set();
    for (const stream of streams) {
      for (const entry of reg.streams[stream] || []) {
        if (entry.status && String(entry.status).toLowerCase() !== "active") continue;
        const key = `${stream}|${normRegName(entry.name)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const row = findMeritRowForRegisterEntry(entry, index, stream, usedMerit);
        if (row) {
          usedMerit.add(meritRowKey(row));
          out.push({
            ...row,
            name: entry.name,
            stream: normalizeMeritStreamLabel(row.stream) || stream,
            lin: entry.lin,
            bc: entry.bc
          });
        } else {
          out.push({
            name: entry.name,
            stream,
            lin: entry.lin,
            bc: entry.bc,
            subjectScores: {},
            subject_scores: {},
            _registerOnly: true
          });
        }
      }
    }
    return out;
  }

  async function buildZonalAssessmentScriptHtmlAsync(reportData, opts = {}) {
    const [reg, pdfAuth, css] = await Promise.all([
      opts.masterRegister || loadG9MasterRegister().catch(() => null),
      opts.pdfAuthority !== undefined ? Promise.resolve(opts.pdfAuthority) : loadG9ZonalPdfAuthority().catch(() => null),
      loadMeritExportCss().catch(() => "")
    ]);
    return buildZonalAssessmentScriptHtml(reportData, {
      ...opts,
      masterRegister: reg,
      pdfAuthority: pdfAuth,
      inlineCss: `${css || ""}${ZONAL_SCRIPT_CSS}`
    });
  }

  function resolveJoelZonalSignatures(opts = {}) {
    const portalCtx = (typeof window !== "undefined" ? (window.portalContext || {}) : {});
    const principal = pickDisplayText(
      opts.principalName,
      portalCtx.principal_name,
      portalCtx.hoi_name,
      "Mrs. Veronica Otieno"
    );
    const dos = pickDisplayText(
      opts.dosName,
      portalCtx.dos_name,
      portalCtx.director_of_studies_name,
      "Mr. Seth Olila"
    );
    const deputy = pickDisplayText(opts.deputyName, "Mr. Frederick Okello");
    return { principal, dos, deputy };
  }

  function buildZonalTableHeadHtml() {
    return `<tr><th>No.</th><th>Name</th><th>Gender (B/G)</th><th>Eng PP1</th><th>Eng PP2</th><th class="zonal-la-total-h">Total %</th><th>Kisw PP1</th><th>Kisw PP2</th><th class="zonal-la-total-h">Total %</th><th>Maths</th><th>INT PP1</th><th>INT PP2</th><th class="zonal-la-total-h">Total %</th><th>SST</th><th>CRE</th><th>Agric</th><th>C.A's</th><th>Pre-Tec</th><th class="zonal-grand-total-h">Total</th></tr>`;
  }

  function buildZonalTableBodyRows(rows, scoreOpts, genderMap, startNo = 0) {
    return rows.map((r, i) => {
      const s = zonalRowScores(r, scoreOpts);
      const sparse = s.total == null;
      const rowCls = sparse ? ' class="zonal-row-sparse"' : "";
      return `<tr${rowCls}>
        <td>${startNo + i + 1}</td><td style="text-align:left;">${esc(normalizePersonNameUpper(r.name))}</td><td>${esc(zonalRowGender(r, genderMap, G9_GENDER_AUTHORITY))}</td>
        <td>${esc(s.eng1)}</td><td>${esc(s.eng2)}</td><td class="zonal-la-total">${esc(s.engTot)}</td>
        <td>${esc(s.kis1)}</td><td>${esc(s.kis2)}</td><td class="zonal-la-total">${esc(s.kisTot)}</td>
        <td>${esc(s.maths)}</td><td>${esc(s.is1)}</td><td>${esc(s.is2)}</td><td class="zonal-la-total">${esc(s.isTot)}</td>
        <td>${esc(s.sst)}</td><td>${esc(s.cre)}</td><td>${esc(s.agric)}</td><td>${esc(s.ca)}</td><td>${esc(s.pt)}</td>
        <td class="zonal-grand-total"><strong>${esc(s.total != null ? s.total : "—")}</strong></td>
      </tr>`;
    }).join("");
  }

  function buildZonalSignatureFooter(sigs) {
    return `<div class="zonal-sig-row">
      <div class="zonal-sig-cell"><div class="zonal-sig-line"></div><div class="zonal-sig-name">${esc(normalizePersonNameUpper(sigs.principal))}</div><div class="zonal-sig-role">Principal / HOI</div></div>
      <div class="zonal-sig-cell zonal-sig-center"><div class="zonal-sig-line"></div><div class="zonal-sig-name">${esc(normalizePersonNameUpper(sigs.dos))}</div><div class="zonal-sig-role">Director of Studies</div></div>
      <div class="zonal-sig-cell zonal-sig-right"><div class="zonal-sig-line"></div><div class="zonal-sig-name">${esc(normalizePersonNameUpper(sigs.deputy))}</div><div class="zonal-sig-role">Deputy Principal</div></div>
    </div>`;
  }

  function buildJoelZonalLetterheadHtml(inst, title, batchTitle) {
    const emailHtml = `<span class="zonal-email-lower">✉ ${esc(JOEL_OMINO_EMAIL_ZONAL)}</span>`;
    return `<div class="letterhead">
  ${logoHtml(inst)}
  <div class="lh-center">
    <div class="lh-school">${esc(inst.name)}</div>
    ${inst.motto ? `<div class="lh-motto">"${esc(inst.motto)}"</div>` : ""}
    <div class="lh-contacts"><span>📍 ${esc(inst.address)}</span><span>📞 ${esc(inst.phone)}</span>${emailHtml}<span>IMIS: ${esc(inst.imis)}</span></div>
    <div class="lh-doc-title"><div class="title-main">${esc(title)}</div><div class="lh-doc-sub zonal-subtitle-bold">${esc(batchTitle)}</div></div>
  </div>
</div>`;
  }

  function buildJoelZonalScriptDocumentHtml(opts) {
    const inst = resolveLetterheadInstitution(opts);
    inst.email = JOEL_OMINO_EMAIL_ZONAL;
    const title = String(opts.title || "ZONAL ASSESSMENT SCRIPT");
    const batchTitle = String(opts.batchTitle || opts.subtitle || "");
    const rows = opts.rows || [];
    const scoreOpts = opts.scoreOpts || {};
    const genderMap = opts.genderMap || {};
    const sigs = resolveJoelZonalSignatures(opts);
    const batchNo = opts.batchNo || "—";
    const sessionLabel = opts.sessionLabel || "End Term Summative";
    const gradeMean = opts.gradeMean ?? 0;
    const inlineCss = typeof opts.inlineCss === "string" ? opts.inlineCss : "";
    const perPage = ZONAL_ROWS_PER_PAGE;
    const totalPages = Math.max(1, Math.ceil(rows.length / perPage));
    const metaBlock = `<div class="zonal-meta-center"><strong>Batch:</strong> ${esc(batchNo)} · <strong>Session:</strong> ${esc(sessionLabel)}<br><strong>Grade mean:</strong> ${gradeMean}% · <strong>Learners:</strong> ${rows.length}</div>`;
    const pages = [];
    for (let p = 0; p < totalPages; p += 1) {
      const slice = rows.slice(p * perPage, (p + 1) * perPage);
      const isFirst = p === 0;
      const isLast = p === totalPages - 1;
      const head = isFirst ? buildJoelZonalLetterheadHtml(inst, title, batchTitle) : `<div class="zonal-batch-title">${esc(batchTitle)}</div>`;
      const table = `<table class="iml-merit-table zonal-script-table"><thead>${buildZonalTableHeadHtml()}</thead><tbody>${buildZonalTableBodyRows(slice, scoreOpts, genderMap, p * perPage)}</tbody></table>`;
      const footer = isLast ? `${metaBlock}${buildZonalSignatureFooter(sigs)}` : "";
      const pageNum = `<div class="zonal-page-num">${p + 1} / ${totalPages}</div>`;
      const breakCls = isLast ? "" : " zonal-page-break";
      pages.push(`<div class="iml-page imis-doc-page zonal-script-page${breakCls}"><div class="page">${head}<div class="imis-doc-body">${table}${footer}${pageNum}</div></div></div>`);
    }
    const docCss = `@page{size:landscape;margin:8mm 8mm 10mm 8mm}`
      + `.imis-doc-body{padding:14px 20px 10px;font-family:'Inter',Segoe UI,sans-serif;color:#0d1b2e}`;
    const styleBlock = inlineCss ? `<style>${inlineCss}</style>` : `<link rel="stylesheet" href="${CSS_HREF}?v=${REV}">`;
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(title)}</title>${styleBlock}<style>${docCss}</style></head><body>${pages.join("")}</body></html>`;
  }

  function buildZonalAssessmentScriptHtml(reportData, opts = {}) {
    const inst = resolveLetterheadInstitution({
      institution: {
        ...(opts.institution || reportData?.institution || {}),
        isJoel: opts.institution?.isJoel ?? reportData?.institution?.isJoel
      }
    });
    const batch = opts.batch || {};
    const genderMap = opts.genderMap || {};
    const pdfAuthority = opts.pdfAuthority || null;
    const scoreOpts = { pdfAuthority };
    const targetGradeNum = gradeNumFromLabel(opts.grade || "Grade 9");
    const section = (reportData?.fullMeritByGrade || []).find((s) => gradeNumFromLabel(s.grade) === targetGradeNum)
      || (reportData?.fullMeritByGrade || [])[0];
    let rawRows = section?.rows || [];
    if (opts.masterRegister && targetGradeNum === 9) {
      rawRows = filterZonalRowsByMasterRegister(rawRows.slice(), opts.masterRegister, opts.stream || "All");
    }
    const rankedRows = zonalSortRows(rawRows, scoreOpts);
    const rows = rankedRows.filter((r) => zonalRowScores(r, scoreOpts).total != null).concat(
      rankedRows.filter((r) => zonalRowScores(r, scoreOpts).total == null)
    );
    const meanPcts = rows.map((r) => {
      const s = zonalRowScores(r, scoreOpts);
      const t = zonalNumeric(s.total);
      return t != null && t > 0 ? Math.round((t / 9) * 10) / 10 : Number(r.pct ?? r.mean);
    }).filter((n) => Number.isFinite(n) && n > 0);
    const gradeMean = meanPcts.length ? (Math.round((meanPcts.reduce((a, b) => a + b, 0) / meanPcts.length) * 10) / 10) : 0;
    const gradeLabel = String(section?.grade || opts.grade || "Grade 9").replace(/\s*—\s*ALL LEARNERS/i, "").trim();
    const batchNo = zonalBatchDisplayNumber(batch, opts);
    const sessionLabel = zonalSessionLabel(batch);
    const batchTitle = `${batchNo} · ${sessionLabel}`.toUpperCase();
    const isJoel = Boolean(inst.isJoel);
    if (isJoel) {
      return buildJoelZonalScriptDocumentHtml({
        ...opts,
        institution: inst,
        title: `ZONAL ASSESSMENT SCRIPT — ${String(gradeLabel).toUpperCase()} — ALL LEARNERS`,
        batchTitle,
        batchNo,
        sessionLabel,
        gradeMean,
        rows,
        scoreOpts,
        genderMap,
        inlineCss: (typeof opts.inlineCss === "string" ? opts.inlineCss : "") + ZONAL_SCRIPT_CSS
      });
    }
    const bodyRows = rows.map((r, i) => {
      const s = zonalRowScores(r, scoreOpts);
      const sparse = s.total == null;
      const rowCls = sparse ? ' class="zonal-row-sparse"' : "";
      return `<tr${rowCls}>
        <td>${i + 1}</td><td style="text-align:left;">${esc(normalizePersonNameUpper(r.name))}</td><td>${esc(zonalRowGender(r, genderMap, G9_GENDER_AUTHORITY))}</td>
        <td>${esc(s.eng1)}</td><td>${esc(s.eng2)}</td><td class="zonal-la-total">${esc(s.engTot)}</td>
        <td>${esc(s.kis1)}</td><td>${esc(s.kis2)}</td><td class="zonal-la-total">${esc(s.kisTot)}</td>
        <td>${esc(s.maths)}</td><td>${esc(s.is1)}</td><td>${esc(s.is2)}</td><td class="zonal-la-total">${esc(s.isTot)}</td>
        <td>${esc(s.sst)}</td><td>${esc(s.cre)}</td><td>${esc(s.agric)}</td><td>${esc(s.ca)}</td><td>${esc(s.pt)}</td>
        <td class="zonal-grand-total"><strong>${esc(s.total != null ? s.total : "—")}</strong></td>
      </tr>`;
    }).join("");
    const table = `<table class="iml-merit-table zonal-script-table"><thead>
      ${buildZonalTableHeadHtml()}
    </thead><tbody>${bodyRows}</tbody></table>
    <div class="zonal-meta-center"><strong>Batch:</strong> ${esc(batchNo)} · <strong>Session:</strong> ${esc(sessionLabel)}<br><strong>Grade mean:</strong> ${gradeMean}% · <strong>Learners:</strong> ${rows.length}</div>`;
    return buildLetterheadDocumentHtml({
      institution: inst,
      title: `ZONAL ASSESSMENT SCRIPT — ${String(gradeLabel).toUpperCase()} — ALL LEARNERS`,
      subtitle: batchTitle,
      bodyHtml: table,
      orientation: "landscape",
      inlineCss: (typeof opts.inlineCss === "string" ? opts.inlineCss : "") + ZONAL_SCRIPT_CSS
    });
  }

  function printHtmlDocument(html, title) {
    return printHtmlViaIframe(html, String(title || "IMIS Report"), { waitMs: 700 });
  }

  async function downloadHtmlAsPdf(html, filename, opts = {}) {
    const safeName = sanitizeExportFilename(String(filename || "report.pdf"));
    const preferServer = opts.preferServerPdf !== false;
    if (preferServer) {
      try {
        const token = global.localStorage?.getItem("token") || global.sessionStorage?.getItem("token");
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), Number(opts.timeoutMs || 120000)) : null;
        const res = await fetch("/api/exam-engine/workflow/merit-report/pdf-from-json", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: token ? `Bearer ${token}` : ""
          },
          body: JSON.stringify({
            html,
            filename: safeName.replace(/\.pdf$/i, ""),
            landscape: Boolean(opts.landscape)
          }),
          signal: controller?.signal
        });
        if (timer) clearTimeout(timer);
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || err.message || `PDF download failed (${res.status})`);
        }
        const blob = await res.blob();
        downloadBlob(blob, safeName);
        return true;
      } catch (serverErr) {
        if (opts.preferServerPdf === true) throw serverErr;
      }
    }
    return downloadPdfClient(html, safeName, opts);
  }

  function downloadZonalScriptExcel(reportData, opts = {}) {
    const targetGradeNum = gradeNumFromLabel(opts.grade || "Grade 9");
    const section = (reportData?.fullMeritByGrade || []).find((s) => gradeNumFromLabel(s.grade) === targetGradeNum)
      || (reportData?.fullMeritByGrade || [])[0];
    let rawRows = section?.rows || [];
    if (opts.masterRegister && targetGradeNum === 9) {
      rawRows = filterZonalRowsByMasterRegister(rawRows.slice(), opts.masterRegister, opts.stream || "All");
    }
    const rows = zonalSortRows(rawRows);
    const headers = ["No.", "Name", "Gender (B/G)", "Eng PP1", "Eng PP2", "Eng Total %", "Kisw PP1", "Kisw PP2", "Kisw Total %", "Maths", "INT PP1", "INT PP2", "INT Total %", "SST", "CRE", "Agric", "C.A's", "Pre-Tec", "Total"];
    const bodyRows = rows.map((r, i) => {
      const s = zonalRowScores(r);
      return `<tr><td>${i + 1}</td><td>${esc(r.name || "")}</td><td>${esc(zonalRowGender(r, opts.genderMap || {}))}</td>`
        + `<td>${esc(s.eng1)}</td><td>${esc(s.eng2)}</td><td>${esc(s.engTot)}</td>`
        + `<td>${esc(s.kis1)}</td><td>${esc(s.kis2)}</td><td>${esc(s.kisTot)}</td>`
        + `<td>${esc(s.maths)}</td><td>${esc(s.is1)}</td><td>${esc(s.is2)}</td><td>${esc(s.isTot)}</td>`
        + `<td>${esc(s.sst)}</td><td>${esc(s.cre)}</td><td>${esc(s.agric)}</td><td>${esc(s.ca)}</td><td>${esc(s.pt)}</td>`
        + `<td>${esc(s.total != null ? s.total : "—")}</td></tr>`;
    }).join("");
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body><table border="1"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${bodyRows}</tbody></table></body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8" });
    const fname = sanitizeExportFilename(`zonal-assessment-${String(opts.grade || "grade9").replace(/\s+/g, "-").toLowerCase()}.xls`);
    downloadBlob(blob, fname);
    return true;
  }

  global.IMIS_MERIT_REPORT = {
    REV,
    institutionUsesRealStreams,
    buildPerformancePerLevelForGrade,
    buildTopBestPerLearningAreaForGrade,
    renderTopBestPerLearningArea,
    buildZonalAssessmentScriptHtml,
    buildZonalAssessmentScriptHtmlAsync,
    loadG9MasterRegister,
    loadG9ZonalPdfAuthority,
    filterZonalRowsByMasterRegister,
    downloadZonalScriptExcel,
    zonalRowScores,
    computeZonalGradeLaAnalysis,
    renderZonalGradeLaAnalysisHtml,
    ZONAL_NINE_LAS,
    zonalRowGender,
    normalizeGenderBG,
    G9_GENDER_AUTHORITY,
    printHtmlDocument,
    downloadHtmlAsPdf,
    meritListKindTitle,
    filterByGradeStream,
    rebuildTopPerformersFromFullSections,
    recomputeFilteredReportStats,
    resolveModerationLaScore,
    expandJoelSubjectScores,
    joelColumnGroupsForGrade,
    activeJoelGroupsForGrade,
    filterJoelColumnGroupsByMarks,
    joelGroupDisplayValue,
    joelAliasMapForGrade,
    pickSubjectScore,
    pickJoelMeritColumnScore,
    classifyMeritLaValue,
    parentLaStatusFromSubjectScores,
    computeJoelMeritTotals,
    roundMean,
    rowPctEligibleForMean,
    entryPctEligibleForMean,
    buildSsdDemoData,
    buildFromMeritListJson,
    meritListReportBuildOpts,
    mergePriorMeritMeta,
    buildFromWorkflowContext,
    normalizeMeritReportForDisplay,
    resolveMeritSignatures,
    resolveMeritTeachers,
    meritStreamAbbrev,
    meritEnrollmentKey,
    countMeritRegisterByGradeStream,
    enrollmentMapHasData,
    lookupEnrollmentMapCount,
    registeredOnNominalRollForKey,
    mergeMeritReportEnrollment,
    pickInstitutionEnrollmentMap,
    renderMeritPage,
    fitMarksOnlyNameColumns,
    renderDocument,
    buildLetterheadDocumentHtml,
    openDocumentPrint,
    downloadDocumentPdf,
    loadMeritExportCss,
    downloadPdfClient,
    wireMeritAnalytics,
    openPrint,
    downloadPdf,
    preloadPdfExport,
    registerMeritDocumentSerial,
    scheduleMeritSerialHydration,
    patchMeritSerialInDom,
    prefetchMeritClientMeta,
    fetchQrDataUrlFromServer,
    applyQrFallbackAsync,
    bandFromScore,
    band8FromScore,
    bandBadge
  };
})(typeof window !== "undefined" ? window : global);
