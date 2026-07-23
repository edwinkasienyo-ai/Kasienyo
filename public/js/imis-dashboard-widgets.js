/**
 * Configurable dashboard widgets — show/hide zones per scope (local + API sync).
 */
(function (global) {
  const STORAGE_PREFIX = "imis_dashboard_widgets_";

  const DEFAULT_ZONES = {
    institution: [
      "Executive KPIs",
      "Population Analytics",
      "Learners by Grade",
      "Live Attendance",
      "Teacher Distribution",
      "Live Lesson Board",
      "Academic Performance",
      "Lesson Coverage",
      "Class Attendance by Teacher",
      "Discipline Analytics",
      "Finance Summary"
    ],
    pa: ["PA Analytics"],
    bom: ["Governance Analytics", "BoM & PA Oversight"]
  };

  function storageKey(scope) {
    return `${STORAGE_PREFIX}${scope}`;
  }

  function readConfig(scope) {
    try {
      const raw = localStorage.getItem(storageKey(scope));
      if (raw) return JSON.parse(raw);
    } catch (_) { /* noop */ }
    return (DEFAULT_ZONES[scope] || DEFAULT_ZONES.institution).map((label) => ({ id: label, label, visible: true }));
  }

  function writeConfig(scope, widgets) {
    localStorage.setItem(storageKey(scope), JSON.stringify(widgets));
    void syncApi(scope, widgets);
  }

  async function syncApi(scope, widgets) {
    try {
      const token = typeof global.token === "function" ? global.token() : "";
      await fetch("/api/dashboard/widgets", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ scope, widgets })
      });
    } catch (_) { /* optional sync */ }
  }

  function applyVisibility(panel, scope = "institution") {
    if (!panel) return;
    const widgets = readConfig(scope);
    const hidden = new Set(widgets.filter((w) => w.visible === false).map((w) => w.label));
    panel.querySelectorAll(".iap-zone").forEach((zone) => {
      const title = zone.querySelector(".iap-zone__title")?.textContent?.trim();
      if (title && hidden.has(title)) zone.hidden = true;
      else zone.hidden = false;
    });
  }

  function openConfigurator(panel, scope = "institution") {
    const widgets = readConfig(scope);
    const list = widgets
      .map(
        (w, i) =>
          `<label style="display:block;margin:6px 0;font-size:13px;"><input type="checkbox" data-widget-idx="${i}" ${w.visible !== false ? "checked" : ""}> ${w.label}</label>`
      )
      .join("");
    const html = `<div class="iap-widget-modal" style="position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:9999;display:flex;align-items:center;justify-content:center;">
      <div style="background:#fff;padding:20px;border-radius:12px;min-width:280px;max-width:90vw;max-height:80vh;overflow:auto;">
        <h3 style="margin:0 0 12px;">Configure Dashboard Widgets</h3>
        ${list}
        <div style="margin-top:14px;display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" class="ax-btn ax-btn--sm" data-widget-cancel>Cancel</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-widget-save>Save</button>
        </div>
      </div>
    </div>`;
    const host = document.createElement("div");
    host.innerHTML = html;
    const modal = host.firstElementChild;
    document.body.appendChild(modal);
    modal.querySelector("[data-widget-cancel]")?.addEventListener("click", () => modal.remove());
    modal.querySelector("[data-widget-save]")?.addEventListener("click", () => {
      modal.querySelectorAll("[data-widget-idx]").forEach((input) => {
        const idx = Number(input.getAttribute("data-widget-idx"));
        if (widgets[idx]) widgets[idx].visible = input.checked;
      });
      writeConfig(scope, widgets);
      applyVisibility(panel, scope);
      modal.remove();
      global.imisNotify?.("Dashboard widgets updated.", "success");
    });
  }

  global.IMIS_DASHBOARD_WIDGETS = {
    readConfig,
    writeConfig,
    applyVisibility,
    openConfigurator
  };
})(typeof window !== "undefined" ? window : globalThis);
