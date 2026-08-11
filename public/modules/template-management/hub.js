"use strict";

(function initTemplateManagementHub(global) {
  const HUB_LOAD_MAX_RETRIES = 3;
  const HUB_RETRY_BASE_MS = 600;
  const HUB_CSS_HREF = "/modules/template-management/hub.css?v=134";
  const gen = () => global.TemplateGenerator;
  const preview = () => global.TemplatePreview;

  const apiRequest = (...args) => {
    const fn = global.request;
    if (typeof fn !== "function") {
      throw new Error("Dashboard API not ready. Hard refresh (Ctrl+F5).");
    }
    return fn(...args);
  };

  async function waitForApiRequest(maxAttempts = HUB_LOAD_MAX_RETRIES) {
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      if (typeof global.request === "function") return global.request;
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, HUB_RETRY_BASE_MS * attempt));
    }
    throw new Error("Dashboard API not ready after retries. Hard refresh (Ctrl+F5).");
  }

  async function apiRequestWithRetry(path, options = {}, maxAttempts = HUB_LOAD_MAX_RETRIES) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await waitForApiRequest(1);
        return await apiRequest(path, options);
      } catch (err) {
        lastError = err;
        if (attempt < maxAttempts) {
          // eslint-disable-next-line no-await-in-loop
          await new Promise((resolve) => setTimeout(resolve, HUB_RETRY_BASE_MS * attempt));
        }
      }
    }
    throw lastError || new Error("Request failed.");
  }

  const token = () => global.token?.() ?? global.token ?? "";
  const escapeHtml = global.escapeHtml || ((v) => String(v ?? ""));
  const escapeHtmlAttribute = global.escapeHtmlAttribute || ((v) => String(v ?? "").replace(/"/g, "&quot;"));
  const buildDashboardTable = global.buildDashboardTable;
  const formatDateTime = global.formatDateTime || ((v) => String(v || "-"));

  const CATALOG_GROUPS = [
    {
      id: "exam-papers",
      label: "Exam Papers",
      icon: "fa-file-lines",
      color: "#2563eb",
      types: [
        { template_type: "exam-paper", name: "Exam Paper", module_key: "exam-generation" },
        { template_type: "exam-layout-unified-ab", name: "Unified — Section A & B", module_key: "exam-generation" },
        { template_type: "exam-layout-section-abc", name: "Section A, B & C", module_key: "exam-generation" },
        { template_type: "exam-layout-multisection-pp12", name: "Multi-section PP1 & PP2", module_key: "exam-generation" },
        { template_type: "exam-layout-multisection-pp123", name: "Multi-section PP1–PP3", module_key: "exam-generation" }
      ]
    },
    {
      id: "reports",
      label: "Reports",
      icon: "fa-chart-column",
      color: "#059669",
      types: [
        { template_type: "report-card", name: "Report Card", module_key: "assessment-reports" },
        { template_type: "progress-report", name: "Progress Report", module_key: "progress-reports" },
        { template_type: "cbc-report-template", name: "CBC Report", module_key: "assessment-reports" },
        { template_type: "fee-statement", name: "Fee Statement", module_key: "finance-fee-payments" }
      ]
    },
    {
      id: "letters",
      label: "Letters",
      icon: "fa-envelope",
      color: "#d97706",
      types: [
        { template_type: "letter", name: "Institutional Letter", module_key: "hr-institutional-letters" },
        { template_type: "admission-letter", name: "Admission Letter", module_key: "admission-letter" },
        { template_type: "transfer-letter", name: "Transfer Letter", module_key: "hr-institutional-letters" },
        { template_type: "recommendation-letter", name: "Recommendation Letter", module_key: "hr-institutional-letters" }
      ]
    },
    {
      id: "teacher-docs",
      label: "Teacher Docs",
      icon: "fa-chalkboard-user",
      color: "#7c3aed",
      types: [
        { template_type: "schemes-of-work", name: "Schemes of Work", module_key: "teacher-professional-schemes" },
        { template_type: "lesson-plan", name: "Lesson Plan", module_key: "teacher-professional-lesson-plans" },
        { template_type: "lesson-notes", name: "Lesson Notes", module_key: "teacher-professional-lesson-notes" },
        { template_type: "record-of-work", name: "Record of Work", module_key: "teacher-professional-record-of-work" },
        { template_type: "mark-book", name: "Mark Book", module_key: "teacher-professional-mark-books" }
      ]
    },
    {
      id: "registers",
      label: "Registers",
      icon: "fa-book",
      color: "#0d9488",
      types: [
        { template_type: "learner-register", name: "Learner Register", module_key: "institutional-registers" },
        { template_type: "staff-register", name: "Staff Register", module_key: "institutional-registers" },
        { template_type: "attendance-register", name: "Attendance Register", module_key: "institutional-registers" }
      ]
    },
    {
      id: "cbc-layouts",
      label: "CBC Layouts",
      icon: "fa-layer-group",
      color: "#dc2626",
      types: [
        { template_type: "cbc-assessment-template", name: "CBC Assessment", module_key: "exam-generation" },
        { template_type: "cbc-exam-template", name: "CBC Exam", module_key: "exam-generation" },
        { template_type: "cbc-script-template", name: "CBC Script", module_key: "exam-generation" },
        { template_type: "certificate", name: "Certificate", module_key: "hr-institutional-letters" },
        { template_type: "admission-form", name: "Admission Form", module_key: "admission" },
        { template_type: "payslip", name: "Payslip", module_key: "finance-payroll" },
        { template_type: "receipt", name: "Receipt", module_key: "finance-fee-payments" },
        { template_type: "invoice", name: "Invoice", module_key: "finance-procurement" },
        { template_type: "bom-minutes", name: "BOM Minutes", module_key: "management-bom" },
        { template_type: "staff-id-card", name: "Staff ID Card", module_key: "hr-institutional-letters" }
      ]
    }
  ];

  function ensureHubCss() {
    if (document.querySelector('link[data-rev128-hub="1"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = HUB_CSS_HREF;
    link.dataset.rev128Hub = "1";
    document.head.appendChild(link);
  }

  function flatCatalogTypes() {
    return CATALOG_GROUPS.flatMap((g) =>
      g.types.map((t) => ({ ...t, group_id: g.id, group_label: g.label, group_color: g.color, group_icon: g.icon }))
    );
  }

  function findType(templateType) {
    return flatCatalogTypes().find((t) => t.template_type === templateType) || null;
  }

  function templatesForType(templates, templateType) {
    return (templates || []).filter((r) => r.template_type === templateType && !r.archived_at);
  }

  function activeTemplateForType(templates, templateType) {
    const rows = templatesForType(templates, templateType);
    return rows.find((r) => r.is_active) || rows[0] || null;
  }

  function compactActionBar(items) {
    return `<div class="compact-action-bar">${items
      .map(
        (item) =>
          `<div class="compact-action-item"><span class="compact-action-label">${escapeHtml(item.label)}</span><button type="button" class="ax-btn ax-btn--xs ${escapeHtml(item.className || "ax-btn--view")}" id="${escapeHtmlAttribute(item.id || "")}" ${item.disabled ? "disabled" : ""}>${escapeHtml(item.text || item.label)}</button></div>`
      )
      .join("")}</div>`;
  }

  /* ——— Dynamic Template Management (rev128) ——— */

  async function renderDynamicTemplateHub(container) {
    const mount =
      container ||
      document.getElementById("formArea") ||
      document.getElementById("tmplHubMount");
    if (!mount) {
      throw new Error("Template workspace mount not found. Hard refresh (Ctrl+F5).");
    }
    container = mount;
    ensureHubCss();

    let templates = [];
    let catalogFilter = "";
    let selectedType = null;
    let workspaceTab = "preview";
    let draftHtml = "";
    let draftTemplateId = null;
    let redesignAttempts = 0;

    const setPreviewLoading = (frameEl, on) => {
      const host = frameEl?.closest("#rev128WsBody");
      host?.querySelector(".rev128-preview-loading")?.remove();
      if (on && host && frameEl) {
        const overlay = document.createElement("div");
        overlay.className = "rev128-loading rev128-preview-loading";
        overlay.innerHTML = '<span class="rev128-spinner"></span> Loading preview…';
        host.insertBefore(overlay, frameEl);
      }
    };

    const setStatus = (msg, isError) => {
      const el = container.querySelector("#rev128TmplStatus");
      if (el) {
        el.textContent = msg || "";
        el.className = "small-note" + (isError ? " error" : "");
      }
    };

    const loadTemplates = async () => {
      const data = await apiRequestWithRetry("/api/templates");
      templates = Array.isArray(data?.rows) ? data.rows : [];
      return templates;
    };

    const downloadTemplate = async (id, filename) => {
      const res = await fetch(`/api/templates/${id}/download`, {
        headers: { Authorization: `Bearer ${token()}` }
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Download failed.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename || `template-${id}`;
      a.click();
      URL.revokeObjectURL(url);
    };

    const renderCatalogList = () => {
      const host = container.querySelector("#rev128CatalogScroll");
      if (!host) return;
      const q = catalogFilter.trim().toLowerCase();
      host.innerHTML = CATALOG_GROUPS.map((group) => {
        const items = group.types.filter(
          (t) =>
            !q ||
            t.name.toLowerCase().includes(q) ||
            t.template_type.toLowerCase().includes(q) ||
            group.label.toLowerCase().includes(q)
        );
        if (!items.length) return "";
        return `
          <div class="rev128-catalog-group">
            <div class="rev128-catalog-group-title" style="color:${group.color}">
              <i class="fa-solid ${escapeHtmlAttribute(group.icon)}"></i>
              ${escapeHtml(group.label)}
            </div>
            ${items
              .map((t) => {
                const active = activeTemplateForType(templates, t.template_type);
                const badge = active?.is_active
                  ? `<span class="rev128-catalog-badge rev128-catalog-badge--active">Active v${active.version}</span>`
                  : active
                    ? `<span class="rev128-catalog-badge rev128-catalog-badge--pending">Draft v${active.version}</span>`
                    : `<span class="rev128-catalog-badge rev128-catalog-badge--none">Not seeded</span>`;
                return `<button type="button" class="rev128-catalog-item${selectedType === t.template_type ? " is-active" : ""}" data-catalog-type="${escapeHtmlAttribute(t.template_type)}">
                  <strong>${escapeHtml(t.name)}</strong>
                  <span>${escapeHtml(t.template_type)}</span>
                  ${badge}
                </button>`;
              })
              .join("")}
          </div>`;
      }).join("");
      host.querySelectorAll("[data-catalog-type]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedType = btn.getAttribute("data-catalog-type");
          workspaceTab = "preview";
          draftHtml = "";
          redesignAttempts = 0;
          render();
        });
      });
    };

    const loadPreviewIntoFrame = async (frameEl, templateId, htmlFallback = "") => {
      if (!frameEl) return;
      if (templateId) {
        setPreviewLoading(frameEl, true);
        try {
          if (typeof preview()?.loadPreviewFromApi === "function") {
            await preview().loadPreviewFromApi(frameEl, {
              apiRequest: apiRequestWithRetry,
              templateId,
              token,
              htmlFallback
            });
          } else {
            const data = await apiRequestWithRetry(`/api/templates/${templateId}/preview`);
            const html = data?.preview_html || htmlFallback || "";
            if (!String(html).trim()) throw new Error("Preview returned empty content.");
            frameEl.srcdoc = html;
          }
        } catch (err) {
          frameEl.srcdoc = `<p style="color:#dc2626;padding:16px;">${escapeHtml(err.message || "Preview failed.")}</p>`;
        } finally {
          setPreviewLoading(frameEl, false);
        }
      } else if (htmlFallback && typeof preview()?.showHtmlInFrame === "function") {
        preview().showHtmlInFrame(frameEl, htmlFallback);
      } else if (htmlFallback) {
        frameEl.removeAttribute("src");
        frameEl.srcdoc = htmlFallback;
      } else {
        frameEl.removeAttribute("src");
        frameEl.srcdoc = "<p style='padding:16px;color:#64748b;'>Select a template or generate a design.</p>";
      }
    };

    const renderWorkspaceBody = () => {
      const body = container.querySelector("#rev128WsBody");
      if (!body) return;
      const typeMeta = selectedType ? findType(selectedType) : null;
      if (!typeMeta) {
        body.innerHTML = `<div class="rev128-workspace-empty"><div><i class="fa-solid fa-arrow-left"></i><p>Select a template type from the catalog.</p></div></div>`;
        return;
      }
      const active = activeTemplateForType(templates, selectedType);
      const previewId = draftTemplateId || active?.id;

      if (workspaceTab === "preview") {
        body.innerHTML = `
          <iframe id="rev128PreviewFrame" class="rev128-preview-frame" title="Template preview" sandbox="allow-same-origin"></iframe>
          ${compactActionBar([
            { label: "Refresh", id: "rev128PreviewRefresh", className: "ax-btn--refresh", text: "↻" },
            { label: "Sandbox", id: "rev128SandboxBtn", className: "ax-btn--generate", text: "Test" }
          ])}`;
        const frame = body.querySelector("#rev128PreviewFrame");
        loadPreviewIntoFrame(frame, previewId, draftHtml).catch(() => {});
        body.querySelector("#rev128PreviewRefresh")?.addEventListener("click", () => {
          loadPreviewIntoFrame(frame, previewId, draftHtml).catch((e) => setStatus(e.message, true));
        });
        body.querySelector("#rev128SandboxBtn")?.addEventListener("click", async () => {
          try {
            const data = await apiRequest("/api/templates/sandbox/test", {
              method: "POST",
              body: JSON.stringify({ module_key: typeMeta.module_key, template_type: selectedType })
            });
            const sandboxHtml = gen()?.extractGeneratedHtml?.(data) || data.html || data.preview_html || "";
            if (frame && typeof preview()?.showHtmlInFrame === "function") {
              preview().showHtmlInFrame(frame, sandboxHtml || "<p>Sandbox render returned no HTML.</p>");
            } else if (frame) {
              frame.srcdoc = sandboxHtml || "<p>Sandbox done.</p>";
            }
            setStatus(data.message || "Sandbox render complete.");
          } catch (err) {
            setStatus(err.message, true);
          }
        });
        return;
      }

      if (workspaceTab === "generate") {
        body.innerHTML = `
          <div class="rev128-ai-panel">
            <p class="small-note">AI generates a new HTML design when OpenAI is configured; otherwise a rule-based CBC layout is used.</p>
            <label>Design instructions (optional)</label>
            <textarea id="rev128GenInstructions" placeholder="e.g. Modern navy header, larger logo area, two-column section B…"></textarea>
            ${compactActionBar([
              { label: "Generate", id: "rev128GenBtn", className: "ax-btn--generate", text: "Generate" },
              { label: "Download", id: "rev128GenDownloadBtn", className: "ax-btn--download", text: "↓" },
              { label: "Save Draft", id: "rev128GenSaveBtn", className: "ax-btn--save", text: "Save" }
            ])}
            <iframe id="rev128GenFrame" class="rev128-preview-frame" title="Generated preview" sandbox="allow-same-origin"></iframe>
          </div>`;
        const showGeneratedInFrame = (html) => {
          const frame = body.querySelector("#rev128GenFrame");
          if (typeof preview()?.showHtmlInFrame === "function") {
            const result = preview().showHtmlInFrame(frame, html, { title: typeMeta.name });
            if (!result.ok) throw new Error(result.error || "Could not display generated template.");
          } else if (frame) {
            frame.srcdoc = html;
          }
        };
        body.querySelector("#rev128GenBtn")?.addEventListener("click", async () => {
          try {
            setStatus("Generating design…");
            const instructions = body.querySelector("#rev128GenInstructions")?.value || "";
            let result;
            if (typeof gen()?.generateDesign === "function") {
              result = await gen().generateDesign(apiRequest, {
                templateType: selectedType,
                moduleKey: typeMeta.module_key,
                instructions
              });
            } else {
              const data = await apiRequest("/api/templates/ai-generate", {
                method: "POST",
                body: JSON.stringify({
                  template_type: selectedType,
                  module_key: typeMeta.module_key,
                  instructions
                })
              });
              const html = gen()?.extractGeneratedHtml?.(data) || data.html || "";
              if (!gen()?.isNonEmptyHtml?.(html)) {
                throw new Error("Generation returned empty content.");
              }
              result = { html, source: data.source };
            }
            draftHtml = result.html;
            showGeneratedInFrame(draftHtml);
            setStatus(`Generated (${result.source || "—"}). Download, save draft, or certify in Redesign tab.`);
          } catch (err) {
            setStatus(err.message, true);
          }
        });
        body.querySelector("#rev128GenDownloadBtn")?.addEventListener("click", () => {
          try {
            if (!draftHtml) return setStatus("Generate a design first.", true);
            const filename = `${selectedType}-draft.html`;
            if (typeof gen()?.downloadHtmlFile === "function") {
              gen().downloadHtmlFile(draftHtml, filename);
            } else {
              const blob = new Blob([draftHtml], { type: "text/html;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = filename;
              a.click();
              URL.revokeObjectURL(url);
            }
            setStatus("Download started.");
          } catch (err) {
            setStatus(err.message, true);
          }
        });
        body.querySelector("#rev128GenSaveBtn")?.addEventListener("click", async () => {
          if (!draftHtml) return setStatus("Generate a design first.", true);
          try {
            const data = await apiRequest("/api/templates/save-draft", {
              method: "POST",
              body: JSON.stringify({
                template_type: selectedType,
                module_key: typeMeta.module_key,
                name: `${typeMeta.name} draft`,
                html: draftHtml,
                activate: "0"
              })
            });
            draftTemplateId = data.template?.id || null;
            await loadTemplates();
            setStatus("Draft saved (not production-active). Certify when ready.");
          } catch (err) {
            setStatus(err.message, true);
          }
        });
        if (draftHtml) showGeneratedInFrame(draftHtml);
        return;
      }

      if (workspaceTab === "redesign") {
        body.innerHTML = `
          <div class="rev128-ai-panel">
            <p class="small-note">Redesign the active template — attempt <strong>${redesignAttempts}</strong>. Certify only when satisfied.</p>
            <label>Redesign instructions</label>
            <textarea id="rev128RedesignInstructions" placeholder="e.g. Add QR placeholder, tighten margins, use green accent…"></textarea>
            ${compactActionBar([
              { label: "Redesign", id: "rev128RedesignBtn", className: "ax-btn--generate", text: "Redesign" },
              { label: "Save Draft", id: "rev128RedesignSaveBtn", className: "ax-btn--save", text: "Save" }
            ])}
            <div class="rev128-certify-bar">
              <i class="fa-solid fa-certificate"></i>
              <strong>Certify Design</strong>
              <span class="small-note">Makes this draft production-active (deactivates siblings).</span>
              <button type="button" id="rev128CertifyBtn" class="ax-btn ax-btn--xs ax-btn--upload">Certify &amp; Activate</button>
            </div>
            <iframe id="rev128RedesignFrame" class="rev128-preview-frame" title="Redesign preview" sandbox="allow-same-origin"></iframe>
          </div>`;
        const frame = body.querySelector("#rev128RedesignFrame");
        if (draftHtml) frame.srcdoc = draftHtml;
        else if (active?.id) loadPreviewIntoFrame(frame, active.id).catch(() => {});

        body.querySelector("#rev128RedesignBtn")?.addEventListener("click", async () => {
          try {
            setStatus("Redesigning…");
            redesignAttempts += 1;
            const instructions = body.querySelector("#rev128RedesignInstructions")?.value || "";
            let currentHtml = draftHtml;
            if (!currentHtml && active?.id) {
              const prev = await apiRequest(`/api/templates/${active.id}/preview`);
              currentHtml = prev?.preview_html || "";
            }
            let result;
            if (typeof gen()?.redesignTemplate === "function") {
              result = await gen().redesignTemplate(apiRequest, {
                templateType: selectedType,
                moduleKey: typeMeta.module_key,
                currentHtml,
                instructions
              });
            } else {
              const data = await apiRequest("/api/templates/ai-redesign", {
                method: "POST",
                body: JSON.stringify({
                  template_type: selectedType,
                  module_key: typeMeta.module_key,
                  current_html: currentHtml,
                  instructions
                })
              });
              const html = gen()?.extractGeneratedHtml?.(data) || data.html || "";
              if (!gen()?.isNonEmptyHtml?.(html)) throw new Error("Redesign returned empty content.");
              result = { html, source: data.source };
            }
            draftHtml = result.html;
            if (typeof preview()?.showHtmlInFrame === "function") {
              preview().showHtmlInFrame(frame, draftHtml, { title: typeMeta.name });
            } else if (frame) {
              frame.srcdoc = draftHtml;
            }
            setStatus(`Redesign attempt ${redesignAttempts} (${result.source || "—"}).`);
          } catch (err) {
            setStatus(err.message, true);
          }
        });
        body.querySelector("#rev128RedesignSaveBtn")?.addEventListener("click", async () => {
          if (!draftHtml) return setStatus("Run redesign first.", true);
          try {
            const data = await apiRequest("/api/templates/save-draft", {
              method: "POST",
              body: JSON.stringify({
                template_type: selectedType,
                module_key: typeMeta.module_key,
                name: `${typeMeta.name} redesign`,
                html: draftHtml,
                activate: "0"
              })
            });
            draftTemplateId = data.template?.id || null;
            await loadTemplates();
            setStatus("Draft saved. Click Certify when ready.");
          } catch (err) {
            setStatus(err.message, true);
          }
        });
        body.querySelector("#rev128CertifyBtn")?.addEventListener("click", async () => {
          if (!window.confirm("Certify this design as production-active? Future downloads will use it immediately.")) return;
          try {
            let certifyId = draftTemplateId;
            if (!certifyId && draftHtml) {
              const saved = await apiRequest("/api/templates/save-draft", {
                method: "POST",
                body: JSON.stringify({
                  template_type: selectedType,
                  module_key: typeMeta.module_key,
                  name: `${typeMeta.name} certified`,
                  html: draftHtml,
                  activate: "0"
                })
              });
              certifyId = saved.template?.id;
            }
            if (!certifyId) return setStatus("No draft to certify. Generate or save a design first.", true);
            await apiRequest(`/api/templates/${certifyId}/activate`, { method: "PATCH" });
            draftTemplateId = null;
            draftHtml = "";
            await loadTemplates();
            render();
            setStatus("Design certified and activated.");
          } catch (err) {
            setStatus(err.message, true);
          }
        });
        return;
      }

      if (workspaceTab === "download") {
        const canDraftDownload = Boolean(draftHtml);
        body.innerHTML = `
          <p class="small-note">Download the active template file (HTML/PDF/DOCX) or your unsaved draft from Generate/Redesign.</p>
          ${compactActionBar([
            { label: "Active", id: "rev128DownloadBtn", className: "ax-btn--download", text: "↓ Active", disabled: !active },
            { label: "Draft", id: "rev128DownloadDraftBtn", className: "ax-btn--download", text: "↓ Draft", disabled: !canDraftDownload }
          ])}
          ${active ? `<p>Active: <strong>${escapeHtml(active.name)}</strong> v${active.version}</p>` : `<p class="small-note">No active template for this type yet — use Generate, then Save or Certify.</p>`}
          ${canDraftDownload ? `<p class="small-note">Draft HTML ready (${draftHtml.length} chars) — download without certifying.</p>` : ""}`;
        body.querySelector("#rev128DownloadBtn")?.addEventListener("click", () => {
          if (active) downloadTemplate(active.id, `${selectedType}-v${active.version}`).catch((e) => setStatus(e.message, true));
          else setStatus("No active template to download.", true);
        });
        body.querySelector("#rev128DownloadDraftBtn")?.addEventListener("click", () => {
          try {
            if (!draftHtml) return setStatus("No draft — generate a design first.", true);
            if (typeof gen()?.downloadHtmlFile === "function") {
              gen().downloadHtmlFile(draftHtml, `${selectedType}-draft.html`);
            } else {
              const blob = new Blob([draftHtml], { type: "text/html;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `${selectedType}-draft.html`;
              a.click();
              URL.revokeObjectURL(url);
            }
            setStatus("Draft download started.");
          } catch (err) {
            setStatus(err.message, true);
          }
        });
        return;
      }

      if (workspaceTab === "upload") {
        body.innerHTML = `
          <div id="rev128Dropzone" class="rev128-dropzone" tabindex="0">
            <i class="fa-solid fa-cloud-arrow-up"></i>
            <p><strong>Drag &amp; drop</strong> HTML, DOCX, or PDF (max 10MB)</p>
            <p class="small-note">Or click to browse · Instant upload as draft</p>
            <input id="rev128UploadInput" type="file" accept=".html,.htm,.pdf,.doc,.docx" hidden />
          </div>
          <label style="margin-top:8px;display:flex;align-items:center;gap:6px;">
            <input id="rev128UploadActivate" type="checkbox" /> Activate immediately (skip certification)
          </label>
          <div id="rev128UploadMeta" class="small-note" style="margin-top:6px;"></div>`;
        const dz = body.querySelector("#rev128Dropzone");
        const input = body.querySelector("#rev128UploadInput");
        const handleFiles = async (file) => {
          if (!file) return;
          const meta = body.querySelector("#rev128UploadMeta");
          if (meta) meta.textContent = `Uploading ${file.name}…`;
          try {
            const form = new FormData();
            form.append("file", file);
            form.append("name", `${typeMeta.name} upload`);
            form.append("module_key", typeMeta.module_key);
            form.append("template_type", selectedType);
            form.append("activate", body.querySelector("#rev128UploadActivate")?.checked ? "1" : "0");
            const res = await fetch("/api/templates/upload", {
              method: "POST",
              headers: { Authorization: `Bearer ${token()}` },
              body: form
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Upload failed.");
            draftTemplateId = data.template?.id || null;
            await loadTemplates();
            render();
            setStatus(data.message || "Uploaded.");
          } catch (err) {
            if (meta) meta.textContent = err.message;
            setStatus(err.message, true);
          }
        };
        dz?.addEventListener("click", () => input?.click());
        dz?.addEventListener("dragover", (e) => {
          e.preventDefault();
          dz.classList.add("is-dragover");
        });
        dz?.addEventListener("dragleave", () => dz.classList.remove("is-dragover"));
        dz?.addEventListener("drop", (e) => {
          e.preventDefault();
          dz.classList.remove("is-dragover");
          handleFiles(e.dataTransfer?.files?.[0]);
        });
        input?.addEventListener("change", () => handleFiles(input.files?.[0]));
        return;
      }

      if (workspaceTab === "history") {
        const rows = templatesForType(templates, selectedType);
        const pickId = active?.id || rows[0]?.id;
        body.innerHTML = `
          <label>Template record</label>
          <select id="rev128HistorySelect">${rows.map((r) => `<option value="${r.id}"${r.id === pickId ? " selected" : ""}>${escapeHtml(r.name)} v${r.version}${r.is_active ? " (active)" : ""}</option>`).join("") || `<option value="">No records</option>`}</select>
          <div id="rev128HistoryTable" style="margin-top:8px;"></div>`;
        const loadHistory = async (templateId) => {
          const tableEl = body.querySelector("#rev128HistoryTable");
          if (!templateId || !tableEl) return;
          const data = await apiRequest(`/api/templates/${templateId}/versions`);
          const versions = Array.isArray(data?.versions) ? data.versions : [];
          if (!versions.length) {
            tableEl.innerHTML = `<p class="small-note">No version history yet.</p>`;
            return;
          }
          tableEl.innerHTML = buildDashboardTable
            ? buildDashboardTable(
                ["Version", "Note", "Created", "Actions"],
                versions.map((v) => [
                  v.version,
                  v.snapshot_note || "-",
                  formatDateTime(v.created_at),
                  `<button class="ax-btn ax-btn--xs ax-btn--refresh" data-rollback="${templateId}" data-version-id="${v.id}">Rollback</button>`
                ])
              )
            : "";
          tableEl.querySelectorAll("[data-rollback]").forEach((btn) => {
            btn.addEventListener("click", async () => {
              if (!window.confirm("Rollback to this version and activate?")) return;
              await apiRequest(`/api/templates/${btn.getAttribute("data-rollback")}/rollback`, {
                method: "POST",
                body: JSON.stringify({ version_history_id: Number(btn.getAttribute("data-version-id")) })
              });
              await loadTemplates();
              render();
              setStatus("Rollback complete.");
            });
          });
        };
        if (pickId) loadHistory(pickId).catch((e) => setStatus(e.message, true));
        body.querySelector("#rev128HistorySelect")?.addEventListener("change", (e) => {
          loadHistory(Number(e.target.value)).catch((err) => setStatus(err.message, true));
        });
      }
    };

    const render = () => {
      const typeMeta = selectedType ? findType(selectedType) : null;
      const totalTypes = flatCatalogTypes().length;
      container.innerHTML = `
        <div class="rev128-hub">
          <div class="rev128-header">
            <h3><i class="fa-solid fa-palette"></i> Dynamic Template Management</h3>
            <p>Searchable catalog of ${totalTypes} template types · Preview · AI generate · Certify · Upload · History</p>
          </div>
          <div class="rev128-tmpl-layout">
            <aside class="rev128-catalog">
              <div class="rev128-catalog-search">
                <input id="rev128CatalogSearch" type="search" placeholder="Search templates…" value="${escapeHtmlAttribute(catalogFilter)}" />
              </div>
              <div id="rev128CatalogScroll" class="rev128-catalog-scroll"></div>
            </aside>
            <section class="rev128-workspace">
              <div class="rev128-ws-head">
                <h4>${typeMeta ? escapeHtml(typeMeta.name) : "Workspace"}</h4>
                ${typeMeta ? `<span class="small-note">${escapeHtml(typeMeta.module_key)} · ${escapeHtml(typeMeta.template_type)}</span>` : ""}
              </div>
              ${
                typeMeta
                  ? `<div class="rev128-ws-tabs">
                ${["preview", "generate", "redesign", "download", "upload", "history"]
                  .map(
                    (tab) =>
                      `<button type="button" class="rev128-ws-tab${workspaceTab === tab ? " is-active" : ""}" data-ws-tab="${tab}">${escapeHtml(tab.charAt(0).toUpperCase() + tab.slice(1))}</button>`
                  )
                  .join("")}
              </div>`
                  : ""
              }
              <div id="rev128WsBody" class="rev128-ws-body"></div>
            </section>
          </div>
          <div id="rev128TmplStatus" class="small-note" style="margin-top:8px;"></div>
        </div>`;

      container.querySelector("#rev128CatalogSearch")?.addEventListener("input", (e) => {
        catalogFilter = e.target.value || "";
        renderCatalogList();
      });
      container.querySelectorAll("[data-ws-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          workspaceTab = btn.getAttribute("data-ws-tab") || "preview";
          renderWorkspaceBody();
          container.querySelectorAll("[data-ws-tab]").forEach((b) => b.classList.toggle("is-active", b === btn));
        });
      });
      renderCatalogList();
      renderWorkspaceBody();
      if (typeof global.applyCompactActionBars === "function") {
        global.applyCompactActionBars(container);
      }
    };

    container.innerHTML = `<div class="rev128-loading"><span class="rev128-spinner"></span> Loading templates…</div>`;
    try {
      await waitForApiRequest();
      await loadTemplates();
      render();
    } catch (err) {
      container.innerHTML = `
        <div class="form-notice error">
          <strong>Template hub failed to load</strong>
          <p>${escapeHtml(err.message)}</p>
          <button id="rev128TmplRetry" class="ax-btn ax-btn--refresh ax-btn--xs">Retry</button>
        </div>`;
      container.querySelector("#rev128TmplRetry")?.addEventListener("click", () => {
        renderDynamicTemplateHub(container).catch(() => {});
      });
    }
  }

  /* ——— System Configuration Control Center (rev128) ——— */

  async function renderSystemConfigHub(container) {
    if (!container) {
      throw new Error("System configuration workspace mount not found. Hard refresh (Ctrl+F5).");
    }
    ensureHubCss();
    let activeTab = global.__sysCfgInitialTab || "diagnostics";
    delete global.__sysCfgInitialTab;
    let items = [];
    let smsHealth = null;
    let moduleHealth = null;
    let healthSnapshot = null;
    let amendments = [];

    const setStatus = (msg, isError) => {
      const el = container.querySelector("#rev128SysStatus");
      if (el) {
        el.textContent = msg || "";
        el.className = "small-note" + (isError ? " error" : "");
      }
    };

    const sysTabBtn = (id, label, icon) =>
      `<button type="button" class="rev128-sys-tab${activeTab === id ? " is-active" : ""}" data-sys-tab="${escapeHtmlAttribute(id)}"><i class="fa-solid ${escapeHtmlAttribute(icon)}"></i> ${escapeHtml(label)}</button>`;

    const loadConfigItems = async () => {
      const data = await apiRequestWithRetry("/api/system/config", {}, 1);
      items = Array.isArray(data?.items) ? data.items : [];
      return items;
    };

    const loadSmsHealth = async () => {
      try {
        smsHealth = await apiRequestWithRetry("/api/health/messaging", {}, 1);
      } catch (_) {
        smsHealth = null;
      }
    };

    const loadHealthSnapshot = async () => {
      try {
        const [main, monitor] = await Promise.all([
          apiRequestWithRetry("/api/health", {}, 1).catch(() => null),
          apiRequestWithRetry("/api/health/monitor", {}, 1).catch(() => null)
        ]);
        healthSnapshot = { main, monitor };
      } catch (_) {
        healthSnapshot = null;
      }
    };

    const loadAmendments = async () => {
      try {
        const data = await apiRequestWithRetry("/api/system/config/amendments?limit=80", {}, 1);
        amendments = Array.isArray(data?.amendments) ? data.amendments : [];
      } catch (_) {
        amendments = [];
      }
    };

    const runRepair = async (action) => {
      try {
        setStatus(`Running ${action}…`);
        const data = await apiRequestWithRetry("/api/system/repair", {
          method: "POST",
          body: JSON.stringify({ action })
        });
        setStatus(data.message || "Repair complete.");
        if (activeTab === "health") await loadHealthSnapshot();
        if (activeTab === "health") renderHealthTab();
      } catch (err) {
        setStatus(err.message, true);
      }
    };

    const paintSettingsForm = () => {
      const formEl = container.querySelector("#rev128CfgForm");
      if (!formEl) return;
      formEl.innerHTML = items
        .map(
          (item) => `
          <label>${escapeHtml(item.label || item.key)} <span class="small-note">(${escapeHtml(item.category)} · ${escapeHtml(item.source)})</span></label>
          <input data-cfg-key="${escapeHtmlAttribute(item.key)}" value="${escapeHtmlAttribute(item.raw_value || "")}" placeholder="${escapeHtmlAttribute(item.secret ? "••••••" : "")}" />`
        )
        .join("");
    };

    const renderSettingsTab = () => {
      const body = container.querySelector("#rev128SysBody");
      if (!body) return;
      const smsBanner =
        smsHealth && !smsHealth.sms_channel_ready
          ? `<div class="form-notice error" style="margin-bottom:8px;"><strong>SMS unavailable</strong><p class="small-note">${escapeHtml((smsHealth.warnings || []).join(" ") || "Configure SMS credentials.")}</p></div>`
          : smsHealth?.at_sms_sandbox
            ? `<div class="form-notice" style="margin-bottom:8px;background:#fffbeb;"><strong>SMS sandbox</strong><p class="small-note">Sandbox numbers only.</p></div>`
            : "";
      body.innerHTML = `
        ${smsBanner}
        ${compactActionBar([
          { label: "Refresh", id: "rev128CfgRefresh", className: "ax-btn--refresh", text: "↻" },
          { label: "Save", id: "rev128CfgSave", className: "ax-btn--save", text: "Save" },
          { label: "Test SMS", id: "rev128CfgTestSms", className: "ax-btn--generate", text: "SMS" }
        ])}
        <div id="rev128CfgForm" class="form-grid" style="margin-top:8px;"></div>`;
      paintSettingsForm();
      body.querySelector("#rev128CfgRefresh")?.addEventListener("click", () => {
        loadConfigItems().then(() => {
          paintSettingsForm();
          setStatus("Refreshed.");
        });
      });
      body.querySelector("#rev128CfgSave")?.addEventListener("click", async () => {
        const updates = [];
        body.querySelectorAll("[data-cfg-key]").forEach((input) => {
          updates.push({ key: input.getAttribute("data-cfg-key"), value: input.value });
        });
        try {
          const data = await apiRequestWithRetry("/api/system/config", {
            method: "PATCH",
            body: JSON.stringify({ updates })
          });
          setStatus(data.message || "Saved.");
          await loadConfigItems();
          paintSettingsForm();
        } catch (err) {
          alert(err.message);
        }
      });
      body.querySelector("#rev128CfgTestSms")?.addEventListener("click", async () => {
        const phone = window.prompt("Test SMS — Kenyan phone (+2547…):", "+254");
        if (!phone) return;
        try {
          const data = await apiRequestWithRetry("/api/test-sms", {
            method: "POST",
            body: JSON.stringify({ phone })
          });
          setStatus(data.message || "Sent.");
        } catch (err) {
          alert(err.message);
        }
      });
      if (typeof global.applyCompactActionBars === "function") global.applyCompactActionBars(body);
    };

    const healthCard = (title, value, status, icon) =>
      `<div class="rev128-health-card rev128-health-card--${status}"><h5><i class="fa-solid ${icon}"></i> ${escapeHtml(title)}</h5><div class="rev128-health-value">${escapeHtml(value)}</div></div>`;

    const renderHealthTab = () => {
      const body = container.querySelector("#rev128SysBody");
      if (!body) return;
      const main = healthSnapshot?.main;
      const mon = healthSnapshot?.monitor;
      const dbOk = main?.checks?.database?.ok;
      const dbLat = main?.checks?.database?.latency_ms;
      const smsOk = main?.checks?.sms?.ready;
      const redisOk = mon?.checks?.redis?.ok;
      const aiOk = mon?.checks?.ai?.openai_key_present;
      body.innerHTML = `
        ${compactActionBar([
          { label: "Refresh", id: "rev128HealthRefresh", className: "ax-btn--refresh", text: "↻" },
          { label: "Module Scan", id: "rev128HealthModScan", className: "ax-btn--view", text: "Scan" }
        ])}
        <div class="rev128-health-grid" style="margin-top:8px;">
          ${healthCard("Database", dbOk ? `${dbLat}ms` : "Error", dbOk ? "ok" : "err", "fa-database")}
          ${healthCard("Redis", redisOk ? "Connected" : mon?.checks?.redis?.configured ? "Down" : "Memory", redisOk ? "ok" : "warn", "fa-memory")}
          ${healthCard("SMS Channel", smsOk ? "Ready" : "Not ready", smsOk ? "ok" : "err", "fa-comment-sms")}
          ${healthCard("API", main?.status === "ok" ? "OK" : "Degraded", main?.status === "ok" ? "ok" : "warn", "fa-server")}
          ${healthCard("OpenAI", aiOk ? "Configured" : "Fallback", aiOk ? "ok" : "warn", "fa-robot")}
          ${healthCard("Uptime", main?.uptime_seconds ? `${Math.round(main.uptime_seconds / 60)}m` : "—", "ok", "fa-clock")}
        </div>
        <div id="rev128ModHealthMini" class="small-note"></div>`;
      body.querySelector("#rev128HealthRefresh")?.addEventListener("click", async () => {
        await loadHealthSnapshot();
        renderHealthTab();
        setStatus("Health refreshed.");
      });
      body.querySelector("#rev128HealthModScan")?.addEventListener("click", async () => {
        try {
          moduleHealth = await apiRequestWithRetry("/api/system/module-health");
          const s = moduleHealth?.summary || {};
          const el = body.querySelector("#rev128ModHealthMini");
          if (el) {
            el.textContent = `Modules — Working: ${s.working || 0} · Partial: ${s.partial || 0} · Error: ${s.error || 0} · Disabled: ${s.disabled || 0}`;
          }
        } catch (err) {
          setStatus(err.message, true);
        }
      });
      if (typeof global.applyCompactActionBars === "function") global.applyCompactActionBars(body);
    };

    const renderDiagnosticsTab = () => {
      const body = container.querySelector("#rev128SysBody");
      if (!body) return;
      body.innerHTML = `
        <p class="small-note">Describe an issue — AI or rule-based diagnosis with one-click repair actions.</p>
        <div class="form-grid">
          <label>Issue description</label>
          <textarea id="rev128DiagInput" rows="3" placeholder="e.g. SMS not sending, template preview blank…"></textarea>
          <label>Module hint (optional)</label>
          <input id="rev128DiagModule" placeholder="document-templates" />
        </div>
        ${compactActionBar([{ label: "Diagnose", id: "rev128DiagRun", className: "ax-btn--generate", text: "Run" }])}
        <p class="small-note" style="margin:8px 0 4px;"><strong>Quick repairs</strong></p>
        <div class="rev128-repair-grid">
          ${compactActionBar([
            { label: "Clear Cache", id: "rev128RepairCache", className: "ax-btn--refresh", text: "Cache" },
            { label: "SMS Queue", id: "rev128RepairSms", className: "ax-btn--generate", text: "SMS" },
            { label: "Reseed Templates", id: "rev128RepairSeed", className: "ax-btn--upload", text: "Seed" }
          ])}
        </div>
        <div id="rev128DiagResult" style="margin-top:8px;"></div>`;
      body.querySelector("#rev128DiagRun")?.addEventListener("click", async () => {
        const description = String(body.querySelector("#rev128DiagInput")?.value || "").trim();
        if (!description) return alert("Describe the issue first.");
        const resultEl = body.querySelector("#rev128DiagResult");
        if (resultEl) resultEl.innerHTML = `<div class="rev128-loading"><span class="rev128-spinner"></span> Analyzing…</div>`;
        try {
          const data = await apiRequestWithRetry("/api/system/diagnostics", {
            method: "POST",
            body: JSON.stringify({
              description,
              module_key: body.querySelector("#rev128DiagModule")?.value || null
            })
          });
          if (resultEl) {
            resultEl.innerHTML = `
              <div class="form-notice" style="margin-bottom:8px;">
                <strong>${escapeHtml(data.severity || "—")} · ${escapeHtml(data.source || "rule")}</strong>
                <p>${escapeHtml(data.diagnosis || "")}</p>
              </div>
              <ol>${(data.suggested_steps || []).map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>`;
          }
        } catch (err) {
          if (resultEl) resultEl.innerHTML = `<p class="small-note error">${escapeHtml(err.message)}</p>`;
        }
      });
      body.querySelector("#rev128RepairCache")?.addEventListener("click", () => runRepair("clear_cache"));
      body.querySelector("#rev128RepairSms")?.addEventListener("click", () => runRepair("restart_sms_queue"));
      body.querySelector("#rev128RepairSeed")?.addEventListener("click", () => runRepair("reseed_templates"));
      if (typeof global.applyCompactActionBars === "function") global.applyCompactActionBars(body);
    };

    const statusBadge = (status) => {
      const colors = { working: "#059669", partial: "#d97706", error: "#dc2626", disabled: "#64748b" };
      return `<span style="color:${colors[status] || "#64748b"};font-weight:600;text-transform:capitalize;">${escapeHtml(status)}</span>`;
    };

    const renderModulesTab = () => {
      const body = container.querySelector("#rev128SysBody");
      if (!body) return;
      const modules = moduleHealth?.modules || [];
      body.innerHTML = `
        <p class="small-note">Runtime module registry — toggle feature flags without code deploy.</p>
        ${compactActionBar([
          { label: "Health Check", id: "rev128ModRun", className: "ax-btn--generate", text: "Scan" },
          { label: "Save Flags", id: "rev128ModSave", className: "ax-btn--save", text: "Save" },
          { label: "Templates", id: "rev128ModTmpl", className: "ax-btn--view", text: "Open" }
        ])}
        <div id="rev128ModSummary" class="small-note" style="margin-top:6px;"></div>
        <div id="rev128ModTable" class="rev128-module-table-wrap"></div>`;
      const summaryEl = body.querySelector("#rev128ModSummary");
      if (moduleHealth?.summary && summaryEl) {
        const s = moduleHealth.summary;
        summaryEl.textContent = `Working: ${s.working} · Partial: ${s.partial} · Error: ${s.error} · Disabled: ${s.disabled}`;
      }
      const tableEl = body.querySelector("#rev128ModTable");
      if (tableEl && buildDashboardTable && modules.length) {
        tableEl.innerHTML = buildDashboardTable(
          ["Module", "Group", "Status", "UI", "API", "Enabled"],
          modules.map((row) => [
            row.label,
            row.group || "-",
            statusBadge(row.status),
            row.ui?.ok ? "OK" : escapeHtml(row.ui?.note || "—"),
            row.api?.ok ? "OK" : escapeHtml(row.api?.note || "—"),
            `<input type="checkbox" data-mod-flag="${escapeHtmlAttribute(row.key)}" ${row.enabled ? "checked" : ""} />`
          ])
        );
      } else if (tableEl) {
        tableEl.innerHTML = `<p class="small-note">Click Health Check to scan modules.</p>`;
      }
      body.querySelector("#rev128ModRun")?.addEventListener("click", async () => {
        moduleHealth = await apiRequestWithRetry("/api/system/module-health");
        renderModulesTab();
        setStatus("Module scan complete.");
      });
      body.querySelector("#rev128ModSave")?.addEventListener("click", async () => {
        const updates = [];
        body.querySelectorAll("[data-mod-flag]").forEach((input) => {
          updates.push({ key: input.getAttribute("data-mod-flag"), enabled: input.checked });
        });
        if (!updates.length) return alert("Run health check first.");
        const data = await apiRequestWithRetry("/api/system/module-flags", {
          method: "PATCH",
          body: JSON.stringify({ updates })
        });
        setStatus(data.message || "Flags saved.");
        moduleHealth = await apiRequestWithRetry("/api/system/module-health");
        renderModulesTab();
      });
      body.querySelector("#rev128ModTmpl")?.addEventListener("click", () => {
        if (typeof global.loadModule === "function") global.loadModule("document-templates");
      });
      if (typeof global.applyCompactActionBars === "function") global.applyCompactActionBars(body);
    };

    const renderAmendmentsTab = () => {
      const body = container.querySelector("#rev128SysBody");
      if (!body) return;
      body.innerHTML = `
        ${compactActionBar([{ label: "Refresh", id: "rev128AmendRefresh", className: "ax-btn--refresh", text: "↻" }])}
        <div id="rev128AmendTable" class="rev128-module-table-wrap" style="margin-top:8px;"></div>`;
      const tableEl = body.querySelector("#rev128AmendTable");
      if (tableEl && buildDashboardTable) {
        if (!amendments.length) {
          tableEl.innerHTML = `<p class="small-note">No config amendments logged yet.</p>`;
        } else {
          tableEl.innerHTML = buildDashboardTable(
            ["When", "Action", "Entity", "Role"],
            amendments.map((row) => [
              formatDateTime(row.created_at),
              row.action,
              row.entity_name || "-",
              row.actor_role || "-"
            ])
          );
        }
      }
      body.querySelector("#rev128AmendRefresh")?.addEventListener("click", async () => {
        await loadAmendments();
        renderAmendmentsTab();
      });
      if (typeof global.applyCompactActionBars === "function") global.applyCompactActionBars(body);
    };

    const renderUpgradeTab = () => {
      const body = container.querySelector("#rev128SysBody");
      if (!body) return;
      body.innerHTML = `
        <p class="small-note">Live Upgrade Center — feature flags, module toggles, maintenance mode, template rollback stub.</p>
        ${compactActionBar([
          { label: "Refresh", id: "rev132UpgradeRefresh", className: "ax-btn--refresh", text: "↻" },
          { label: "Save", id: "rev132UpgradeSave", className: "ax-btn--save", text: "Save" },
          { label: "Rollback Stub", id: "rev132UpgradeRollback", className: "ax-btn--disable", text: "Rollback" }
        ])}
        <div class="form-grid" style="margin-top:10px;">
          <label>Maintenance mode</label>
          <select id="rev132MaintenanceMode">
            <option value="false">Off — normal operations</option>
            <option value="true">On — read-only banner</option>
          </select>
          <label>Feature flag: AI Copilot</label>
          <select id="rev132FlagAi"><option value="true">Enabled</option><option value="false">Disabled</option></select>
          <label>Feature flag: SMS OTP</label>
          <select id="rev132FlagSms"><option value="true">Enabled</option><option value="false">Disabled</option></select>
        </div>
        <div id="rev132UpgradeModules" class="rev128-module-table-wrap" style="margin-top:10px;"></div>
        <div id="rev132UpgradeStatus" class="small-note"></div>`;
      const maintenance = items.find((i) => i.key === "maintenance_mode");
      const aiFlag = items.find((i) => i.key === "feature_ai_copilot");
      const smsFlag = items.find((i) => i.key === "feature_sms_otp");
      body.querySelector("#rev132MaintenanceMode").value = String(maintenance?.raw_value || "false").toLowerCase() === "true" ? "true" : "false";
      if (aiFlag) body.querySelector("#rev132FlagAi").value = String(aiFlag.raw_value || "true").toLowerCase() === "false" ? "false" : "true";
      if (smsFlag) body.querySelector("#rev132FlagSms").value = String(smsFlag.raw_value || "true").toLowerCase() === "false" ? "false" : "true";
      const modEl = body.querySelector("#rev132UpgradeModules");
      const modules = moduleHealth?.modules || [];
      if (modEl && buildDashboardTable && modules.length) {
        modEl.innerHTML = buildDashboardTable(
          ["Module", "Status", "Activate"],
          modules.slice(0, 40).map((row) => [
            row.label,
            statusBadge(row.status),
            `<input type="checkbox" data-upgrade-mod="${escapeHtmlAttribute(row.key)}" ${row.enabled ? "checked" : ""} />`
          ])
        );
      } else if (modEl) {
        modEl.innerHTML = `<p class="small-note">Click Refresh to load module registry.</p>`;
      }
      const setUpg = (msg, err) => {
        const el = body.querySelector("#rev132UpgradeStatus");
        if (el) {
          el.textContent = msg || "";
          el.className = "small-note" + (err ? " error" : "");
        }
      };
      body.querySelector("#rev132UpgradeRefresh")?.addEventListener("click", async () => {
        await Promise.all([loadConfigItems(), apiRequestWithRetry("/api/system/module-health").then((d) => { moduleHealth = d; })]);
        renderUpgradeTab();
        setUpg("Upgrade center refreshed.");
      });
      body.querySelector("#rev132UpgradeSave")?.addEventListener("click", async () => {
        const updates = [
          { key: "maintenance_mode", value: body.querySelector("#rev132MaintenanceMode").value },
          { key: "feature_ai_copilot", value: body.querySelector("#rev132FlagAi").value },
          { key: "feature_sms_otp", value: body.querySelector("#rev132FlagSms").value }
        ];
        body.querySelectorAll("[data-upgrade-mod]").forEach((input) => {
          updates.push({ key: `module_enabled_${input.getAttribute("data-upgrade-mod")}`, value: input.checked ? "true" : "false" });
        });
        try {
          const data = await apiRequestWithRetry("/api/system/config", {
            method: "PATCH",
            body: JSON.stringify({ updates })
          });
          setUpg(data.message || "Upgrade settings saved.");
        } catch (err) {
          setUpg(err.message, true);
        }
      });
      body.querySelector("#rev132UpgradeRollback")?.addEventListener("click", async () => {
        if (!window.confirm("Rollback stub: revert last document template version? (Production rollback uses deploy/rollback.sh)")) return;
        try {
          const data = await apiRequestWithRetry("/api/system/repair", {
            method: "POST",
            body: JSON.stringify({ action: "reseed_templates" })
          });
          setUpg(data.message || "Template rollback stub executed.");
        } catch (err) {
          setUpg(err.message, true);
        }
      });
      if (typeof global.applyCompactActionBars === "function") global.applyCompactActionBars(body);
    };

    const renderShell = () => {
      container.innerHTML = `
        <div class="rev128-hub">
          <div class="rev128-header">
            <h3><i class="fa-solid fa-sliders"></i> System Configuration Control Center</h3>
            <p>Diagnostics · Module registry · Amendments · Upgrade center</p>
          </div>
          <div class="rev128-sys-tabs">
            ${sysTabBtn("settings", "Live Settings", "fa-gear")}
            ${sysTabBtn("health", "System Health", "fa-heart-pulse")}
            ${sysTabBtn("diagnostics", "Diagnostics & Repair", "fa-wrench")}
            ${sysTabBtn("modules", "Module Registry", "fa-cubes")}
            ${sysTabBtn("upgrade", "Upgrade Center", "fa-rocket")}
            ${sysTabBtn("amendments", "Amendments Log", "fa-list-check")}
          </div>
          <div id="rev128SysBody" class="rev128-ws-body" style="border:1px solid rgba(15,56,96,0.12);border-radius:12px;padding:10px;background:#fff;"></div>
          <div id="rev128SysStatus" class="small-note" style="margin-top:8px;"></div>
        </div>`;
      container.querySelectorAll("[data-sys-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeTab = btn.getAttribute("data-sys-tab") || "diagnostics";
          renderShell();
          paintActiveTab();
        });
      });
      paintActiveTab();
    };

    const paintActiveTab = async () => {
      if (activeTab === "settings") renderSettingsTab();
      else if (activeTab === "health") {
        if (!healthSnapshot) await loadHealthSnapshot();
        renderHealthTab();
      } else if (activeTab === "diagnostics") renderDiagnosticsTab();
      else if (activeTab === "modules") renderModulesTab();
      else if (activeTab === "upgrade") renderUpgradeTab();
      else renderAmendmentsTab();
    };

    container.innerHTML = `<div class="rev128-loading"><span class="rev128-spinner"></span> Loading configuration…</div>`;
    try {
      await loadConfigItems();
      if (activeTab === "settings") await loadSmsHealth();
      if (activeTab === "health") await loadHealthSnapshot();
      if (activeTab === "amendments") await loadAmendments();
      renderShell();
      setStatus("Configuration loaded.");
    } catch (err) {
      container.innerHTML = `
        <div class="form-notice error">
          <strong>Configuration failed to load</strong>
          <p>${escapeHtml(err.message)}</p>
          <button id="rev128SysRetry" class="ax-btn ax-btn--refresh ax-btn--xs">Retry</button>
        </div>`;
      container.querySelector("#rev128SysRetry")?.addEventListener("click", () => {
        renderSystemConfigHub(container).catch(() => {});
      });
    }
  }

  global.renderDynamicTemplateHub = renderDynamicTemplateHub;
  global.renderTemplateManagementHub = renderDynamicTemplateHub;
  global.renderSystemConfigHub = renderSystemConfigHub;
  global.__templateHubLoaded = true;
  console.info("[template-hub] rev591-aa-full template generate/download wired.");
})(window);
