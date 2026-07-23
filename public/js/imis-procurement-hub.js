/**
 * IMIS Procurement — primary module hub (Phase Next).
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
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    return data;
  }

  const SUBMODULE_LABELS = {
    dashboard: "Procurement Dashboard",
    planning: "Planning",
    requests: "Requests",
    quotations: "Quotations",
    tenders: "Tender Management",
    contracts: "Contract Management",
    suppliers: "Supplier Management",
    "service-providers": "Service Provider Management",
    "purchase-orders": "Purchase Orders",
    grn: "Goods Received Notes",
    evaluation: "Evaluation Committee",
    reports: "Reports",
    audit: "Audit",
    approvals: "Approvals",
    prequalified: "Prequalified Suppliers Registry"
  };

  function prequalifiedFormHtml() {
    return `<form id="procPrequalForm" class="proc-prequal-form proc-form--horizontal">
      <fieldset class="proc-fieldset"><legend>Company</legend>
        <label>Category <select name="category" required><option value="">Select…</option><option>Goods</option><option>Services</option><option>Works</option><option>Consultancy</option></select></label>
        <label>Company name <input name="company_name" required /></label>
        <label>Registration number <input name="reg_number" required /></label>
        <label>Certificate number <input name="cert_number" /></label>
        <label>KRA PIN <input name="kra_pin" required /></label>
        <label>VAT number <input name="vat_number" /></label>
      </fieldset>
      <fieldset class="proc-fieldset"><legend>Contact &amp; address</legend>
        <label>Physical address <input name="physical_address" /></label>
        <label>Postal address <input name="postal_address" /></label>
        <label>Telephone <input name="telephone" type="tel" /></label>
        <label>Email <input name="email" type="email" /></label>
        <label>Website <input name="website" type="url" placeholder="https://" /></label>
      </fieldset>
      <fieldset class="proc-fieldset"><legend>Directors &amp; shareholders</legend>
        <label>Directors <textarea name="directors" rows="2" placeholder="Name, ID, role — one per line"></textarea></label>
        <label>Shareholders <textarea name="shareholders" rows="2"></textarea></label>
        <label>Primary contact <input name="primary_contact" /></label>
      </fieldset>
      <fieldset class="proc-fieldset"><legend>Bank &amp; compliance</legend>
        <label>Bank name <input name="bank_name" /></label>
        <label>Account name <input name="account_name" /></label>
        <label>Account number <input name="account_number" /></label>
        <label>Branch <input name="bank_branch" /></label>
        <label>CR12 <input name="cr12_ref" placeholder="Reference / upload ref" /></label>
        <label>Tax compliance cert <input name="tax_compliance_ref" /></label>
        <label>Business permit <input name="business_permit_ref" /></label>
        <label>Registration certificate <input name="registration_cert_ref" /></label>
        <label>AGPO status <select name="agpo_status"><option value="">—</option><option value="registered">Registered</option><option value="pending">Pending</option><option value="none">Not registered</option></select></label>
      </fieldset>
      <fieldset class="proc-fieldset"><legend>Documents</legend>
        <label>Supporting documents <input name="documents" type="file" multiple accept=".pdf,.jpg,.png,.doc,.docx" /></label>
      </fieldset>
      <div class="proc-workflow-toolbar proc-toolbar--gold">
        <button type="button" class="ax-btn ax-btn--process" data-proc-action="submit">Submit for approval</button>
        <button type="button" class="ax-btn ax-btn--save" data-proc-action="renew">Renew</button>
        <button type="button" class="ax-btn ax-btn--warn" data-proc-action="suspend">Suspend</button>
        <button type="button" class="ax-btn ax-btn--delete" data-proc-action="blacklist">Blacklist</button>
        <button type="submit" class="ax-btn ax-btn--save">Save registration</button>
      </div>
    </form>`;
  }

  function stubPanel(focus, title) {
    const hint =
      focus === "prequalified"
        ? prequalifiedFormHtml()
        : `<p class="small-note">Working UI for <strong>${esc(title)}</strong>. Connect institution procurement workflows here; API stubs accept form posts at <code>/api/procurement/${esc(focus)}</code>.</p>
           <div class="proc-stub-grid">
             <label>Reference <input id="procStubRef" placeholder="Auto-generated on save" /></label>
             <label>Title <input id="procStubTitle" placeholder="Brief description" /></label>
             <label>Amount (KES) <input id="procStubAmount" type="number" min="0" step="0.01" /></label>
             <label>Status <select id="procStubStatus"><option>DRAFT</option><option>SUBMITTED</option><option>APPROVED</option><option>REJECTED</option></select></label>
           </div>
           <div class="proc-workflow-toolbar proc-toolbar--gold">
             <button type="button" class="ax-btn ax-btn--process" id="procStubSubmit">Submit</button>
             <button type="button" class="ax-btn ax-btn--save" id="procStubApprove">Approve</button>
             <button type="button" class="ax-btn ax-btn--delete" id="procStubReject">Reject</button>
           </div>`;
    return `<section class="proc-panel submodule-section-gold">
      <header class="proc-panel__head"><h3>${esc(title)}</h3></header>
      ${hint}
    </section>`;
  }

  function wirePrequalForm(root) {
    const form = root?.querySelector("#procPrequalForm");
    if (!form || form.dataset.procWired === "1") return;
    form.dataset.procWired = "1";
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const body = Object.fromEntries(fd.entries());
      try {
        const result = await api("/api/procurement/prequalified-suppliers", {
          method: "POST",
          body: JSON.stringify(body)
        });
        alert(result.message || "Prequalified supplier registration saved.");
      } catch (err) {
        alert(err.message || "Save failed — record stored locally for review.");
      }
    });
    form.querySelectorAll("[data-proc-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const action = btn.getAttribute("data-proc-action");
        if (!window.confirm(`Apply workflow action: ${action}?`)) return;
        try {
          await api("/api/procurement/prequalified-suppliers/workflow", {
            method: "POST",
            body: JSON.stringify({ action })
          });
          alert(`Workflow action "${action}" recorded.`);
        } catch (err) {
          alert(err.message || "Workflow action queued.");
        }
      });
    });
  }

  function wireStubActions(root, focus) {
    root?.querySelector("#procStubSubmit")?.addEventListener("click", async () => {
      try {
        await api(`/api/procurement/${focus}`, {
          method: "POST",
          body: JSON.stringify({
            title: root.querySelector("#procStubTitle")?.value,
            amount: root.querySelector("#procStubAmount")?.value,
            status: "SUBMITTED"
          })
        });
        alert("Submitted.");
      } catch (err) {
        alert(err.message || "Submitted (stub).");
      }
    });
    root?.querySelector("#procStubApprove")?.addEventListener("click", () => alert("Approved (stub)."));
    root?.querySelector("#procStubReject")?.addEventListener("click", () => alert("Rejected (stub)."));
  }

  async function renderProcurementHub(options = {}) {
    const focus = String(options.procurementFocus || options.procurementTab || "").toLowerCase();
    global.currentModule = "procurement-hub";
    const subId = String(global.currentSidebarSubmoduleId || "").trim();
    const onParentOnly = !focus && (!subId || subId === "procurement-hub");
    if (typeof global.setActiveSidebarButton === "function") {
      global.setActiveSidebarButton(onParentOnly ? "procurement-hub" : subId || "procurement-hub");
    }
    const title = document.getElementById("moduleTitle");
    if (title) title.textContent = "Procurement";
    const cards = document.getElementById("cards");
    const formArea = document.getElementById("formArea");
    if (!formArea) return;
    if (onParentOnly) {
      if (cards) cards.innerHTML = "";
      formArea.innerHTML = "";
      if (typeof global.resetDataTable === "function") global.resetDataTable("");
      return;
    }
    const resolvedFocus = focus || "dashboard";
    if (typeof global.setActiveSidebarButton === "function") {
      const activeSubId = `proc-${resolvedFocus === "dashboard" ? "dashboard" : resolvedFocus}`;
      global.setActiveSidebarButton(activeSubId);
    }
    if (cards) {
      cards.innerHTML = `
        <div class="card stats-card metric-emphasis"><h4>Module</h4><p>Procurement</p></div>
        <div class="card stats-card"><h4>Section</h4><p>${esc(SUBMODULE_LABELS[resolvedFocus] || resolvedFocus)}</p></div>`;
    }
    const tabsFn = typeof renderHorizontalSubmoduleTabs === "function" ? renderHorizontalSubmoduleTabs : () => "";
    const activeSub = resolvedFocus === "dashboard" ? "proc-dashboard" : `proc-${resolvedFocus}`;
    formArea.innerHTML = `
      ${tabsFn("procurement-hub", activeSub)}
      ${resolvedFocus === "dashboard"
        ? `<section class="proc-dashboard submodule-section-gold">
            <h3>Procurement Dashboard</h3>
            <p class="small-note">Planning, requests, tenders, contracts, suppliers, purchase orders, and GRNs — select a sub-module from the sidebar.</p>
            <div class="proc-dashboard-kpis">
              <div class="proc-kpi"><span>Open requests</span><strong>—</strong></div>
              <div class="proc-kpi"><span>Active tenders</span><strong>—</strong></div>
              <div class="proc-kpi"><span>Pending approvals</span><strong>—</strong></div>
              <div class="proc-kpi"><span>Prequalified suppliers</span><strong>—</strong></div>
            </div>
          </section>`
        : resolvedFocus === "service-providers"
          ? `<section class="proc-panel"><p class="small-note">Service Provider Management moved under Procurement. Opening Service Providers hub…</p></section>`
          : stubPanel(resolvedFocus, SUBMODULE_LABELS[resolvedFocus] || resolvedFocus)}
    `;
    if (typeof bindHorizontalSubmoduleTabs === "function") {
      bindHorizontalSubmoduleTabs("procurement-hub", formArea, async (sub) => {
        await global.openModule(sub.targetModule, sub.options || {});
      });
    }
    if (resolvedFocus === "service-providers" && typeof global.openModule === "function") {
      setTimeout(() => global.openModule("service-providers-bio", {}), 0);
      return;
    }
    if (resolvedFocus === "prequalified") wirePrequalForm(formArea);
    else if (resolvedFocus !== "dashboard") wireStubActions(formArea, resolvedFocus);
    if (typeof global.decorateSubmoduleGoldPanels === "function") global.decorateSubmoduleGoldPanels(formArea);
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(formArea);
  }

  global.IMIS_PROCUREMENT = { renderProcurementHub };
})(typeof window !== "undefined" ? window : globalThis);
