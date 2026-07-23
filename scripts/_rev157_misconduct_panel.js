function renderMisconductTrackPanel(data = {}) {
  const summary = data.gradeMisconductSummary || {};
  const grades = Array.isArray(summary.grades) && summary.grades.length
    ? summary.grades
    : INSTITUTION_GRADE_LADDER.map((grade) => ({
        grade,
        male: 0,
        female: 0,
        other: 0,
        total: 0,
        minor: 0,
        moderate: 0,
        major: 0,
        critical: 0
      }));
  const totalMale = grades.reduce((sum, row) => sum + Number(row.male || 0), 0);
  const totalFemale = grades.reduce((sum, row) => sum + Number(row.female || 0), 0);
  const maxTotal = Math.max(...grades.map((g) => Number(g.total || 0)), 1);
  const gradeMarkup = grades
    .map((row, index) => {
      const male = Number(row.male || 0);
      const female = Number(row.female || 0);
      const total = Number(row.total || male + female + Number(row.other || 0));
      const barPct = total > 0 ? Math.max(8, Math.round((total / maxTotal) * 100)) : 0;
      const gradeName = String(row.grade || "-");
      const cellTitle = `${gradeName} · Male ${formatNumber(male)} · Female ${formatNumber(female)}${
        total > 0 ? ` · ${formatNumber(total)} incident(s)` : ""
      }`;
      const severityBar =
        total > 0
          ? `<div class="misconduct-severity-bar misconduct-severity-bar--compact misconduct-severity-bar--cell" title="Minor ${formatNumber(row.minor || 0)} · Moderate ${formatNumber(row.moderate || 0)} · Major ${formatNumber(row.major || 0)} · Critical ${formatNumber(row.critical || 0)}">
          <span class="misconduct-severity-bar__minor" style="flex:${Number(row.minor || 0) || 0.001}"></span>
          <span class="misconduct-severity-bar__moderate" style="flex:${Number(row.moderate || 0) || 0.001}"></span>
          <span class="misconduct-severity-bar__major" style="flex:${Number(row.major || 0) || 0.001}"></span>
          <span class="misconduct-severity-bar__critical" style="flex:${Number(row.critical || 0) || 0.001}"></span>
        </div>
        <div class="misconduct-grade-bar-track misconduct-grade-bar-track--cell" aria-hidden="true"><span style="width:${barPct}%"></span></div>`
          : "";
      return `<button type="button" class="misconduct-grade-cell misconduct-grade-cell--dashboard${total > 0 ? " misconduct-grade-cell--active" : ""}" data-misconduct-grade="${escapeHtmlAttribute(gradeName)}" title="${escapeHtmlAttribute(cellTitle)}" style="--chip-color:${escapeHtmlAttribute(chartColorAt(index))}">
        <span class="misconduct-grade-cell__label">${escapeHtml(abbreviateMisconductGradeLabel(gradeName))}</span>
        <div class="misconduct-grade-cell__viz" aria-label="Male ${formatNumber(male)}, Female ${formatNumber(female)}">
          <span class="misconduct-gender-meter">
            <i class="misconduct-gender-meter__male" style="flex:${male || 0.001}"></i>
            <i class="misconduct-gender-meter__female" style="flex:${female || 0.001}"></i>
          </span>
          <span class="misconduct-gender-micro">
            <span class="misconduct-gender-micro__male" title="Male: ${formatNumber(male)}" aria-label="Male ${formatNumber(male)}">
              <span class="misconduct-gender-micro__symbol" aria-hidden="true">♂</span> M ${formatNumber(male)}
            </span>
            <span class="misconduct-gender-micro__female" title="Female: ${formatNumber(female)}" aria-label="Female ${formatNumber(female)}">
              <span class="misconduct-gender-micro__symbol" aria-hidden="true">♀</span> F ${formatNumber(female)}
            </span>
          </span>
        </div>
        ${severityBar}
      </button>`;
    })
    .join("");
  return `<div class="misconduct-dashboard-panel misconduct-dashboard-panel--compact">
    <div class="misconduct-dashboard-meta">
      <span class="misconduct-dashboard-meta__totals">${formatNumber(summary.totalIncidents || 0)} total incident(s) · all CBC grades</span>
      <span class="misconduct-gender-legend">
        <button type="button" class="misconduct-gender-legend__item misconduct-gender-legend__male" data-misconduct-gender="male" aria-pressed="false">
          <span class="misconduct-gender-legend__symbol" aria-hidden="true">♂</span> Male ${formatNumber(totalMale)}
        </button>
        <button type="button" class="misconduct-gender-legend__item misconduct-gender-legend__female" data-misconduct-gender="female" aria-pressed="false">
          <span class="misconduct-gender-legend__symbol" aria-hidden="true">♀</span> Female ${formatNumber(totalFemale)}
        </button>
      </span>
    </div>
    <div class="misconduct-grade-grid misconduct-grade-grid--dashboard">${gradeMarkup}</div>
    <div class="misconduct-drilldown" data-misconduct-drilldown hidden>
      <div class="misconduct-drilldown__head">
        <span data-misconduct-drilldown-label>Incidents</span>
      </div>
      <div class="misconduct-drilldown__list" data-misconduct-drilldown-list></div>
    </div>
  </div>`;
}
