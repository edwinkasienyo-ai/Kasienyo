/**

 * IMIS Examination Engine — Enterprise 9-panel workspace shell (rev237).

 * Header · KPIs · Filters · Main Workspace · Workflow · Audit · Analytics · Actions · Archive

 */

(function (global) {

  function esc(text) {

    if (typeof escapeHtml === "function") return escapeHtml(text);

    const d = document.createElement("div");

    d.textContent = String(text ?? "");

    return d.innerHTML;

  }



  function escAttr(text) {

    return String(text ?? "")

      .replace(/&/g, "&amp;")

      .replace(/"/g, "&quot;")

      .replace(/</g, "&lt;");

  }



  function fmtNum(n) {

    if (typeof formatNumber === "function") return formatNumber(n);

    const v = Number(n);

    if (Number.isNaN(v)) return String(n ?? "—");

    return v.toLocaleString();

  }



  function compactSectionLabel(label) {

    const s = String(label || "");

    if (s.length <= 22) return s;

    const words = s.split(/\s+/);

    if (words.length <= 2) return s.slice(0, 20) + "…";

    return words.slice(0, 2).join(" ") + "…";

  }



  function renderKpiStrip(cards) {

    const fn = global.IMIS_MODULE_INHERITANCE?.renderModuleKpiStrip;

    if (fn) return fn(cards);

    return `<div class="imis-exam-os__kpis">${(cards || [])

      .map(

        (c) =>

          `<article class="imis-exam-os-kpi imis-exam-os-kpi--${escAttr(c.tone || "cyan")}">

            <span class="imis-exam-os-kpi__label">${esc(c.label)}</span>

            <strong class="imis-exam-os-kpi__value">${esc(c.value ?? "—")}${c.suffix || ""}</strong>

            <span class="imis-exam-os-kpi__sub">${esc(c.sub || "")}</span>

          </article>`

      )

      .join("")}</div>`;

  }



  function renderFilterPanel(filters) {

    if (!filters?.length) return "";

    return `<section class="imis-exam-os__filters submodule-section-gold" aria-label="Filters">

      <h4 class="imis-exam-os__section-title"><i class="fa-solid fa-filter" aria-hidden="true"></i> Filter Panel</h4>

      <form class="imis-exam-os-filters" id="examOsFilterForm">

        ${filters

          .map((f) => {

            if (f.type === "select") {

              return `<label>${esc(f.label)}<select name="${escAttr(f.id)}"><option value="">All</option>${(f.options || [])

                .map((o) => `<option value="${escAttr(o)}">${esc(o)}</option>`)

                .join("")}</select></label>`;

            }

            return `<label>${esc(f.label)}<input type="${f.type === "number" ? "number" : "text"}" name="${escAttr(f.id)}" placeholder="${escAttr(f.placeholder || "")}" /></label>`;

          })

          .join("")}

        <button type="submit" class="ax-btn ax-btn--view ax-btn--sm">Apply filters</button>

        <button type="button" class="ax-btn ax-btn--sm" id="examOsFilterReset">Reset</button>

      </form>

    </section>`;

  }



  function renderWorkflowPanel(spec, gateSnapshot) {

    const stages = spec.workflow?.pipeline || [];

    const current = spec.workflow?.currentStage || "";

    const gates = Array.isArray(gateSnapshot) ? gateSnapshot : [];

    return `<section class="imis-exam-os__workflow submodule-section-gold" aria-label="Workflow">

      <h4 class="imis-exam-os__section-title"><i class="fa-solid fa-diagram-project" aria-hidden="true"></i> Workflow Panel</h4>

      <p class="small-note">Current focus: <strong>${esc(current)}</strong></p>

      <div class="imis-exam-os-pipeline">${stages

        .slice(0, 12)

        .map((s) => `<span class="imis-exam-os-pipeline__step${s === current ? " is-current" : ""}">${esc(s)}</span>`)

        .join('<span class="imis-exam-os-pipeline__arrow">→</span>')}</div>

      ${gates.length ? `<ul class="imis-exam-os-gates">${gates

        .slice(0, 4)

        .map((g) => `<li class="${g.allowed ? "is-open" : "is-blocked"}">${esc(g.label || g.gate_id)}</li>`)

        .join("")}</ul>` : ""}

    </section>`;

  }



  function renderAuditPanel(rows) {

    const list = Array.isArray(rows) ? rows : [];

    return `<section class="imis-exam-os__audit submodule-section-gold" aria-label="Audit">

      <h4 class="imis-exam-os__section-title"><i class="fa-solid fa-clipboard-list" aria-hidden="true"></i> Audit Panel</h4>

      ${list.length

        ? `<ul class="imis-exam-os-audit">${list

            .slice(0, 8)

            .map((r) => `<li><strong>${esc(r.action)}</strong> · ${esc(r.entity_name || "")} · ${esc(r.created_at || "")}<br/><span class="small-note">${esc(r.actor || "System")}</span></li>`)

            .join("")}</ul>`

        : `<p class="small-note">No audit events for this workspace yet.</p>`}

    </section>`;

  }



  function renderAnalyticsPanel(spec, overview) {

    const trends = overview?.trends || {};

    const areas = (trends.learning_areas || []).slice(0, 5);

    return `<section class="imis-exam-os__analytics submodule-section-gold" aria-label="Analytics">

      <h4 class="imis-exam-os__section-title"><i class="fa-solid fa-chart-line" aria-hidden="true"></i> Analytics Panel</h4>

      <p class="small-note">Outputs: ${esc((spec.outputs || []).join(" · "))}</p>

      ${areas.length

        ? `<ul class="imis-exam-os-analytics">${areas

            .map((a) => `<li>${esc(a.area)} — mean ${esc(a.avg)}%</li>`)

            .join("")}</ul>`

        : `<p class="small-note">Apply filters or process results to populate analytics.</p>`}

    </section>`;

  }



  function renderActionsPanel(actions, examTab) {

    const list = actions || [];

    return `<section class="imis-exam-os__actions submodule-section-gold" aria-label="Actions">

      <h4 class="imis-exam-os__section-title"><i class="fa-solid fa-bolt" aria-hidden="true"></i> Actions Panel</h4>

      <div class="imis-exam-os-actions">

        ${list

          .map(

            (a) =>

              `<button type="button" class="ax-btn ax-btn--${escAttr(a.tone || "view")} ax-btn--sm imis-exam-os-icon-btn" data-exam-os-action="${escAttr(a.id)}" title="${escAttr(a.label)}" aria-label="${escAttr(a.label)}"${a.module ? ` data-exam-engine-module="${escAttr(a.module)}"` : ""}><i class="fa-solid ${escAttr(a.icon || "fa-circle")}" aria-hidden="true"></i></button>`

          )

          .join("")}

      </div>

    </section>`;

  }



  function renderArchivePanel(spec) {

    const ar = spec.archive || {};

    return `<section class="imis-exam-os__archive submodule-section-gold" aria-label="Archive">

      <h4 class="imis-exam-os__section-title"><i class="fa-solid fa-box-archive" aria-hidden="true"></i> Archive Panel</h4>

      <ul class="imis-exam-os-archive-meta">

        <li>Retention: ${esc(ar.retention || "Permanent")}</li>

        <li>Soft delete: ${ar.softDelete ? "Yes" : "No"}</li>

        <li>Recovery: ${ar.recovery ? "Enabled" : "Disabled"}</li>

      </ul>

      <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-exam-engine-module="archives">Open Archives Centre</button>

    </section>`;

  }



  function renderSectionsNav(sections, activeIdx, sectionIcons) {

    const items = sections || [];

    const icons = sectionIcons || {};

    if (!items.length) return "";

    return `<nav class="imis-exam-os-sections" aria-label="Workspace sections">

      ${items

        .map((s, i) => {

          const icon = icons[s] || icons.default || "fa-circle-dot";

          return `<button type="button" class="imis-exam-os-sections__btn imis-exam-os-icon-btn${i === activeIdx ? " is-active" : ""}" data-exam-os-section="${i}" title="${escAttr(s)}" aria-label="${escAttr(s)}"><i class="fa-solid ${escAttr(icon)}" aria-hidden="true"></i></button>`;

        })

        .join("")}

    </nav>`;

  }



  function renderCbcCascadeBar(grades) {

    const gradeOpts = (grades || []).map((g) => `<option value="${escAttr(g)}">${esc(g)}</option>`).join("");

    return `<div class="imis-exam-os-cbc-cascade" id="examOsCbcCascade" aria-label="CBC curriculum cascade">

      <label>Curriculum<select id="examOsCbcGrade" name="grade"><option value="">Grade…</option>${gradeOpts}</select></label>

      <label>Learning Area<select id="examOsCbcArea" name="learning_area" disabled><option value="">Select grade</option></select></label>

      <label>Strand<select id="examOsCbcStrand" name="strand" disabled><option value="">Select area</option></select></label>

      <label>Sub-strand<select id="examOsCbcSubStrand" name="sub_strand" disabled><option value="">Select strand</option></select></label>

      <label>Competencies<select id="examOsCbcCompetency" name="competency" disabled><option value="">Select sub-strand</option></select></label>

      <label>Values<select id="examOsCbcValues" name="values" disabled><option value="">Select competency</option></select></label>

    </div>`;

  }



  function renderWorkspaceToolbar(toolbar, examTab) {
    const list = toolbar || [];
    if (!list.length) return "";
    return `<div class="imis-exam-os-toolbar" role="toolbar" aria-label="Workspace actions">
      ${list
        .map(
          (a) =>
            `<button type="button" class="ax-btn ax-btn--${escAttr(a.tone || "view")} ax-btn--sm imis-exam-os-toolbar__btn imis-exam-os-icon-btn" data-exam-os-toolbar="${escAttr(a.id)}" title="${escAttr(a.label)}" aria-label="${escAttr(a.label)}"${a.module ? ` data-exam-engine-module="${escAttr(a.module)}"` : ""}><i class="fa-solid ${escAttr(a.icon || "fa-circle")}" aria-hidden="true"></i></button>`
        )
        .join("")}
    </div>`;
  }

  function renderOutputChipsInline(spec) {
    const outputs = spec?.outputs || [];
    if (!outputs.length) return "";
    return `<div class="imis-exam-os-outputs imis-exam-os-outputs--inline" aria-label="Outputs">${outputs
      .map((o) => `<span class="imis-exam-os-output-chip" title="${escAttr(o)}">${esc(o)}</span>`)
      .join("")}</div>`;
  }

  function renderOutputPanel(spec) {
    const outputs = spec?.outputs || [];
    const templates = spec?.templates || [];
    if (!outputs.length && !templates?.length) {
      return `<div id="examOsOutputPanel" class="imis-exam-os-output-panel" aria-live="polite" hidden></div>`;
    }
    return `<div id="examOsOutputPanel" class="imis-exam-os-output-panel" aria-live="polite"></div>`;
  }

  function renderMainWorkspace(spec, mainHtml, sectionIdx) {

    const sections = spec.sections || [];

    const activeSection = sections[sectionIdx] || sections[0] || "Processing";

    const cascadeHtml = spec.cbcCascade ? renderCbcCascadeBar(spec.cbcGrades) : "";

    return `<section class="imis-exam-os__main submodule-section-gold" aria-label="Main processing workspace">

      <div class="imis-exam-os-command-bar">

        <span class="imis-exam-os-command-bar__label" title="Main Processing Workspace"><i class="fa-solid fa-gears" aria-hidden="true"></i></span>

        ${renderSectionsNav(sections, sectionIdx, spec.sectionIcons)}

        ${renderWorkspaceToolbar(spec.toolbar, spec.examTab)}

        ${renderOutputChipsInline(spec)}

      </div>

      ${renderOutputPanel(spec)}

      ${cascadeHtml}

      <div class="imis-exam-os-main__head">

        <h5>${esc(activeSection)}</h5>

        <p class="small-note">${esc(spec.role)}</p>

      </div>

      <div class="imis-exam-os-main__body" id="examOsMainBody">${mainHtml || `<p class="small-note">Loading workspace…</p>`}</div>

    </section>`;

  }



  function renderShell(spec, ctx) {

    const overview = ctx.overview || {};

    const kpis = (spec.kpis || []).map((k) => ({

      ...k,

      value: k.value !== undefined ? (k.suffix && k.value !== "—" ? `${k.value}${k.suffix}` : fmtNum(k.value)) : k.value

    }));

    if (overview.kpis && spec.examTab !== "dashboard") {

      kpis.forEach((k, i) => {

        if (k.valueKey && overview.kpis[k.valueKey] != null) {

          kpis[i] = { ...k, value: overview.kpis[k.valueKey] + (k.suffix || "") };

        }

      });

    }



    const ctxMod = global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE;
    const isCore = spec.group === "Core" || ctxMod?.isCoreModule?.(spec.group, spec.examTab);
    const isDashboard = spec.examTab === "dashboard";
    let contextBarHtml = "";
    if (isCore && ctxMod) {
      if (isDashboard && ctxMod.renderDashboardFilterBar) {
        contextBarHtml = ctxMod.renderDashboardFilterBar(ctxMod.getContext?.() || {}, { options: spec.contextOptions || {} });
      } else if (ctxMod.renderContextBar) {
        contextBarHtml = ctxMod.renderContextBar(ctxMod.getContext?.() || {}, { options: spec.contextOptions || {} });
      }
    }

    const filterHtml = isCore ? "" : renderFilterPanel(spec.filters);

    const railHtml = isDashboard
      ? ""
      : isCore
      ? `<aside class="imis-exam-os__rail imis-exam-os__rail--compact">${renderActionsPanel(spec.actions, spec.examTab)}</aside>`
      : `<aside class="imis-exam-os__rail">
          ${renderWorkflowPanel(spec, overview.workflow?.gate_snapshot)}
          ${renderAuditPanel(overview.recent_audit)}
          ${renderAnalyticsPanel(spec, overview)}
          ${renderActionsPanel(spec.actions, spec.examTab)}
          ${renderArchivePanel(spec)}
        </aside>`;

    return `<div class="imis-exam-os${isCore ? " imis-exam-os--core" : ""}" data-exam-os-tab="${escAttr(spec.examTab)}">

      ${contextBarHtml}

      <header class="imis-exam-os__header submodule-section-gold${isDashboard ? " imis-exam-os__header--compact" : ""}">

        <div class="imis-exam-os__header-text">

          <h3>${esc(spec.title)}</h3>

          ${isDashboard ? "" : `<p class="imis-exam-os__role">${esc(spec.role)}</p>

          <span class="imis-exam-os__badge">${esc(spec.group)} · Enterprise Workspace</span>`}

        </div>

      </header>

      ${isDashboard ? "" : renderKpiStrip(kpis)}

      ${filterHtml}

      <div class="imis-exam-os__grid">

        ${renderMainWorkspace(spec, ctx.mainHtml || "", ctx.sectionIdx || 0)}

        ${railHtml}

      </div>

    </div>`;

  }



  function wireShell(root, spec, hooks) {

    if (!root) return;

    root.querySelectorAll("[data-exam-os-section]").forEach((btn) => {

      btn.addEventListener("click", () => {

        const idx = Number(btn.getAttribute("data-exam-os-section") || 0);

        const body = root.querySelector("#examOsMainBody");

        const sections = spec.sections || [];

        const head = root.querySelector(".imis-exam-os-main__head h5");

        if (head) head.textContent = sections[idx] || "";

        root.querySelectorAll(".imis-exam-os-sections__btn").forEach((b) => b.classList.remove("is-active"));

        btn.classList.add("is-active");

        if (hooks?.onSectionChange) hooks.onSectionChange(idx, body);

        else if (body) {

          body.innerHTML = `<article class="imis-exam-workspace-card"><h5>${esc(sections[idx])}</h5><p class="small-note">Section workspace for ${esc(spec.title)}. Use Actions panel or production workspace for live processing.</p></article>`;

        }

      });

    });

    root.querySelector("#examOsFilterForm")?.addEventListener("submit", (e) => {

      e.preventDefault();

      if (hooks?.onFilterApply) hooks.onFilterApply(new FormData(e.target));

    });

    root.querySelector("#examOsFilterReset")?.addEventListener("click", () => {

      const form = root.querySelector("#examOsFilterForm");

      form?.reset();

      if (hooks?.onFilterReset) hooks.onFilterReset();

    });

    root.querySelectorAll("[data-exam-os-action]").forEach((btn) => {

      if (btn.dataset.examEngineWired === "1") return;

      btn.dataset.examEngineWired = "1";

      btn.addEventListener("click", () => {

        const action = btn.getAttribute("data-exam-os-action");

        if (action === "refresh" && hooks?.onRefresh) hooks.onRefresh();

        else if (action === "open-legacy" && hooks?.onOpenLegacy) hooks.onOpenLegacy();

        else if (hooks?.onAction) hooks.onAction(action);

      });

    });

    root.querySelectorAll("[data-exam-os-toolbar]").forEach((btn) => {

      if (btn.dataset.examToolbarWired === "1") return;

      btn.dataset.examToolbarWired = "1";

      btn.addEventListener("click", () => {

        const action = btn.getAttribute("data-exam-os-toolbar");

        const outputEl = root.querySelector("#examOsOutputPanel");

        if (action === "open-legacy" && hooks?.onOpenLegacy) hooks.onOpenLegacy();

        else if (action === "open-paper-engine" && hooks?.onOpenPaperEngine) hooks.onOpenPaperEngine();

        else if (hooks?.onToolbarAction) hooks.onToolbarAction(action, outputEl);

        else if (hooks?.onAction) hooks.onAction(action);

      });

    });

    if (hooks?.wireCbcCascade) hooks.wireCbcCascade(root);

    else if (global.IMIS_EXAM_ENGINE?.wireCbcCascadeBar) global.IMIS_EXAM_ENGINE.wireCbcCascadeBar(root);

    if (global.IMIS_EXAM_ENGINE?.wireShell) global.IMIS_EXAM_ENGINE.wireShell(root);

    const ctxMod = global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE;
    if (ctxMod?.isCoreModule?.(spec.group, spec.examTab)) {
      ctxMod.wireContextBar?.(root, {
        onApply: hooks?.onContextApply,
        onSave: hooks?.onContextSave,
        onReset: hooks?.onContextReset,
        onRefresh: hooks?.onContextRefresh || hooks?.onRefresh
      });
      void ctxMod.hydrateBarOptions?.(root, ctxMod.getContext?.() || {});
    }

  }



  global.IMIS_EXAM_WORKSPACE_SHELL = {

    renderShell,

    wireShell,

    renderWorkspaceToolbar,

    renderOutputPanel,

    renderKpiStrip,

    renderSectionsNav,

    renderCbcCascadeBar,

    renderMainWorkspace,

    esc,

    escAttr,

    fmtNum

  };

})(typeof window !== "undefined" ? window : globalThis);

