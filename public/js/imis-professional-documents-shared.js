/**
 * Shared UI factory for IMIS Professional Documents Engine (rev337).
 */
(function (global) {
  const API = "/api/professional-documents";

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  async function api(path, options = {}) {
    if (typeof request === "function") return request(path, options);
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      }
    });
    if (options.raw) return res;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function kpiGrid(stats, keys) {
    return `<div class="imis-vacancies-kpi-grid imis-standalone-kpi-grid imis-pd-kpi-grid">${keys
      .map(
        (k) =>
          `<div class="imis-vacancies-kpi"><span class="imis-vacancies-kpi__value">${esc(stats[k.key] ?? k.fallback ?? 0)}${esc(k.suffix || "")}</span><span class="imis-vacancies-kpi__label">${esc(k.label)}</span></div>`
      )
      .join("")}</div>`;
  }

  function panelHeader(title, subtitle) {
    return `<div class="section-card-header hub-section-title submodule-section-gold"><h3>${esc(title)}</h3><p class="small-note">${esc(subtitle || "")}</p></div>`;
  }

  function readableWrap(inner) {
    return `<div class="imis-standalone-readable imis-pd-readable">${inner}</div>`;
  }

  function statusBadge(status) {
    const s = String(status || "").toLowerCase();
    const tone = s.includes("approved") || s.includes("published")
      ? "green"
      : s.includes("submitted") || s.includes("draft")
        ? "amber"
        : s.includes("returned") || s.includes("archived")
          ? "red"
          : "cyan";
    return `<span class="imis-pd-badge imis-pd-badge--${tone}">${esc(status || "—")}</span>`;
  }

  function iconAction(id, icon, title, tone) {
    return `<button type="button" id="${esc(id)}" class="search-action-icon ${esc(tone || "process")} imis-icon--xs imis-pd-icon-action" title="${esc(title)}" aria-label="${esc(title)}">${esc(icon)}</button>`;
  }

  function iconActionBar(actions) {
    return `<div class="imis-pd-icon-bar">${actions.map((a) => iconAction(a.id, a.icon, a.title, a.tone)).join("")}</div>`;
  }

  function compactFiltersHtml(prefix, fields) {
    return `<div class="imis-pd-filters imis-pd-filters--compact">${fields
      .map((f) => {
        if (f.type === "select") {
          return `<label class="imis-pd-filter-field"><span>${esc(f.label)}</span><select id="${esc(prefix)}-${esc(f.key)}">${(f.options || [])
            .map((o) => `<option value="${esc(o.value ?? o)}">${esc(o.label ?? o)}</option>`)
            .join("")}</select></label>`;
        }
        return `<label class="imis-pd-filter-field"><span>${esc(f.label)}</span><input type="${esc(f.type || "text")}" id="${esc(prefix)}-${esc(f.key)}" placeholder="${esc(f.placeholder || "")}" value="${esc(f.value || "")}"></label>`;
      })
      .join("")}</div>`;
  }

  function tableHtml(columns, rows, rowFn) {
    return `<div class="imis-standalone-table-wrap imis-pd-table-wrap"><table class="dashboard-table"><thead><tr>${columns
      .map((c) => `<th>${esc(c)}</th>`)
      .join("")}</tr></thead><tbody>${rows.length ? rows.map((r, i) => rowFn(r, i)).join("") : `<tr><td colspan="${columns.length}">No records.</td></tr>`}</tbody></table></div>`;
  }

  function trendBars(trends, valueKey = "generated") {
    if (!trends?.length) return `<p class="small-note">No trend data.</p>`;
    const max = Math.max(...trends.map((t) => Number(t[valueKey] || 0)), 1);
    return `<div class="imis-hub-trend-bars">${trends
      .map((t) => {
        const val = Number(t[valueKey] || 0);
        const pct = Math.max(4, Math.round((val / max) * 100));
        return `<div class="imis-hub-trend-bars__row"><span class="imis-hub-trend-bars__label">${esc(t.date)}</span><span class="imis-hub-trend-bars__track"><span class="imis-hub-trend-bars__fill imis-pd-trend-fill" style="width:${pct}%"></span></span><span class="imis-hub-trend-bars__val">${esc(val)}</span></div>`;
      })
      .join("")}</div>`;
  }

  function ensureViewerModal() {
    let modal = document.getElementById("imisPdViewerModal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "imisPdViewerModal";
    modal.className = "imis-pd-viewer-modal hidden";
    modal.innerHTML = `
      <div class="imis-pd-viewer-modal__backdrop" data-pd-close="1"></div>
      <div class="imis-pd-viewer-modal__panel" role="dialog" aria-modal="true" aria-label="Document viewer">
        <div class="imis-pd-viewer-modal__toolbar">
          <strong id="imisPdViewerTitle">Document</strong>
          <div class="imis-pd-viewer-modal__actions">
            ${iconAction("imisPdZoomOut", "−", "Zoom out", "process")}
            ${iconAction("imisPdZoomIn", "+", "Zoom in", "process")}
            ${iconAction("imisPdViewerPrint", "🖨", "Print", "print")}
            ${iconAction("imisPdViewerExport", "⬇", "Export HTML", "save")}
            ${iconAction("imisPdViewerClose", "✕", "Close", "sm")}
          </div>
        </div>
        <div class="imis-pd-viewer-modal__body"><iframe id="imisPdViewerFrame" title="Document preview"></iframe></div>
      </div>`;
    document.body.appendChild(modal);

    let zoom = 1;
    const frame = () => modal.querySelector("#imisPdViewerFrame");
    modal.querySelector("#imisPdZoomIn")?.addEventListener("click", () => {
      zoom = Math.min(2, zoom + 0.1);
      const f = frame();
      if (f) f.style.transform = `scale(${zoom})`;
    });
    modal.querySelector("#imisPdZoomOut")?.addEventListener("click", () => {
      zoom = Math.max(0.5, zoom - 0.1);
      const f = frame();
      if (f) f.style.transform = `scale(${zoom})`;
    });
    modal.querySelector("#imisPdViewerClose")?.addEventListener("click", () => closeDocumentViewer());
    modal.querySelector("[data-pd-close]")?.addEventListener("click", () => closeDocumentViewer());
    modal.querySelector("#imisPdViewerPrint")?.addEventListener("click", () => {
      const f = frame();
      f?.contentWindow?.print();
    });
    return modal;
  }

  let viewerDocId = null;

  function openDocumentViewer(doc) {
    const modal = ensureViewerModal();
    viewerDocId = doc.id;
    modal.querySelector("#imisPdViewerTitle").textContent = doc.title || doc.document_ref || "Document";
    const iframe = modal.querySelector("#imisPdViewerFrame");
    iframe.style.transform = "scale(1)";
    iframe.srcdoc = doc.content_html || "<p>No content</p>";
    modal.classList.remove("hidden");
    modal.querySelector("#imisPdViewerExport")?.replaceWith(
      iconAction("imisPdViewerExport", "⬇", "Export HTML", "save")
    );
    document.getElementById("imisPdViewerExport")?.addEventListener("click", () => {
      if (viewerDocId) window.open(`${API}/documents/${viewerDocId}/export?format=html`, "_blank");
    });
  }

  function closeDocumentViewer() {
    document.getElementById("imisPdViewerModal")?.classList.add("hidden");
    viewerDocId = null;
  }

  async function exportDocument(id, format) {
    const res = await api(`${API}/documents/${id}/export?format=${encodeURIComponent(format)}`, { raw: true });
    const blob = await res.blob();
    const cd = res.headers.get("Content-Disposition") || "";
    const match = cd.match(/filename="([^"]+)"/);
    const filename = match ? match[1] : `document-${id}.${format === "docx" ? "doc" : format === "xlsx" ? "csv" : "html"}`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function docRowActions(docId, prefix = "pd") {
    return iconActionBar([
      { id: `${prefix}View-${docId}`, icon: "👁", title: "View", tone: "process" },
      { id: `${prefix}Pdf-${docId}`, icon: "📄", title: "PDF / Print", tone: "print" },
      { id: `${prefix}Docx-${docId}`, icon: "📝", title: "DOCX", tone: "save" },
      { id: `${prefix}Xlsx-${docId}`, icon: "📊", title: "XLSX", tone: "register" },
      { id: `${prefix}Edit-${docId}`, icon: "✎", title: "Edit", tone: "process" },
      { id: `${prefix}Dup-${docId}`, icon: "⧉", title: "Duplicate", tone: "sm" },
      { id: `${prefix}Appr-${docId}`, icon: "✓", title: "Approve", tone: "save" },
      { id: `${prefix}Arch-${docId}`, icon: "🗄", title: "Archive", tone: "sm" }
    ]);
  }

  async function wireDocumentActions(host, loadFn) {
    host.querySelectorAll("[data-pd-doc-id]").forEach((el) => {
      const id = el.getAttribute("data-pd-doc-id");
      host.querySelector(`#pdView-${id}`)?.addEventListener("click", async () => {
        const data = await api(`${API}/documents/${id}`);
        openDocumentViewer(data.document);
      });
      host.querySelector(`#pdPdf-${id}`)?.addEventListener("click", () => window.open(`${API}/documents/${id}/export?format=print`, "_blank"));
      host.querySelector(`#pdDocx-${id}`)?.addEventListener("click", () => exportDocument(id, "docx"));
      host.querySelector(`#pdXlsx-${id}`)?.addEventListener("click", () => exportDocument(id, "xlsx"));
      host.querySelector(`#pdEdit-${id}`)?.addEventListener("click", async () => {
        const data = await api(`${API}/documents/${id}`);
        const html = prompt("Edit HTML content (autosave on OK):", data.document.content_html || "");
        if (html == null) return;
        await api(`${API}/documents/${id}/autosave`, { method: "PATCH", body: JSON.stringify({ content_html: html }) });
        if (typeof loadFn === "function") await loadFn();
      });
      host.querySelector(`#pdDup-${id}`)?.addEventListener("click", async () => {
        await api(`${API}/documents/${id}/duplicate`, { method: "POST", body: JSON.stringify({}) });
        if (typeof loadFn === "function") await loadFn();
      });
      host.querySelector(`#pdAppr-${id}`)?.addEventListener("click", async () => {
        await api(`${API}/documents/${id}/approve`, { method: "POST", body: JSON.stringify({}) });
        if (typeof loadFn === "function") await loadFn();
      });
      host.querySelector(`#pdArch-${id}`)?.addEventListener("click", async () => {
        await api(`${API}/documents/${id}/archive`, { method: "POST", body: JSON.stringify({}) });
        if (typeof loadFn === "function") await loadFn();
      });
    });
  }

  async function loadCascade(prefix, params = {}) {
    const qs = new URLSearchParams(params);
    return api(`${API}/curriculum/cascade?${qs}`);
  }

  async function ensureResourceCatalogEmbed() {
    if (global.IMIS_RESOURCE_CATALOG_EMBED) return;
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "/js/imis-resource-catalog-embed.js?v=rev580-pd-catalog";
      s.onload = resolve;
      s.onerror = () => reject(new Error("Resource catalog script failed to load."));
      document.head.appendChild(s);
    });
    if (!document.getElementById("imis-rc-embed-styles")) {
      const st = document.createElement("style");
      st.id = "imis-rc-embed-styles";
      st.textContent = `
        .imis-pd-resource-catalog-wrap{margin-top:18px;padding-top:14px;border-top:1px solid rgba(201,162,39,.35)}
        .imis-rc-embed__filters{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:10px 0}
        .imis-rc-embed__filters label{display:flex;flex-direction:column;gap:2px;font-size:.72rem;font-weight:700;color:#64748b}
        .imis-rc-embed__filters select,.imis-rc-embed__filters input{min-width:120px;padding:4px 6px;font-size:.78rem}
        .imis-rc-embed__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin-top:10px}
        .imis-rc-embed-card{border:1px solid rgba(15,56,96,.12);border-radius:10px;padding:10px;background:#fff}
        .imis-rc-embed-card__type{font-size:.68rem;font-weight:800;color:#92710d;text-transform:uppercase}
        .imis-rc-embed-card__title{margin:6px 0;font-size:.88rem;line-height:1.3}
        .imis-rc-embed-card__meta,.imis-rc-embed-card__price{font-size:.72rem;color:#64748b;margin:0 0 6px}
        .imis-rc-embed__pager{display:flex;align-items:center;gap:10px;margin-top:12px}`;
      document.head.appendChild(st);
    }
  }

  async function appendResourceCatalog(host, options = {}) {
    if (!host) return;
    await ensureResourceCatalogEmbed();
    let wrap = host.querySelector("[data-pd-resource-catalog]");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "imis-pd-resource-catalog-wrap";
      wrap.setAttribute("data-pd-resource-catalog", "1");
      host.appendChild(wrap);
    }
    await global.IMIS_RESOURCE_CATALOG_EMBED.mount(wrap, options);
  }

  async function renderResourceLibrary(host) {
    host.innerHTML = readableWrap(
      `${panelHeader("Resource Library", "Browse and download the same approved documents as the public resource store.")}<div data-pd-resource-catalog="1"></div>`
    );
    await appendResourceCatalog(host, { title: "All professional resources" });
  }

  async function renderDashboard(host) {
    host.innerHTML = readableWrap(`${panelHeader("Professional Documents Dashboard", "KPIs, trends, compliance, and work coverage.")}<div id="pdDashMount"><p class="small-note">Loading…</p></div>`);
    const mount = host.querySelector("#pdDashMount");
    try {
      const [stats, trends, compliance] = await Promise.all([
        api(`${API}/dashboard`),
        api(`${API}/trends?days=7`),
        api(`${API}/compliance`)
      ]);
      mount.innerHTML = `
        ${stats.demo ? '<p class="small-note">Demo metrics when institution scope unavailable.</p>' : ""}
        ${kpiGrid(stats, [
          { key: "total_documents", label: "Total documents" },
          { key: "draft_documents", label: "Draft" },
          { key: "submitted_documents", label: "Submitted" },
          { key: "approved_documents", label: "Approved" },
          { key: "published_documents", label: "Published" },
          { key: "archived_documents", label: "Archived" },
          { key: "curriculum_nodes", label: "Curriculum nodes" },
          { key: "pending_approvals", label: "Pending approvals" },
          { key: "work_coverage_pct", label: "Work coverage", suffix: "%" }
        ])}
        <section class="dashboard-section"><h4>Compliance — ${esc(compliance.status)} (${esc(compliance.compliance_score)}%)</h4></section>
        <section class="dashboard-section"><h4>7-day generation trend</h4>${trendBars(trends.trends, "generated")}</section>`;
      await appendResourceCatalog(mount, { title: "Professional resource library" });
    } catch (e) {
      mount.innerHTML = `<p class="small-note">${esc(e.message)}</p>`;
      await appendResourceCatalog(host, { title: "Professional resource library" });
    }
  }

  async function renderGenerator(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Document Generator", "Cascading curriculum filters — compact horizontal layout.")}
      <div class="imis-pd-generator-layout">
        <div class="imis-pd-generator-sidebar">
          <div id="pdGenFilters"></div>
          <div class="imis-pd-gen-toolbar">
            ${compactFiltersHtml("pdGenExtra", [
              { key: "output", label: "Output", type: "select", options: [{ value: "", label: "Select type…" }] },
              { key: "term", label: "Term", type: "select", options: ["Term One", "Term Two", "Term Three"].map((t) => ({ value: t, label: t })) },
              { key: "week", label: "Week", type: "number", value: "1" },
              { key: "year", label: "Year", type: "text", value: `${new Date().getFullYear()}/${new Date().getFullYear() + 1}` }
            ])}
            <button type="button" class="ax-btn ax-btn--save ax-btn--sm" id="pdGenRun">Generate</button>
            <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="pdGenBulkWeek">Bulk week</button>
            <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="pdGenBulkTerm">Bulk term</button>
          </div>
        </div>
        <div class="imis-pd-generator-main">
          <div id="pdGenResult" class="small-note">Select filters and generate.</div>
        </div>
      </div>`);

    const meta = await api(`${API}/meta`).catch(() => ({ pathways: [], output_types: [] }));
    const outSel = host.querySelector("#pdGenExtra-output");
    (meta.output_types || []).forEach((t) => outSel?.insertAdjacentHTML("beforeend", `<option value="${esc(t.key)}">${esc(t.label)}</option>`));

    const filterKeys = ["pathway", "section", "grade", "learning_area", "strand", "sub_strand", "node"];
    const filterLabels = ["Pathway", "Section", "Grade", "Learning area", "Strand", "Sub-strand", "Node"];
    host.querySelector("#pdGenFilters").innerHTML = compactFiltersHtml(
      "pdGen",
      filterKeys.map((k, i) => ({ key: k, label: filterLabels[i], type: "select", options: [{ value: "", label: "—" }] }))
    );

    async function refreshFrom(level) {
      const params = {};
      const order = ["pathway", "section", "grade", "learning_area", "strand", "sub_strand"];
      const idx = order.indexOf(level);
      for (let i = 0; i <= idx; i += 1) {
        const v = host.querySelector(`#pdGen-${order[i]}`)?.value;
        if (v) params[order[i]] = v;
      }
      const data = await loadCascade("pdGen", params);
      const fill = (key, items) => {
        const sel = host.querySelector(`#pdGen-${key}`);
        if (!sel) return;
        const cur = sel.value;
        sel.innerHTML = `<option value="">—</option>${(items || []).map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join("")}`;
        if (cur && [...sel.options].some((o) => o.value === cur)) sel.value = cur;
      };
      if (level === "pathway" || !level) fill("pathway", data.pathways || meta.pathways);
      if (idx >= 0) fill("section", data.sections);
      if (idx >= 1) fill("grade", data.grades);
      if (idx >= 2) fill("learning_area", data.learning_areas);
      if (idx >= 3) fill("strand", data.strands);
      if (idx >= 4) fill("sub_strand", data.sub_strands);
      const nodeSel = host.querySelector("#pdGen-node");
      if (nodeSel) {
        const nodes = data.nodes || [];
        nodeSel.innerHTML = `<option value="">—</option>${nodes
          .map(
            (n) =>
              `<option value="${n.id}">${esc(n.learning_area)} — ${esc(n.strand)} / ${esc(n.sub_strand)}</option>`
          )
          .join("")}`;
        if (nodes.length === 1) nodeSel.value = String(nodes[0].id);
      }
    }

    filterKeys.forEach((key) => {
      host.querySelector(`#pdGen-${key}`)?.addEventListener("change", () => refreshFrom(key));
    });
    await refreshFrom("pathway");

    async function runGenerate(bulkScope) {
      const nodeId = host.querySelector("#pdGen-node")?.value;
      const outputType = host.querySelector("#pdGenExtra-output")?.value;
      if (!nodeId || !outputType) {
        host.querySelector("#pdGenResult").textContent = "Select curriculum node and output type.";
        return;
      }
      const body = {
        curriculum_node_id: Number(nodeId),
        output_type: outputType,
        term: host.querySelector("#pdGenExtra-term")?.value,
        week_no: Number(host.querySelector("#pdGenExtra-week")?.value || 1),
        academic_year: host.querySelector("#pdGenExtra-year")?.value
      };
      try {
        const data = bulkScope
          ? await api(`${API}/bulk-generate`, { method: "POST", body: JSON.stringify({ ...body, scope: bulkScope }) })
          : await api(`${API}/generate`, { method: "POST", body: JSON.stringify(body) });
        host.querySelector("#pdGenResult").innerHTML = `<p class="small-note">${esc(data.message)}</p>`;
        if (data.content_html) openDocumentViewer({ id: data.id, title: data.title, content_html: data.content_html });
      } catch (e) {
        host.querySelector("#pdGenResult").textContent = e.message;
      }
    }

    host.querySelector("#pdGenRun")?.addEventListener("click", () => runGenerate(null));
    host.querySelector("#pdGenBulkWeek")?.addEventListener("click", () => runGenerate("week"));
    host.querySelector("#pdGenBulkTerm")?.addEventListener("click", () => runGenerate("term"));
    await appendResourceCatalog(host, {
      title: "Resource library — document templates",
      resourceTypes: ["scheme_of_work", "lesson_plan", "record_of_work", "lesson_notes", "revision_notes", "exam_paper", "assessment_tool"]
    });
  }

  async function renderDatabase(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Generated Documents Database", "View, export, edit, duplicate, approve, and archive.")}
      <div class="imis-pd-gen-toolbar">
        ${compactFiltersHtml("pdDb", [
          { key: "status", label: "Status", type: "select", options: [{ value: "", label: "All" }, "Draft", "Submitted", "Returned", "Approved", "Published", "Archived"].map((s) => ({ value: s, label: s || "All" })) },
          { key: "type", label: "Type", type: "select", options: [{ value: "", label: "All" }] }
        ])}
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="pdDbRefresh">Refresh</button>
      </div>
      <div id="pdDbTable"><p class="small-note">Loading…</p></div>`);

    const meta = await api(`${API}/meta`).catch(() => ({ output_types: [] }));
    const typeSel = host.querySelector("#pdDb-type");
    (meta.output_types || []).forEach((t) => typeSel?.insertAdjacentHTML("beforeend", `<option value="${esc(t.key)}">${esc(t.label)}</option>`));

    async function load() {
      const status = host.querySelector("#pdDb-status")?.value || "";
      const outputType = host.querySelector("#pdDb-type")?.value || "";
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (outputType) params.set("output_type", outputType);
      const data = await api(`${API}/documents?${params}`);
      const rows = data.rows || [];
      host.querySelector("#pdDbTable").innerHTML = tableHtml(
        ["Ref", "Title", "Type", "Status", "Teacher", "Grade", "Updated", "Actions"],
        rows,
        (r) =>
          `<tr data-pd-doc-id="${r.id}"><td>${esc(r.document_ref)}</td><td>${esc(r.title)}</td><td>${esc(r.output_type)}</td><td>${statusBadge(r.status)}</td><td>${esc(r.teacher_name)}</td><td>${esc(r.grade)}</td><td>${esc(r.updated_at)}</td><td>${docRowActions(r.id)}</td></tr>`
      );
      await wireDocumentActions(host, load);
    }
    host.querySelector("#pdDbRefresh")?.addEventListener("click", load);
    await load();
    await appendResourceCatalog(host, { title: "Downloadable resource library" });
  }

  async function renderCurriculum(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Curriculum Intelligence Center", "Full curriculum database with version management.")}
      <button type="button" class="ax-btn ax-btn--register ax-btn--sm" id="pdCurRefresh">Refresh</button>
      <div id="pdCurTable"><p class="small-note">Loading…</p></div>`);

    async function load() {
      const data = await api(`${API}/curriculum/nodes`);
      const rows = data.rows || [];
      host.querySelector("#pdCurTable").innerHTML = tableHtml(
        ["Pathway", "Section", "Grade", "Area", "Strand", "Sub-strand", "Version", "Outcome"],
        rows.slice(0, 200),
        (r) =>
          `<tr><td>${esc(r.pathway)}</td><td>${esc(r.section)}</td><td>${esc(r.grade)}</td><td>${esc(r.learning_area)}</td><td>${esc(r.strand)}</td><td>${esc(r.sub_strand)}</td><td>${esc(r.curriculum_version)}</td><td>${esc(String(r.outcome || "").slice(0, 80))}…</td></tr>`
      );
    }
    host.querySelector("#pdCurRefresh")?.addEventListener("click", load);
    await load();
    await appendResourceCatalog(host, { title: "Curriculum-aligned resources" });
  }

  async function renderCommand(host) {
    host.innerHTML = readableWrap(`${panelHeader("Professional Documents Command Centre", "Recent activity and operational alerts.")}<div id="pdCmdMount"><p class="small-note">Loading…</p></div>`);
    const data = await api(`${API}/command-center`);
    const docs = data.recent_documents || [];
    const audit = data.recent_audit || [];
    host.querySelector("#pdCmdMount").innerHTML = `
      <ul class="imis-pd-alerts">${(data.alerts || []).map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
      <h4>Recent documents</h4>
      ${tableHtml(["Ref", "Title", "Type", "Status", "Teacher", "Updated"], docs, (r) => `<tr><td>${esc(r.document_ref)}</td><td>${esc(r.title)}</td><td>${esc(r.output_type)}</td><td>${statusBadge(r.status)}</td><td>${esc(r.teacher_name)}</td><td>${esc(r.updated_at)}</td></tr>`)}
      <h4>Audit trail</h4>
      ${tableHtml(["When", "Action", "Ref", "Summary", "User"], audit, (r) => `<tr><td>${esc(r.created_at)}</td><td>${esc(r.action_code)}</td><td>${esc(r.entity_ref)}</td><td>${esc(r.summary)}</td><td>${esc(r.user_name)}</td></tr>`)}`;
    await appendResourceCatalog(host, { title: "Resource library" });
  }

  async function renderReports(host) {
    host.innerHTML = readableWrap(`
      ${panelHeader("Reports & Analytics", "Summary reports and work coverage.")}
      ${iconActionBar([
        { id: "pdRepPrint", icon: "🖨", title: "Print", tone: "print" },
        { id: "pdRepDownload", icon: "⬇", title: "Download", tone: "save" }
      ])}
      <pre id="pdRepText" class="imis-pd-report-pre">Loading…</pre>
      <div id="pdCovTable"></div>`);

    const [report, coverage] = await Promise.all([api(`${API}/reports/summary`), api(`${API}/work-coverage`)]);
    host.querySelector("#pdRepText").textContent = report.summary || "No data.";
    const rows = coverage.rows || [];
    host.querySelector("#pdCovTable").innerHTML = `<h4>Work coverage</h4>${tableHtml(
      ["Teacher", "Area", "Grade", "Planned", "Covered", "Coverage %"],
      rows,
      (r) => `<tr><td>${esc(r.teacher_name)}</td><td>${esc(r.learning_area)}</td><td>${esc(r.grade)}</td><td>${esc(r.planned_topics)}</td><td>${esc(r.covered_topics)}</td><td>${esc(r.coverage_pct)}%</td></tr>`
    )}`;
    host.querySelector("#pdRepPrint")?.addEventListener("click", () => window.print());
    host.querySelector("#pdRepDownload")?.addEventListener("click", () => {
      const text = host.querySelector("#pdRepText")?.textContent || "";
      const blob = new Blob([text], { type: "text/plain" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "professional-documents-report.txt";
      a.click();
      URL.revokeObjectURL(a.href);
    });
    await appendResourceCatalog(host, { title: "Resource library for reports" });
  }

  const RENDERERS = {
    dashboard: renderDashboard,
    generator: renderGenerator,
    database: renderDatabase,
    curriculum: renderCurriculum,
    command: renderCommand,
    reports: renderReports,
    catalog: renderResourceLibrary,
    resources: renderResourceLibrary
  };

  function createProfessionalDocumentsHub(config) {
    const SUBMODULES = config.submodules;

    function resolveFocus(options = {}) {
      const raw = String(options?.[config.focusKey] || options?.focus || "catalog").toLowerCase();
      return SUBMODULES[raw] ? raw : "catalog";
    }

    async function renderHub(options = {}) {
      const focus = resolveFocus(options);
      global.currentModule = config.moduleId;
      if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton(config.moduleId);
      const titleEl = document.getElementById("moduleTitle");
      if (titleEl) titleEl.textContent = config.title;
      const cards = document.getElementById("cards");
      if (cards) {
        cards.innerHTML = `
          <div class="card stats-card metric-emphasis"><h4>${esc(config.title)}</h4><p>${esc(SUBMODULES[focus]?.title || focus)}</p></div>
          <div class="card stats-card"><h4>Focus</h4><p>${esc(focus)}</p></div>`;
      }
      const host = document.getElementById("formArea");
      if (!host) return;
      if (typeof global.resetDataTable === "function") global.resetDataTable("");
      const tableArea = document.querySelector(".main-content .table-area");
      if (tableArea) tableArea.style.display = "none";

      const renderer = RENDERERS[focus];
      if (renderer) await renderer(host);
      else host.innerHTML = `<p class="small-note">Submodule "${esc(focus)}" not configured.</p>`;

      const subId = options?.[`${config.moduleId}SubId`] || options?.submoduleId || `${config.subIdPrefix || "pd"}-${focus}`;
      if (typeof global.injectHorizontalSubmoduleTabs === "function") global.injectHorizontalSubmoduleTabs(config.moduleId, subId);
      if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(host);
    }

    return { renderHub, resolveFocus, SUBMODULES, RENDERERS };
  }

  global.IMIS_PROFESSIONAL_DOCUMENTS_FACTORY = {
    createProfessionalDocumentsHub,
    RENDERERS,
    api,
    esc,
    kpiGrid,
    statusBadge,
    panelHeader,
    readableWrap,
    iconActionBar,
    compactFiltersHtml,
    openDocumentViewer,
    closeDocumentViewer,
    exportDocument
  };
})(typeof window !== "undefined" ? window : globalThis);
