/**
 * IMIS Grade Merit List Analytics — appended below each grade merit table.
 * Does NOT modify merit list tables, rankings, or calculations.
 */
(function (global) {
  const REV = "rev683-analytics-v46-merit-enrollment-serial-audit";

  function genderCode(g) {
    const s = String(g || "").trim().toUpperCase();
    if (!s) return "";
    if (s.startsWith("M") || s === "BOY" || s === "BOYS") return "M";
    if (s.startsWith("F") || s === "GIRL" || s === "GIRLS") return "F";
    return "";
  }

  function esc(t) {
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }

  function r1(x) {
    return Number.isFinite(x) ? Math.round(x * 10) / 10 : x;
  }

  function r2(x) {
    return Number.isFinite(x) ? Math.round(x * 100) / 100 : x;
  }

  function roundMean(x) { return r2(x); }

  function scoreNum(s) {
    if (s == null || s === "") return null;
    if (typeof s === "number") return Number.isNaN(s) ? null : s;
    if (typeof s === "object") {
      const raw = s.marks != null ? s.marks : (s.display != null ? s.display : s.value);
      const v = Number(raw);
      return Number.isNaN(v) ? null : v;
    }
    const u = String(s).trim().toUpperCase();
    if (u === "X" || u === "Y") return null;
    const v = Number(s);
    return Number.isNaN(v) ? null : v;
  }

  function pctOf(row) {
    return scoreNum(row?.pct != null ? row.pct : row?.mean);
  }

  function bandOfPct(p) {
    const n = Number(p);
    if (!Number.isFinite(n)) return null;
    if (n >= 75) return "EE";
    if (n >= 50) return "ME";
    if (n >= 25) return "AE";
    return "BE";
  }

  function band8OfPct(p) {
    const n = Number(p);
    if (!Number.isFinite(n)) return null;
    if (n >= 90) return "EE1";
    if (n >= 80) return "EE2";
    if (n >= 65) return "ME1";
    if (n >= 50) return "ME2";
    if (n >= 40) return "AE1";
    if (n >= 25) return "AE2";
    if (n >= 15) return "BE1";
    return "BE2";
  }

  function statList(nums) {
    const a = (nums || []).filter((n) => Number.isFinite(n));
    if (!a.length) return null;
    const sum = a.reduce((x, y) => x + y, 0);
    const mean = sum / a.length;
    const sorted = [...a].sort((x, y) => x - y);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    const variance = a.reduce((x, y) => x + (y - mean) ** 2, 0) / a.length;
    const freq = new Map();
    let mode = null;
    let best = 0;
    a.forEach((v) => {
      const c = (freq.get(v) || 0) + 1;
      freq.set(v, c);
      if (c > best) { best = c; mode = v; }
    });
    return {
      n: a.length, mean, high: Math.max(...a), low: Math.min(...a),
      median, mode, std: Math.sqrt(variance), variance
    };
  }

  function gradeNumFromLabel(label) {
    const m = String(label || "").match(/(\d+)/);
    return m ? Number(m[1]) : 0;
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

  function joelColumnGroupsForGrade(grade) {
    const n = gradeNumFromLabel(grade);
    if (n >= 7) return JOEL_JS_COLUMN_GROUPS;
    if (n >= 4) return JOEL_UPPER_PRIMARY_COLUMN_GROUPS;
    if (n >= 1) return JOEL_LOWER_PRIMARY_COLUMN_GROUPS;
    return JOEL_JS_COLUMN_GROUPS;
  }

  /** Classify a merit cell: missing (-/empty), not_done (X), cancelled (Y), or numeric. */
  function classifyScore(raw) {
    if (raw == null) return "missing";
    if (typeof raw === "object") {
      const code = String(raw.special_code || raw.specialCode || "").trim().toUpperCase();
      if (code === "X") return "not_done";
      if (code === "Y") return "cancelled";
      const inner = raw.marks ?? raw.display ?? raw.value;
      if (inner != null && inner !== "") return classifyScore(inner);
      return "missing";
    }
    const s = String(raw).trim();
    if (!s || s === "-" || s === "\u2014" || /^n\/a$/i.test(s)) return "missing";
    const u = s.toUpperCase();
    if (u === "X") return "not_done";
    if (u === "Y") return "cancelled";
    if (typeof raw === "number" && !Number.isNaN(raw)) return "numeric";
    const n = Number(s.replace(/%/g, ""));
    if (Number.isFinite(n)) return "numeric";
    return "missing";
  }

  function gradeKeyFromLabel(gradeLabel) {
    const m = String(gradeLabel || "").match(/grade\s*(\d+)/i);
    return m ? `Grade ${m[1]}` : String(gradeLabel || "").replace(/\s*[\u2014-].*$/, "").trim();
  }

  function resolveParentJoelGroup(group) {
    return {
      label: group.parentLabel,
      cols: (group.cols || []).map((c) => ({
        label: c.label,
        total: Boolean(c.total),
        single: Boolean(c.single)
      }))
    };
  }

  function parentLaStatusFromScoreCells(cells, group) {
    if (group.totalIndex != null && cells[group.totalIndex] != null) {
      return classifyScore(cells[group.totalIndex].value);
    }
    const kinds = (group.partIndices?.length ? group.partIndices : group.allIndices)
      .map((i) => classifyScore(cells[i]?.value));
    if (kinds.includes("cancelled")) return "cancelled";
    if (kinds.length && kinds.every((k) => k === "not_done")) return "not_done";
    if (kinds.includes("missing")) return "missing";
    if (kinds.includes("numeric")) return "numeric";
    if (kinds.includes("not_done")) return "not_done";
    return "missing";
  }

  function parentLaStatus(row, group, gradeLabel) {
    if (row?.scoreCells?.length) {
      return parentLaStatusFromScoreCells(row.scoreCells, group);
    }
    const MR = global.IMIS_MERIT_REPORT;
    const grade = gradeKeyFromLabel(gradeLabel);
    if (row?.subjectScores && MR?.parentLaStatusFromSubjectScores) {
      return MR.parentLaStatusFromSubjectScores(row.subjectScores, resolveParentJoelGroup(group), grade);
    }
    const sc = row?.scores || [];
    if (group.totalIndex != null) return classifyScore(sc[group.totalIndex]);
    const kinds = group.allIndices.map((i) => classifyScore(sc[i]));
    if (kinds.includes("missing")) return "missing";
    if (kinds.includes("not_done")) return "not_done";
    if (kinds.includes("cancelled")) return "cancelled";
    if (kinds.includes("numeric")) return "numeric";
    return "missing";
  }

  function resolveParentGroups(gradeLabel, laLabels, ctx) {
    const groups = ctx.laColumnGroups?.length ? ctx.laColumnGroups : null;
    const useJoel = groups || (laLabels.some((l) => /^(GRM|COMP|TOT|LUG|INS|JUM)$/i.test(String(l))));
    const src = groups || (useJoel ? joelColumnGroupsForGrade(gradeLabel) : null);
    if (src?.length) {
      let idx = 0;
      return src.map((g) => {
        const cols = g.cols.map((c) => ({ ...c, index: idx++ }));
        const totalCol = cols.find((c) => c.total);
        const singleCol = cols.length === 1 ? cols[0] : null;
        return {
          parentLabel: g.label,
          isComposite: cols.length > 1 && !singleCol,
          cols,
          totalIndex: totalCol ? totalCol.index : (singleCol ? singleCol.index : null),
          partIndices: cols.filter((c) => !c.total).map((c) => c.index),
          allIndices: cols.map((c) => c.index)
        };
      });
    }
    return (laLabels || []).map((label, i) => ({
      parentLabel: label,
      isComposite: false,
      cols: [{ label, index: i }],
      totalIndex: i,
      partIndices: [i],
      allIndices: [i]
    }));
  }

  function parentMarkNumeric(scores, group, row, gradeLabel) {
    if (row?.scoreCells?.length && group.totalIndex != null) {
      const val = row.scoreCells[group.totalIndex]?.value;
      if (classifyScore(val) === "numeric") return scoreNum(val);
      return null;
    }
    const MR = global.IMIS_MERIT_REPORT;
    const grade = gradeKeyFromLabel(gradeLabel);
    if (row?.subjectScores && MR?.joelGroupDisplayValue && MR?.expandJoelSubjectScores) {
      const expanded = MR.expandJoelSubjectScores(row.subjectScores, grade, { inferParts: false });
      const val = MR.joelGroupDisplayValue(expanded, resolveParentJoelGroup(group), grade, row.subjectScores || {});
      if (classifyScore(val) === "numeric") return scoreNum(val);
      return null;
    }
    const sc = scores || [];
    if (group.totalIndex != null) {
      const raw = sc[group.totalIndex];
      if (classifyScore(raw) === "numeric") return scoreNum(raw);
      return null;
    }
    const nums = group.partIndices
      .map((i) => sc[i])
      .filter((raw) => classifyScore(raw) === "numeric")
      .map((raw) => scoreNum(raw))
      .filter((n) => n != null);
    if (!nums.length) return null;
    return r1(nums.reduce((a, b) => a + b, 0) / nums.length);
  }

  function countGroupMarks(rows, group, gradeLabel) {
    const counts = { missing: 0, not_done: 0, cancelled: 0, numeric: 0 };
    rows.forEach((row) => {
      const kind = parentLaStatus(row, group, gradeLabel);
      if (counts[kind] != null) counts[kind] += 1;
    });
    return counts;
  }

  function rowParentMissing(row, group, gradeLabel) {
    return parentLaStatus(row, group, gradeLabel) === "missing";
  }

  function teacherLabelForParent(parentLabel) {
    const p = String(parentLabel || "").toUpperCase();
    if (p.startsWith("ENG") || p === "LITERACY") return "English";
    if (p.startsWith("KIS") || p.startsWith("KSW") || p === "KIS ACT") return "Kiswahili";
    if (p.includes("MAT")) return "Mathematics";
    if (p.includes("INTS") || p.includes("SCI")) return "Science";
    if (p.includes("SST")) return "Social Studies";
    if (p.includes("AGRIC")) return "Agriculture";
    if (p.includes("CRE") || p === "RE") return "Religious Education";
    if (p.includes("CA") || p.includes("C/A")) return "Creative Arts";
    if (p.includes("PT")) return "Pre-Technical";
    return parentLabel;
  }

  function perfClass(mean) {
    if (mean >= 75) return "iml-ac-perf-excellent";
    if (mean >= 50) return "iml-ac-perf-good";
    if (mean >= 25) return "iml-ac-perf-average";
    return "iml-ac-perf-weak";
  }

  function trendHtml(delta, suffix = "%") {
    if (delta == null || !Number.isFinite(delta)) return '<span class="iml-analytics-card-trend flat">—</span>';
    if (Math.abs(delta) < 0.05) return '<span class="iml-analytics-card-trend flat">Stable</span>';
    const cls = delta > 0 ? "up" : "down";
    const arrow = delta > 0 ? "▲" : "▼";
    return `<span class="iml-analytics-card-trend ${cls}">${arrow} ${Math.abs(r1(delta))}${suffix}</span>`;
  }

  function sparkline(values) {
    const vals = (values || []).filter((v) => Number.isFinite(v));
    if (!vals.length) return "";
    const max = Math.max(...vals, 1);
    return `<span class="iml-ac-spark">${vals.map((v) =>
      `<span style="height:${Math.max(2, Math.round((v / max) * 14))}px"></span>`
    ).join("")}</span>`;
  }

  function card(opts) {
    const {
      icon = "fa-chart-simple", title, value, htmlValue = null, trend = "", color = "blue",
      tooltip = "", clickable = false, animate = true
    } = opts;
    const plainVal = htmlValue == null ? String(value ?? "") : String(value ?? "");
    const animAttr = animate && htmlValue == null
      ? ' data-iml-ac-count="' + esc(plainVal.replace(/[^\d.-]/g, "") || "0") + '"'
      : "";
    const valueInner = htmlValue != null ? htmlValue : esc(value);
    return `<div class="iml-analytics-card iml-analytics-card--${color}${clickable ? " is-clickable" : ""}${htmlValue ? " iml-analytics-card--chart" : ""}" title="${esc(tooltip || title)}"${animAttr}>
      <div class="iml-analytics-card-icon"><i class="fa-solid ${icon}" aria-hidden="true"></i></div>
      <div class="iml-analytics-card-title">${esc(title)}</div>
      <div class="iml-analytics-card-value">${valueInner}</div>
      ${trend || ""}
    </div>`;
  }

  function cardsGrid(items) {
    return `<div class="iml-analytics-cards">${items.join("")}</div>`;
  }

  function section(title, icon, body) {
    if (!body) return "";
    return `<div class="iml-analytics-section">
      <h4 class="iml-analytics-section-title"><i class="fa-solid ${icon}" aria-hidden="true"></i> ${esc(title)}</h4>
      ${body}
    </div>`;
  }

  function table(headers, rows) {
    if (!rows?.length) return "";
    return `<div class="iml-analytics-table-wrap"><table class="iml-analytics-table"><thead><tr>
      ${headers.map((h) => `<th>${esc(h)}</th>`).join("")}
    </tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  }

  function matchTeacherForLa(teachers, laName, gradeLabel) {
    const la = String(laName || "").toLowerCase();
    const gNum = gradeNumFromLabel(gradeLabel);
    const subjects = teachers?.subjects || [];
    for (const block of subjects) {
      if (block.isClass) continue;
      const title = String(block.title || "").toLowerCase();
      const laHit = la.includes("math") && title.includes("math")
        || la.includes("english") && title.includes("english")
        || la.includes("kiswahili") && title.includes("kiswahili")
        || la.includes("science") && title.includes("science")
        || la.includes("social") && title.includes("social")
        || la.includes("agric") && title.includes("agric")
        || la.includes("creative") && title.includes("creative")
        || la.includes("pre-technical") && title.includes("pre-technical")
        || la.includes("religious") && (title.includes("cre") || title.includes("ire") || title.includes("hre"));
      if (!laHit) continue;
      const row = (block.rows || []).find((r) => {
        const grades = String(r.grades || "");
        if (/gr\.?\s*1[–-]3/i.test(grades) && gNum >= 1 && gNum <= 3) return true;
        if (/gr\.?\s*4[–-]6/i.test(grades) && gNum >= 4 && gNum <= 6) return true;
        if (/gr\.?\s*7[–-]9/i.test(grades) && gNum >= 7 && gNum <= 9) return true;
        return /all/i.test(grades);
      });
      if (row?.name) return row.name;
    }
    return "—";
  }

  function pearsonCorrelation(xs, ys) {
    const n = Math.min(xs.length, ys.length);
    if (n < 5) return null;
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0;
    let dx = 0;
    let dy = 0;
    for (let i = 0; i < n; i += 1) {
      num += (xs[i] - mx) * (ys[i] - my);
      dx += (xs[i] - mx) ** 2;
      dy += (ys[i] - my) ** 2;
    }
    const den = Math.sqrt(dx * dy);
    return den ? r2(num / den) : null;
  }

  function computeSubjectCorrelations(rows, laStats, gradeLabel, threshold = 0.45) {
    const las = (laStats || []).filter((la) => la.mean != null && la.group);
    const out = [];
    for (let i = 0; i < las.length; i += 1) {
      for (let j = i + 1; j < las.length; j += 1) {
        const la1 = las[i];
        const la2 = las[j];
        const pairs = rows.map((r) => {
          const m1 = parentMarkNumeric(r.scores, la1.group, r, gradeLabel);
          const m2 = parentMarkNumeric(r.scores, la2.group, r, gradeLabel);
          return m1 != null && m2 != null ? [m1, m2] : null;
        }).filter(Boolean);
        if (pairs.length < 5) continue;
        const corr = pearsonCorrelation(pairs.map((p) => p[0]), pairs.map((p) => p[1]));
        if (corr == null || Math.abs(corr) < threshold) continue;
        out.push({
          la1: la1.label,
          la2: la2.label,
          correlation: corr,
          learners: pairs.length,
          note: corr >= 0
            ? "Strong joint performance — learners who excel in one area tend to excel in the other."
            : "Inverse pattern — high performance in one area may coincide with weaker performance in the other."
        });
      }
    }
    return out.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
  }

  function computeStrandCompetency(rows, parentGroups, gradeLabel) {
    return (parentGroups || []).map((group) => {
      const marks = rows
        .map((r) => parentMarkNumeric(r.scores, group, r, gradeLabel))
        .filter((m) => m != null);
      if (!marks.length) return null;
      const mean = roundMean(marks.reduce((a, b) => a + b, 0) / marks.length);
      return {
        learning_area: group.parentLabel,
        strand: group.parentLabel,
        mean_pct: mean,
        band_label: bandOfPct(mean),
        aggregate_note: `${marks.length} learner(s) assessed in this learning area`
      };
    }).filter(Boolean);
  }

  function buildModel(gradeLabel, ctx) {
    const rows = (ctx.rows || []).slice();
    const laLabels = (ctx.laLabels || []).filter(Boolean);
    const parentGroups = resolveParentGroups(gradeLabel, laLabels, ctx);
    const parentLaCount = parentGroups.length;
    const present = rows.filter((r) => Number.isFinite(pctOf(r)) && pctOf(r) > 0);
    const pcts = present.map(pctOf);
    const stat = statList(pcts);
    const boys = rows.filter((r) => genderCode(r.gender) === "M");
    const girls = rows.filter((r) => genderCode(r.gender) === "F");
    const streams = [...new Set(rows.map((r) => String(r.stream || "").trim()).filter(Boolean))];
    const complete = rows.filter((r) =>
      parentGroups.every((g) => !rowParentMissing(r, g, gradeLabel))
    ).length;
    const gNum = gradeNumFromLabel(gradeLabel);
    const gradeMeans = (ctx.allGradeMeans || []).slice().sort((a, b) => b.mean - a.mean);
    const rankIdx = gradeMeans.findIndex((g) => g.gNum === gNum);
    const meanPct = stat ? roundMean(stat.mean) : (ctx.computedMean != null ? ctx.computedMean : null);
    const prevMean = ctx.previousMean != null ? Number(ctx.previousMean) : null;
    const improvement = prevMean != null && meanPct != null ? r1(meanPct - prevMean) : null;

    const streamStats = streams.map((stream) => {
      const sRows = rows.filter((r) => String(r.stream || "").trim() === stream);
      const sPcts = sRows.map(pctOf).filter((p) => Number.isFinite(p) && p > 0);
      const st = statList(sPcts);
      const pass = sPcts.filter((p) => p >= 50).length;
      const sComplete = sRows.filter((r) =>
        parentGroups.every((g) => !rowParentMissing(r, g, gradeLabel))
      ).length;
      return {
        stream, learners: sRows.length, mean: st ? roundMean(st.mean) : null,
        high: st ? r1(st.high) : null, low: st ? r1(st.low) : null,
        passRate: st ? r1((pass / st.n) * 100) : null,
        complete: sComplete
      };
    }).sort((a, b) => (b.mean || 0) - (a.mean || 0));

    const laStats = parentGroups.map((group) => {
      const numericMarks = rows.map((r) => parentMarkNumeric(r.scores, group, r, gradeLabel));
      const presentMarks = numericMarks.filter((m) => m != null);
      const counts = countGroupMarks(rows, group, gradeLabel);
      const st = statList(presentMarks);
      const pass = presentMarks.filter((m) => m >= 50).length;
      const teacherKey = teacherLabelForParent(group.parentLabel);
      const prev = ctx.previousLaMeans?.[group.parentLabel];
      const diff = st && prev != null ? r1(st.mean - Number(prev)) : null;
      return {
        label: group.parentLabel,
        isComposite: group.isComposite,
        teacher: matchTeacherForLa(ctx.teachers, teacherKey, gradeLabel),
        missing: counts.missing,
        notDone: counts.not_done,
        cancelled: counts.cancelled,
        entered: counts.numeric + counts.not_done + counts.cancelled,
        n: st?.n || 0,
        mean: st ? roundMean(st.mean) : null,
        high: st ? r1(st.high) : null,
        low: st ? r1(st.low) : null,
        passRate: st ? r1((pass / st.n) * 100) : null,
        prevMean: prev != null ? r1(Number(prev)) : null,
        diff,
        status: st ? bandOfPct(st.mean) : "\u2014",
        group
      };
    });

    const rankedLas = laStats.filter((x) => x.mean != null).slice().sort((a, b) => b.mean - a.mean);
    const bestLa = rankedLas[0] || null;
    const weakLa = rankedLas.length ? rankedLas[rankedLas.length - 1] : null;
    const bestStream = streamStats[0] || null;
    const weakStream = streamStats.length ? streamStats[streamStats.length - 1] : null;

    const bands = { EE: 0, ME: 0, AE: 0, BE: 0 };
    const bands8 = { EE1: 0, EE2: 0, ME1: 0, ME2: 0, AE1: 0, AE2: 0, BE1: 0, BE2: 0 };
    present.forEach((r) => {
      const p = pctOf(r);
      const b = bandOfPct(p);
      if (b) bands[b] += 1;
      const b8 = band8OfPct(p);
      if (b8) bands8[b8] += 1;
    });

    const genderStats = (code) => {
      const g = present.filter((r) => genderCode(r.gender) === code);
      if (!g.length) return null;
      const gp = g.map(pctOf);
      const st = statList(gp);
      const pass = gp.filter((p) => p >= 50).length;
      return {
        count: g.length, mean: roundMean(st.mean), passRate: r1((pass / g.length) * 100)
      };
    };

    const boysStat = genderStats("M");
    const girlsStat = genderStats("F");
    const markTotals = laStats.reduce((acc, la) => {
      acc.missing += la.missing;
      acc.not_done += la.notDone;
      acc.cancelled += la.cancelled;
      return acc;
    }, { missing: 0, not_done: 0, cancelled: 0 });
    const teachersSubmitted = laStats.filter((x) => x.missing === 0).length;
    const teachersPending = laStats.filter((x) => x.missing > 0).length;
    const passRate = stat ? r1((pcts.filter((p) => p >= 50).length / stat.n) * 100) : null;
    const distinction = stat ? r1((pcts.filter((p) => p >= 80).length / stat.n) * 100) : null;
    const belowExp = stat ? r1((pcts.filter((p) => p < 25).length / stat.n) * 100) : null;

    const top10 = present.slice().sort((a, b) => pctOf(b) - pctOf(a)).slice(0, 10);
    const topBoys = boys.filter((r) => pctOf(r) > 0).sort((a, b) => pctOf(b) - pctOf(a)).slice(0, 10);
    const topGirls = girls.filter((r) => pctOf(r) > 0).sort((a, b) => pctOf(b) - pctOf(a)).slice(0, 10);

    const streamGender = streams.map((stream) => {
      const b = present.filter((r) => String(r.stream) === stream && genderCode(r.gender) === "M");
      const g = present.filter((r) => String(r.stream) === stream && genderCode(r.gender) === "F");
      const bP = b.map(pctOf);
      const gP = g.map(pctOf);
      const bMean = bP.length ? r1(bP.reduce((a, c) => a + c, 0) / bP.length) : null;
      const gMean = gP.length ? r1(gP.reduce((a, c) => a + c, 0) / gP.length) : null;
      return { stream, boysMean: bMean, girlsMean: gMean, gap: bMean != null && gMean != null ? r1(gMean - bMean) : null };
    });

    const matrix = parentGroups.map((group) => ({
      label: group.parentLabel,
      group,
      cells: streams.map((stream) => {
        const sRows = rows.filter((r) => String(r.stream || "").trim() === stream);
        const marks = sRows.map((r) => parentMarkNumeric(r.scores, group, r, gradeLabel)).filter((m) => m != null);
        const st = statList(marks);
        return { stream, mean: st ? roundMean(st.mean) : null, high: st ? r1(st.high) : null, low: st ? r1(st.low) : null, n: st?.n || 0 };
      })
    }));

    const boysLead = rankedLas.filter((la) => {
      const bM = boys.map((r) => parentMarkNumeric(r.scores, la.group, r, gradeLabel)).filter((m) => m != null);
      const gM = girls.map((r) => parentMarkNumeric(r.scores, la.group, r, gradeLabel)).filter((m) => m != null);
      if (!bM.length || !gM.length) return false;
      return (bM.reduce((a, c) => a + c, 0) / bM.length) > (gM.reduce((a, c) => a + c, 0) / gM.length);
    }).map((x) => x.label);
    const girlsLead = rankedLas.filter((la) => !boysLead.includes(la.label) && la.mean != null).map((x) => x.label);

    const streamLaPerformance = parentGroups.flatMap((group) => {
      const streamMeans = streams.map((stream) => {
        const sRows = rows.filter((r) => String(r.stream || "").trim() === stream);
        const marks = sRows.map((r) => parentMarkNumeric(r.scores, group, r, gradeLabel)).filter((m) => m != null);
        const mean = marks.length ? roundMean(marks.reduce((a, b) => a + b, 0) / marks.length) : null;
        return { stream, mean, learners: marks.length, la: group.parentLabel, group };
      }).filter((x) => x.mean != null).sort((a, b) => b.mean - a.mean);
      return streamMeans.map((item, idx) => ({
        grade: gradeLabel,
        stream: item.stream,
        learningArea: item.la,
        position: idx + 1,
        mean: item.mean,
        learners: item.learners
      }));
    });

    return {
      gradeLabel, rows, laLabels, parentGroups, parentLaCount, present, stat, meanPct, prevMean, improvement,
      rankIdx, gradeMeans, streams, streamStats, laStats, rankedLas, bestLa, weakLa,
      bestStream, weakStream, bands, bands8,
      boysStat, girlsStat, boys, girls, teachersSubmitted, teachersPending,
      markTotals, complete, passRate, distinction, belowExp, top10, topBoys, topGirls,
      streamGender, matrix, boysLead, girlsLead, streamLaPerformance, examStatus: ctx.examStatus || "Completed",
      growthHistory: ctx.growthHistory || ctx.enhancements?.growth?.byGrade?.[gradeLabel] || [],
      strandCompetency: (ctx.enhancements?.strandCompetency || []).filter((s) => String(s.grade) === gradeLabel).length
        ? (ctx.enhancements?.strandCompetency || []).filter((s) => String(s.grade) === gradeLabel)
        : computeStrandCompetency(rows, parentGroups, gradeLabel),
      subjectCorrelations: (ctx.enhancements?.subjectCorrelations || []).filter((s) => String(s.grade) === gradeLabel).length
        ? (ctx.enhancements?.subjectCorrelations || []).filter((s) => String(s.grade) === gradeLabel)
        : computeSubjectCorrelations(rows, laStats, gradeLabel),
      formativeAssessment: ctx.formativeAssessment || ctx.enhancements?.formativeAssessment || null,
      uptakeAlerts: (ctx.enhancements?.uptakeAlerts || []).filter((a) => String(a.grade) === gradeLabel),
      grade6Flag: ctx.enhancements?.grade6Flag || null,
      narratives: ctx.narratives || ctx.enhancements?.narratives || null
    };
  }

  function renderOverview(m) {
    if (!m.present.length) return "";
    const rankTxt = m.rankIdx >= 0 ? `${m.rankIdx + 1} / ${m.gradeMeans.length}` : "—";
    const completion = m.present.length ? r1((m.complete / m.present.length) * 100) : 0;
    const attendance = m.rows.length ? r1((m.present.length / m.rows.length) * 100) : 0;
    return cardsGrid([
      card({ icon: "fa-users", title: "Total Learners", value: m.rows.length, color: "blue" }),
      card({ icon: "fa-mars", title: "Total Boys", value: m.boys.length, color: "teal" }),
      card({ icon: "fa-venus", title: "Total Girls", value: m.girls.length, color: "purple" }),
      card({ icon: "fa-layer-group", title: "Streams", value: m.streams.length, color: "blue" }),
      card({ icon: "fa-user-check", title: "Attendance Completion %", value: `${attendance}%`, color: "green" }),
      card({ icon: "fa-circle-check", title: "Marks-Entry Completion %", value: `${completion}%`, color: "green" }),
      card({ icon: "fa-calculator", title: "Mean Score", value: m.meanPct != null ? `${m.meanPct}%` : "—", color: "blue", trend: trendHtml(m.improvement).replace("iml-analytics-card-trend", "iml-analytics-card-trend") }),
      card({ icon: "fa-award", title: "Mean Achievement", value: bandOfPct(m.meanPct) || "—", color: "amber" }),
      card({ icon: "fa-ranking-star", title: "Grade Position", value: rankTxt, color: "purple" }),
      card({ icon: "fa-triangle-exclamation", title: "Missing Marks (-)", value: m.markTotals.missing, color: m.markTotals.missing ? "red" : "green", tooltip: "Empty or dash only — not X or Y" }),
      card({ icon: "fa-xmark", title: "Not Done (X)", value: m.markTotals.not_done, color: "amber", tooltip: "Learner did not sit exam — result entered as X" }),
      card({ icon: "fa-ban", title: "Cancelled (Y)", value: m.markTotals.cancelled, color: "purple", tooltip: "Exam cancelled — result entered as Y" }),
      card({ icon: "fa-user-tie", title: "Teachers Submitted", value: m.teachersSubmitted, color: "green" }),
      card({ icon: "fa-hourglass-half", title: "Teachers Pending", value: m.teachersPending, color: m.teachersPending ? "amber" : "green" }),
      card({ icon: "fa-arrow-trend-up", title: "Best Stream", value: m.bestStream?.stream || "—", color: "green", tooltip: m.bestStream ? `Mean ${m.bestStream.mean}%` : "" }),
      card({ icon: "fa-arrow-trend-down", title: "Weakest Stream", value: m.weakStream?.stream || "—", color: "red", tooltip: m.weakStream ? `Mean ${m.weakStream.mean}%` : "" }),
      card({ icon: "fa-book", title: "Best Learning Area", value: m.bestLa?.label || "—", color: "green" }),
      card({ icon: "fa-book-open", title: "Weakest Learning Area", value: m.weakLa?.label || "—", color: "red" }),
      card({ icon: "fa-clock-rotate-left", title: "Previous Mean", value: m.prevMean != null ? `${m.prevMean}%` : "—", color: "teal" }),
      card({ icon: "fa-chart-line", title: "Improvement", value: m.improvement != null && m.improvement > 0 ? `+${m.improvement}%` : "—", color: "green" }),
      card({ icon: "fa-chart-line-down", title: "Decline", value: m.improvement != null && m.improvement < 0 ? `${m.improvement}%` : "—", color: "red" }),
      card({ icon: "fa-clipboard-check", title: "Examination Status", value: m.examStatus, color: "blue" })
    ]);
  }

  function renderPerformance(m) {
    if (!m.stat) return "";
    return cardsGrid([
      card({ icon: "fa-gauge-high", title: "Grade Mean", value: `${roundMean(m.stat.mean)}%`, color: "blue" }),
      card({ icon: "fa-arrow-up", title: "Highest Marks", value: `${r1(m.stat.high)}%`, color: "green" }),
      card({ icon: "fa-arrow-down", title: "Lowest Marks", value: `${r1(m.stat.low)}%`, color: "red" }),
      card({ icon: "fa-equals", title: "Median", value: `${r1(m.stat.median)}%`, color: "teal" }),
      card({ icon: "fa-hashtag", title: "Mode", value: `${r1(m.stat.mode)}%`, color: "purple" }),
      card({ icon: "fa-wave-square", title: "Std Deviation", value: r1(m.stat.std), color: "amber" }),
      card({ icon: "fa-superscript", title: "Variance", value: r1(m.stat.variance), color: "amber" }),
      card({ icon: "fa-check-double", title: "Pass Rate", value: `${m.passRate}%`, color: "green" }),
      card({ icon: "fa-shuffle", title: "Transition Rate", value: `${m.passRate}%`, color: "blue", tooltip: "Learners at ME or above" }),
      card({ icon: "fa-list-check", title: "Marks-Entry Completion %", value: m.present.length ? `${r1((m.complete / m.present.length) * 100)}%` : "—", color: "green" }),
      card({ icon: "fa-user-check", title: "Attendance Completion %", value: m.rows.length ? `${r1((m.present.length / m.rows.length) * 100)}%` : "—", color: "teal" }),
      card({ icon: "fa-star", title: "Distinction %", value: `${m.distinction}%`, color: "green" }),
      card({ icon: "fa-circle-exclamation", title: "Below Expectation %", value: `${m.belowExp}%`, color: "red" })
    ]);
  }

  function renderLaTable(m) {
    const activeLas = (m.laStats || []).filter((la) =>
      la.entered > 0 || la.notDone > 0 || la.cancelled > 0 || la.missing > 0
    );
    if (!activeLas.length) return "";
    const rows = activeLas.map((la) => {
      const rank = activeLas.filter((x) => x.mean != null).sort((a, b) => b.mean - a.mean).findIndex((x) => x.label === la.label) + 1;
      const trend = la.diff != null ? (la.diff >= 0 ? `▲ ${la.diff}%` : `▼ ${Math.abs(la.diff)}%`) : "—";
      const cls = la.mean != null ? perfClass(la.mean) : "";
      return `<tr class="${cls}">
        <td class="iml-ac-left">${esc(la.label)}</td>
        <td>${esc(la.teacher)}</td>
        <td>${la.mean != null ? la.mean + "%" : "—"}</td>
        <td>${la.high ?? "—"}</td>
        <td>${la.low ?? "—"}</td>
        <td>${la.passRate != null ? la.passRate + "%" : "\u2014"}</td>
        <td>${la.missing}</td>
        <td>${la.notDone}</td>
        <td>${la.cancelled}</td>
        <td>${la.prevMean != null ? la.prevMean + "%" : "—"}</td>
        <td>${la.diff != null ? (la.diff >= 0 ? "+" : "") + la.diff + "%" : "—"}</td>
        <td>${trend}</td>
        <td>${rank || "—"}</td>
        <td>${la.status}</td>
        <td>${sparkline([la.prevMean, la.mean].filter((v) => v != null))}</td>
      </tr>`;
    });
    return table(
      ["Learning Area", "Teacher", "Mean", "Highest", "Lowest", "Pass Rate", "Missing (-)", "Not Done (X)", "Cancelled (Y)", "Previous", "Difference", "Improvement", "Rank", "Status", "Trend"],
      rows
    );
  }

  function renderLaComparison(m) {
    const rows = m.rankedLas.map((la, i) => {
      const cls = perfClass(la.mean);
      return `<tr class="${cls}">
        <td>${i + 1}</td>
        <td class="iml-ac-left">${esc(la.label)}</td>
        <td>${la.mean}%</td>
        <td>${la.passRate}%</td>
        <td>${la.diff != null && la.diff > 0 ? "+" + la.diff + "%" : "—"}</td>
        <td>${la.diff != null && la.diff < 0 ? la.diff + "%" : "—"}</td>
        <td>${la.prevMean != null ? la.prevMean + "%" : "—"}</td>
        <td>${la.diff != null ? (la.diff >= 0 ? "+" : "") + la.diff + "%" : "—"}</td>
        <td>${esc(la.teacher)}</td>
        <td>Academic</td>
        <td>${la.status}</td>
        <td>${sparkline([la.prevMean, la.mean].filter((v) => v != null))}</td>
      </tr>`;
    });
    return table(
      ["Rank", "Learning Area", "Mean", "Pass Rate", "Growth", "Decline", "Previous Mean", "Difference", "Teacher", "Department", "Performance", "Trend"],
      rows
    );
  }

  function renderStreamLaPerformance(m) {
    const rows = (m.streamLaPerformance || []).slice();
    if (!rows.length) return "";
    const grouped = new Map();
    rows.forEach((r) => {
      const key = r.learningArea || r.la || "—";
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(r);
    });
    const blocks = [...grouped.entries()].map(([la, items]) => {
      const body = items.sort((a, b) => a.position - b.position).map((r) =>
        `<tr><td class="iml-ac-left">${esc(r.stream)}</td><td>${r.position}</td><td>${r.mean}%</td><td>${r.learners}</td></tr>`
      ).join("");
      return `<div class="iml-ac-stream-la-block">
        <div class="iml-ac-stream-la-head">${esc(m.gradeLabel)} · ${esc(la)}</div>
        <table class="iml-ac-stream-la-table"><thead><tr><th>Stream</th><th>Position</th><th>Mean %</th><th>Learners</th></tr></thead><tbody>${body}</tbody></table>
      </div>`;
    }).join("");
    return `<div class="iml-ac-stream-la-grid">${blocks}</div>`;
  }

  function renderStreamCards(m) {
    return m.streamStats.map((s) => cardsGrid([
      card({ icon: "fa-water", title: `${s.stream} Mean`, value: s.mean != null ? `${s.mean}%` : "—", color: "blue" }),
      card({ icon: "fa-percent", title: "Mean %", value: s.mean != null ? `${s.mean}%` : "—", color: "blue" }),
      card({ icon: "fa-ranking-star", title: "Rank", value: m.streamStats.indexOf(s) + 1, color: "purple" }),
      card({ icon: "fa-users", title: "Learners", value: s.learners, color: "teal" }),
      card({ icon: "fa-check", title: "Pass Rate", value: s.passRate != null ? `${s.passRate}%` : "—", color: "green" }),
      card({ icon: "fa-arrow-up", title: "Highest", value: s.high != null ? `${s.high}%` : "—", color: "green" }),
      card({ icon: "fa-arrow-down", title: "Lowest", value: s.low != null ? `${s.low}%` : "—", color: "red" }),
      card({ icon: "fa-list-check", title: "Completion", value: s.learners ? `${r1((s.complete / s.learners) * 100)}%` : "—", color: "green" })
    ])).join("");
  }

  function renderStreamComparison(m) {
    const laRows = (m.streamLaPerformance || []).map((r) =>
      `<tr><td class="iml-ac-left">${esc(r.learningArea || r.la)}</td><td class="iml-ac-left">${esc(r.stream)}</td><td>${r.position}</td><td>${r.mean}%</td><td>${r.learners}</td></tr>`
    );
    const streamRows = (m.streamStats || []).map((s, i) => {
      const cls = s.mean != null ? perfClass(s.mean) : "";
      const completion = s.learners ? `${r1((s.complete / s.learners) * 100)}%` : "—";
      return `<tr class="${cls}">
        <td class="iml-ac-left">${esc(s.stream)}</td>
        <td>${s.mean != null ? s.mean + "%" : "—"}</td>
        <td>${i + 1}</td>
        <td>${s.high ?? "—"}</td>
        <td>${s.low ?? "—"}</td>
        <td>${s.passRate != null ? s.passRate + "%" : "—"}</td>
        <td>${completion}</td>
        <td>${s.mean != null ? bandOfPct(s.mean) : "—"}</td>
        <td>${sparkline([s.mean])}</td>
      </tr>`;
    });
    const overall = table(
      ["Stream", "Overall Mean", "Rank", "Highest", "Lowest", "Pass Rate", "Completion", "Band", "Trend"],
      streamRows
    );
    const laTable = laRows.length
      ? `<div class="iml-ac-section-sub">Learning Area Performance by Stream — Position &amp; Mean</div>`
        + table(["Learning Area", "Stream", "Position", "Mean %", "Learners"], laRows)
      : "";
    return overall + laTable;
  }

  function renderMatrix(m) {
    if (!m.streams.length || !m.matrix.length) return "";
    const laCount = m.matrix.length;
    const rowStyle = `style="grid-template-columns:64px repeat(${laCount}, minmax(28px, 1fr))"`;
    const streamColors = ["#dbeafe", "#fef3c7", "#ffedd5", "#dcfce7", "#ede9fe", "#fce7f3", "#e0f2fe", "#fef9c3"];
    const laHeaders = m.matrix.map((row) =>
      `<div class="iml-ac-matrix-la-hdr" title="${esc(row.label)}">${esc(row.label)}</div>`
    ).join("");
    const header = `<div class="iml-ac-matrix-row iml-ac-matrix-head" ${rowStyle}><div class="iml-ac-matrix-stream-hdr">Stream</div>${laHeaders}</div>`;
    const body = m.streams.map((stream, si) => {
      const bg = streamColors[si % streamColors.length];
      const cells = m.matrix.map((row) => {
        const cell = row.cells.find((c) => c.stream === stream) || {};
        const val = cell.mean != null ? `${cell.mean}%` : "\u2014";
        const cls = cell.mean != null ? perfClass(cell.mean) : "";
        return `<div class="iml-ac-matrix-cell ${cls}" style="background:${bg}" title="${esc(row.label)} ${esc(stream)}: mean ${val}">${val}</div>`;
      }).join("");
      return `<div class="iml-ac-matrix-row" ${rowStyle}><div class="iml-ac-matrix-stream">${esc(stream)}</div>${cells}</div>`;
    }).join("");
    return header + body;
  }

  function renderGender(m) {
    if (!m.boysStat && !m.girlsStat) return "";
    const gap = m.boysStat && m.girlsStat ? r1(m.girlsStat.mean - m.boysStat.mean) : null;
    return cardsGrid([
      card({ icon: "fa-mars", title: "Boys Mean", value: m.boysStat ? `${m.boysStat.mean}%` : "—", color: "blue" }),
      card({ icon: "fa-venus", title: "Girls Mean", value: m.girlsStat ? `${m.girlsStat.mean}%` : "—", color: "purple" }),
      card({ icon: "fa-not-equal", title: "Difference", value: gap != null ? `${gap >= 0 ? "+" : ""}${gap}%` : "—", color: "amber" }),
      card({ icon: "fa-mars", title: "Boys Pass Rate", value: m.boysStat ? `${m.boysStat.passRate}%` : "—", color: "teal" }),
      card({ icon: "fa-venus", title: "Girls Pass Rate", value: m.girlsStat ? `${m.girlsStat.passRate}%` : "—", color: "teal" }),
      card({ icon: "fa-genderless", title: "Gender Gap", value: gap != null ? `${Math.abs(gap)}%` : "—", color: "amber" }),
      card({ icon: "fa-mars", title: "Subjects Boys Lead", value: m.boysLead.length ? m.boysLead.slice(0, 2).join(", ") : "—", color: "blue", tooltip: m.boysLead.join(", ") }),
      card({ icon: "fa-venus", title: "Subjects Girls Lead", value: m.girlsLead.length ? m.girlsLead.slice(0, 2).join(", ") : "—", color: "purple", tooltip: m.girlsLead.join(", ") })
    ]);
  }

  function renderStreamGender(m) {
    const populated = (m.streamGender || []).filter((sg) => sg.boysMean != null || sg.girlsMean != null);
    if (!populated.length) return "";
    const rows = populated.map((sg) =>
      `<tr><td class="iml-ac-left">${esc(sg.stream)}</td><td>${sg.boysMean ?? "—"}${sg.boysMean != null ? "%" : ""}</td><td>${sg.girlsMean ?? "—"}${sg.girlsMean != null ? "%" : ""}</td><td>${sg.gap != null ? (sg.gap >= 0 ? "+" : "") + sg.gap + "%" : "—"}</td><td>—</td><td>${sparkline([sg.boysMean, sg.girlsMean].filter((v) => v != null))}</td></tr>`
    );
    return table(["Stream", "Boys Mean", "Girls Mean", "Gap", "Pass Rate", "Trend"], rows);
  }

  function renderAchievement(m) {
    const total = m.present.length || 1;
    const pct = (n) => r1((n / total) * 100);
    const bandCards = ["EE", "ME", "AE", "BE"].map((b) =>
      card({
        icon: "fa-medal", title: b, value: `${m.bands[b]} (${pct(m.bands[b])}%)`,
        color: b === "EE" ? "green" : b === "ME" ? "blue" : b === "AE" ? "amber" : "red"
      })
    );
    const band8Cards = Object.entries(m.bands8).filter(([, c]) => c > 0).map(([b, c]) =>
      card({ icon: "fa-star-half-stroke", title: b, value: `${c} (${pct(c)}%)`, color: "teal" })
    );
    return cardsGrid([...bandCards, ...band8Cards]);
  }

  function learnerList(items, pctFn) {
    return items.map((r, i) => `<li>${i + 1}. ${esc(r.name || "—")} — ${pctFn(r)}%</li>`).join("");
  }

  function renderRanking(m) {
    return `<div class="iml-ac-rank-list">
      <div class="iml-ac-rank-block"><div class="iml-ac-rank-block-head">Top 10</div><ol>${learnerList(m.top10, pctOf)}</ol></div>
      <div class="iml-ac-rank-block"><div class="iml-ac-rank-block-head">Top Boys</div><ol>${learnerList(m.topBoys, pctOf)}</ol></div>
      <div class="iml-ac-rank-block"><div class="iml-ac-rank-block-head">Top Girls</div><ol>${learnerList(m.topGirls, pctOf)}</ol></div>
      <div class="iml-ac-rank-block"><div class="iml-ac-rank-block-head">Best Stream</div><ol><li>${esc(m.bestStream?.stream || "—")} — ${m.bestStream?.mean ?? "—"}%</li></ol></div>
      <div class="iml-ac-rank-block"><div class="iml-ac-rank-block-head">Best Learning Area</div><ol><li>${esc(m.bestLa?.label || "—")} — ${m.bestLa?.mean ?? "—"}%</li></ol></div>
      <div class="iml-ac-rank-block"><div class="iml-ac-rank-block-head">Weakest Learning Area</div><ol><li>${esc(m.weakLa?.label || "—")} — ${m.weakLa?.mean ?? "—"}%</li></ol></div>
    </div>`;
  }

  function renderMissing(m) {
    const totalCells = m.rows.length * m.parentLaCount || 1;
    const submission = m.laStats.length ? r1((m.teachersSubmitted / m.laStats.length) * 100) : 0;
    const missingPct = r1((m.markTotals.missing / totalCells) * 100);
    const breakdown = m.laStats
      .filter((la) => la.missing > 0 || la.notDone > 0 || la.cancelled > 0)
      .map((la) => `<tr><td class="iml-ac-left">${esc(la.label)}</td><td>${la.missing}</td><td>${la.notDone}</td><td>${la.cancelled}</td></tr>`)
      .join("");
    const breakdownTable = breakdown
      ? table(["Learning Area", "Missing (-)", "Not Done (X)", "Cancelled (Y)"], [breakdown])
      : `<p class="small-note">All learning areas have marks entered (no dashes).</p>`;
    return cardsGrid([
      card({ icon: "fa-user-clock", title: "Teachers Pending", value: m.teachersPending, color: "amber", tooltip: "LAs with at least one missing (-) mark" }),
      card({ icon: "fa-book", title: "LAs with Missing (-)", value: m.laStats.filter((x) => x.missing > 0).length, color: "red" }),
      card({ icon: "fa-xmark", title: "Total Not Done (X)", value: m.markTotals.not_done, color: "amber" }),
      card({ icon: "fa-ban", title: "Total Cancelled (Y)", value: m.markTotals.cancelled, color: "purple" }),
      card({ icon: "fa-minus", title: "Total Missing (-)", value: m.markTotals.missing, color: "red" }),
      card({ icon: "fa-user-xmark", title: "Learners with Gaps", value: m.rows.length - m.complete, color: "red", tooltip: "Learners with at least one dash (-) in any LA" }),
      card({ icon: "fa-circle-check", title: "Marks-Entry Completion %", value: m.rows.length ? `${r1((m.complete / m.rows.length) * 100)}%` : "\u2014", color: "green" }),
      card({ icon: "fa-upload", title: "Submission %", value: `${submission}%`, color: "blue" }),
      card({ icon: "fa-percent", title: "Missing (-) %", value: `${missingPct}%`, color: "red" })
    ]) + breakdownTable;
  }

  function renderGrowthChart(history) {
    const series = (history || []).filter((h) => h.mean_pct != null);
    if (series.length < 2) {
      return `<p class="small-note">Term-on-term growth appears after at least two assessment batches with moderation data.</p>`;
    }
    const max = Math.max(...series.map((h) => h.mean_pct));
    const min = Math.min(...series.map((h) => h.mean_pct));
    const span = Math.max(max - min, 1);
    const bars = series.map((h) => {
      const hPct = Math.round(((h.mean_pct - min) / span) * 100);
      return `<div class="iml-ac-growth-bar" title="${esc(h.label)}: ${h.mean_pct}%">
        <div class="iml-ac-growth-fill" style="height:${Math.max(8, hPct)}%"></div>
        <div class="iml-ac-growth-lbl">${esc(String(h.batch_number || "").split("-").slice(-2).join("-") || h.term || "—")}</div>
        <div class="iml-ac-growth-val">${h.mean_pct}%</div>
      </div>`;
    }).join("");
    return `<div class="iml-ac-growth-chart">${bars}</div>
      <table class="iml-ac-growth-table">${series.map((h) =>
        `<tr><td>${esc(h.batch_number || "—")}</td><td>${esc(h.exam_type || "—")}</td><td>${esc(h.term || "—")}</td><td>${h.mean_pct}%</td></tr>`
      ).join("")}</table>`;
  }

  function renderStrandCompetency(m) {
    if (!m.strandCompetency?.length) {
      return `<p class="small-note">Strand-level competency breakdown appears when curriculum strands are registered for this grade.</p>`;
    }
    const rows = m.strandCompetency.map((s) =>
      `<tr><td class="iml-ac-left">${esc(s.learning_area)}</td><td class="iml-ac-left">${esc(s.strand)}</td><td>${s.mean_pct != null ? s.mean_pct + "%" : "—"}</td><td>${esc(s.band_label || s.band || "—")}</td><td class="iml-ac-left">${esc(s.aggregate_note || "")}</td></tr>`
    );
    return table(["Learning Area", "Strand", "Class Mean", "CBC Level", "Aggregate Diagnostic"], rows);
  }

  function renderCorrelations(m) {
    if (!m.subjectCorrelations?.length) {
      return `<p class="small-note">Cross-curricular correlation flags appear when two learning areas show a strong joint performance pattern (|r| ≥ 0.45).</p>`;
    }
    const rows = m.subjectCorrelations.map((c) =>
      `<tr><td class="iml-ac-left">${esc(c.la1)}</td><td class="iml-ac-left">${esc(c.la2)}</td><td>${c.correlation}</td><td>${c.learners}</td><td class="iml-ac-left">${esc(c.note)}</td></tr>`
    );
    return table(["Learning Area A", "Learning Area B", "Correlation (r)", "Learners", "Diagnostic Note"], rows);
  }

  function renderFormativeNote(m) {
    const note = m.formativeAssessment;
    if (!note?.message) return "";
    return `<div class="iml-ac-formative-note"><i class="fa-solid fa-circle-info"></i> ${esc(note.message)}</div>`;
  }

  function renderNarratives(m) {
    const n = m.narratives;
    if (!n) return "";
    return `<div class="iml-ac-narratives">
      <div class="iml-ac-narrative-block"><strong>Class Teacher Narrative (draft)</strong><p>${esc(n.class_teacher || "—")}</p></div>
      <div class="iml-ac-narrative-block"><strong>Head of Institution Narrative (draft)</strong><p>${esc(n.head_of_institution || "—")}</p></div>
      <p class="small-note">Draft narratives are data-driven and editable before finalizing the official report.</p>
    </div>`;
  }

  function renderUptakeAlerts(m) {
    const critical = (m.uptakeAlerts || []).filter((a) => a.severity === "critical");
    const warning = (m.uptakeAlerts || []).filter((a) => a.severity === "warning");
    if (!critical.length && !warning.length) return "";
    const rows = [...critical, ...warning].map((a) =>
      `<tr class="${a.severity === "critical" ? "iml-ac-alert-critical" : "iml-ac-alert-warning"}"><td class="iml-ac-left">${esc(a.learning_area)}</td><td>${a.missing_pct}%</td><td>${a.missing_count}/${a.expected}</td><td class="iml-ac-left">${esc(a.message)}</td></tr>`
    );
    return `<div class="iml-ac-uptake-head"><i class="fa-solid fa-bell"></i> Director of Studies — Subject Submission Alerts</div>`
      + table(["Learning Area", "Missing %", "Missing/Expected", "Action Required"], rows);
  }

  function renderTrends(m) {
    const meanSeries = [m.prevMean, m.meanPct].filter((v) => v != null);
    const laSeries = m.rankedLas.slice(0, 5).map((la) => la.mean);
    const genderSeries = [m.boysStat?.mean, m.girlsStat?.mean].filter((v) => v != null);
    const streamSeries = m.streamStats.map((s) => s.mean).filter((v) => v != null);
    const sparkOrDash = (vals) => {
      const html = sparkline(vals);
      return html || "\u2014";
    };
    return `<div class="iml-analytics-cards">
      ${card({ icon: "fa-chart-line", title: "Mean Trend", value: "", htmlValue: sparkOrDash(meanSeries), color: "blue", animate: false })}
      ${card({ icon: "fa-book", title: "Learning Area Trend", value: "", htmlValue: sparkOrDash(laSeries), color: "teal", animate: false })}
      ${card({ icon: "fa-venus-mars", title: "Gender Trend", value: "", htmlValue: sparkOrDash(genderSeries), color: "purple", animate: false })}
      ${card({ icon: "fa-water", title: "Stream Trend", value: "", htmlValue: sparkOrDash(streamSeries), color: "green", animate: false })}
    </div>
    <div class="iml-ac-section-sub">Term-on-Term Competency Growth</div>
    ${renderGrowthChart(m.growthHistory)}`;
  }

  function renderInsights(m) {
    const insights = [];
    if (m.improvement != null && m.improvement > 0) insights.push(`<strong>${esc(m.gradeLabel)}</strong> mean increased by ${m.improvement}%.`);
    if (m.improvement != null && m.improvement < 0) insights.push(`<strong>${esc(m.gradeLabel)}</strong> mean declined by ${Math.abs(m.improvement)}% — review intervention plans.`);
    if (m.girlsStat && m.boysStat && m.girlsStat.mean > m.boysStat.mean) insights.push(`Girls outperformed boys in ${esc(m.gradeLabel)} by ${r1(m.girlsStat.mean - m.boysStat.mean)}%.`);
    if (m.girlsStat && m.boysStat && m.boysStat.mean > m.girlsStat.mean) insights.push(`Boys outperformed girls in ${esc(m.gradeLabel)} by ${r1(m.boysStat.mean - m.girlsStat.mean)}%.`);
    if (m.bestStream) insights.push(`<strong>${esc(m.bestStream.stream)}</strong> stream leads with mean ${m.bestStream.mean}%.`);
    if (m.weakStream && m.weakStream !== m.bestStream) insights.push(`<strong>${esc(m.weakStream.stream)}</strong> stream requires intervention (mean ${m.weakStream.mean}%).`);
    if (m.bestLa) insights.push(`<strong>${esc(m.bestLa.label)}</strong> recorded the strongest performance (${m.bestLa.mean}%).`);
    if (m.weakLa) insights.push(`<strong>${esc(m.weakLa.label)}</strong> needs attention (${m.weakLa.mean}%).`);
    m.laStats.filter((la) => la.missing > 0).slice(0, 3).forEach((la) => {
      insights.push(`Missing marks (-) in <strong>${esc(la.label)}</strong>: ${la.missing} cell(s).`);
    });
    m.laStats.filter((la) => la.notDone > 0).slice(0, 2).forEach((la) => {
      insights.push(`<strong>${esc(la.label)}</strong> has ${la.notDone} Not Done (X) result(s) entered.`);
    });
    if (m.improvement != null && m.improvement > 3) insights.push("Recommendation: sustain current teaching strategies and share best practices across streams.");
    if (m.passRate != null && m.passRate < 50) insights.push("Recommendation: deploy remedial sessions for learners below 50%.");
    if (!insights.length) insights.push("Performance is stable. Continue monitoring stream and learning-area trends each assessment cycle.");
    return `<div class="iml-ac-insights">${insights.map((t) => `<div class="iml-ac-insight">${t}</div>`).join("")}</div>`;
  }

  function render(gradeLabel, ctx = {}) {
    const model = buildModel(gradeLabel, ctx);
    if (!model.rows.length) return "";
    const body = [
      renderFormativeNote(model) ? section("Assessment Scope", "fa-circle-info", renderFormativeNote(model)) : "",
      model.grade6Flag?.message ? section("Data Integrity Flag", "fa-flag", `<div class="iml-ac-flag">${esc(model.grade6Flag.message)}</div>`) : "",
      section("Grade Overview", "fa-gauge", renderOverview(model)),
      section("Grade Performance", "fa-chart-column", renderPerformance(model)),
      section("Learning Area Analytics", "fa-book-open", renderLaTable(model)),
      section("Learning Area Comparison", "fa-ranking-star", renderLaComparison(model)),
      section("Strand Competency Breakdown", "fa-sitemap", renderStrandCompetency(model)),
      section("Cross-Curricular Correlation", "fa-link", renderCorrelations(model)),
      section("Stream Analytics", "fa-water", renderStreamCards(model) + renderStreamLaPerformance(model)),
      section("Stream Comparison", "fa-layer-group", renderStreamComparison(model)),
      section("Learning Area vs Stream Matrix", "fa-table-cells", `<div class="iml-ac-matrix">${renderMatrix(model)}</div>`),
      section("Gender Analysis", "fa-venus-mars", renderGender(model)),
      ...(model.streamGender?.some((sg) => sg.boysMean != null || sg.girlsMean != null)
        ? [section("Stream Gender Analysis", "fa-people-group", renderStreamGender(model))]
        : []),
      section("Achievement Level Distribution", "fa-medal", renderAchievement(model)),
      section("Missing Marks & Submission Alerts", "fa-triangle-exclamation", renderMissing(model) + renderUptakeAlerts(model)),
      section("Performance Trends & Growth", "fa-chart-line", renderTrends(model)),
      section("Narrative Remarks (Draft)", "fa-pen", renderNarratives(model))
    ].filter(Boolean).join("");
    return `<div class="iml-analytics" data-iml-analytics-grade="${esc(gradeLabel)}" data-iml-analytics-rev="${REV}">
      <div class="iml-analytics-head"><i class="fa-solid fa-chart-pie" aria-hidden="true"></i> ${esc(gradeLabel)} — Comprehensive Analytics</div>
      ${body}
    </div>`;
  }

  function wire(root) {
    const host = root || document;
    host.querySelectorAll("[data-iml-ac-count]").forEach((el) => {
      const card = el.closest(".iml-analytics-card");
      if (!card || card.dataset.imlAcWired === "1") return;
      card.dataset.imlAcWired = "1";
      const raw = el.getAttribute("data-iml-ac-count");
      const target = Number(raw);
      if (!Number.isFinite(target) || target === 0) return;
      const valEl = card.querySelector(".iml-analytics-card-value");
      if (!valEl) return;
      const suffix = String(valEl.textContent || "").replace(/^[\d.-]+/, "");
      const obs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          obs.disconnect();
          card.classList.remove("is-loading");
          let start = 0;
          const dur = 600;
          const t0 = performance.now();
          const step = (now) => {
            const p = Math.min(1, (now - t0) / dur);
            const cur = r1(start + (target - start) * p);
            valEl.textContent = `${cur}${suffix}`;
            if (p < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      }, { threshold: 0.2 });
      obs.observe(card);
    });
  }

  global.IMIS_MERIT_GRADE_ANALYTICS = { REV, render, wire, buildModel, renderOverview, renderPerformance, section };
})(typeof window !== "undefined" ? window : global);
