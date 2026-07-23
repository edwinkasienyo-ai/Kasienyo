const INSTITUTION_DASHBOARD = {

  panel: null,

  _laColors: ["#6ee89a", "#74b9ff", "#d4a8ff", "#ffbb45", "#ff7070", "#5de8d8", "#a29bfe", "#fdcb6e", "#81ecec", "#fab1a0"],
  _streamColors: ["#f5a623", "#e17055", "#00cec9", "#0984e3", "#6c5ce7", "#fd79a8", "#55efc4", "#ffeaa7"],

  _chipColor(list, key) {
    let h = 0;
    const s = String(key || "");
    for (let i = 0; i < s.length; i += 1) h = ((h << 5) - h) + s.charCodeAt(i);
    return list[Math.abs(h) % list.length];
  },

  _laShortLabel(la) {
    const key = String(la || "").trim();
    if (/english/i.test(key)) return key.includes("/") ? "Eng/KSL" : "English";
    if (/kiswahili/i.test(key)) return key.includes("/") ? "Kis/KSL" : "Kiswahili";
    if (/mathematic/i.test(key)) return "Math";
    if (/integrated/i.test(key)) return "Int Sci";
    if (/agriculture/i.test(key)) return "AGR";
    if (/social/i.test(key)) return "SST";
    if (/religious|cre\b/i.test(key)) return "RE";
    if (/creative/i.test(key)) return "CRT";
    if (/pre-technical/i.test(key)) return "PT";
    return key.split(" ")[0];
  },

  _fmtRefreshedAt(iso) {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "";
      return d.toLocaleString("en-KE", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit", hour12: true
      });
    } catch (_) {
      return "";
    }
  },

  _trendLabel(trend) {
    if (trend === "up") return "↑ Up";
    if (trend === "down") return "↓ Down";
    return "→ Flat";
  },

  async init(forceRemount = false) {
    this.panel = document.getElementById('panel-institution');
    if (!this.panel) return;
    this.panel.style.display = 'block';

    const alreadyMounted = this._mounted && this.panel.querySelector('#kpi-total-learners');
    if (!alreadyMounted || forceRemount) {
      this._mounted = true;
      this.render();
      IMIS_V2.bindSections(this.panel);
    }

    IMIS_V2.startClock('portal-clock');
    void Promise.allSettled([
      IMIS_V2.loadRiskPanel('inst-'),
      IMIS_V2.loadAiPanel('inst-', 'institution')
    ]);
    this._paintCachedKpis();
    await this.loadAll({ deferHeavy: true });
    if (this._refreshTimer) {
      if (window.IMIS_POLL) window.IMIS_POLL.clear("dashboard-institution");
      else clearInterval(this._refreshTimer);
    }
    const reload = () => {
      if (document.hidden) return Promise.resolve();
      const mod = String(window.currentModule || sessionStorage.getItem("imis_dashboard_module") || "");
      if (/exam-assessment|exam-marks|exam-entry|exam-workflow/i.test(mod)) return Promise.resolve();
      return this.loadAll({ fresh: false, deferHeavy: false }).then((meta) => {
        if (meta?.endpointFailures?.length) {
          throw new Error(meta.endpointFailures.join(','));
        }
      });
    };
    if (!this._eventBound) {
      this._eventBound = true;
      window.addEventListener("imis-learner-biodata-updated", (ev) => {
        void this.refreshLearnerKpis(ev?.detail).catch(() => {});
      });
      window.addEventListener("imis-dashboard-refresh", (ev) => {
        if (document.hidden) return Promise.resolve();
        const source = String(ev?.detail?.source || "");
        if (source === "marks-sync") {
          void this.loadMarksEntryTrend({ fresh: true }).catch(() => {});
          return Promise.resolve();
        }
        return reload();
      });
      window.addEventListener("imis-entry-auth-updated", () => {
        if (document.hidden) return;
        this.loadAll({ fresh: true }).catch(() => {});
      });
    }
    if (window.IMIS_POLL) {
      window.IMIS_POLL.setInterval("dashboard-institution", reload, 120000, { serverPoll: true, minMs: 120000 });
      window.IMIS_POLL.setInterval("dashboard-institution-marks-trend", () => {
        if (document.hidden) return;
        this.loadMarksEntryTrend().catch(() => {});
      }, 300000);
      this._refreshTimer = true;
    } else {
      this._refreshTimer = setInterval(reload, 120000);
      this._marksTrendTimer = setInterval(() => {
        if (document.hidden) return;
        this.loadMarksEntryTrend().catch(() => {});
      }, 300000);
    }
  },

  async loadMarksEntryTrend(opts = {}) {
    const marksTrend = await IMIS_DATA.getMarksEntryProgress({ fresh: Boolean(opts?.fresh) }).catch(() => null);
    if (!marksTrend) return;
    if (marksTrend.batchNumber && IMIS_DATA.cacheActiveBatch) {
      IMIS_DATA.cacheActiveBatch({
        batchNumber: marksTrend.batchNumber,
        refreshedAt: marksTrend.refreshedAt
      });
    }
    const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    this.renderMarksEntryTrend(marksTrend, esc);
  },

  renderMarksEntryTrend(marksTrend, esc) {
    const pct = IMIS_DATA.safe(marksTrend.pct, 0);
    const refreshed = this._fmtRefreshedAt(marksTrend.refreshedAt);
    const batchMeta = marksTrend.batchNumber
      ? `Batch: ${marksTrend.batchNumber}${refreshed ? ` · Updated ${refreshed}` : ""}`
      : refreshed ? `Updated ${refreshed}` : "";

    const setBatch = (id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = batchMeta;
    };
    setBatch("inst-marks-entry-batch");
    setBatch("inst-marks-trend-batch");

    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    setText("inst-marks-entry-pct", `${pct.toFixed(1)}% (${IMIS_DATA.safe(marksTrend.filled, 0)} / ${IMIS_DATA.safe(marksTrend.expected, 0)} cells)`);
    setText("inst-marks-trend-pct-label", `${pct.toFixed(1)}%`);
    setText("inst-marks-trend-counts", `${IMIS_DATA.safe(marksTrend.filled, 0)}/${IMIS_DATA.safe(marksTrend.expected, 0)} cells · ${IMIS_DATA.safe(marksTrend.teacherCount, 0)} teachers`);

    ["inst-marks-entry-bar", "inst-marks-trend-bar"].forEach((id) => {
      const barEl = document.getElementById(id);
      if (barEl) barEl.style.width = `${Math.min(100, pct)}%`;
    });
    const wrapEl = document.getElementById("inst-marks-trend-wrap");
    if (wrapEl) wrapEl.style.display = marksTrend.expected ? "block" : "none";

    const teacherList = (marksTrend.teachers || [])
      .slice()
      .sort((a, b) => String(a.staffName || "").localeCompare(String(b.staffName || "")));
    const chips = teacherList.map((t) => {
      const scope = [...(t.grades || []).filter(Boolean), ...(t.streams || []).filter(Boolean)].join(" · ");
      const las = (t.learningAreas || []).join(", ");
      const title = [scope, las].filter(Boolean).join(" — ");
      const tpct = IMIS_DATA.safe(t.pct, 0);
      const detail = t.expected
        ? `${tpct.toFixed(1)}% (${IMIS_DATA.safe(t.filled, 0)}/${IMIS_DATA.safe(t.expected, 0)})`
        : `${tpct.toFixed(1)}%`;
      const color = this._chipColor(this._streamColors, t.staffName);
      return `<span class="imis-exam-chip imis-exam-chip--teacher" style="border-color:${color}55;background:${color}22" title="${esc(title || las || "Entry authorization")}"><strong>${esc(t.staffName)}</strong> ${detail}</span>`;
    }).join("");
    const countNote = teacherList.length
      ? `<span class="imis-marks-trend-count">${teacherList.length} authorized teacher${teacherList.length === 1 ? "" : "s"}</span>`
      : "";
    const teachersHtml = `${countNote}${chips || '<span class="small-note">No teachers in entry authorization for this batch.</span>'}`;
    ["inst-marks-entry-teachers", "inst-marks-trend-teachers"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = teachersHtml;
    });
  },

  async refreshLearnerKpis(detail) {
    const learners = detail?.total != null
      ? detail
      : await IMIS_DATA.getLearnerStats({ fresh: true }).catch(() => null);
    if (!learners) return;
    const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    setText('kpi-total-learners', IMIS_DATA.safe(learners.total, 0).toLocaleString());
    const dupNote = IMIS_DATA.safe(learners.duplicateAdmissionNumbers, 0) > 0
      ? ` · ${IMIS_DATA.safe(learners.duplicateAdmissionNumbers, 0)} duplicate adm.`
      : '';
    setText('kpi-learner-gender', `♂ ${IMIS_DATA.safe(learners.male,0).toLocaleString()} \u00a0 ♀ ${IMIS_DATA.safe(learners.female,0).toLocaleString()}${dupNote}`);
    this.renderLearnerPopulation(learners, esc);
  },

  renderLearnerPopulation(learners, esc) {
    const gradeEl = document.getElementById('inst-grade-breakdown');
    const genderStatsEl = document.getElementById('inst-learner-gender-stats');
    if (!learners) return;
    const total = IMIS_DATA.safe(learners.total, 0);
    const male = IMIS_DATA.safe(learners.male, 0);
    const female = IMIS_DATA.safe(learners.female, 0);
    const malePct = total ? Math.round((male / total) * 1000) / 10 : 0;
    const femalePct = total ? Math.round((female / total) * 1000) / 10 : 0;
    if (genderStatsEl) {
      genderStatsEl.innerHTML = `
        <div class="imis-learner-pop-stat imis-learner-pop-stat--male">
          <span class="imis-learner-pop-stat__label">Male</span>
          <strong>${male.toLocaleString()}</strong>
          <em>${malePct}%</em>
        </div>
        <div class="imis-learner-pop-stat imis-learner-pop-stat--female">
          <span class="imis-learner-pop-stat__label">Female</span>
          <strong>${female.toLocaleString()}</strong>
          <em>${femalePct}%</em>
        </div>
        <div class="imis-learner-pop-stat imis-learner-pop-stat--total">
          <span class="imis-learner-pop-stat__label">Total</span>
          <strong>${total.toLocaleString()}</strong>
        </div>`;
    }
    if (gradeEl && learners.byGrade?.length) {
      const maxCount = Math.max(...learners.byGrade.map((g) => Number(g.count ?? g.total ?? 0)), 1);
      gradeEl.innerHTML = learners.byGrade.map((g, idx) => {
        const count = Number(g.count ?? g.total ?? 0);
        const pct = Math.round((count / maxCount) * 100);
        const hue = 190 + (idx * 11) % 80;
        return `<div class="imis-learner-pop-grade" style="--grade-bar:${pct}%;--grade-color:hsl(${hue},72%,52%)">
          <div class="imis-learner-pop-grade__head">
            <span class="imis-learner-pop-grade__label">${esc(g.grade)}</span>
            <strong class="imis-learner-pop-grade__count">${count.toLocaleString()}</strong>
          </div>
          <div class="imis-learner-pop-grade__track"><span class="imis-learner-pop-grade__fill"></span></div>
        </div>`;
      }).join('');
    } else if (gradeEl) {
      gradeEl.innerHTML = '<p class="small-note">No grade enrolment data yet.</p>';
    }
    IMIS_V2.scheduleCharts?.(() => {
      IMIS_CHARTS.drawGenderDonut('chart-inst-gender', male, female);
    });
  },

  renderExamPerformanceBlock(data, ids, esc, opts = {}) {
    const batchEl = document.getElementById(ids.batch);
    const summaryEl = document.getElementById(ids.summary);
    const top3El = document.getElementById(ids.top3);
    const isPrevious = Boolean(opts.isPrevious);
    const compare = opts.compareWith || data?.previousComparison || null;
    const fmtDelta = (delta, trend) => {
      if (delta == null || Number.isNaN(Number(delta))) return "";
      const n = Number(delta);
      const sign = n > 0 ? "+" : "";
      const cls = n > 0 ? "imis-perf-delta--up" : n < 0 ? "imis-perf-delta--down" : "imis-perf-delta--flat";
      const trendTxt = this._trendLabel(trend || (n > 0.05 ? "up" : n < -0.05 ? "down" : "flat"));
      return `<span class="imis-perf-delta ${cls}" title="Change vs previous exam">${sign}${n.toFixed(1)} <em class="imis-perf-trend">${trendTxt}</em></span>`;
    };
    if (batchEl) {
      if (!data?.batchNumber) {
        batchEl.textContent = "";
      } else if (isPrevious) {
        batchEl.innerHTML = `${esc(data.batchNumber)} · ${esc(data.session || "")} ${esc(data.term || "")}`.trim()
          + `<span class="imis-perf-prev-note"> · Gr1–8: End Term 1 · Gr9: Head Start</span>`;
      } else {
        const ep = data.entryProgress || {};
        const entryBadge = ep.expected
          ? ` · <span class="imis-entry-slot-badge">Entry ${IMIS_DATA.safe(ep.filled, 0)}/${IMIS_DATA.safe(ep.expected, 0)}</span>`
          : "";
        const entryPct = ep.expected ? ` (${IMIS_DATA.safe(ep.pct, 0).toFixed(1)}%)` : "";
        batchEl.innerHTML = `${esc(data.batchNumber)} · ${esc(data.session || "")} ${esc(data.term || "")}${entryBadge}${entryPct}`;
      }
    }
    if (summaryEl && data) {
      const laByGrade = data.laMeansByGrade || {};
      const laByStream = data.laMeansByStreamGrade || {};
      const gradeKey = (label) => {
        const m = String(label || "").match(/(\d+)/);
        return m ? `g${m[1]}` : String(label || "").trim().toLowerCase();
      };
      const streamByGrade = new Map();
      (data.streamMeans || []).forEach((s) => {
        const label = String(s.label || "");
        const parts = label.split(/\s*[·\-–—]\s*/);
        const grade = String(parts[0] || label).trim();
        const stream = String(parts.slice(1).join(" · ") || parts[0] || label).trim();
        const gk = gradeKey(grade);
        if (!streamByGrade.has(gk)) streamByGrade.set(gk, []);
        const streamCompare = compare?.streamMeans?.[label];
        const streamColor = this._chipColor(this._streamColors, stream);
        streamByGrade.get(gk).push({
          stream,
          label,
          mean: IMIS_DATA.safe(s.mean, 0),
          deltaHtml: !isPrevious && streamCompare ? fmtDelta(streamCompare.meanDelta, streamCompare.trend) : "",
          color: streamColor
        });
      });
      const gradeBlocks = (data.byGrade || []).map((g) => {
        const streams = streamByGrade.get(gradeKey(g.grade)) || [];
        const gradeLas = laByGrade[g.grade]
          || Object.entries(laByGrade).find(([k]) => gradeKey(k) === gradeKey(g.grade))?.[1]
          || [];
        const gradeCompare = compare?.byGrade?.[g.grade];
        const gradeDeltaHtml = !isPrevious && gradeCompare ? fmtDelta(gradeCompare.meanDelta, gradeCompare.trend) : "";
        const prevNote = !isPrevious && gradeCompare?.sourceLabel
          ? `<span class="imis-perf-prev-ref" title="${esc(gradeCompare.sourceBatch || "")}">vs ${esc(gradeCompare.sourceLabel)} (${IMIS_DATA.safe(gradeCompare.previousMean, 0).toFixed(1)}%)</span>`
          : "";
        const gradeLaHtml = gradeLas.map((l) => {
          const laDelta = compare?.laMeansByGrade?.[g.grade]?.[l.la] || compare?.laMeans?.[l.la];
          const laColor = this._chipColor(this._laColors, l.la);
          const shortLa = this._laShortLabel(l.la);
          return `<span class="imis-exam-chip imis-exam-chip--la" style="border-color:${laColor}66;background:${laColor}1a;color:${laColor}" title="${esc(l.la)}">${esc(shortLa)} ${IMIS_DATA.safe(l.mean, 0).toFixed(1)}${!isPrevious && laDelta ? fmtDelta(laDelta.meanDelta, laDelta.trend) : ""}</span>`;
        }).join("");
        const streamHtml = streams.map((s) => {
          const streamLas = laByStream[s.label] || [];
          const streamLaRow = streamLas.length
            ? `<div class="imis-perf-stream-la-row imis-exam-chip-grid">${streamLas.map((l) => {
              const laColor = this._chipColor(this._laColors, l.la);
              const shortLa = this._laShortLabel(l.la);
              return `<span class="imis-exam-chip imis-exam-chip--la imis-exam-chip--stream-la" style="border-color:${laColor}55;background:${laColor}15;color:${laColor}" title="${esc(l.la)}">${esc(shortLa)} ${IMIS_DATA.safe(l.mean, 0).toFixed(1)}</span>`;
            }).join("")}</div>`
            : "";
          return `<div class="imis-perf-stream-block">
            <span class="imis-exam-chip imis-exam-chip--stream" style="border-color:${s.color}77;background:${s.color}22;color:${s.color}"><strong>${esc(s.stream)}</strong> ${s.mean.toFixed(1)}% ${s.deltaHtml}</span>
            ${streamLaRow}
          </div>`;
        }).join("");
        return `<div class="imis-perf-grade-block${isPrevious ? " imis-perf-grade-block--previous" : ""}">
          <div class="imis-perf-grade-head">
            <span class="imis-exam-chip imis-exam-chip--grade imis-perf-grade-gold">
              <strong class="imis-grade-label-gold">${esc(g.grade)}</strong> mean ${IMIS_DATA.safe(g.mean, 0).toFixed(1)}% ${gradeDeltaHtml}
            </span>
            ${prevNote}
          </div>
          ${gradeLaHtml ? `<div class="imis-perf-la-row imis-exam-chip-grid">${gradeLaHtml}</div>` : ""}
          ${streams.length ? `<div class="imis-perf-stream-row">${streamHtml}</div>` : ""}
        </div>`;
      }).join("");
      const schoolDeltaHtml = !isPrevious && compare ? fmtDelta(compare.schoolMeanDelta, compare.schoolTrend) : "";
      const ep = data.entryProgress || {};
      const metaRow = !isPrevious ? `
        <div class="imis-perf-meta-row">
          <span class="imis-perf-meta-chip">Learners assessed <strong>${IMIS_DATA.safe(data.learnersAssessed, 0)}</strong> / ${IMIS_DATA.safe(data.learnersTotal, 0)}</span>
          <span class="imis-perf-meta-chip">Grades with means <strong>${IMIS_DATA.safe(data.gradesWithMeans, 0)}</strong></span>
          ${ep.expected ? `<span class="imis-perf-meta-chip imis-perf-meta-chip--entry">Marks entry <strong>${IMIS_DATA.safe(ep.filled, 0)}/${IMIS_DATA.safe(ep.expected, 0)}</strong> (${IMIS_DATA.safe(ep.pct, 0).toFixed(1)}%)</span>` : ""}
          ${compare?.previousSchoolMean != null ? `<span class="imis-perf-meta-chip">Previous school mean <strong>${IMIS_DATA.safe(compare.previousSchoolMean, 0).toFixed(1)}%</strong></span>` : ""}
        </div>` : "";
      const laChips = (data.laMeans || []).map((l) => {
        const laDelta = compare?.laMeans?.[l.la];
        const laColor = this._chipColor(this._laColors, l.la);
        const shortLa = this._laShortLabel(l.la);
        return `<span class="imis-exam-chip imis-exam-chip--la" style="border-color:${laColor}66;background:${laColor}1a;color:${laColor}" title="${esc(l.la)}">${esc(shortLa)} ${IMIS_DATA.safe(l.mean, 0).toFixed(1)}${!isPrevious && laDelta ? fmtDelta(laDelta.meanDelta, laDelta.trend) : ""}</span>`;
      }).join("");
      summaryEl.innerHTML = `
        <div class="imis-current-exam-row imis-perf-school-mean${isPrevious ? " imis-perf-school-mean--gold" : ""}">
          <span class="imis-current-exam-label">School mean</span>
          <strong>${IMIS_DATA.safe(data.schoolMean, 0).toFixed(1)}% ${schoolDeltaHtml}</strong>
        </div>
        ${metaRow}
        <div class="imis-perf-grade-stack">${gradeBlocks || '<span class="small-note">No grade means yet.</span>'}</div>
        ${laChips ? `<div class="imis-perf-la-section"><span class="imis-perf-section-label">Learning areas (school)</span><div class="imis-exam-chip-grid">${laChips}</div></div>` : ""}`;
    } else if (summaryEl) {
      summaryEl.innerHTML = '<p class="small-note">Exam data will appear after marks are processed.</p>';
    }
    if (top3El && data?.top3ByGrade) {
      const blocks = Object.entries(data.top3ByGrade).map(([grade, rows]) => {
        const items = (rows || []).map((r, i) =>
          `<li><span class="imis-top3-rank">${i + 1}</span> ${esc(r.name)} <em>${esc(r.stream)}</em> — ${IMIS_DATA.safe(r.mean, r.total).toFixed(1)}%</li>`
        ).join('');
        return `<div class="imis-top3-grade"><strong>${esc(grade)}</strong><ol>${items || '<li class="small-note">—</li>'}</ol></div>`;
      }).join('');
      top3El.innerHTML = `<div class="imis-top3-grid">${blocks || ''}</div>`;
    } else if (top3El) {
      top3El.innerHTML = '';
    }
  },

  render() {
    // This renders the EXACT layout shown in the design mockup:
    // 1. Dark navy header bar with institution name, code, term, date, LIVE badge
    // 2. Pulsing gold alert ribbon
    // 3. KPI Row 1: Total Learners (M/F), Teaching Staff (M/F), Support Staff (M/F), Total Staff
    // 4. KPI Row 2: Learner Attendance %, Staff Attendance %, Fees Collected, Outstanding Balance
    // 5. Mid-section (3 columns): Attendance Trend chart | Learner Gender Donut | Exam Status card
    // 6. Bottom row (2 columns): Finance Summary card | Quick Actions & Alerts card

    this.panel.innerHTML = IMIS_V2.shell('institution', `
      ${IMIS_V2.renderHeader({
        portal: 'institution',
        title: '<i class="fa fa-school"></i> <span id="inst-name">Loading...</span> · <span id="inst-code" style="font-size:11px;color:#8ab4cc;"></span>',
        subtitle: 'Institution Dashboard · <span id="inst-term-week"></span>'
      })}
      <div class="imis-dash-body imis-v2-body">

        <!-- ALERT RIBBON -->
        <div class="imis-alert-ribbon" id="inst-alerts">
          <span class="ribbon-dot"></span>
          <span id="inst-alert-text">Loading alerts...</span>
        </div>

        ${IMIS_V2.sectionHeader('school-overview', 'fa-chart-pie', 'School Overview', '#f5d060', true)}
        <div id="section-body-school-overview" class="imis-v2-section-body">
        <div class="imis-kpi-row">
          <div class="imis-kpi accent-gold" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-total-learners">—</div>
            <div class="imis-kpi-label">Total Learners</div>
            <div class="imis-kpi-sub" id="kpi-learner-gender" style="color:var(--portal-institution-text);">♂ — &nbsp; ♀ —</div>
          </div>
          <div class="imis-kpi accent-green" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-total-teachers">—</div>
            <div class="imis-kpi-label">Teaching Staff</div>
            <div class="imis-kpi-sub" id="kpi-teacher-gender" style="color:var(--imis-green);">♂ — &nbsp; ♀ —</div>
          </div>
          <div class="imis-kpi accent-blue" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-total-support">—</div>
            <div class="imis-kpi-label">Support Staff</div>
            <div class="imis-kpi-sub" id="kpi-support-gender" style="color:var(--imis-blue);">♂ — &nbsp; ♀ —</div>
          </div>
          <div class="imis-kpi accent-orange" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-total-staff">—</div>
            <div class="imis-kpi-label">Total Staff</div>
            <div class="imis-kpi-sub" id="kpi-staff-leave" style="color:var(--imis-amber);">— on leave today</div>
          </div>
        </div>

        <!-- KPI ROW 2: Operations -->
        <div class="imis-kpi-row">
          <div class="imis-kpi accent-green" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-learner-att">—</div>
            <div class="imis-kpi-label">Learner Attendance Today</div>
            <div class="imis-kpi-sub" id="kpi-learner-att-trend" style="color:var(--imis-green);">vs last week</div>
          </div>
          <div class="imis-kpi accent-blue" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-staff-att">—</div>
            <div class="imis-kpi-label">Staff Attendance Today</div>
            <div class="imis-kpi-sub" id="kpi-staff-att-sub" style="color:var(--imis-blue);">— clocked in</div>
          </div>
          <div class="imis-kpi accent-gold" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-fees-collected">—</div>
            <div class="imis-kpi-label">Fees Collected (Term)</div>
            <div class="imis-kpi-sub" id="kpi-fees-pct" style="color:var(--imis-gold);">— of expected</div>
          </div>
          <div class="imis-kpi accent-red" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-fees-outstanding">—</div>
            <div class="imis-kpi-label">Outstanding Fee Balance</div>
            <div class="imis-kpi-sub" id="kpi-defaulters" style="color:var(--imis-red);">— learners</div>
          </div>
        </div>

        <!-- KPI ROW 3: Admissions & Performance -->
        <div class="imis-kpi-row">
          <div class="imis-kpi accent-orange" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-pending-admissions">—</div>
            <div class="imis-kpi-label">Pending Admissions</div>
            <div class="imis-kpi-sub" style="color:var(--imis-amber);">Awaiting review</div>
          </div>
          <div class="imis-kpi accent-teal" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-school-mean">—</div>
            <div class="imis-kpi-label">School Mean (Previous Exam)</div>
            <div class="imis-kpi-sub" id="kpi-mean-grade" style="color:var(--imis-teal-light);">— top grade</div>
          </div>
          <div class="imis-kpi accent-gold" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-nominal-roll-pct">—</div>
            <div class="imis-kpi-label">Nominal Roll (Current Batch)</div>
            <div class="imis-kpi-sub" id="kpi-nominal-roll-nums" style="color:var(--imis-gold);">— / — registered</div>
          </div>
          <div class="imis-kpi accent-red" style="background:var(--portal-institution-card);">
            <div class="imis-kpi-value" id="kpi-discipline-cases">—</div>
            <div class="imis-kpi-label">Discipline Cases (Term)</div>
            <div class="imis-kpi-sub" id="kpi-discipline-pending" style="color:var(--imis-red);">— pending resolution</div>
          </div>
        </div>
        </div>

        ${IMIS_V2.sectionHeader('attendance-charts', 'fa-chart-line', 'Attendance &amp; Learners', '#5de8d8', true)}
        <div id="section-body-attendance-charts" class="imis-v2-section-body">

        <!-- MID SECTION: 3 columns -->
        <div class="imis-mid-row">

          <!-- Attendance trend chart -->
          <div class="imis-card" style="background:var(--portal-institution-card);">
            <div class="imis-card-title" style="color:var(--imis-gold);">
              <i class="fa fa-chart-line"></i> Attendance Trend — This Term
            </div>
            <div class="imis-chart-wrap" style="height:120px;">
              <canvas id="chart-inst-attendance"
                role="img"
                aria-label="Line chart showing learner and staff attendance trend week by week this term">
              </canvas>
            </div>
            <div style="margin-top:8px;" id="inst-att-weekly-rows">
              <!-- Populated by JS: Week 1 → 88.2% etc. -->
            </div>
          </div>

          <!-- Learner population per grade -->
          <div class="imis-card imis-learner-pop-card" style="background:var(--portal-institution-card);">
            <div class="imis-card-title" style="color:var(--imis-gold);">
              <i class="fa fa-layer-group"></i> Learner Population per Grade
            </div>
            <div class="imis-learner-pop-gender">
              <div class="imis-learner-pop-gender-chart">
                <canvas id="chart-inst-gender"
                  role="img"
                  aria-label="Doughnut chart showing male and female learner counts">
                </canvas>
              </div>
              <div id="inst-learner-gender-stats" class="imis-learner-pop-gender-stats"></div>
            </div>
            <div id="inst-grade-breakdown" class="imis-learner-pop-grades"></div>
          </div>

          <!-- Exam status card -->
          <div class="imis-card" style="background:var(--portal-institution-card);">
            <div class="imis-card-title" style="color:var(--imis-gold);">
              <i class="fa fa-clipboard-check"></i> Exam Status
            </div>
            <div id="inst-exam-batch" style="font-size:10px;color:var(--imis-gold);margin-bottom:7px;">
              Batch: Loading...
            </div>
            <div id="inst-exam-rows">
              <!-- Stat rows: Nominal Roll, Marks Entered, Entry Closes, Moderation, Session -->
            </div>
            <div class="imis-progress-wrap" id="inst-exam-progress-wrap" style="display:none;">
              <div class="imis-progress-label" style="color:var(--portal-institution-text);">Marks entry progress</div>
              <div class="imis-progress-outer">
                <div class="imis-progress-inner" id="inst-marks-progress-bar" style="width:0%"></div>
              </div>
            </div>
          </div>

        </div>
        </div>

        ${IMIS_V2.sectionHeader('academic-performance', 'fa-chart-bar', 'Academic Performance', '#f5d060', true)}
        <div id="section-body-academic-performance" class="imis-v2-section-body">

        <!-- PERFORMANCE: current exam first, then previous -->
        <div class="imis-card" style="background:var(--portal-institution-card);">
          <div class="imis-card-title" style="color:var(--imis-gold);">
            <i class="fa fa-chart-line"></i> Current Exam Performance
            <span id="inst-current-exam-batch" class="small-note" style="margin-left:8px;color:#8ab4cc;"></span>
          </div>
          <div id="inst-current-exam-summary" class="imis-current-exam-strip"></div>
          <div id="inst-current-exam-top3" class="imis-current-exam-top3"></div>
        </div>
        <div class="imis-card imis-previous-exam-card" style="background:var(--portal-institution-card);margin-top:10px;">
          <div class="imis-card-title" style="color:var(--imis-gold);">
            <i class="fa fa-chart-bar"></i> Previous Exam Performance
            <span id="inst-previous-exam-batch" class="small-note" style="margin-left:8px;color:#8ab4cc;"></span>
          </div>
          <div class="imis-chart-wrap imis-previous-exam-chart" style="height:110px;">
            <canvas id="chart-inst-performance"
              role="img"
              aria-label="Bar chart showing previous exam mean scores by grade">
            </canvas>
          </div>
          <div id="inst-previous-exam-summary" class="imis-current-exam-strip"></div>
          <div id="inst-previous-exam-top3" class="imis-current-exam-top3"></div>
        </div>
        <div class="imis-card" style="background:var(--portal-institution-card);margin-top:10px;" id="inst-marks-entry-trend-card">
          <div class="imis-card-title" style="color:var(--imis-gold);">
            <i class="fa fa-pen-to-square"></i> Marks Entry Trend
            <span id="inst-marks-entry-batch" class="small-note" style="margin-left:8px;color:#8ab4cc;"></span>
          </div>
          <div id="inst-marks-entry-summary" class="imis-stat-row" style="margin-bottom:6px;">
            <span class="stat-label">Progress</span>
            <span class="stat-value" id="inst-marks-entry-pct" style="color:var(--imis-amber);">—</span>
          </div>
          <div class="imis-progress-wrap">
            <div class="imis-progress-outer">
              <div class="imis-progress-inner" id="inst-marks-entry-bar" style="width:0%"></div>
            </div>
          </div>
          <div id="inst-marks-entry-teachers" class="imis-current-exam-row imis-exam-chip-grid" style="margin-top:8px;"></div>
        </div>
        </div>

        ${IMIS_V2.sectionHeader('finance-governance', 'fa-building-columns', 'Finance &amp; Quick Actions', '#6ee89a', true)}
        <div id="section-body-finance-governance" class="imis-v2-section-body">

        <!-- BOTTOM ROW: 2 columns -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;" class="imis-bottom-row">

          <!-- Finance Summary -->
          <div class="imis-card" style="background:var(--portal-institution-card);">
            <div class="imis-card-title" style="color:var(--imis-gold);">
              <i class="fa fa-building-columns"></i> Finance Summary
            </div>
            <div id="inst-finance-rows">
              <!-- Fee Structure, Collected, Defaulters, Capitation, Pending Procurement -->
            </div>
            <div class="imis-chart-wrap" style="height:80px;margin-top:8px;">
              <canvas id="chart-inst-fees"
                role="img"
                aria-label="Doughnut chart showing fee collection vs outstanding">
              </canvas>
            </div>
          </div>

          <!-- Quick Actions & Alerts -->
          <div class="imis-card" style="background:var(--portal-institution-card);">
            <div class="imis-card-title" style="color:var(--imis-gold);">
              <i class="fa fa-bolt"></i> Quick Actions &amp; Alerts
            </div>
            <div id="inst-actions-rows">
              <!-- Pending Admissions, Leave Approvals, Unread Notifications,
                   Misconduct Cases, Timetable Clashes, Leave Recovery Pending -->
            </div>
          </div>

        </div>
        </div>

        ${IMIS_V2.sectionHeader('today-ops', 'fa-bolt', 'Today\'s Operations', '#5de8d8', true)}
        <div id="section-body-today-ops" class="imis-v2-section-body">
          <div id="inst-today-ops-rows" class="imis-card" style="background:var(--portal-institution-card);padding:10px;"></div>
        </div>

        ${IMIS_V2.sectionHeader('exam-centre', 'fa-clipboard-check', 'Examination Centre', '#f5d060', true)}
        <div id="section-body-exam-centre" class="imis-v2-section-body">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="imis-card" style="background:var(--portal-institution-card);"><div id="inst-exam-centre-rows"></div></div>
            <div class="imis-card" style="background:var(--portal-institution-card);"><div id="inst-exam-progress-rows"></div></div>
          </div>
          <div class="imis-card" style="background:var(--portal-institution-card);margin-top:10px;">
            <div class="imis-card-title" style="color:var(--imis-gold);">
              <i class="fa fa-chart-line"></i> Marks Entry Trend
              <span id="inst-marks-trend-batch" class="small-note" style="margin-left:8px;color:#8ab4cc;"></span>
            </div>
            <div class="imis-progress-wrap" id="inst-marks-trend-wrap" style="display:none;margin-bottom:8px;">
              <div class="imis-progress-label" style="color:var(--portal-institution-text);">
                <span id="inst-marks-trend-pct-label">0%</span> complete
                <span id="inst-marks-trend-counts" style="float:right;color:#8ab4cc;"></span>
              </div>
              <div class="imis-progress-outer">
                <div class="imis-progress-inner" id="inst-marks-trend-bar" style="width:0%"></div>
              </div>
            </div>
            <div id="inst-marks-trend-teachers" class="imis-current-exam-row imis-exam-chip-grid"></div>
          </div>
        </div>

        ${IMIS_V2.sectionHeader('admissions-centre', 'fa-user-plus', 'Admissions Centre', '#6ee89a', true)}
        <div id="section-body-admissions-centre" class="imis-v2-section-body">
          <div id="inst-admissions-rows" class="imis-card" style="background:var(--portal-institution-card);padding:10px;"></div>
        </div>

        ${IMIS_V2.sectionHeader('hr-centre', 'fa-people-group', 'Human Resource Centre', '#d4a8ff', true)}
        <div id="section-body-hr-centre" class="imis-v2-section-body">
          <div id="inst-hr-rows" class="imis-card" style="background:var(--portal-institution-card);padding:10px;"></div>
        </div>

        ${IMIS_V2.sectionHeader('governance-comm', 'fa-landmark', 'Governance &amp; Communication', '#74b9ff', true)}
        <div id="section-body-governance-comm" class="imis-v2-section-body">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div id="inst-governance-rows" class="imis-card" style="background:var(--portal-institution-card);padding:10px;"></div>
            <div id="inst-comm-rows" class="imis-card" style="background:var(--portal-institution-card);padding:10px;"></div>
          </div>
        </div>

        ${IMIS_V2.renderRiskPanel('inst-')}
        ${IMIS_V2.renderAiPanel('inst-')}
        ${window.IMIS_V2_CATALOG ? IMIS_V2_CATALOG.renderExtras('institution', IMIS_V2.PORTALS.institution.card) : ''}

      </div>
    `);
  },

  _paintCachedKpis() {
    const recall = (path) => IMIS_DATA.recallDashboard?.(path);
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el && (el.textContent === '—' || /loading/i.test(el.textContent || ''))) el.textContent = text;
    };
    const learners = recall('/api/dashboard/learners/stats');
    if (learners) {
      setText('kpi-total-learners', IMIS_DATA.safe(learners.total, 0).toLocaleString());
      setText('kpi-learner-gender', `♂ ${IMIS_DATA.safe(learners.male, 0).toLocaleString()}   ♀ ${IMIS_DATA.safe(learners.female, 0).toLocaleString()}`);
    }
    const staffStats = recall('/api/dashboard/staff/stats');
    if (staffStats) {
      setText('kpi-total-teachers', IMIS_DATA.safe(staffStats.totalTeachers, 0));
      setText('kpi-total-support', IMIS_DATA.safe(staffStats.totalSupport, 0));
      setText('kpi-total-staff', IMIS_DATA.safe(staffStats.totalAll, 0));
    }
    const learnerAtt = recall('/api/dashboard/attendance/learners/today');
    if (learnerAtt) setText('kpi-learner-att', `${IMIS_DATA.safe(learnerAtt.percentage, 0).toFixed(1)}%`);
    const staffToday = recall('/api/dashboard/attendance/staff/today');
    if (staffToday) setText('kpi-staff-att', `${IMIS_DATA.safe(staffToday.percentage, 0).toFixed(1)}%`);
    const finance = recall('/api/dashboard/finance/summary');
    if (finance) {
      const fmt = (v) => 'KES ' + Number(v || 0).toLocaleString('en-KE', { minimumFractionDigits: 0 });
      setText('kpi-fees-collected', fmt(finance.feeCollected));
      setText('kpi-fees-outstanding', fmt(finance.feeOutstanding));
    }
    const performance = recall('/api/dashboard/exam/performance');
    if (performance?.schoolMean != null) {
      setText('kpi-school-mean', `${IMIS_DATA.safe(performance.schoolMean, 0).toFixed(1)}%`);
    }
    const instName = IMIS_DATA.getInstitutionDisplayName?.() || sessionStorage.getItem('imis_institution_name') || '';
    if (instName) setText('inst-name', instName);
  },

  _loadHeavyPanels(fresh = false) {
    if (this._heavyInflight) return this._heavyInflight;
    this._heavyInflight = this.loadAll({ fresh, heavyOnly: true, deferHeavy: false })
      .finally(() => { this._heavyInflight = null; });
    return this._heavyInflight;
  },

  async loadAll(opts = {}) {
    const fresh = Boolean(opts?.fresh);
    const heavyOnly = Boolean(opts?.heavyOnly);
    if (window.IMIS_DATA?.prepareDashboardLoad) IMIS_DATA.prepareDashboardLoad({ soft: !fresh && !heavyOnly });
    const V = IMIS_V2;
    const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const ctx = window.portalContext || {};
    const instName =
      IMIS_DATA.getInstitutionDisplayName?.() ||
      ctx.institution_name ||
      ctx.institution ||
      sessionStorage.getItem('imis_institution_name') ||
      'Your Institution';
    const instCode =
      sessionStorage.getItem('imis_institution_code') ||
      ctx.institution_code ||
      '';
    const termWeek = sessionStorage.getItem('imis_term_week') || '';
    const nameEl = document.getElementById('inst-name');
    const codeEl = document.getElementById('inst-code');
    const termEl = document.getElementById('inst-term-week');
    if (nameEl) nameEl.textContent = instName;
    if (codeEl) codeEl.textContent = instCode ? `(${instCode})` : '';
    if (termEl) termEl.textContent = termWeek;

    try {
    let settled;
    if (heavyOnly && Array.isArray(this._pendingHeavySettled)) {
      settled = this._pendingHeavySettled;
      this._pendingHeavySettled = null;
    } else if (heavyOnly) {
      settled = await Promise.allSettled([
        null, null,
        IMIS_DATA.getExamStatus({ fresh }),
        null, null,
        IMIS_DATA.getExamPerformance({ fresh }),
        IMIS_DATA.getLearnerAttendanceTrend(6),
        null, null, null, null,
        IMIS_DATA.getMarksEntryProgress({ fresh })
      ]);
    } else if (opts.deferHeavy) {
      settled = await Promise.allSettled([
        IMIS_DATA.getLearnerStats({ fresh }),
        IMIS_DATA.getStaffAttendanceToday(),
        Promise.resolve(null),
        IMIS_DATA.getFinanceSummary(),
        IMIS_DATA.getAdmissionAlerts(),
        Promise.resolve(null),
        Promise.resolve(null),
        IMIS_DATA.getLearnerAttendanceToday(),
        IMIS_DATA.getStaffStats(),
        IMIS_DATA.getHRSummary(),
        IMIS_DATA.getOperationsSummary(),
        Promise.resolve(null)
      ]);
      this._lastFastSettled = settled;
      void this._loadHeavyPanels(fresh);
    } else {
      settled = await Promise.allSettled([
        IMIS_DATA.getLearnerStats({ fresh }),
        IMIS_DATA.getStaffAttendanceToday(),
        IMIS_DATA.getExamStatus({ fresh }),
        IMIS_DATA.getFinanceSummary(),
        IMIS_DATA.getAdmissionAlerts(),
        IMIS_DATA.getExamPerformance({ fresh }),
        IMIS_DATA.getLearnerAttendanceTrend(6),
        IMIS_DATA.getLearnerAttendanceToday(),
        IMIS_DATA.getStaffStats(),
        IMIS_DATA.getHRSummary(),
        IMIS_DATA.getOperationsSummary(),
        IMIS_DATA.getMarksEntryProgress({ fresh })
      ]);
    }
    if (opts.deferHeavy && !heavyOnly) {
      // Fast path only — heavy panels load in background.
    } else if (heavyOnly && this._lastFastSettled) {
      const merged = this._lastFastSettled.map((s, i) => {
        const heavyVal = settled[i];
        if (heavyVal && heavyVal.status === 'fulfilled' && heavyVal.value != null) return heavyVal;
        return s;
      });
      settled = merged;
    }
    const val = (i) => (settled[i].status === 'fulfilled' ? settled[i].value : null);
    const learners = val(0);
    const staffToday = val(1);
    const examStatus = val(2);
    const finance = val(3);
    const admissions = val(4);
    const performance = val(5);
    const attTrend = val(6);
    const learnerAtt = val(7);
    const staffStats = val(8);
    const hr = val(9);
    const operations = val(10);
    const marksTrend = val(11);
    const failed = settled.filter((s) => s.status === 'rejected').length;
    if (failed) console.warn('[INSTITUTION_DASHBOARD]', failed, 'data source(s) rejected');
    const skipHeavyApply = opts.deferHeavy && !heavyOnly;

    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    const setHtml = (id, html) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = html;
    };

    // ── PEOPLE KPIs ──────────────────────────────────────────
    if (learners) {
      setText('kpi-total-learners', IMIS_DATA.safe(learners.total, 0).toLocaleString());
      const dupNote = IMIS_DATA.safe(learners.duplicateAdmissionNumbers, 0) > 0
        ? ` · ${IMIS_DATA.safe(learners.duplicateAdmissionNumbers, 0)} duplicate adm.`
        : '';
      setText('kpi-learner-gender', `♂ ${IMIS_DATA.safe(learners.male,0).toLocaleString()} \u00a0 ♀ ${IMIS_DATA.safe(learners.female,0).toLocaleString()}${dupNote}`);
    }
    if (staffStats) {
      setText('kpi-total-teachers', IMIS_DATA.safe(staffStats.totalTeachers, 0));
      setText('kpi-teacher-gender', `♂ ${IMIS_DATA.safe(staffStats.teacherMale,0)} \u00a0 ♀ ${IMIS_DATA.safe(staffStats.teacherFemale,0)}`);
      setText('kpi-total-support', IMIS_DATA.safe(staffStats.totalSupport, 0));
      setText('kpi-support-gender', `♂ ${IMIS_DATA.safe(staffStats.supportMale,0)} \u00a0 ♀ ${IMIS_DATA.safe(staffStats.supportFemale,0)}`);
      setText('kpi-total-staff', IMIS_DATA.safe(staffStats.totalAll, 0));
      setText('kpi-staff-leave', `${IMIS_DATA.safe(staffStats.onLeaveToday,0)} on leave today`);
    } else if (learners) {
      setText('kpi-total-teachers', IMIS_DATA.safe(learners.totalTeachers || 0, 0));
    }

    // ── OPERATIONS KPIs ──────────────────────────────────────
    if (learnerAtt) {
      const pct = IMIS_DATA.safe(learnerAtt.percentage, 0);
      setText('kpi-learner-att', pct.toFixed(1) + '%');
    }
    if (staffToday) {
      const spct = IMIS_DATA.safe(staffToday.percentage, 0);
      setText('kpi-staff-att', spct.toFixed(1) + '%');
      setText('kpi-staff-att-sub', `${IMIS_DATA.safe(staffToday.present,0)} clocked in`);
    }
    if (hr) {
      setText('kpi-discipline-cases', IMIS_DATA.safe(hr.disciplineCases, 0));
      setText('kpi-discipline-pending', `${IMIS_DATA.safe(hr.disciplinePending ?? hr.disciplineCases, 0)} pending resolution`);
    }

    if (finance) {
      const fmt = v => 'KES ' + Number(v||0).toLocaleString('en-KE', {minimumFractionDigits:0});
      setText('kpi-fees-collected', fmt(finance.feeCollected));
      const pct = finance.feeExpected > 0
        ? Math.round((finance.feeCollected / finance.feeExpected) * 100) : 0;
      setText('kpi-fees-pct', `${pct}% of expected`);
      setText('kpi-fees-outstanding', fmt(finance.feeOutstanding));
      setText('kpi-defaulters', `${IMIS_DATA.safe(finance.defaulterCount,0)} learners`);
      setHtml('inst-finance-rows', `
        <div class="imis-stat-row"><span class="stat-label">Fee Structure</span><span class="stat-value" style="color:#fff;">${fmt(finance.feeExpected / (learners?.total||1))} / learner</span></div>
        <div class="imis-stat-row"><span class="stat-label">Collected</span><span class="stat-value" style="color:var(--imis-green);">${fmt(finance.feeCollected)} (${pct}%)</span></div>
        <div class="imis-stat-row"><span class="stat-label">Defaulters</span><span class="stat-value" style="color:var(--imis-red);">${IMIS_DATA.safe(finance.defaulterCount,0)} learners</span></div>
        <div class="imis-stat-row"><span class="stat-label">Capitation Received</span><span class="stat-value" style="color:var(--imis-green);">${fmt(finance.capitationReceived)}</span></div>
        <div class="imis-stat-row"><span class="stat-label">Pending Procurement</span><span class="stat-value" style="color:var(--imis-amber);">${IMIS_DATA.safe(finance.pendingProcurement,0)} requests</span></div>
      `);
      // Fee donut
      V.scheduleCharts(() => {
        IMIS_CHARTS.drawFeeDonut('chart-inst-fees', finance.feeCollected, finance.feeOutstanding);
      });
    }

    // ── ADMISSIONS KPI ───────────────────────────────────────
    if (admissions) {
      setText('kpi-pending-admissions', IMIS_DATA.safe(admissions.pendingApplications, 0));
    }

    // ── EXAM STATUS ──────────────────────────────────────────
    if (!skipHeavyApply && examStatus) {
      if (examStatus.activeBatch && IMIS_DATA.cacheActiveBatch) {
        IMIS_DATA.cacheActiveBatch(examStatus.activeBatch);
      }
      const b = examStatus.activeBatch;
      const batchSnaps = (Array.isArray(examStatus.examStatusByBatch) && examStatus.examStatusByBatch.length)
        ? examStatus.examStatusByBatch
        : (Array.isArray(examStatus.activeBatches) ? examStatus.activeBatches : []);
      const batchEl = document.getElementById('inst-exam-batch');
      if (batchEl) {
        if (batchSnaps.length > 1) {
          batchEl.textContent = batchSnaps
            .slice(0, 4)
            .map((x) => `${x.batchNumber || '—'} · ${x.session || ''} · ${x.grade || 'All'}`)
            .join(' | ');
        } else if (b) {
          batchEl.textContent = `Batch: ${b.batchNumber || '—'} · ${b.session || ''}${b.grade ? ` · ${b.grade}` : ''}`;
        } else {
          batchEl.textContent = 'Batch: —';
        }
      }

      const rw = examStatus.registrationWindow || {};
      const ew = examStatus.entryWindow || {};
      const ep = examStatus.marksEntryProgress || {};
      const prev = examStatus.previousBatch;
      const closeLabel = IMIS_DATA.isEntryWindowCurrentlyOpen?.(ew)
        ? (IMIS_DATA.formatEntryClose?.(ew.end) || 'Open — no close date set')
        : (IMIS_DATA.isEntryWindowClosed?.(ew) ? (IMIS_DATA.formatEntryClose?.(ew.end) || 'Closed') : '—');

      const fmtBreakdownLine = (g) =>
        `<div class="imis-exam-bd-line"><strong>${esc(g.grade)} ${esc(g.stream)}</strong> — ${g.total} total · ${g.withMarks} marks (${g.pctMarks}%) · X ${g.withX} (${g.pctX}%) · Y ${g.withY} (${g.pctY}%) · none ${g.noMarks} (${g.pctNoMarks}%)</div>`;

      const renderBatchBlock = (snap) => {
        if (!snap?.batchNumber) return '';
        const nom = IMIS_DATA.safe(snap.nominalRegistered, 0);
        const ms = snap.marksSummary || {};
        const mod = snap.moderation || {};
        const modLabel = snap.moderationLabel || mod.label || 'Not started';
        const modColor = mod.finalMerit || modLabel.toLowerCase().includes('final')
          ? 'var(--imis-green)'
          : (mod.provisionalMerit || modLabel.toLowerCase().includes('provisional') || modLabel.toLowerCase().includes('pending')
            ? 'var(--imis-amber)' : '#8ab4cc');
        const meritNote = mod.finalMerit
          ? 'Final merit generated'
          : (mod.provisionalMerit ? 'Provisional merit generated' : '');
        const bd = Array.isArray(snap.marksBreakdown) ? snap.marksBreakdown : [];
        const bdHtml = bd.length
          ? `<div class="imis-exam-marks-breakdown">${bd.slice(0, 18).map(fmtBreakdownLine).join('')}</div>`
          : '<div class="imis-exam-marks-breakdown"><span class="small-note">No grade/stream breakdown yet.</span></div>';
        return `
          <div class="imis-exam-batch-block">
            <div class="imis-exam-batch-head">${esc(snap.batchNumber)} · ${esc(snap.session || '')} · ${esc(snap.grade || 'All')}</div>
            <div class="imis-stat-row"><span class="stat-label">Nominal roll</span><span class="stat-value" style="color:var(--imis-green);">${nom} on roll</span></div>
            <div class="imis-stat-row"><span class="stat-label">Marks entered</span><span class="stat-value" style="color:var(--imis-amber);">${IMIS_DATA.safe(ms.pctWithMarks, 0)}% numeric (${IMIS_DATA.safe(ms.withMarks, 0)} / ${nom})</span></div>
            ${bdHtml}
            <div class="imis-stat-row"><span class="stat-label">Moderation</span><span class="stat-value" style="color:${modColor};">${esc(modLabel)}</span></div>
            ${meritNote ? `<div class="imis-stat-row"><span class="stat-label">Merit list</span><span class="stat-value" style="color:var(--imis-green);">${esc(meritNote)}</span></div>` : ''}
          </div>`;
      };

      const prevRow = prev
        ? `<div class="imis-stat-row"><span class="stat-label">Previous batch (${esc(prev.batchNumber || '—')})</span><span class="stat-value" style="color:var(--imis-green);">${IMIS_DATA.safe(prev.nominalRegistered, 0)} on roll · ${IMIS_DATA.safe(prev.marksPct, 0)}% marks · ${esc(prev.moderationLabel || '—')}</span></div>`
        : '';

      const multiBatch = batchSnaps.filter((s) => s?.batchNumber).length > 1;
      let examRowsHtml = prevRow;

      if (multiBatch) {
        examRowsHtml += batchSnaps.map(renderBatchBlock).join('');
        examRowsHtml += `<div class="imis-stat-row"><span class="stat-label">Entry closes</span><span class="stat-value" style="color:${ew.open ? 'var(--imis-red)' : '#666'};">${closeLabel}</span></div>`;
        examRowsHtml += `<div class="imis-stat-row"><span class="stat-label">Session</span><span class="stat-value" style="color:${rw.open ? 'var(--imis-green)' : '#666'};">${rw.open ? 'Open' : 'Closed'}</span></div>`;
      } else {
        const snap = batchSnaps[0] || null;
        const nom = snap ? IMIS_DATA.safe(snap.nominalRegistered, rw.learnersRegistered) : IMIS_DATA.safe(rw.learnersRegistered, 0);
        const ms = snap?.marksSummary || {};
        const entered = ms.withMarks ?? ep.entered ?? 0;
        const pct = ms.pctWithMarks ?? ep.pct ?? 0;
        const modLabel = snap?.moderationLabel || examStatus.moderationLabel || examStatus.moderation?.label || 'Not started';
        const mod = snap?.moderation || examStatus.moderation || {};
        const modColor = mod.finalMerit || modLabel.toLowerCase().includes('final')
          ? 'var(--imis-green)'
          : (mod.provisionalMerit || modLabel.toLowerCase().includes('provisional') || modLabel.toLowerCase().includes('pending')
            ? 'var(--imis-amber)' : '#8ab4cc');
        const bd = snap?.marksBreakdown || ep.breakdown || [];
        const bdHtml = bd.length
          ? `<div class="imis-exam-marks-breakdown">${bd.slice(0, 24).map(fmtBreakdownLine).join('')}</div>`
          : '';
        const meritNote = mod.finalMerit
          ? 'Final merit generated'
          : (mod.provisionalMerit ? 'Provisional merit generated' : '');
        examRowsHtml += `
          <div class="imis-stat-row"><span class="stat-label">Nominal Roll (current)</span><span class="stat-value" style="color:var(--imis-green);">${nom} on roll</span></div>
          <div class="imis-stat-row"><span class="stat-label">Marks Entered</span><span class="stat-value" style="color:${pct > 0 ? 'var(--imis-amber)' : 'var(--imis-red)'};">${pct}% with numeric marks (${entered} / ${nom})</span></div>
          ${bdHtml}
          <div class="imis-stat-row"><span class="stat-label">Entry Closes</span><span class="stat-value" style="color:${ew.open ? 'var(--imis-red)' : '#666'};">${closeLabel}</span></div>
          <div class="imis-stat-row"><span class="stat-label">Moderation</span><span class="stat-value" style="color:${modColor};">${esc(modLabel)}</span></div>
          ${meritNote ? `<div class="imis-stat-row"><span class="stat-label">Merit lists</span><span class="stat-value" style="color:var(--imis-green);">${esc(meritNote)}</span></div>` : ''}
          <div class="imis-stat-row"><span class="stat-label">Session</span><span class="stat-value" style="color:${rw.open ? 'var(--imis-green)' : '#666'};">${rw.open ? 'Open' : 'Closed'}</span></div>`;
      }

      const examRowsEl = document.getElementById('inst-exam-rows');
      if (examRowsEl) examRowsEl.innerHTML = examRowsHtml;

      const progressPct = multiBatch
        ? (batchSnaps.reduce((a, s) => a + IMIS_DATA.safe(s?.marksSummary?.withMarks, 0), 0)
          / Math.max(1, batchSnaps.reduce((a, s) => a + IMIS_DATA.safe(s?.nominalRegistered, 0), 0)) * 100)
        : (ep.pct ?? 0);
      if (progressPct !== undefined && !Number.isNaN(progressPct)) {
        const progWrap = document.getElementById('inst-exam-progress-wrap');
        const progBar = document.getElementById('inst-marks-progress-bar');
        if (progWrap) progWrap.style.display = 'block';
        if (progBar) progBar.style.width = Math.min(100, Math.round(progressPct * 10) / 10) + '%';
      }

      const kpiOnRoll = multiBatch
        ? batchSnaps.reduce((a, s) => a + IMIS_DATA.safe(s.nominalRegistered, 0), 0)
        : IMIS_DATA.safe(batchSnaps[0]?.nominalRegistered ?? rw.learnersRegistered, 0);
      setText('kpi-nominal-roll-pct', kpiOnRoll + ' on roll');
      setText('kpi-nominal-roll-nums',
        multiBatch
          ? `${batchSnaps.length} active batches · ${kpiOnRoll} total on roll`
          : `${kpiOnRoll} registered for active batch`);
    }

    // ── PERFORMANCE ──────────────────────────────────────────
    if (!skipHeavyApply && performance) {
      const previousExam = performance.lastExam || performance;
      const cur = performance.currentExam || null;

      setText('kpi-school-mean',
        IMIS_DATA.safe(previousExam.schoolMean ?? performance.schoolMean, 0).toFixed(1) + '%');
      const topGrade = (previousExam.byGrade || performance.byGrade)?.[0];
      setText('kpi-mean-grade',
        topGrade ? `${topGrade.grade} top grade` : '—');

      const prevByGrade = previousExam.byGrade || performance.byGrade;
      if (prevByGrade?.length) {
        V.scheduleCharts(() => {
          IMIS_CHARTS.drawGradePerformance(
            'chart-inst-performance',
            prevByGrade.map(g => g.grade),
            prevByGrade.map(g => g.mean)
          );
        });
      }

      if (cur) {
        this.renderExamPerformanceBlock(cur, {
          batch: 'inst-current-exam-batch',
          summary: 'inst-current-exam-summary',
          top3: 'inst-current-exam-top3'
        }, esc, { compareWith: cur.previousComparison });
      } else {
        setText('inst-current-exam-batch', '—');
        setHtml('inst-current-exam-summary', '<p class="small-note">Current exam data loading — refresh shortly or open Marks Entry to sync.</p>');
        const top3El = document.getElementById('inst-current-exam-top3');
        if (top3El) top3El.innerHTML = '';
      }

      this.renderExamPerformanceBlock(previousExam, {
        batch: 'inst-previous-exam-batch',
        summary: 'inst-previous-exam-summary',
        top3: 'inst-previous-exam-top3'
      }, esc, { isPrevious: true });
    }

    // ── ATTENDANCE TREND CHART ───────────────────────────────
    if (!skipHeavyApply && attTrend?.labels?.length) {
      if (typeof IMIS_V2 !== 'undefined' && IMIS_V2.scheduleCharts) {
        IMIS_V2.scheduleCharts(() => {
          IMIS_CHARTS.drawAttendanceTrend('chart-inst-attendance', attTrend.labels, attTrend.data);
        });
      }
      setHtml('inst-att-weekly-rows',
        attTrend.labels.map((lbl, i) => `
          <div class="imis-stat-row">
            <span class="stat-label" style="color:var(--portal-institution-text);">${lbl}</span>
            <span class="stat-value" style="color:var(--imis-green);">${attTrend.data[i].toFixed(1)}%</span>
          </div>`).join(''));
    }

    // ── GENDER DONUT ─────────────────────────────────────────
    if (learners) {
      this.renderLearnerPopulation(learners, esc);
    }

    // ── ALERTS RIBBON ────────────────────────────────────────
    if (!skipHeavyApply) {
    const alertEl = document.getElementById('inst-alerts');
    const alertTextEl = document.getElementById('inst-alert-text');
    const ew = examStatus?.entryWindow || {};
    const entryClosed = IMIS_DATA.isEntryWindowClosed?.(ew) ?? Boolean(ew.end && !ew.open);
    if (entryClosed && alertTextEl && IMIS_DATA.renderMarksEntryClosedAlertHtml) {
      alertTextEl.innerHTML = IMIS_DATA.renderMarksEntryClosedAlertHtml(ew);
      if (alertEl) {
        alertEl.classList.add('imis-alert-ribbon--entry-closed', 'is-urgent');
        alertEl.classList.remove('imis-alert-ribbon--entry-open');
      }
    } else if (IMIS_DATA.isEntryWindowCurrentlyOpen?.(ew) && alertTextEl && IMIS_DATA.renderMarksEntryOpenAlertHtml) {
      const openHtml = IMIS_DATA.renderMarksEntryOpenAlertHtml(ew);
      const extras = [];
      if (admissions?.pendingApplications > 0)
        extras.push(`${admissions.pendingApplications} Pending Admission Applications`);
      if (staffStats?.onLeaveToday > 0)
        extras.push(`${staffStats.onLeaveToday} staff on leave today`);
      alertTextEl.innerHTML = openHtml
        + (extras.length ? ` <span class="imis-alert-extra">· ${extras.map((t) => IMIS_DATA.escHtml?.(t) || t).join(' · ')}</span>` : '');
      if (alertEl) {
        alertEl.classList.add('imis-alert-ribbon--entry-open');
        alertEl.classList.remove('imis-alert-ribbon--entry-closed', 'is-urgent');
      }
    } else {
      const parts = [];
      if (admissions?.pendingApplications > 0)
        parts.push(`${admissions.pendingApplications} Pending Admission Applications`);
      if (examStatus?.entryWindow) {
        const msg = IMIS_DATA.formatMarksEntryAlert?.(examStatus.entryWindow);
        if (msg) parts.push(msg);
      }
      if (staffStats?.onLeaveToday > 0)
        parts.push(`${staffStats.onLeaveToday} staff on leave today`);
      if (alertTextEl) {
        alertTextEl.textContent = parts.length ? parts.join(' · ') : 'No active alerts';
      }
      if (alertEl) {
        alertEl.classList.remove('imis-alert-ribbon--entry-closed', 'imis-alert-ribbon--entry-open');
        const hasEntryAlert = parts.some((p) => /marks entry|exam entry/i.test(p));
        alertEl.classList.toggle(
          'is-urgent',
          Boolean(ew.open || ew.scheduled || ew.saved || hasEntryAlert || ew.end)
        );
      }
    }
    }

    // ── QUICK ACTIONS ────────────────────────────────────────
    setHtml('inst-actions-rows', `
      <div class="imis-stat-row"><span class="stat-label">Pending Admissions</span><span class="stat-value" style="color:var(--imis-amber);">${IMIS_DATA.safe(admissions?.pendingApplications,0)} new</span></div>
      <div class="imis-stat-row"><span class="stat-label">Leave Approvals</span><span class="stat-value" style="color:var(--imis-amber);">${IMIS_DATA.safe(hr?.leavePending,0)} pending</span></div>
      <div class="imis-stat-row"><span class="stat-label">Misconduct Cases</span><span class="stat-value" style="color:var(--imis-red);">${IMIS_DATA.safe(hr?.disciplineCases,0)} active</span></div>
      <div class="imis-stat-row"><span class="stat-label">Vacancies Open</span><span class="stat-value" style="color:var(--imis-amber);">${IMIS_DATA.safe(hr?.vacanciesOpen,0)}</span></div>
      <div class="imis-stat-row"><span class="stat-label">Pending Procurement</span><span class="stat-value" style="color:var(--imis-amber);">${IMIS_DATA.safe(finance?.pendingProcurement,0)} requests</span></div>
      <div class="imis-stat-row"><span class="stat-label">Timetable Clashes</span><span class="stat-value" style="color:${(operations?.timetableClashes || 0) > 0 ? 'var(--imis-red)' : 'var(--imis-green)'};">${IMIS_DATA.safe(operations?.timetableClashes, 0)}</span></div>
    `);

    const fmt = (v) => 'KES ' + Number(v || 0).toLocaleString('en-KE', { minimumFractionDigits: 0 });
    const presentL = IMIS_DATA.safe(learnerAtt?.present, 0);
    const absentL = IMIS_DATA.safe(learnerAtt?.absent, 0);
    V.setHtml('inst-today-ops-rows', `
      ${V.statRow('Learners Present', presentL, '#6ee89a')}
      ${V.statRow('Learners Absent', absentL, '#ff7070')}
      ${V.statRow('Staff Present', IMIS_DATA.safe(staffToday?.present, 0), '#6ee89a')}
      ${V.statRow('Staff Absent', IMIS_DATA.safe(staffToday?.absent, 0), '#ff7070')}
      ${V.statRow('Visitors Today', IMIS_DATA.safe(operations?.visitorsToday, 0), '#ffbb45')}
      ${V.statRow('Admissions Today', IMIS_DATA.safe(admissions?.pendingApplications, 0), '#ffbb45')}
    `);

    if (!skipHeavyApply) {
    if (examStatus) {
      const rw = examStatus.registrationWindow || {};
      const ew = examStatus.entryWindow || {};
      const ep = examStatus.marksEntryProgress || {};
      const modLabel = examStatus.moderationLabel || examStatus.moderation?.label || 'Not started';
      const pendingPct = Math.max(0, 100 - IMIS_DATA.safe(ep.pct, 0));
      V.setHtml('inst-exam-centre-rows', `
        ${V.statRow('Active Batch', examStatus.activeBatch?.batchNumber || '—', '#f5d060')}
        ${V.statRow('Registration Window', rw.open ? 'Open' : 'Closed', rw.open ? '#6ee89a' : '#8ab4cc')}
        ${V.statRow('Marks Entry Window', IMIS_DATA.isEntryWindowCurrentlyOpen?.(ew) ? 'Open' : 'Closed', IMIS_DATA.isEntryWindowCurrentlyOpen?.(ew) ? '#6ee89a' : '#8ab4cc')}
        ${V.statRow('Moderation Status', modLabel, modLabel.toLowerCase().includes('complete') ? '#6ee89a' : '#ff7070')}
        ${V.statRow('Verification', examStatus.moderation?.verificationDone ? 'Done' : 'Pending', examStatus.moderation?.verificationDone ? '#6ee89a' : '#ffbb45')}
        ${V.statRow('Merit List', examStatus.moderation?.meritGenerated ? 'Generated' : 'Pending', examStatus.moderation?.meritGenerated ? '#6ee89a' : '#ffbb45')}
      `);
      V.setHtml('inst-exam-progress-rows', `
        ${V.statRow('Registered Learners', `${IMIS_DATA.safe(rw.learnersRegistered, 0)} on roll`, '#6ee89a')}
        ${V.statRow('Marks Entered', `${IMIS_DATA.safe(ep.pct, 0)}%`, ep.pct > 0 ? '#ffbb45' : '#ff7070')}
        ${V.statRow('Marks Pending', `${pendingPct}%`, '#ff7070')}
        ${V.statRow('Learners with marks', IMIS_DATA.safe(ep.entered, 0), '#ffbb45')}
        ${V.statRow('Mark rows saved', IMIS_DATA.safe(ep.markRows, 0), '#8ab4cc')}
      `);
    } else if (!skipHeavyApply) {
      V.setHtml('inst-exam-centre-rows', V.pendingData('Examination & Assessment', 'Examination centre status'));
      V.setHtml('inst-exam-progress-rows', V.pendingData('Examination & Assessment', 'Registration & entry progress'));
    }
    }

    if (!skipHeavyApply && marksTrend) {
      this.renderMarksEntryTrend(marksTrend, esc);
    }

    V.setHtml('inst-admissions-rows', `
      ${V.statRow('Pending Applications', IMIS_DATA.safe(admissions?.pendingApplications, 0), '#ffbb45')}
      ${V.statRow('Approved Applications', IMIS_DATA.safe(admissions?.approvedApplications, 0), '#6ee89a')}
      ${V.statRow('Rejected Applications', IMIS_DATA.safe(admissions?.rejectedApplications, 0), '#ff7070')}
      ${V.statRow('Available Capacity', IMIS_DATA.safe(admissions?.availableCapacity, 0), '#8ab4cc')}
    `);

    V.setHtml('inst-hr-rows', `
      ${V.statRow('Teachers Present', IMIS_DATA.safe(staffToday?.present, 0), '#6ee89a')}
      ${V.statRow('Leave Requests', IMIS_DATA.safe(hr?.leavePending, 0), '#ffbb45')}
      ${V.statRow('Vacancies', IMIS_DATA.safe(hr?.vacanciesOpen, 0), '#ffbb45')}
      ${V.statRow('Disciplinary Cases', IMIS_DATA.safe(hr?.disciplineCases, 0), '#ff7070')}
      ${V.statRow('Staff due for appraisal', IMIS_DATA.safe(hr?.staffDueAppraisal, 0), '#ffbb45')}
    `);

    V.setHtml('inst-governance-rows', `
      ${V.statRow('BoM meetings due', IMIS_DATA.safe(operations?.bomMeetingsDue, 0), '#ffbb45')}
      ${V.statRow('PA meetings due', IMIS_DATA.safe(operations?.paMeetingsDue, 0), '#ffbb45')}
      ${V.statRow('Policy reviews due', IMIS_DATA.safe(operations?.policyReviewsDue, 0), '#ff7070')}
      ${V.statRow('Compliance Issues', IMIS_DATA.safe(hr?.disciplineCases, 0), '#ff7070')}
    `);

    V.setHtml('inst-comm-rows', `
      ${V.statRow('Unread messages', IMIS_DATA.safe(operations?.unreadAnnouncements, 0), '#ffbb45')}
      ${V.statRow('Unread notifications', IMIS_DATA.safe(operations?.unreadNotifications, 0), '#ffbb45')}
      ${V.statRow('Pending circulars', IMIS_DATA.safe(operations?.pendingCirculars, 0), '#8ab4cc')}
      ${V.statRow('Upcoming events', IMIS_DATA.safe(operations?.upcomingEvents, 0), '#6ee89a')}
    `);

    if (!skipHeavyApply && !examStatus) {
      const cached = IMIS_DATA.getCachedActiveBatch?.();
      if (cached) IMIS_DATA.applyBatchLabel?.("inst-exam-batch", { batch: cached });
      else setText('inst-exam-batch', 'Batch: —');
    }
    if (skipHeavyApply) {
      if (learners) this.renderLearnerPopulation(learners, esc);
      return { endpointFailures: [] };
    }
    if (!examStatus) {
      const cached = IMIS_DATA.getCachedActiveBatch?.();
      if (cached) IMIS_DATA.applyBatchLabel?.("inst-exam-batch", { batch: cached });
      else setText('inst-exam-batch', 'Batch: —');
    }
    if (IMIS_DATA.isSsdUser?.() && IMIS_DATA.isDemoMode?.()) {
      IMIS_DATA.showDemoBanner?.(this.panel);
    }
    if (window.IMIS_V2_CATALOG) {
      IMIS_V2_CATALOG.hydrate('institution', {
        'inst-x-parents': null,
        'inst-x-streams': null,
        'inst-x-la': null,
        'inst-x-moderation': examStatus?.moderationLabel || null,
        'inst-x-mean': performance ? `${IMIS_DATA.safe(performance.schoolMean, 0).toFixed(1)}%` : null,
        'inst-x-fee-today': null,
        'inst-x-fee-month': null,
        'inst-x-collection-rate': finance?.feeExpected ? `${Math.round((finance.feeCollected / finance.feeExpected) * 100)}%` : null
      });
    }
    const endpointFailures = [];
    if (settled[5]?.status === 'rejected') endpointFailures.push('/api/dashboard/exam/performance');
    if (IMIS_DATA.isEndpointCircuitOpen?.('/api/dashboard/exam/performance')
      && !endpointFailures.includes('/api/dashboard/exam/performance')) {
      endpointFailures.push('/api/dashboard/exam/performance');
    }
    if (opts.deferHeavy && !heavyOnly) {
      return { endpointFailures };
    }
    return { endpointFailures };
    } catch (err) {
      console.warn('[INSTITUTION_DASHBOARD]', err);
    } finally {
      IMIS_DATA.finalizeDashboardLoading?.(this.panel, {
        displayName: IMIS_DATA.getInstitutionDisplayName?.(),
        stale: IMIS_DATA.dashboardUsedRecall?.()
      });
    }
  }
};
