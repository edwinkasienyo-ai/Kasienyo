/**
 * Embeddable public resource library catalog — same data/API as /resources.html
 */
(function (global) {
  "use strict";

  const TYPE_LABELS = {
    scheme_of_work: "Scheme of Work",
    lesson_plan: "Lesson Plan",
    lesson_notes: "Teacher Notes",
    record_of_work: "Record of Work",
    exam_paper: "Exam Paper",
    revision_notes: "Revision Notes",
    assessment_tool: "Assessment Tool",
    other: "Other"
  };

  function esc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getImisAuthToken() {
    return String(
      localStorage.getItem("token") ||
        sessionStorage.getItem("auth_token_pending") ||
        ""
    ).trim();
  }

  function downloadHeaders() {
    const h = { Accept: "application/pdf,application/octet-stream,*/*" };
    const tok = getImisAuthToken();
    if (tok) h.Authorization = `Bearer ${tok}`;
    return h;
  }

  async function tryDownload(resourceId, btn) {
    const prev = btn?.textContent;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Downloading…";
    }
    try {
      const res = await fetch(`/api/public/resource-library/${resourceId}/download`, {
        headers: downloadHeaders()
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Download failed.");
      }
      const blob = await res.blob();
      const dispo = res.headers.get("Content-Disposition") || "";
      const match = /filename\*?=(?:UTF-8''|"?)([^";]+)/i.exec(dispo);
      const fileName = decodeURIComponent(match?.[1] || "").replace(/"/g, "") || `resource-${resourceId}.pdf`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName.replace(/[\\/:*?"<>|]+/g, "_");
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 1200);
      return fileName;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = prev || "Download";
      }
    }
  }

  function cardHtml(row) {
    const typeLabel = TYPE_LABELS[row.resource_type] || row.resource_type || "Resource";
    const price = Number(row.price_kes || 0);
    const priceLabel = price > 0 ? `KES ${price.toFixed(0)}` : "Free";
    const meta = [row.grade, row.learning_area, row.term, row.academic_year].filter(Boolean).join(" · ");
    const btnLabel = price > 0 ? "Get & Download" : "Download free";
    return `
      <article class="imis-rc-embed-card">
        <span class="imis-rc-embed-card__type">${esc(typeLabel)}${row.document_subtype ? " — " + esc(row.document_subtype) : ""}</span>
        <h4 class="imis-rc-embed-card__title">${esc(row.title || "Untitled")}</h4>
        <p class="imis-rc-embed-card__meta">${esc(meta || "General")}${row.download_count ? ` · ${row.download_count} download(s)` : ""}</p>
        <p class="imis-rc-embed-card__price">${esc(priceLabel)}</p>
        <button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-rc-download="${row.id}" data-rc-price="${price}">${btnLabel}</button>
      </article>`;
  }

  async function mount(host, options = {}) {
    if (!host) return;
    const resourceTypes = Array.isArray(options.resourceTypes) ? options.resourceTypes.filter(Boolean) : [];
    const title = options.title || "Professional Resource Library";
    const limit = Number(options.limit) || 12;
    let page = 1;
    let totalPages = 1;

    host.innerHTML = `
      <div class="imis-rc-embed">
        <div class="imis-rc-embed__head">
          <h4>${esc(title)}</h4>
          <p class="small-note">Same approved catalog as the public resource store — browse, filter, and download PDFs.</p>
        </div>
        <div class="imis-rc-embed__filters">
          <label><span>Type</span><select data-rc-type><option value="">All types</option></select></label>
          <label><span>Grade</span><select data-rc-grade><option value="">All grades</option></select></label>
          <label><span>Learning area</span><select data-rc-la><option value="">All areas</option></select></label>
          <label><span>Search</span><input type="search" data-rc-q placeholder="Title or description…" /></label>
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-rc-apply>Apply</button>
        </div>
        <div data-rc-status class="small-note">Loading resources…</div>
        <div class="imis-rc-embed__grid" data-rc-grid></div>
        <div class="imis-rc-embed__pager" data-rc-pager hidden></div>
      </div>`;

    const typeSel = host.querySelector("[data-rc-type]");
    const gradeSel = host.querySelector("[data-rc-grade]");
    const laSel = host.querySelector("[data-rc-la]");
    const qInput = host.querySelector("[data-rc-q]");
    const statusEl = host.querySelector("[data-rc-status]");
    const gridEl = host.querySelector("[data-rc-grid]");
    const pagerEl = host.querySelector("[data-rc-pager]");

    try {
      const fRes = await fetch("/api/public/resource-library/filters");
      const filters = fRes.ok ? await fRes.json() : {};
      (filters.resource_types || filters.types || []).forEach((t) => {
        const v = typeof t === "string" ? t : t.value;
        const label = typeof t === "string" ? TYPE_LABELS[t] || t : t.label || t.value;
        if (resourceTypes.length && !resourceTypes.includes(v)) return;
        typeSel?.insertAdjacentHTML("beforeend", `<option value="${esc(v)}">${esc(label)}</option>`);
      });
      if (resourceTypes.length) {
        resourceTypes.forEach((v) => {
          if ([...typeSel.options].some((o) => o.value === v)) return;
          typeSel?.insertAdjacentHTML("beforeend", `<option value="${esc(v)}">${esc(TYPE_LABELS[v] || v)}</option>`);
        });
      }
      (filters.grades || []).forEach((g) => {
        gradeSel?.insertAdjacentHTML("beforeend", `<option value="${esc(g)}">${esc(g)}</option>`);
      });
      (filters.learning_areas || filters.learningAreas || []).forEach((la) => {
        laSel?.insertAdjacentHTML("beforeend", `<option value="${esc(la)}">${esc(la)}</option>`);
      });
    } catch (_) {
      /* filters optional */
    }

    async function loadPage(nextPage) {
      page = Math.max(1, nextPage || 1);
      statusEl.textContent = "Loading resources…";
      gridEl.innerHTML = "";
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", String(limit));
      const typeVal = typeSel?.value || (resourceTypes.length === 1 ? resourceTypes[0] : "");
      if (typeVal) params.set("resource_type", typeVal);
      else if (resourceTypes.length > 1) params.set("resource_type", resourceTypes.join(","));
      if (gradeSel?.value) params.set("grade", gradeSel.value);
      if (laSel?.value) params.set("learning_area", laSel.value);
      if (qInput?.value?.trim()) params.set("q", qInput.value.trim());

      try {
        const res = await fetch(`/api/public/resource-library?${params}`);
        if (!res.ok) throw new Error("Could not load resources.");
        const data = await res.json();
        const rows = data.rows || [];
        totalPages = data.pagination?.pages || 1;
        if (!rows.length) {
          statusEl.textContent = "No approved resources match your filters.";
          pagerEl.hidden = true;
          return;
        }
        statusEl.textContent = `${data.pagination?.total || rows.length} resource(s)`;
        gridEl.innerHTML = rows.map(cardHtml).join("");
        gridEl.querySelectorAll("[data-rc-download]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            try {
              await tryDownload(Number(btn.getAttribute("data-rc-download")), btn);
            } catch (err) {
              alert(err.message || "Download failed.");
            }
          });
        });
        if (totalPages <= 1) {
          pagerEl.hidden = true;
          return;
        }
        pagerEl.hidden = false;
        pagerEl.innerHTML = `
          <button type="button" class="ax-btn ax-btn--sm" data-rc-prev ${page <= 1 ? "disabled" : ""}>← Previous</button>
          <span class="small-note">Page ${page} of ${totalPages}</span>
          <button type="button" class="ax-btn ax-btn--sm" data-rc-next ${page >= totalPages ? "disabled" : ""}>Next →</button>`;
        pagerEl.querySelector("[data-rc-prev]")?.addEventListener("click", () => loadPage(page - 1));
        pagerEl.querySelector("[data-rc-next]")?.addEventListener("click", () => loadPage(page + 1));
      } catch (err) {
        statusEl.textContent = err.message || "Failed to load resources.";
      }
    }

    host.querySelector("[data-rc-apply]")?.addEventListener("click", () => loadPage(1));
    qInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        loadPage(1);
      }
    });

    await loadPage(1);
  }

  global.IMIS_RESOURCE_CATALOG_EMBED = { mount, TYPE_LABELS };
})(typeof window !== "undefined" ? window : globalThis);
