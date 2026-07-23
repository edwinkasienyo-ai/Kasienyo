"use strict";

/**
 * Curriculum Management hub — rev132 foundation (Strands, Sub-Strands, Notes, Library, CBC Resource Hub).
 */
(function initContentManagementHub(global) {
  const SUBMODULES = [
    { id: "strands", label: "Strands" },
    { id: "sub-strands", label: "Sub-Strands" },
    { id: "notes-repository", label: "Notes Repository" },
    { id: "academic-library", label: "Academic Content Library" },
    { id: "cbc-resource-hub", label: "CBC Resource Hub" }
  ];

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function apiRequest(path, options = {}) {
    const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
    const res = await fetch(path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  }

  async function renderContentManagementHub(container, options = {}) {
    if (!container) return;
    if (typeof global.ensureEnterpriseActionsCss === "function") global.ensureEnterpriseActionsCss();
    let activeTab = options.tab || "academic-library";
    let rows = [];

    const loadRows = async () => {
      const data = await apiRequest("/api/content-management/list");
      rows = Array.isArray(data?.rows) ? data.rows : [];
    };

    const paintList = () => {
      const listEl = container.querySelector("#cmsContentList");
      if (!listEl) return;
      if (!rows.length) {
        listEl.innerHTML = `<p class="small-note">No ${escapeHtml(activeTab.replace(/-/g, " "))} items yet. Upload a file to begin.</p>`;
        return;
      }
      listEl.innerHTML = `
        <table class="dashboard-table">
          <thead><tr><th>Grade</th><th>Subject</th><th>Strand</th><th>Sub-Strand</th><th>Term</th><th>Status</th><th>File</th><th>Actions</th></tr></thead>
          <tbody>
            ${rows
              .map(
                (row) => `<tr>
              <td>${escapeHtml(row.grade)}</td>
              <td>${escapeHtml(row.subject)}</td>
              <td>${escapeHtml(row.strand || "-")}</td>
              <td>${escapeHtml(row.sub_strand || "-")}</td>
              <td>${escapeHtml(row.term || "-")}</td>
              <td>${escapeHtml(row.status || "draft")}</td>
              <td>${row.file_path ? `<a href="${escapeHtml(row.file_path)}" target="_blank" rel="noopener">${escapeHtml(row.file_name || "Open")}</a>` : "-"}</td>
              <td>${
                typeof global.buildEnterpriseActionBar === "function"
                  ? global.buildEnterpriseActionBar([
                      { action: "view", dataAction: "cms-view", id: `cms-view-${row.id}` },
                      row.status === "published"
                        ? { action: "disable", dataAction: "cms-draft", id: `cms-draft-${row.id}` }
                        : { action: "activate", dataAction: "cms-publish", id: `cms-publish-${row.id}` }
                    ])
                  : `<button type="button" data-cms-publish="${row.id}">Publish</button>`
              }</td>
            </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
      listEl.querySelectorAll("[data-ea-action='cms-publish']").forEach((btn) => {
        const tr = btn.closest("tr");
        const id = tr?.querySelector("[id^='cms-publish-']")?.id?.replace("cms-publish-", "");
        btn.addEventListener("click", async () => {
          if (!id) return;
          try {
            await apiRequest(`/api/content-management/${id}/publish`, { method: "PATCH" });
            await loadRows();
            paintList();
          } catch (err) {
            alert(err.message);
          }
        });
      });
    };

    const renderShell = () => {
      container.innerHTML = `
        <div class="module-header-card">
          <h3>Curriculum Management</h3>
          <p class="small-note">Foundation hub — strands, sub-strands, notes repository, academic library, CBC resources.</p>
        </div>
        <div class="iim-actions-row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px;">
          ${SUBMODULES.map(
            (tab) =>
              `<button type="button" class="iim-action-btn${tab.id === activeTab ? " success" : ""}" data-cms-tab="${escapeHtml(tab.id)}">${escapeHtml(tab.label)}</button>`
          ).join("")}
        </div>
        <div class="dashboard-section">
          <h4>Upload — ${escapeHtml(SUBMODULES.find((t) => t.id === activeTab)?.label || activeTab)}</h4>
          <div id="cmsDropZone" class="cms-drop-zone" tabindex="0">
            <p><strong>Drag &amp; drop</strong> curriculum files here or click to browse.</p>
            <input id="cmsFileInput" type="file" hidden />
          </div>
          <div class="form-grid" style="margin-top:10px;">
            <label>Grade</label><input id="cmsGrade" placeholder="e.g. Grade 7" />
            <label>Subject</label><input id="cmsSubject" placeholder="e.g. Mathematics" />
            <label>Strand</label><input id="cmsStrand" placeholder="Optional" />
            <label>Sub-Strand</label><input id="cmsSubStrand" placeholder="Optional" />
            <label>Term</label><input id="cmsTerm" placeholder="Term 1" />
          </div>
          <div style="margin-top:8px;">
            ${
              typeof global.buildEnterpriseActionBar === "function"
                ? global.buildEnterpriseActionBar([
                    { action: "upload", id: "cmsUploadBtn" },
                    { action: "refresh", id: "cmsRefreshBtn" }
                  ])
                : `<button id="cmsUploadBtn">Upload</button><button id="cmsRefreshBtn">Refresh</button>`
            }
          </div>
          <div id="cmsStatus" class="small-note" style="margin-top:6px;"></div>
        </div>
        <div id="cmsContentList" class="dashboard-table-wrap" style="margin-top:12px;"></div>`;

      container.querySelectorAll("[data-cms-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeTab = btn.getAttribute("data-cms-tab") || activeTab;
          renderShell();
          paintList();
        });
      });

      const dropZone = container.querySelector("#cmsDropZone");
      const fileInput = container.querySelector("#cmsFileInput");
      dropZone?.addEventListener("click", () => fileInput?.click());
      dropZone?.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropZone.classList.add("cms-drop-zone--active");
      });
      dropZone?.addEventListener("dragleave", () => dropZone.classList.remove("cms-drop-zone--active"));
      dropZone?.addEventListener("drop", (e) => {
        e.preventDefault();
        dropZone.classList.remove("cms-drop-zone--active");
        if (fileInput && e.dataTransfer?.files?.[0]) {
          fileInput.files = e.dataTransfer.files;
        }
      });

      const setStatus = (msg, isError) => {
        const el = container.querySelector("#cmsStatus");
        if (el) {
          el.textContent = msg || "";
          el.className = "small-note" + (isError ? " error" : "");
        }
      };

      container.querySelector("#cmsUploadBtn")?.addEventListener("click", async () => {
        const file = fileInput?.files?.[0];
        const grade = container.querySelector("#cmsGrade")?.value?.trim();
        const subject = container.querySelector("#cmsSubject")?.value?.trim();
        if (!grade || !subject) {
          setStatus("Grade and subject are required.", true);
          return;
        }
        const form = new FormData();
        if (file) form.append("file", file);
        form.append("grade", grade);
        form.append("subject", subject);
        form.append("strand", container.querySelector("#cmsStrand")?.value || "");
        form.append("sub_strand", container.querySelector("#cmsSubStrand")?.value || "");
        form.append("term", container.querySelector("#cmsTerm")?.value || "");
        try {
          setStatus("Uploading…");
          const token = localStorage.getItem("token") || localStorage.getItem("imis-token");
          const res = await fetch("/api/content-management/upload", {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: form
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Upload failed.");
          setStatus(data.message || "Uploaded.");
          await loadRows();
          paintList();
        } catch (err) {
          setStatus(err.message, true);
        }
      });

      container.querySelector("#cmsRefreshBtn")?.addEventListener("click", async () => {
        try {
          await loadRows();
          paintList();
          setStatus("Refreshed.");
        } catch (err) {
          setStatus(err.message, true);
        }
      });

      paintList();
    };

    container.innerHTML = `<p class="small-note">Loading curriculum management…</p>`;
    try {
      await loadRows();
      renderShell();
    } catch (err) {
      container.innerHTML = `<p class="small-note error">${escapeHtml(err.message)}</p>`;
    }
  }

  global.renderContentManagementHub = renderContentManagementHub;
})(typeof window !== "undefined" ? window : globalThis);
