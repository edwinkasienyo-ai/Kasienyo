/**
 * IMIS Analytics Platform — Complete dashboard reconstruction (rev400).
 * Replaces legacy vertical layouts with horizontal enterprise analytics.
 */
(function (global) {
  const REV = "rev400";
  const REFRESH_MS = 30000;

  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function fmt(n) {
    if (typeof formatNumber === "function") return formatNumber(n);
    return Number(n || 0).toLocaleString();
  }

  function layoutEng() {
    return global.IMIS_DASHBOARD_LAYOUT_ENGINE;
  }

  function attPct(stats, intel) {
    const total = Number(stats.totalLearners || 0);
    if (!total) return Number(intel.attendanceRatePct || 0);
    const present = Number(stats.totalPresent || intel.demoPresent || 0);
    return Math.round((present / total) * 100);
  }

  function trendHtml(delta, suffix = "%") {
    const d = Number(delta);
    if (!Number.isFinite(d) || d === 0) {
      return `<span class="iap-kpi__trend iap-kpi__trend--flat"><i class="fa-solid fa-minus"></i> —</span>`;
    }
    const up = d > 0;
    const icon = up ? "fa-arrow-trend-up" : "fa-arrow-trend-down";
    return `<span class="iap-kpi__trend iap-kpi__trend--${up ? "up" : "down"}"><i class="fa-solid ${icon}"></i> ${up ? "+" : ""}${d}${suffix}</span>`;
  }

  function kpi(id, label, value, tone, sub = "", delta = null) {
    const icons = {
      cyan: "fa-user-graduate", blue: "fa-mars", pink: "fa-venus", violet: "fa-wheelchair",
      teal: "fa-chalkboard-user", green: "fa-user-check", gold: "fa-coins", amber: "fa-clock",
      indigo: "fa-users", red: "fa-triangle-exclamation", orange: "fa-bell"
    };
    return `<article class="iap-kpi iap-kpi--${escAttr(tone)}" data-kpi-id="${escAttr(id)}">
      <span class="iap-kpi__icon"><i class="fa-solid ${icons[tone] || "fa-chart-simple"}"></i></span>
      <div class="iap-kpi__body">
        <span class="iap-kpi__label">${esc(label)}</span>
        <strong class="iap-kpi__value">${esc(String(value ?? "—"))}</strong>
        ${sub ? `<span class="iap-kpi__sub">${esc(sub)}</span>` : ""}
        ${delta != null ? trendHtml(delta) : ""}
      </div>
    </article>`;
  }

  function kpiStrip(items) {
    return `<div class="iap-kpi-strip" role="list">${items.join("")}</div>`;
  }

  function refreshBar(scope, data = {}) {
    const stamp = data.generated_at || data.generatedAt || new Date().toISOString();
    const time = typeof formatDateTime === "function" ? formatDateTime(stamp) : new Date(stamp).toLocaleString();
    return `<div class="iap-refresh-bar" data-iap-refresh-bar>
      <div class="iap-refresh-bar__left">
        <span class="iap-refresh-bar__live"><span class="iap-refresh-bar__dot"></span> Live Analytics</span>
        <span>Scope: <strong>${esc(scope)}</strong></span>
        <span>Updated: <strong data-iap-updated-at>${esc(time)}</strong></span>
      </div>
      <div class="iap-refresh-bar__actions">
        <label><input type="checkbox" id="iapAutoRefreshToggle" data-iap-auto-refresh checked> Auto-refresh 30s</label>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-iap-refresh-now><i class="fa-solid fa-rotate"></i> Refresh</button>
        <button type="button" class="ax-btn ax-btn--download ax-btn--sm" data-dash-export-csv><i class="fa-solid fa-file-csv"></i> CSV</button>
        <button type="button" class="ax-btn ax-btn--export-pdf ax-btn--sm" data-dash-export-pdf><i class="fa-solid fa-file-pdf"></i> PDF</button>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-iap-configure-widgets><i class="fa-solid fa-sliders"></i> Widgets</button>
      </div>
    </div>`;
  }

  function filterBar(scope, data = {}, intel = {}) {
    const years = data.academicYears || intel.academicYears || ["2024", "2025", "2026"];
    const terms = ["Term One", "Term Two", "Term Three"];
    const grades = data.learnersByGrade || [];
    const streams = data.institutionStreams || intel.institutionStreams || [];
    return `<div class="iap-filter-bar" data-iap-filter-bar>
      <label>Year <select data-dash-filter="academic_year">${years.map((y) => `<option>${esc(y)}</option>`).join("")}</select></label>
      <label>Term <select data-dash-filter="term_name">${terms.map((t) => `<option>${esc(t)}</option>`).join("")}</select></label>
      <label>Grade <select data-dash-filter="grade"><option value="">All</option>${grades.map((g) => `<option>${esc(g.grade_label || g.grade || "")}</option>`).join("")}</select></label>
      <label>Stream <select data-dash-filter="stream"><option value="">All</option>${(Array.isArray(streams) ? streams : []).map((s) => `<option>${esc(s.stream_name || s.name || s)}</option>`).join("")}</select></label>
      <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-dash-filter-apply>Apply</button>
    </div>`;
  }

  function chartPanel(id, title, type = "line", extra = "") {
    return `<section class="iap-panel ${extra}" data-chart-id="${escAttr(id)}">
      <header class="iap-panel__head"><h4>${esc(title)}</h4></header>
      <div class="iap-panel__body"><canvas></canvas></div>
    </section>`;
  }

  function row(cols, ...panels) {
    return `<div class="iap-row iap-row--${cols}">${panels.join("")}</div>`;
  }

  function zone(title, inner) {
    if (!String(inner || "").trim()) return "";
    return `<section class="iap-zone"><h3 class="iap-zone__title">${esc(title)}</h3>${inner}</section>`;
  }

  function gradeChips(data = {}) {
    const ladder = Array.isArray(global.INSTITUTION_GRADE_LADDER) ? global.INSTITUTION_GRADE_LADDER : [];
    const map = new Map((data.learnersByGrade || []).map((r) => [String(r.grade_label || r.grade || ""), r]));
    const chips = (ladder.length ? ladder : ["Grade 1", "Grade 2", "Grade 3"]).map((grade) => {
      const row = map.get(grade) || {};
      const total = Number(row.total || 0) + Number(row.male || 0) + Number(row.female || 0) || Number(row.total || 0);
      const empty = total <= 0;
      const short = grade.replace(/^Grade\s*/i, "G");
      return `<button type="button" class="iap-grade-chip${empty ? " iap-grade-chip--empty" : ""}" data-grade-chip="${escAttr(grade)}" title="${esc(grade)}">
        <strong>${esc(short)}</strong>
        <em>${empty ? "0" : fmt(total)}</em>
        <span>${empty ? "No learners" : `M ${fmt(row.male || 0)} · F ${fmt(row.female || 0)}`}</span>
      </button>`;
    }).join("");
    return `<div class="iap-grade-chips">${chips}</div>`;
  }

  function laChips(data = {}, intel = {}) {
    const rows = [...(intel.teachersByLearningArea || []), ...(data.teachersByLearningArea || [])];
    const seen = new Map();
    rows.forEach((r) => {
      const label = r.learning_area || r.label || r.subject || "—";
      seen.set(label, (seen.get(label) || 0) + Number(r.total || r.count || 0));
    });
    if (!seen.size) return `<p class="iap-empty">No teachers assigned to learning areas yet.</p>`;
    return `<div class="iap-la-chips">${Array.from(seen.entries()).map(([label, n]) => `<span class="iap-la-chip">${esc(label)} <strong>${fmt(n)}</strong></span>`).join("")}</div>`;
  }

  function dataTable(headers, rows, emptyMsg = "No data available.") {
    if (!rows.length) return `<p class="iap-empty">${esc(emptyMsg)}</p>`;
    return `<div class="iap-table-wrap"><table class="iap-table"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function announcements(data = {}) {
    const items = Array.isArray(data.announcements) ? data.announcements : [];
    const list = items.length
      ? items.slice(0, 6).map((a) => `<article class="iap-announce-item"><strong>${esc(a.title || "Notice")}</strong><time>${esc(a.date || a.created_at || "")}</time><p>${esc(a.message || a.body || "")}</p></article>`).join("")
      : `<p class="iap-empty">No announcements published.</p>`;
    return `<footer class="iap-announcements"><h4><i class="fa-solid fa-bullhorn"></i> Announcements</h4>${list}</footer>`;
  }

  function gaugeTrio(labels, values) {
    return `<div class="iap-gauge-row">${labels.map((label, i) => `<div class="iap-gauge-card"><strong>${esc(String(values[i] ?? 0))}%</strong><span>${esc(label)}</span></div>`).join("")}</div>`;
  }

  function heroKpis(items) {
    return `<div class="iap-hero-kpis">${items.map(([v, l]) => `<div class="iap-hero-kpi"><strong>${esc(String(v))}</strong><span>${esc(l)}</span></div>`).join("")}</div>`;
  }

  /* ─── INSTITUTION DASHBOARD (15 KPIs + 13 zones) ─── */
  function buildInstitution(stats, data, intel) {
    const L = layoutEng();
    const fin = data.financeSessionSync || {};
    const staff = data.staffOverview || intel.staffOverview || {};
    const att = attPct(stats, intel);
    const coverage = Number(intel.lessonCoveragePct ?? data.lessonCoveragePct ?? 0);
    const classCount = Number(data.totalClasses || intel.totalClasses || data.learnersByGrade?.length || 0);
    const streamCount = Number((data.institutionStreams || []).length || intel.streamCount || 0);
    const budgetUtil = Number(fin.budget_util_pct || intel.budgetUtilPct || data.budgetUtilPct || 0);
    const capitation = Number(fin.capitation_received || intel.capitationTotal || data.capitationTotal || 0);
    const mean = intel.meanScore ?? data.overallMeanScore ?? "—";
    const meanGrade = intel.meanGrade || data.meanGrade || "—";
    const perfIndex = intel.performanceIndex ?? mean;

    const kpis = kpiStrip([
      kpi("learners", "Total Learners", fmt(stats.totalLearners), "cyan", `M ${fmt(stats.totalBoys)} · F ${fmt(stats.totalGirls)}`, intel.learnerDelta),
      kpi("pwd", "Learners (PWD)", fmt(stats.totalPwd || data.totalPwd || 0), "violet", "Special needs"),
      kpi("teachers", "Teachers", fmt(stats.totalTeachers), "teal", `M ${fmt(staff.teachersMale ?? 0)} · F ${fmt(staff.teachersFemale ?? 0)}`),
      kpi("staff", "Support Staff", fmt(stats.totalSupportStaff), "indigo", `M ${fmt(staff.supportMale ?? staff.male ?? 0)} · F ${fmt(staff.supportFemale ?? staff.female ?? 0)}`),
      kpi("classes", "Classes", fmt(classCount), "blue"),
      kpi("streams", "Streams", fmt(streamCount), "cyan"),
      kpi("att", "Attendance Today", `${att}%`, att >= 85 ? "green" : "amber"),
      kpi("lessons", "Active Lessons", fmt(intel.lessonsToday || data.lessonsToday || 0), "amber"),
      kpi("active-t", "Active Teachers", fmt(stats.totalTeachersPresent || 0), "green"),
      kpi("active-l", "Active Learners", fmt(stats.totalActiveLearners || stats.frequentlyActiveLearners || 0), "green"),
      kpi("discipline", "Open Cases", fmt(intel.disciplineOpen ?? 0), Number(intel.disciplineOpen) > 0 ? "red" : "green"),
      kpi("capitation", "Capitation", fmt(capitation), "gold"),
      kpi("budget", "Budget Used", `${budgetUtil}%`, "gold"),
      kpi("mean", "Mean Score", mean, "gold"),
      kpi("ipi", "Performance Index", perfIndex, "indigo")
    ]);

    const gradeRows = (data.learnersByGrade || []).map((r) => {
      const total = Number(r.total || 0) || Number(r.male || 0) + Number(r.female || 0);
      const pct = stats.totalLearners ? Math.round((total / stats.totalLearners) * 100) : 0;
      return [esc(r.grade_label || r.grade), fmt(r.male || 0), fmt(r.female || 0), fmt(total), `${pct}%`];
    });

    const coverageRows = (intel.lessonCoverageByTeacher || data.lessonCoverageByTeacher || []).slice(0, 12).map((r) => [
      esc(r.teacher_name || r.teacher || "—"),
      esc(r.learning_area || "—"),
      fmt(r.allocated || r.total || 0),
      fmt(r.covered || 0),
      `${Number(r.coverage_pct || r.pct || 0)}%`
    ]);

    return `<div class="iap-canvas iap-canvas--institution">
      ${refreshBar("institution", data)}
      ${filterBar("institution", data, intel)}
      ${zone("Executive KPIs", kpis)}
      ${zone("Population Analytics", row(4,
        chartPanel("inst-pop-learners", "Learners M/F", "doughnut"),
        chartPanel("inst-pop-teachers", "Teachers M/F", "doughnut"),
        chartPanel("inst-pop-staff", "Staff M/F", "doughnut"),
        chartPanel("inst-pop-pwd", "PWD M/F", "doughnut")
      ))}
      ${zone("Learners by Grade", gradeChips(data) + dataTable(["Grade", "Male", "Female", "Total", "%"], gradeRows, "No learners registered in any grade."))}
      ${zone("Live Attendance", gaugeTrio(["Learners", "Teachers", "Support Staff"], [
        att,
        stats.totalTeachers ? Math.round((Number(stats.totalTeachersPresent || 0) / stats.totalTeachers) * 100) : 0,
        stats.totalSupportStaff ? Math.round((Number(stats.totalSupportPresent || 0) / stats.totalSupportStaff) * 100) : 0
      ]) + row(2, chartPanel("inst-attendance", "Attendance Trend", "line"), chartPanel("inst-att-heatmap", "Weekly Heatmap", "bar")))}
      ${zone("Teacher Distribution", laChips(data, intel) + row(2, chartPanel("inst-subject-perf", "By Learning Area", "doughnut", "iap-panel--tall"), chartPanel("inst-teachers-la", "Teacher Count", "bar")))}
      ${L?.liveLessonAttendancePanel ? zone("Live Lesson Board", L.liveLessonAttendancePanel()) : ""}
      ${zone("Academic Performance", heroKpis([[mean, "Institution Mean Score"], [meanGrade, "Mean Grade"]]) + row(4,
        chartPanel("inst-mean-score", "Mean Gauge", "gauge"),
        chartPanel("inst-hub-parent-mean", "Mean Trend", "line"),
        chartPanel("teacher-mean-stream", "By Stream", "bar"),
        chartPanel("teacher-mean-grade-detail", "By Grade", "bar")
      ) + row(2,
        chartPanel("inst-performance", "Assessment Matrix", "matrix", "iap-panel--tall"),
        chartPanel("inst-cbc-categories", "Performance Categories", "doughnut")
      ))}
      ${zone("Lesson Coverage", dataTable(["Teacher", "Learning Area", "Allocated", "Covered", "%"], coverageRows, "No lesson coverage data recorded.") + row(2, chartPanel("inst-hub-tsc-coverage", "Coverage %", "doughnut"), chartPanel("inst-lesson-trend", "Coverage Trend", "line")))}
      ${zone("Class Attendance by Teacher", chartPanel("inst-class-attendance", "Daily Rate by Teacher", "bar", "iap-panel--full iap-panel--tall"))}
      ${zone("Discipline Analytics", row(3,
        chartPanel("inst-misconduct-trend", "Cases Trend", "line"),
        chartPanel("inst-misconduct-grade", "By Grade", "bar"),
        chartPanel("inst-misconduct-type", "By Offence", "doughnut")
      ))}
      ${zone("Finance Summary", row(4,
        chartPanel("inst-hub-fin-fees", "Fee Collection", "line"),
        chartPanel("fin-capitation", "Capitation", "doughnut"),
        chartPanel("fin-expense", "Expenditure", "bar"),
        chartPanel("fin-budget-utilization", "Budget Utilization", "gauge")
      ))}
      ${announcements(data)}
    </div>`;
  }

  /* ─── ENTERPRISE ─── */
  function buildEnterprise(stats, data, intel) {
    const nat = data.enterpriseOverview || intel.enterpriseOverview || {};
    return `<div class="iap-canvas iap-canvas--enterprise">
      ${refreshBar("enterprise", data)}
      <div class="iap-inst-search">
        <i class="fa-solid fa-magnifying-glass"></i>
        <input type="search" id="iapInstitutionSearch" placeholder="Search institution by name, code, or county…" data-dash-institution-search />
        <select id="iapCountyFilter" data-dash-county-filter><option value="">All counties</option></select>
      </div>
      ${kpiStrip([
        kpi("inst", "Institutions", fmt(nat.totalInstitutions || data.institutionCount || 0), "indigo"),
        kpi("learners", "National Learners", fmt(data.nationalLearners || stats.totalLearners || 0), "cyan", "", intel.enrollmentDelta),
        kpi("teachers", "National Teachers", fmt(stats.totalTeachers || 0), "teal"),
        kpi("users", "Platform Users", fmt(nat.totalUsers || 0), "blue"),
        kpi("att", "Avg Attendance", `${intel.attendanceRatePct || 0}%`, "green"),
        kpi("mean", "National Mean", intel.meanScore || "—", "gold"),
        kpi("cap", "Capitation", fmt(intel.capitationTotal || 0), "gold"),
        kpi("compliance", "Compliance", `${intel.compliancePct || 0}%`, "green"),
        kpi("discipline", "Open Cases", fmt(intel.disciplineOpen || 0), "red"),
        kpi("counties", "Counties", fmt(intel.countyCount || 47), "violet"),
        kpi("active", "Active Institutions", fmt(nat.activeInstitutions || 0), "green"),
        kpi("rank", "Top Performer", intel.topInstitution || "—", "amber")
      ])}
      ${row(4,
        chartPanel("ent-enrollment", "Enrollment Trend", "line"),
        chartPanel("ent-population", "Population by Level", "doughnut"),
        chartPanel("ent-institutions", "Institutions by County", "bar"),
        chartPanel("ent-capitation", "Capitation", "doughnut")
      )}
      ${row(2,
        chartPanel("ent-performance", "Performance Ranking", "bar", "iap-panel--tall"),
        chartPanel("ent-attendance", "Attendance Ranking", "bar", "iap-panel--tall")
      )}
      ${row(4,
        chartPanel("ent-finance-rank", "Finance Ranking", "bar"),
        chartPanel("ent-discipline-rank", "Discipline Ranking", "bar"),
        chartPanel("ent-teacher-rank", "Teacher Ranking", "bar"),
        chartPanel("ent-enrollment-rank", "Enrollment Ranking", "bar")
      )}
      ${announcements(data)}
    </div>`;
  }

  /* ─── MoE / TSC ─── */
  function buildMoe(stats, data, intel) {
    return `<div class="iap-canvas iap-canvas--moe">
      ${refreshBar("moe", data)}
      ${kpiStrip([
        kpi("inst", "Institutions", fmt(intel.institutionCount || 0), "indigo"),
        kpi("counties", "Counties", fmt(intel.countyCount || 47), "violet"),
        kpi("learners", "National Enrollment", fmt(data.nationalLearners || intel.nationalLearners || 0), "cyan"),
        kpi("active", "Active Learners", fmt(data.nationalActiveLearners || 0), "green"),
        kpi("pwd", "Learners (PWD)", fmt(intel.pwdLearners || 0), "violet"),
        kpi("att", "Attendance", `${intel.attendanceRatePct || 0}%`, "green"),
        kpi("mean", "National Mean", intel.meanScore || "—", "gold"),
        kpi("cap", "Capitation Disbursed", fmt(intel.capitationTotal || 0), "gold"),
        kpi("dropout", "Dropout Rate", `${intel.dropoutRate || 0}%`, "red"),
        kpi("welfare", "Welfare Cases", fmt(intel.welfareCases || 0), "amber"),
        kpi("infra", "Infrastructure Score", `${intel.infrastructureScore || 0}%`, "blue"),
        kpi("discipline", "Discipline Cases", fmt(intel.disciplineOpen || 0), "orange"),
        kpi("special", "Special Needs", fmt(intel.specialNeedsCount || 0), "violet"),
        kpi("perf", "Performance Index", intel.performanceIndex || "—", "indigo")
      ])}
      ${row(4,
        chartPanel("moe-enrollment", "Enrollment by County", "bar"),
        chartPanel("moe-performance", "Performance by County", "bar"),
        chartPanel("moe-attendance", "Attendance National", "line"),
        chartPanel("moe-capitation", "Capitation Flow", "line")
      )}
      ${row(3,
        chartPanel("moe-discipline", "Discipline National", "bar"),
        chartPanel("moe-infrastructure", "Infrastructure", "doughnut"),
        chartPanel("moe-special-needs", "Special Needs", "doughnut")
      )}
      ${announcements(data)}
    </div>`;
  }

  function buildTsc(stats, data, intel) {
    return `<div class="iap-canvas iap-canvas--tsc">
      ${refreshBar("tsc", data)}
      ${kpiStrip([
        kpi("teachers", "Teacher Population", fmt(stats.totalTeachers || intel.teacherCount || 0), "teal"),
        kpi("present", "Present Today", fmt(stats.totalTeachersPresent || 0), "green"),
        kpi("absent", "Absent", fmt((stats.totalTeachersAbsentWithApology || 0) + (stats.totalTeachersAbsentWithoutApology || 0)), "red"),
        kpi("att", "Attendance %", `${intel.attendanceRatePct || 0}%`, "green"),
        kpi("mean", "Performance Mean", intel.meanScore || "—", "gold"),
        kpi("coverage", "Lesson Coverage", `${intel.lessonCoveragePct || 0}%`, "cyan"),
        kpi("deploy", "Deployed", fmt(intel.teachersDeployed || stats.totalTeachers || 0), "blue"),
        kpi("transfer", "Transfers", fmt(intel.teacherTransfers || 0), "amber"),
        kpi("discipline", "Discipline", fmt(intel.teacherDiscipline || 0), "orange"),
        kpi("appraisal", "Appraisals Due", fmt(intel.appraisalsDue || 0), "violet"),
        kpi("promo", "Promotions", fmt(intel.promotionsPending || 0), "indigo"),
        kpi("vacancy", "Vacancies", fmt(intel.teacherVacancies || 0), "red")
      ])}
      ${row(4,
        chartPanel("tsc-la-dist", "Learning Area Distribution", "doughnut"),
        chartPanel("tsc-attendance", "Attendance Trend", "line"),
        chartPanel("tsc-performance", "Performance Trend", "line"),
        chartPanel("tsc-deployment", "Deployment Map", "bar")
      )}
      ${row(2, chartPanel("tsc-discipline", "Discipline Cases", "bar"), chartPanel("tsc-appraisal", "Appraisal Status", "doughnut"))}
      ${announcements(data)}
    </div>`;
  }

  /* ─── TEACHER ─── */
  function buildTeacher(stats, data, intel) {
    const L = layoutEng();
    return `<div class="iap-canvas iap-canvas--teacher">
      ${refreshBar("teacher", data)}
      ${filterBar("teacher", data, intel)}
      ${kpiStrip([
        kpi("classes", "My Classes", fmt(intel.classCount || 0), "cyan"),
        kpi("learners", "My Learners", fmt(intel.learnerCount || 0), "green"),
        kpi("att", "My Attendance", `${intel.attendanceRatePct || 0}%`, "green"),
        kpi("coverage", "Lesson Coverage", `${intel.lessonCoveragePct || 0}%`, "teal"),
        kpi("mean", "Class Mean", intel.meanScore || "—", "gold"),
        kpi("pending", "Pending Marking", fmt(intel.assessmentsPending || 0), "amber"),
        kpi("assign", "Assignments", fmt(intel.assignmentsTotal || 0), "indigo"),
        kpi("risk", "At-Risk Learners", fmt(intel.atRiskLearners || 0), "red"),
        kpi("discipline", "Class Discipline", fmt(intel.disciplineCases || 0), "orange")
      ])}
      ${L?.liveLessonAttendancePanel ? zone("Live Lesson", L.liveLessonAttendancePanel()) : ""}
      ${row(4,
        chartPanel("teacher-mean", "Performance Trend", "line"),
        chartPanel("teacher-la", "Learning Areas", "bar"),
        chartPanel("teacher-grade", "Grade Performance", "bar"),
        chartPanel("teacher-assess", "Assessment Completion", "doughnut")
      )}
      ${row(2, chartPanel("teacher-attendance", "Attendance Trend", "line"), chartPanel("teacher-assign-status", "Assignments", "doughnut"))}
      ${announcements(data)}
    </div>`;
  }

  /* ─── PARENT / LEARNER / BOM / HR / FINANCE / SUPPORT / SERVICE ─── */
  function buildParent(stats, data, intel) {
    const learners = intel.linkedLearners || [];
    const selector = learners.length > 1
      ? `<label>Learner <select data-parent-learner-select>${learners.map((l) => `<option value="${escAttr(l.id)}">${esc(l.name)} — ${esc(l.grade || "")}</option>`).join("")}</select></label>`
      : learners.length === 1 ? `<p><strong>Viewing:</strong> ${esc(learners[0].name)}</p>` : `<p class="iap-empty">No linked learners.</p>`;
    return `<div class="iap-canvas iap-canvas--parent">
      ${refreshBar("parent", data)}${selector}
      ${kpiStrip([
        kpi("att", "Attendance", `${intel.attendanceRatePct || 0}%`, "green"),
        kpi("mean", "Mean Score", intel.meanScore || "—", "gold"),
        kpi("assign", "Assignments", fmt(intel.assignmentsTotal || 0), "indigo"),
        kpi("done", "Completed", fmt(intel.assignmentsCompleted || 0), "teal"),
        kpi("overdue", "Overdue", fmt(intel.assignmentsOverdue || 0), "red"),
        kpi("fees", "Fee Balance", fmt(intel.feeBalance || 0), "gold"),
        kpi("discipline", "Discipline", fmt(intel.disciplineCases || 0), "orange"),
        kpi("cbc", "CBC Progress", `${intel.cbcProgressPct || 0}%`, "violet")
      ])}
      ${row(4,
        chartPanel("parent-mean", "Performance Trend", "line"),
        chartPanel("parent-la", "Learning Areas", "doughnut"),
        chartPanel("parent-attendance", "Attendance", "line"),
        chartPanel("parent-assign-status", "Assignments", "doughnut")
      )}
      ${announcements(data)}
    </div>`;
  }

  function buildLearner(stats, data, intel) {
    return `<div class="iap-canvas iap-canvas--learner">
      ${refreshBar("learner", data)}
      ${kpiStrip([
        kpi("mean", "My Mean Score", intel.meanScore || "—", "gold"),
        kpi("att", "Attendance", `${intel.attendanceRatePct || 0}%`, "green"),
        kpi("assign", "Assignments", fmt(intel.assignmentsTotal || 0), "indigo"),
        kpi("done", "Completed", fmt(intel.assignmentsCompleted || 0), "teal"),
        kpi("overdue", "Overdue", fmt(intel.assignmentsOverdue || 0), "red"),
        kpi("discipline", "Discipline", fmt(intel.disciplineCases || 0), "orange")
      ])}
      ${row(3,
        chartPanel("lrnr-performance", "My Performance", "line"),
        chartPanel("lrnr-attendance", "Attendance", "line"),
        chartPanel("lrnr-cbc", "CBC Competencies", "radar")
      )}
      ${announcements(data)}
    </div>`;
  }

  function buildPa(stats, data, intel) {
    const att = attPct(stats, intel);
    return `<div class="iap-canvas iap-canvas--pa">
      ${refreshBar("pa", data)}
      ${kpiStrip([
        kpi("enroll", "Enrollment", fmt(stats.totalLearners), "cyan"),
        kpi("mean", "Performance", intel.meanScore || "—", "gold"),
        kpi("discipline", "Discipline", fmt(intel.disciplineOpen ?? 0), "orange"),
        kpi("att", "Attendance", `${att}%`, "green"),
        kpi("events", "School Activities", fmt(intel.schoolEvents || 0), "amber"),
        kpi("engage", "Parent Engagement", fmt(intel.parentEngagement || 0), "pink"),
        kpi("teachers", "Teachers", fmt(stats.totalTeachers), "teal"),
        kpi("cap", "Capitation", fmt(intel.capitationTotal || 0), "gold")
      ])}
      ${zone("PA Analytics", row(3,
        chartPanel("pa-enrollment", "Enrollment Trend", "line"),
        chartPanel("pa-performance", "Academic Performance", "bar"),
        chartPanel("pa-attendance", "Attendance", "line")
      ) + row(3,
        chartPanel("pa-discipline", "Discipline by Grade", "bar"),
        chartPanel("pa-activities", "School Activities", "bar"),
        chartPanel("pa-engagement", "Parent Engagement", "line")
      ))}
      ${announcements(data)}
    </div>`;
  }

  function buildBom(stats, data, intel) {
    const att = attPct(stats, intel);
    return `<div class="iap-canvas iap-canvas--bom">
      ${refreshBar("bom", data)}
      ${kpiStrip([
        kpi("enroll", "Enrollment", fmt(stats.totalLearners), "cyan"),
        kpi("teachers", "Teachers", fmt(stats.totalTeachers), "teal"),
        kpi("mean", "Performance", intel.meanScore || "—", "gold"),
        kpi("att", "Attendance", `${att}%`, "green"),
        kpi("discipline", "Discipline Cases", fmt(intel.disciplineOpen ?? 0), Number(intel.disciplineOpen) > 0 ? "red" : "green"),
        kpi("cap", "Capitation", fmt(intel.capitationTotal || 0), "gold"),
        kpi("finance", "Finance Health", `${intel.compliancePct || 0}%`, "indigo"),
        kpi("infra", "Infrastructure", `${intel.infrastructureScore || 0}%`, "blue"),
        kpi("meetings", "BoM Meetings", fmt(intel.bomMeetings || 0), "violet"),
        kpi("pa-events", "School Activities", fmt(intel.schoolEvents || 0), "amber"),
        kpi("pa-engage", "Parent Engagement", fmt(intel.parentEngagement || 0), "pink"),
        kpi("pa-disc", "PA Discipline View", fmt(intel.disciplineOpen ?? 0), "orange")
      ])}
      ${zone("Governance Analytics", row(4,
        chartPanel("bom-enrollment", "Enrollment Trend", "line"),
        chartPanel("bom-performance", "Academic Performance", "bar"),
        chartPanel("bom-finance", "Finance Overview", "doughnut"),
        chartPanel("bom-attendance", "Attendance Trend", "line")
      ))}
      ${zone("BoM & PA Oversight", row(3,
        chartPanel("pa-discipline", "Discipline by Grade", "bar"),
        chartPanel("pa-activities", "School Activities", "bar"),
        chartPanel("pa-engagement", "Parent Engagement", "line")
      ))}
      ${announcements(data)}
    </div>`;
  }

  function buildFinance(stats, data, intel) {
    const fin = data.financeSessionSync || {};
    return `<div class="iap-canvas iap-canvas--finance">
      ${refreshBar("finance", data)}${filterBar("finance", data, intel)}
      ${kpiStrip([
        kpi("fees", "Fees Today", fmt(stats.totalFeesCollectedToday), "gold"),
        kpi("cap", "Capitation", fmt(fin.capitation_received || 0), "teal"),
        kpi("balance", "Balance", fmt(fin.available_balance || 0), "green"),
        kpi("outstanding", "Outstanding", fmt(fin.outstanding_balance || 0), "red"),
        kpi("expense", "Expenses", fmt(fin.expenses_ytd || 0), "orange"),
        kpi("collection", "Collection Rate", `${intel.collectionRatePct || 0}%`, "violet"),
        kpi("budget", "Budget Used", `${fin.budget_util_pct || 0}%`, "indigo"),
        kpi("grant", "Grants", fmt(fin.grant_other || 0), "cyan")
      ])}
      ${row(4,
        chartPanel("fin-fees-trend", "Fee Collection", "line"),
        chartPanel("fin-capitation", "Capitation", "doughnut"),
        chartPanel("fin-expense", "Expenditure", "bar"),
        chartPanel("fin-cash-flow", "Cash Flow", "line")
      )}
    </div>`;
  }

  function buildHr(stats, data, intel) {
    return `<div class="iap-canvas iap-canvas--hr">
      ${refreshBar("hr", data)}
      ${kpiStrip([
        kpi("teachers", "Teachers", fmt(stats.totalTeachers), "teal"),
        kpi("staff", "Support Staff", fmt(stats.totalSupportStaff), "indigo"),
        kpi("present", "Present", fmt(stats.totalTeachersPresent), "green"),
        kpi("leave", "On Leave", fmt(stats.totalTeachersOfficialLeave), "amber"),
        kpi("vacancy", "Vacancies", fmt(intel.vacancies || 0), "red"),
        kpi("coverage", "Lesson Coverage", `${intel.lessonCoveragePct || 0}%`, "cyan"),
        kpi("cpd", "CPD Activities", fmt(intel.cpdActivities || 0), "violet"),
        kpi("appraisal", "Appraisals", fmt(intel.appraisalsDue || 0), "gold")
      ])}
      ${row(4,
        chartPanel("hr-attendance", "Staff Attendance", "line"),
        chartPanel("hr-gender", "Gender Mix", "doughnut"),
        chartPanel("hr-leave-types", "Leave Types", "doughnut"),
        chartPanel("hr-recruitment", "Recruitment", "bar")
      )}
    </div>`;
  }

  function buildSupportStaff(stats, data, intel) {
    return `<div class="iap-canvas iap-canvas--support-staff">
      ${refreshBar("support-staff", data)}
      ${kpiStrip([
        kpi("att", "Attendance", `${intel.attendanceRatePct || 0}%`, "green"),
        kpi("tasks", "Tasks", fmt(intel.tasksTotal || 0), "indigo"),
        kpi("leave", "Leave Balance", fmt(intel.leaveBalance || 0), "amber"),
        kpi("payroll", "Last Pay", fmt(intel.lastPayAmount || 0), "gold")
      ])}
      ${row(2, chartPanel("sup-attendance", "Attendance", "line"), chartPanel("sup-schedule", "Schedule", "bar"))}
      ${announcements(data)}
    </div>`;
  }

  function buildServiceProvider(stats, data, intel) {
    return `<div class="iap-canvas iap-canvas--service-provider">
      ${refreshBar("service-provider", data)}
      ${kpiStrip([
        kpi("tenders", "Active Tenders", fmt(intel.activeTenders || 0), "cyan"),
        kpi("contracts", "Contracts", fmt(intel.activeContracts || 0), "teal"),
        kpi("invoices", "Invoices", fmt(intel.pendingInvoices || 0), "gold"),
        kpi("payments", "Payments Due", fmt(intel.paymentsDue || 0), "red"),
        kpi("rating", "Performance Rating", intel.performanceRating || "—", "green")
      ])}
      ${row(2, chartPanel("sp-tenders", "Tender Pipeline", "bar"), chartPanel("sp-payments", "Payment Status", "doughnut"))}
    </div>`;
  }

  function buildPrincipal(stats, data, intel) {
    return buildInstitution(stats, data, intel).replace("iap-canvas--institution", "iap-canvas--principal");
  }

  function buildCounty(stats, data, intel) {
    return buildMoe(stats, data, intel).replace("iap-canvas--moe", "iap-canvas--county");
  }

  function buildCompliance(stats, data, intel) {
    return `<div class="iap-canvas">${refreshBar("compliance", data)}${kpiStrip([kpi("score", "Compliance Score", `${intel.compliancePct || 0}%`, "green")])}${row(2, chartPanel("compliance-trend", "Trend", "line"), chartPanel("compliance-areas", "By Area", "bar"))}</div>`;
  }

  function buildRisk(stats, data, intel) {
    return `<div class="iap-canvas">${refreshBar("risk", data)}${kpiStrip([kpi("risk", "Risk Index", intel.riskIndex || "—", "red")])}${row(2, chartPanel("risk-matrix", "Risk Matrix", "bar"), chartPanel("risk-trend", "Trend", "line"))}</div>`;
  }

  const BUILDERS = {
    institution: buildInstitution,
    principal: buildPrincipal,
    enterprise: buildEnterprise,
    moe: buildMoe,
    county: buildCounty,
    tsc: buildTsc,
    teacher: buildTeacher,
    parent: buildParent,
    learner: buildLearner,
    bom: buildBom,
    pa: buildPa,
    finance: buildFinance,
    hr: buildHr,
    "support-staff": buildSupportStaff,
    "service-provider": buildServiceProvider,
    compliance: buildCompliance,
    risk: buildRisk
  };

  function getBuilder(scope) {
    return BUILDERS[scope] || buildInstitution;
  }

  function wirePlatform(panel) {
    if (!panel || panel.dataset.iapWired === "1") return;
    panel.dataset.iapWired = "1";
    panel.querySelector("[data-iap-refresh-now]")?.addEventListener("click", () => {
      if (typeof global.loadDashboard === "function") {
        global.loadDashboard({ silent: false, scope: global.currentDashboardScope });
      }
    });
    panel.querySelector("#iapAutoRefreshToggle")?.addEventListener("change", (ev) => {
      if (ev.target.checked) {
        global.startDashboardAutoRefresh?.();
      } else {
        global.stopDashboardAutoRefresh?.();
      }
    });
    panel.querySelector("[data-dash-export-pdf]")?.addEventListener("click", () => {
      const inst = Number(global.dashboardSummaryInstitutionId || 0) || "";
      const scope = global.currentDashboardScope || "institution";
      const token = typeof global.token === "function" ? global.token() : "";
      window.open(`/api/dashboard/export?scope=${encodeURIComponent(scope)}&institution_id=${inst}&format=pdf&token=${encodeURIComponent(token)}`, "_blank");
    });
    panel.querySelector("[data-iap-configure-widgets]")?.addEventListener("click", () => {
      global.IMIS_DASHBOARD_WIDGETS?.openConfigurator?.(panel, global.currentDashboardScope || "institution");
    });
    if (global.IMIS_DASHBOARD_WIDGETS?.applyVisibility) {
      global.IMIS_DASHBOARD_WIDGETS.applyVisibility(panel, global.currentDashboardScope || "institution");
    }
    panel.querySelectorAll("[data-grade-chip]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const grade = chip.getAttribute("data-grade-chip");
        const sel = panel.querySelector('[data-dash-filter="grade"]');
        if (sel) {
          sel.value = grade;
          panel.querySelector("[data-dash-filter-apply]")?.click();
        }
      });
    });
    if (layoutEng()?.wireLiveLessonStream) {
      layoutEng().wireLiveLessonStream(panel, global.currentDashboardScope || "institution");
    }
  }

  global.IMIS_ANALYTICS_PLATFORM = {
    REV,
    REFRESH_MS,
    active: true,
    BUILDERS,
    getBuilder,
    wirePlatform,
    refreshBar,
    kpiStrip,
    chartPanel,
    row,
    zone,
    announcements
  };
})(typeof window !== "undefined" ? window : globalThis);
